// Private staging transport. Only the named service reads movement assignments. No public upgrade.
// The source and destination get an identical, ordered epoch and a distinct server-generated link grant.
import { copyOnce } from "../crowd/copy.js";
import { acceptLink, answer, linkTo, readHome } from "../crowd/link.js";
import { packView } from "../crowd/view.js";
import { multiplayerRuntime } from "../src/multiplayer-runtime.js";
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { outsideDestination, outsideSender } from "../src/outside-motion.js";
import { MAX_OWNERS } from "../src/motion-batches.js";
import { ZONE_NAME } from "../src/protocol.js";
import { channel } from "./channel.js";
import { unpack } from "./envelope.js";
import { nodeOf } from "./groups.js";
import { routesFor } from "./routes.js";

function grants(route) {
  const map = new Map();
  for (const edge of route.incoming) for (const id of edge.sources) map.set(id, edge.grant);
  return map;
}

const active = env => multiplayerRuntime(env) && env.MOTION_STREAMS === "1" && !!env.MOTION;
// Off unless set. Homes then hold sockets for the calls they repeat (worker/crowd/link.js).
const linked = env => active(env) && env.MOTION_LINKS === "1";
const valid = owner => Number.isInteger(owner) && owner >= 1 && owner <= MAX_OWNERS;
const home = n => valid(n) && n <= 32;
// A whole home may ask at once (HOME_SEATS, #1485).
const MAX_LISTENERS = 64;
const name = node => "motion-" + node;
const peer = (env, node) => env.MOTION.getByName(name(node));
// The node that runs an owner. A plan, a link between nodes and a retirement name nodes.
const runner = (env, owner) => peer(env, nodeOf(env, owner));
const refuse = code => ({ ok: false, code });
// With MOTION_PASS=1 a home sends each movement pass to a node as one message and gets one back: its poses and its
// view, which took a message to each owner, one to the directory and one to the node.
const passing = env => linked(env) && env.MOTION_PASS === "1";
// A home that read the revision itself waited for it to come and then for its view to go out, so a read this
// recent is no older. Every home of a node shares it.
const FRESH_MS = 50;
const no = () => new Response("Not found", { status: 404 });
export default { fetch: no };

// These RPCs carry value records exclusively. Release the result wrapper
// before retaining or forwarding the data. Never use this for a WebSocket.
async function record(call) {
  const result = await call;
  result?.[Symbol.dispose]?.();
  return result;
}

// Only metered shared builds have a deadline from a socket home. Every
// stage and its optional copy fit inside that same control operation.
const call = (round, send) => round ? copyOnce(() => record(send()), round.until, round.copied) : record(send());
// The authority can commit even if delivery needs a new graph.
// The home consumes only the winning receipt. A matching durable frame
// confirms the original write even when its reply is still in flight.
async function receipt(batch, publish) {
  if (!batch.ok) return refuse("input");
  const result = await publish(batch);
  const frameWrites = batch.confirmedPriorWrite && batch.frameWrites === 0 ? 1 : batch.frameWrites;
  return { ...result, inputBatches: batch.accepted.length ? 1 : 0, frameWrites };
}
const current = q => typeof q?.id === "string" && q.id.length === 36 && Number.isSafeInteger(q.until) &&
  q.until > Date.now() && q.until <= Date.now() + 2500;

// Leaving for a venue ends directory membership immediately. The old pose
// may outlive it. Seed only the generations in this plan, also on a cold wake. A bare position does not say which
// land it is in. Its home sends both at the next renewal, or at once after a transfer.
async function seed(env, owner, members) {
  const generations = [];
  for (const p of members) if (p.owner === owner) generations.push(p.generation);
  const batch = await record(env.MOVEMENT_CONTROL.baseline(owner, generations));
  return batch?.ok ? { ...batch, accepted: batch.accepted.filter(p => !p.bare) } : batch;
}

async function installGraph(env, snapshot, edges, retired, rotation, round) {
  const { epoch, revision, members } = snapshot;
  if (!Number.isSafeInteger(revision) || revision < 1) return refuse("directory");
  const nodes = new Map();
  for (const p of members) {
    if (!valid(p.owner) || p.suite != null || p.pokerVoice != null || p.zone !== "outside" ||
        p.state !== "active" || p.awaiting !== false || !(p.expiresAt > Date.now())) return refuse("directory");
    const node = nodeOf(env, p.owner);
    if (!nodes.has(node)) nodes.set(node, new Set());
    nodes.get(node).add(p.owner);
  }
  const ordered = [...nodes.keys()].sort((a, b) => a - b);
  // Re-index after an exhausted link so two-hop streams can use different intermediaries.
  if (rotation && ordered.length > 9) ordered.push(...ordered.splice(0, rotation % ordered.length));
  const routes = routesFor(ordered, edges);
  if (!routes) return refuse("routes");
  // A link carries each owner of the nodes it was routed for as a stream of its own.
  for (const route of routes.values()) {
    route.owners = [...nodes.get(route.owner)].sort((a, b) => a - b);
    for (const edge of [...route.incoming, ...route.outgoing]) edge.sources = edge.sources.flatMap(n => [...nodes.get(n)]);
  }
  const jobs = [];
  const install = plan => call(round, () => peer(env, plan.owner).install(plan, round?.request));
  for (const node of new Set(retired)) if (!routes.has(node))
    jobs.push(install({ owner: node, epoch, retired: true }));
  for (const route of routes.values()) {
    // Only a local owner authenticates a listener. Bind neighbours to the directed
    // grant instead of copying their private connection credentials across owners.
    const sources = grants(route);
    const group = members.filter(p => route.owners.includes(p.owner) || sources.has(p.owner)).map(p => ({
      id: p.id, generation: p.generation, session: sources.get(p.owner) ?? p.session, owner: p.owner, state: p.state,
      home: home(p.home) ? p.home : 0,
      zone: p.zone, awaiting: p.awaiting, expiresAt: p.expiresAt
    }));
    const expiresAt = Math.min(...group.map(p => p.expiresAt));
    jobs.push(install({ ...route, epoch, revision, members: group, expiresAt, ok: true }));
  }
  const installed = await Promise.allSettled(jobs);
  const abort = async () => {
    await Promise.allSettled([...routes.keys()].map(async id => peer(env, id).abort(epoch)));
    return refuse("resync");
  };
  if (installed.some(r => r.status !== "fulfilled" || r.value !== true)) return abort();
  const seeded = await Promise.allSettled([...routes.values()].flatMap(route => route.owners.map(async owner => {
    const batch = await call(round, () => seed(env, owner, members));
    return call(round, () => peer(env, route.owner).publish(epoch, batch));
  })));
  if (seeded.some(r => r.status !== "fulfilled" || !r.value.ok)) return abort();
  return { ok: true, epoch, owners: [...routes.keys()],
    expiresAt: members.length ? Math.min(...members.map(p => p.expiresAt)) : null };
}

// Socket homes must share one committed graph. Independent sync calls would
// continually supersede each other. Only changes and failed epochs rebuild links.
export class MotionTopology extends DurableObject {
  #current;
  #running;
  #rotation = 0;
  #requests = new Map();

  alarm() {
    if (this.#current?.expiresAt > Date.now()) return this.ctx.storage.setAlarm(this.#current.expiresAt);
    this.#current = null;
  }

  async shared(failed, retired, request) {
    if (!active(this.env) || this.ctx.id.name !== "outside" || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    if (request === undefined) return this.#join(failed, retired);
    if (this.env.ENVIRONMENT !== "staging" || !current(request)) return refuse("routes");
    // A delayed second send must not rotate the graph again. A request
    // never outlives the home deadline, even if an installation is busy.
    const { id, until } = request;
    for (const [key, row] of this.#requests) if (row.until <= Date.now()) this.#requests.delete(key);
    const seen = this.#requests.get(id);
    if (seen) {
      if (seen.until !== until || seen.failed !== failed || JSON.stringify(seen.retired) !== JSON.stringify(retired))
        return refuse("routes");
      const result = await seen.reply;
      if (!result.ok) return result;
      // Another home may have replaced that graph since. Its successor serves
      // this one as well. The old epoch would only be refused at its next read.
      const graph = this.#current;
      if (!graph || graph.expiresAt && graph.expiresAt <= Date.now()) return refuse("resync");
      return { ...graph, copies: result.copies };
    }
    if (this.#requests.size >= 1024) return refuse("routes");
    const round = { until, request, copies: 0, copied() { round.copies++; } };
    const reply = this.#join(failed, retired, round);
    // Keep the duplicate receipt independent of the profile cache. A
    // replaced or expired graph must release its last profile reference.
    const receipt = reply.then(({ profiles, ...result }) => result, () => refuse("resync"));
    this.#requests.set(id, { until, failed, retired, reply: receipt });
    return reply;
  }

  async #join(failed, retired, round) {
    // Join an installation in progress. No new permission can come from an
    // old snapshot: the directory revision is checked again on each group read.
    if (this.#running) return this.#running;
    // Name what this round alone copied. A total could restart between rounds:
    // the platform may drop this object's memory once it has been idle.
    this.#running = this.#refresh(failed, retired, round)
      .then(result => round ? { ...result, copies: round.copies } : result);
    try { return await this.#running; }
    finally { this.#running = null; }
  }

  async #refresh(failed, retired, round) {
    // Coalesce joins and exits spanning several socket homes before minting
    // another epoch. No previous graph can pass a mismatched revision.
    await new Promise(resolve => setTimeout(resolve, 80));
    const query = round ? { op: "snapshot", request: round.request } : { op: "snapshot" };
    const snapshot = await call(round, () => this.env.MOVEMENT_CONTROL.command(query));
    if (!snapshot.ok || !Array.isArray(snapshot.members)) return refuse("directory");
    const prior = this.#current;
    if (prior && prior.epoch !== failed && prior.revision === snapshot.revision &&
        prior.expiresAt > Date.now() + 5000) return prior;
    if (prior && prior.epoch === failed && prior.revision === snapshot.revision) this.#rotation++;
    const previous = await this.ctx.storage.get("owners") || [];
    const vacated = retired.map(owner => nodeOf(this.env, owner));
    const result = await installGraph(this.env, snapshot, null, [...previous, ...vacated], this.#rotation, round);
    if (!result.ok) { this.#current = null; return result; }
    // Persist only the list of nodes to retire after a cold start. No member
    // profile, credential, grant or plan is stored at the coordinator.
    await this.ctx.storage.put("owners", result.owners);
    if (result.expiresAt) await this.ctx.storage.setAlarm(result.expiresAt);
    result.revision = snapshot.revision;
    result.profiles = snapshot.members.filter(p => home(p.home)).map(p => ({
      id: p.id, generation: p.generation, owner: p.owner, home: p.home,
      login: p.login, display: p.display, body: p.body
    }));
    if (linked(this.env)) result.links = true;
    if (passing(this.env)) result.passes = true;
    // So a home opens one link to a node that runs several of its owners.
    if (this.env.MOTION_GROUPS) result.nodes = new Map(snapshot.members.map(p => [p.owner, nodeOf(this.env, p.owner)]));
    this.#current = result;
    return result;
  }
}

export class MotionControl extends WorkerEntrypoint {
  shared(failed = 0, retired = [], request) {
    if (!active(this.env) || !this.env.MOTION_TOPOLOGY) return refuse("disabled");
    if (!Number.isSafeInteger(failed) || failed < 0 || !Array.isArray(retired) ||
        retired.length > MAX_OWNERS || !retired.every(valid)) return refuse("routes");
    return record(this.env.MOTION_TOPOLOGY.getByName("outside").shared(failed, retired, request));
  }

  drained(owner) {
    if (!active(this.env) || !valid(owner)) return refuse("disabled");
    return record(peer(this.env, owner).drained());
  }

  // Authorize directed links on the trusted control path. Supply retiring owners so they
  // are invalidated even when the new snapshot no longer contains their last member.
  async sync(edges = null, retired = []) {
    if (!active(this.env) || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    if (edges !== null && (!Array.isArray(edges) || edges.length > 256) || !Array.isArray(retired) ||
        retired.length > MAX_OWNERS || !retired.every(valid)) return refuse("routes");
    const snapshot = await record(this.env.MOVEMENT_CONTROL.command({ op: "snapshot" }));
    if (!snapshot.ok || !Array.isArray(snapshot.members)) return refuse("directory");
    // Explicit edges are between owners. Nodes that run several cannot keep to them.
    if (edges && this.env.MOTION_GROUPS) return refuse("routes");
    return installGraph(this.env, snapshot, edges, retired.map(owner => nodeOf(this.env, owner)), 0);
  }

  // Keep the committed assignment even if network installation failed. The trusted
  // caller retries sync, never the move, and stops using the previous epoch.
  async renew(heartbeat) {
    if (!active(this.env) || !this.env.MOVEMENT_CONTROL || !valid(heartbeat?.owner)) return refuse("disabled");
    const result = await record(this.env.MOVEMENT_CONTROL.command({ ...heartbeat, op: "renew" }));
    if (result.recover) return { ...result, streams: refuse("recover") };
    if (!result.moved) return result;
    const streams = await this.sync(null, [heartbeat.owner]).catch(() => refuse("resync"));
    return { ...result, streams };
  }

  async input(owner, epoch, moves) {
    if (!active(this.env) || !valid(owner) || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    const batch = await record(this.env.MOVEMENT_CONTROL.input(owner, moves, true));
    return receipt(batch, () => record(runner(this.env, owner).publish(epoch, batch)));
  }

  // A home's link to one node, or to the directory for its revision checks (owner 0). This entrypoint
  // has no public route: only a home's private binding reaches it.
  fetch(request) {
    const owner = Number(request.headers.get("x-owner"));
    if (!linked(this.env) || !home(Number(request.headers.get("x-home"))) ||
        request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return no();
    if (owner === 0) return this.env.MOVEMENT_CONTROL.fetch(request);
    return valid(owner) ? runner(this.env, owner).fetch(request) : no();
  }

  async pick(epoch, key, position) {
    const result = await this.pickMany(epoch, [{ key, position }]);
    return result.ok ? { ok: true, rows: result.views[0].rows } : result;
  }

  // One membership revision check per listener group. The plan authenticates every
  // key locally, and can never outlive even the shortest assignment in the group.
  async pickMany(epoch, listeners) {
    if (!Array.isArray(listeners) || !listeners.length || listeners.length > MAX_LISTENERS) return refuse("listeners");
    const key = listeners[0]?.key;
    if (!active(this.env) || !valid(key?.owner) || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    const a = await record(this.env.MOVEMENT_CONTROL.command({ op: "read", id: key.id, session: key.session }));
    if (!a.ok || a.owner !== key.owner || a.generation !== key.generation || a.state !== "active" || a.awaiting)
      return refuse("stale");
    return record(runner(this.env, key.owner).pickMany(epoch, listeners, a.revision));
  }

  // A socket home may now contain listeners from every movement owner. Read
  // the revision only once for the entire home. Each recipient node still
  // authenticates its own listeners and enforces the earliest lease deadline.
  async pickHome(epoch, listeners) {
    if (!active(this.env) || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    if (!Array.isArray(listeners) || !listeners.length || listeners.length > MAX_LISTENERS) return refuse("listeners");
    const groups = new Map(), ids = new Set();
    for (const item of listeners) {
      const key = item?.key;
      if (!valid(key?.owner) || ids.has(key.id)) return refuse("stale");
      ids.add(key.id);
      const node = nodeOf(this.env, key.owner);
      if (!groups.has(node)) groups.set(node, []);
      groups.get(node).push(item);
    }
    return readHome(() => record(this.env.MOVEMENT_CONTROL.command({ op: "revision" })), groups,
      (node, group, revision) => record(peer(this.env, node).pickMany(epoch, group, revision)));
  }

  stats(owner) {
    if (!active(this.env) || !valid(owner)) return refuse("disabled");
    return record(runner(this.env, owner).stats());
  }
}

export class MotionNode extends DurableObject {
  #plan;
  #installation;
  #view;
  #incoming = new Map();
  #outgoing = new Map();
  #forward = new Map();
  // One loopback for each owner this node runs.
  #local = new Map();
  // At most one receipt per installed local member. The first copy can arrive
  // after a second one has already published this exact committed frame.
  #published = new Map();
  #received = 0;
  #messages = 0;
  // This node's own link to each of its owners and, for passes, to the directory (0). Open only while a home is
  // linked here.
  #authority = new Map();
  #read = null;

  // Never call back to the homes. Even a notification that returns immediately
  // can lend its request depth to overlapping RPCs from the receiving Room.
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get("plan");
      if (!saved) return;
      if (!active(env) || !saved.revision || saved.expiresAt <= Date.now() ||
          !saved.owners || [...saved.incoming, ...saved.outgoing].some(p => !p.sources)) await ctx.storage.delete("plan");
      else {
        this.#activate(saved);
        // Only the plan survives eviction. Rebuild from authoritative absolute positions,
        // including stationary neighbours, before admitting the first read or socket.
        try {
          const origins = grants(saved);
          await Promise.all([...saved.owners, ...origins.keys()].map(async owner => {
            const batch = await record(seed(env, owner, saved.members));
            if (!batch.ok || !this.#live(saved.epoch)) throw new Error("Missing baseline");
            if (saved.owners.includes(owner)) {
              if (!this.publish(saved.epoch, batch).ok) throw new Error("Stale local owner");
              return;
            }
            const grant = origins.get(owner);
            for (const pose of batch.accepted) pose.session = grant;
            const replay = this.#loopback(saved, owner);
            const now = Date.now();
            if (replay.offer(batch, now) !== batch.accepted.length) throw new Error("Stale neighbour");
            replay.tick(now);
            replay.close();
            this.#view.restart(owner);
            this.#relay(owner, grant);
          }));
        } catch {
          this.#stop();
          await ctx.storage.delete("plan");
        }
      }
    });
  }

  #live(epoch) {
    return active(this.env) && !!this.#plan && this.#plan.epoch === epoch && this.#plan.expiresAt > Date.now();
  }

  #stop() {
    this.#plan = null;
    this.#installation = null;
    for (const link of this.#outgoing.values()) link.stop();
    this.#outgoing.clear();
    this.#forward.clear();
    for (const ws of this.#incoming.values()) ws.close(1000, "replaced");
    this.#incoming.clear();
    this.#published.clear();
    for (const local of this.#local.values()) local.close();
    this.#local.clear();
    this.#view?.close();
    this.#view = null;
  }

  #loopback(plan, owner) {
    const source = outsideSender(plan, owner, () => ({
      enqueue: bytes => source.reply(this.#view.receive(owner, bytes, Date.now()), Date.now()),
      close() {}
    }));
    return source;
  }

  #relay(origin, grant) {
    const links = this.#forward.get(origin);
    if (!links) return;
    // Re-encode only validated poses. Never relay a packet, listener priority,
    // grant or connection credential as data. Senders coalesce by sequence.
    const accepted = [];
    for (const p of this.#view.changed(origin)) accepted.push({ ...p, session: grant });
    if (!accepted.length) return;
    const batch = { ok: true, accepted };
    for (const link of links) link.offer(origin, batch);
  }

  #activate(plan) {
    const { owner, owners, outgoing, epoch } = plan;
    this.#view = outsideDestination(plan, owners, [...owners, ...grants(plan).keys()]);
    for (const id of owners) this.#local.set(id, this.#loopback(plan, id));
    for (const p of outgoing) {
      const connect = () => peer(this.env, p.owner).fetch(new Request("https://motion.internal/stream", { headers: {
        Upgrade: "websocket", "x-owner": String(owner), "x-epoch": String(epoch), "x-grant": p.grant
      } }));
      const link = channel(plan, p.sources, connect);
      this.#outgoing.set(p.owner, link);
      for (const id of p.sources) {
        if (!this.#forward.has(id)) this.#forward.set(id, []);
        this.#forward.get(id).push(link);
      }
    }
    this.#received = 0;
    this.#messages = 0;
    this.#plan = plan;
  }

  async install(plan, request) {
    if (!active(this.env) || !valid(plan.owner) || this.ctx.id.name !== name(plan.owner) ||
        !Number.isSafeInteger(plan.epoch) || plan.epoch < 1) return false;
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.ctx.storage;
      const epoch = await storage.get("epoch") || 0;
      if (request !== undefined && (this.env.ENVIRONMENT !== "staging" || !current(request))) return false;
      if (epoch >= plan.epoch) {
        const last = this.#installation;
        return !!request && epoch === plan.epoch && last?.id === request.id && last.until === request.until &&
          (last.plan.retired || this.#live(epoch)) && JSON.stringify(last.plan) === JSON.stringify(plan);
      }
      // Refuse before touching the working plan. A refused installation must
      // not stop the epoch this node is still serving.
      if (!plan.retired && (!Number.isSafeInteger(plan.expiresAt) || plan.expiresAt <= Date.now())) return false;
      this.#stop();
      if (plan.retired) {
        await storage.delete("plan");
        await storage.put("epoch", plan.epoch);
        if (request) this.#installation = { ...request, plan };
        return true;
      }
      this.#activate(plan);
      await storage.setAlarm(plan.expiresAt);
      await storage.put({ epoch: plan.epoch, plan });
      if (request) this.#installation = { ...request, plan };
      return true;
    });
  }

  async abort(epoch) {
    if (this.#plan?.epoch !== epoch) return;
    this.#stop();
    await this.ctx.storage.delete("plan");
  }

  // Linked calls from homes. This node asks the owner itself and publishes only what the owner
  // accepted, so a home can no more supply an accepted pose here than it can by RPC.
  webSocketMessage(ws, data) {
    if (!linked(this.env)) return ws.close(1000, "disabled");
    return answer(ws, data, { input: (epoch, moves) => this.#input(epoch, moves),
      pick: (epoch, listeners, revision) => this.pickMany(epoch, listeners, revision),
      ...(passing(this.env) ? { pass: (epoch, batches, listeners) => this.#pass(epoch, batches, listeners) } : {}) });
  }

  webSocketClose(ws) {
    ws.close(1000, "done");
    this.#left(ws);
  }

  // Not every lost socket reports a close. An open link to the owner would keep this node awake.
  webSocketError(ws) { this.#left(ws); }

  #left(ws) {
    if (this.ctx.getWebSockets().some(other => other !== ws && other.readyState === 1)) return;
    for (const link of this.#authority.values()) link.drop();
    this.#authority.clear();
  }

  // Never repeat a call to the owner here. If its link is late or lost, answer() closes the home's,
  // and the home sends the one repeat it is allowed, and counts it.
  async #input(epoch, moves) {
    if (!this.#live(epoch)) return refuse("resync");
    const owner = moves[0]?.owner;
    if (!this.#local.has(owner)) return refuse("resync");
    const batch = await (this.#link(owner).ask("input", owner, moves) ||
      record(this.env.MOVEMENT_CONTROL.input(owner, moves, true)));
    return receipt(batch, accepted => this.publish(epoch, accepted));
  }

  #link(owner) {
    if (!this.#authority.has(owner)) this.#authority.set(owner, linkTo(() => this.env.MOVEMENT_CONTROL.fetch(
      new Request("https://motion.internal/link", { headers: {
        Upgrade: "websocket", "x-owner": String(owner), "x-node": this.ctx.id.name.slice(7) } }))));
    const link = this.#authority.get(owner);
    link.open();
    return link;
  }

  #revision() {
    const now = Date.now();
    if (this.#read && now - this.#read.at < FRESH_MS) return this.#read.value;
    const value = this.#link(0).ask("revision") || record(this.env.MOVEMENT_CONTROL.command({ op: "revision" }));
    const read = this.#read = { at: now, value };
    // Never answer the next home with a read that failed.
    value.then(r => { if (!r.ok && this.#read === read) this.#read = null; },
      () => { if (this.#read === read) this.#read = null; });
    return value;
  }

  // The same steps a home takes itself, in the same order: poses first, and no view unless every one was taken.
  async #pass(epoch, batches, listeners) {
    if (!Array.isArray(batches) || batches.length > MAX_OWNERS || !Array.isArray(listeners)) return refuse("routes");
    const inputs = await Promise.all(batches.map(moves => this.#input(epoch, moves)));
    if (!listeners.length || inputs.some((r, i) => !r.ok || r.accepted !== batches[i].length)) return { inputs, view: null };
    const r = await this.#revision();
    const view = r.ok && Number.isSafeInteger(r.revision) && r.revision > 0 ?
      this.pickMany(epoch, listeners, r.revision) : refuse("directory");
    return { inputs, view: packView(view) };
  }

  fetch(request) {
    if (new URL(request.url).pathname === "/link") return linked(this.env) ?
      acceptLink(this.ctx, "home:" + request.headers.get("x-home") + ":" + request.headers.get("x-owner")) : no();
    const owner = Number(request.headers.get("x-owner")), epoch = Number(request.headers.get("x-epoch"));
    if (!this.#live(epoch) || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return no();
    const edge = this.#plan.incoming.find(p => p.owner === owner && p.grant === request.headers.get("x-grant"));
    if (!edge) return no();
    const [client, server] = Object.values(new WebSocketPair());
    this.#incoming.get(owner)?.close(1000, "superseded");
    this.#incoming.set(owner, server);
    for (const id of edge.sources) this.#view.restart(id);
    const forget = () => { if (this.#incoming.get(owner) === server) this.#incoming.delete(owner); };
    server.binaryType = "arraybuffer";
    server.addEventListener("close", forget);
    server.addEventListener("error", forget);
    server.addEventListener("message", event => {
      if (this.#incoming.get(owner) !== server || !this.#live(epoch)) return server.close(1008, "stale");
      const packets = unpack(event.data, edge.sources, epoch);
      if (!packets) return server.close(1008, "source");
      const replies = [], now = Date.now();
      for (const { origin, data } of packets) {
        const reply = this.#view.receive(origin, data, now);
        if (!reply) return server.close(1008, "invalid");
        replies.push(reply);
        if (!reply.baseline && this.#view.changed(origin).length) this.#relay(origin, edge.grant);
      }
      this.#received += packets.length;
      this.#messages++;
      server.send(JSON.stringify(replies.length === 1 ? replies[0] : replies));
    });
    server.accept();
    return new Response(null, { status: 101, webSocket: client });
  }

  publish(epoch, batch) {
    if (!this.#live(epoch) || !batch?.ok || !Array.isArray(batch.accepted) || batch.accepted.length > 32) return refuse("resync");
    // One batch is one owner's. An owner with no poses yet still seeds an empty one.
    const at = Date.now(), owner = batch.accepted[0]?.owner, local = this.#local.get(owner);
    if (batch.accepted.length && !local) return refuse("resync");
    if (batch.accepted.length && batch.accepted.every(p => {
      const prev = this.#published.get(p.id);
      return prev && prev.session === p.session && prev.generation === p.generation &&
        prev.owner === p.owner && prev.zone === p.zone && prev.sequence === p.sequence &&
        prev.x === p.x && prev.y === p.y && prev.z === p.z && prev.yaw === p.yaw && prev.look === p.look;
    })) {
      for (const link of this.#outgoing.values()) if (link.closed) return refuse("resync");
      return { ok: true, accepted: batch.accepted.length };
    }
    if (local && local.offer(batch, at) !== batch.accepted.length) return refuse("resync");
    local?.tick(at);
    for (const link of this.#outgoing.values()) if (link.closed) return refuse("resync");
    if (local) for (const link of this.#forward.get(owner) || []) link.offer(owner, batch);
    for (const p of batch.accepted) this.#published.set(p.id, p);
    return { ok: true, accepted: batch.accepted.length };
  }

  pickMany(epoch, listeners, revision) {
    if (!this.#live(epoch) || this.#plan.revision !== revision) return refuse("resync");
    for (const link of this.#outgoing.values()) if (link.closed) return refuse("resync");
    const seen = new Set();
    for (const item of listeners) {
      const key = item?.key, p = item?.position;
      if (!this.#view.allows(key) || seen.has(key.id) || !Number.isFinite(p?.x) ||
          !Number.isFinite(p.y) || !Number.isFinite(p.z) || p.zone !== undefined && !ZONE_NAME.test(p.zone) ||
          item.ack !== undefined && (!Number.isSafeInteger(item.ack) || item.ack < 0) ||
          item.target !== undefined && (!Number.isSafeInteger(item.target) || item.target < 1)) return refuse("stale");
      seen.add(key.id);
    }
    const now = Date.now();
    for (const local of this.#local.values()) local.tick(now);
    const views = listeners.map(({ key, position, target, ack }) => {
      const rows = this.#view.pick(key, now, position, target, ack);
      return { id: key.id, rows, cursor: this.#view.cursor(key) };
    });
    return { ok: true, views };
  }

  drained() {
    let outgoing = 0;
    for (const link of this.#outgoing.values()) if (link.connected) outgoing++;
    return { ok: true, active: !!this.#plan && this.#live(this.#plan.epoch), incoming: this.#incoming.size, outgoing };
  }

  stats() {
    if (!this.#plan || !this.#live(this.#plan.epoch)) return refuse("resync");
    const transport = { opens: 0, messages: 0, batches: 0, bytes: 0, replies: 0, failures: 0, baselines: 0, reconnects: 0 };
    for (const link of this.#outgoing.values()) {
      const s = link.stats();
      for (const key of Object.keys(transport)) transport[key] += s[key];
    }
    return { ok: true, transport, receivedBatches: this.#received, receivedMessages: this.#messages, epoch: this.#plan.epoch };
  }

  async alarm() {
    if (this.#plan && this.#live(this.#plan.epoch)) return this.ctx.storage.setAlarm(this.#plan.expiresAt);
    this.#stop();
    await this.ctx.storage.delete("plan");
  }
}
