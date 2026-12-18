// Private staging transport. Only the named service reads movement assignments. No public upgrade.
// The source and destination get an identical, ordered epoch and a distinct server-generated link grant.
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { outsideDestination, outsideSender } from "../src/outside-motion.js";
import { channel } from "./channel.js";

const active = env => env.ENVIRONMENT === "staging" && env.MOTION_STREAMS === "1" && !!env.MOTION;
const valid = owner => Number.isInteger(owner) && owner >= 1 && owner <= 32;
const name = owner => "motion-" + owner;
const peer = (env, id) => env.MOTION.getByName(name(id));
const refuse = code => ({ ok: false, code });
const no = () => new Response("Not found", { status: 404 });
export default { fetch: no };

export class MotionControl extends WorkerEntrypoint {
  // Authorize directed links on the trusted control path. Supply retiring owners so they
  // are invalidated even when the new snapshot no longer contains their last member.
  async sync(edges = null, retired = []) {
    if (!active(this.env) || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    if (edges !== null && (!Array.isArray(edges) || edges.length > 256) || !Array.isArray(retired) ||
        retired.length > 32 || !retired.every(valid)) return refuse("routes");
    const snapshot = await this.env.MOVEMENT_CONTROL.command({ op: "snapshot" });
    if (!snapshot.ok || !Array.isArray(snapshot.members)) return refuse("directory");
    const { epoch, revision, members } = snapshot;
    if (!Number.isSafeInteger(revision) || revision < 1) return refuse("directory");
    const routes = new Map();
    for (const p of members) {
      if (!valid(p.owner) || p.suite != null || p.pokerVoice != null || p.zone !== "outside" ||
          p.state !== "active" || p.awaiting !== false || !(p.expiresAt > Date.now())) return refuse("directory");
      if (!routes.has(p.owner)) routes.set(p.owner, { owner: p.owner, incoming: [], outgoing: [] });
    }
    // A dense outside crowd shares a coordinate frame. Never silently truncate its visibility.
    if (edges === null) {
      if (routes.size > 9) return refuse("routes");
      edges = [];
      for (const a of routes.keys()) for (const b of routes.keys()) if (a !== b) edges.push([a, b]);
    }
    for (const edge of edges) {
      if (!Array.isArray(edge) || edge.length !== 2) return refuse("routes");
      const [from, to] = edge, a = routes.get(from), b = routes.get(to);
      if (!a || !b || a === b || a.outgoing.length >= 8 || b.incoming.length >= 8 ||
          a.outgoing.some(p => p.owner === to)) return refuse("routes");
      const grant = crypto.randomUUID();
      a.outgoing.push({ owner: to, grant });
      b.incoming.push({ owner: from, grant });
    }
    const jobs = [];
    for (const owner of new Set(retired)) if (!routes.has(owner))
      jobs.push(peer(this.env, owner).install({ owner, epoch, retired: true }));
    for (const route of routes.values()) {
      // Only the local owner authenticates a listener. Bind neighbours to the directed
      // grant instead of copying their private connection credentials across owners.
      const sources = new Map(route.incoming.map(p => [p.owner, p.grant]));
      const group = members.filter(p => p.owner === route.owner || sources.has(p.owner)).map(p => ({
        id: p.id, generation: p.generation, session: sources.get(p.owner) ?? p.session, owner: p.owner, state: p.state,
        zone: p.zone, awaiting: p.awaiting, expiresAt: p.expiresAt
      }));
      const expiresAt = Math.min(...group.map(p => p.expiresAt));
      jobs.push(peer(this.env, route.owner).install({ ...route, epoch, revision, members: group, expiresAt, ok: true }));
    }
    const installed = await Promise.allSettled(jobs);
    const abort = async () => {
      await Promise.allSettled([...routes.keys()].map(async id => peer(this.env, id).abort(epoch)));
      return refuse("resync");
    };
    if (installed.some(r => r.status !== "fulfilled" || r.value !== true)) return abort();
    const seeded = await Promise.allSettled([...routes.keys()].map(async owner =>
      peer(this.env, owner).publish(epoch, await this.env.MOVEMENT_CONTROL.baseline(owner))));
    if (seeded.some(r => r.status !== "fulfilled" || !r.value.ok)) return abort();
    return { ok: true, epoch, owners: [...routes.keys()],
      expiresAt: members.length ? Math.min(...members.map(p => p.expiresAt)) : null };
  }

  // Keep the committed assignment even if network installation failed. The trusted
  // caller retries sync, never the move, and stops using the previous epoch.
  async renew(heartbeat) {
    if (!active(this.env) || !this.env.MOVEMENT_CONTROL || !valid(heartbeat?.owner)) return refuse("disabled");
    const result = await this.env.MOVEMENT_CONTROL.command({ ...heartbeat, op: "renew" });
    if (result.recover) return { ...result, streams: refuse("recover") };
    if (!result.moved) return result;
    const streams = await this.sync(null, [heartbeat.owner]).catch(() => refuse("resync"));
    return { ...result, streams };
  }

  async input(owner, epoch, moves) {
    if (!active(this.env) || !valid(owner) || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    const batch = await this.env.MOVEMENT_CONTROL.input(owner, moves);
    if (!batch.ok) return refuse("input");
    return peer(this.env, owner).publish(epoch, batch);
  }

  async pick(epoch, key, position) {
    const result = await this.pickMany(epoch, [{ key, position }]);
    return result.ok ? { ok: true, rows: result.views[0].rows } : result;
  }

  // One membership revision check per listener group. The plan authenticates every
  // key locally, and can never outlive even the shortest assignment in the group.
  async pickMany(epoch, listeners) {
    if (!Array.isArray(listeners) || !listeners.length || listeners.length > 32) return refuse("listeners");
    const key = listeners[0]?.key;
    if (!active(this.env) || !valid(key?.owner) || !this.env.MOVEMENT_CONTROL) return refuse("disabled");
    const a = await this.env.MOVEMENT_CONTROL.command({ op: "read", id: key.id, session: key.session });
    if (!a.ok || a.owner !== key.owner || a.generation !== key.generation || a.state !== "active" || a.awaiting)
      return refuse("stale");
    return peer(this.env, key.owner).pickMany(epoch, listeners, a.revision);
  }

  stats(owner) {
    if (!active(this.env) || !valid(owner)) return refuse("disabled");
    return peer(this.env, owner).stats();
  }
}

export class MotionNode extends DurableObject {
  #plan;
  #view;
  #incoming = new Map();
  #outgoing = new Map();
  #local;
  #received = 0;

  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get("plan");
      if (!saved) return;
      if (!active(env) || !saved.revision || saved.expiresAt <= Date.now()) await ctx.storage.delete("plan");
      else {
        this.#activate(saved);
        // Only the plan survives eviction. Rebuild from authoritative absolute positions,
        // including stationary neighbours, before admitting the first read or socket.
        try {
          await Promise.all([saved.owner, ...saved.incoming.map(p => p.owner)].map(async owner => {
            const batch = await env.MOVEMENT_CONTROL.baseline(owner);
            if (!batch.ok || !this.#live(saved.epoch)) throw new Error("Missing baseline");
            if (owner === saved.owner) {
              if (!this.publish(saved.epoch, batch).ok) throw new Error("Stale local owner");
              return;
            }
            const grant = saved.incoming.find(p => p.owner === owner).grant;
            for (const pose of batch.accepted) pose.session = grant;
            const replay = this.#loopback(saved, owner);
            const now = Date.now();
            if (replay.offer(batch, now) !== batch.accepted.length) throw new Error("Stale neighbour");
            replay.tick(now);
            replay.close();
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
    for (const link of this.#outgoing.values()) link.stop();
    this.#outgoing.clear();
    for (const ws of this.#incoming.values()) ws.close(1000, "replaced");
    this.#incoming.clear();
    this.#local?.close();
    this.#view?.close();
  }

  #loopback(plan, owner) {
    const source = outsideSender(plan, owner, () => ({
      enqueue: bytes => source.reply(this.#view.receive(owner, bytes, Date.now()), Date.now()),
      close() {}
    }));
    return source;
  }

  #activate(plan) {
    const { owner, incoming, outgoing, epoch } = plan;
    this.#view = outsideDestination(plan, owner, [owner, ...incoming.map(p => p.owner)]);
    this.#local = this.#loopback(plan, owner);
    for (const p of outgoing) {
      const connect = () => peer(this.env, p.owner).fetch(new Request("https://motion.internal/stream", { headers: {
        Upgrade: "websocket", "x-owner": String(owner), "x-epoch": String(epoch), "x-grant": p.grant
      } }));
      this.#outgoing.set(p.owner, channel(plan, owner, connect));
    }
    this.#received = 0;
    this.#plan = plan;
  }

  async install(plan) {
    if (!active(this.env) || !valid(plan.owner) || this.ctx.id.name !== name(plan.owner) ||
        !Number.isSafeInteger(plan.epoch) || plan.epoch < 1) return false;
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.ctx.storage;
      if ((await storage.get("epoch") || 0) >= plan.epoch) return false;
      this.#stop();
      if (plan.retired) {
        await storage.delete("plan");
        await storage.put("epoch", plan.epoch);
        return true;
      }
      if (!Number.isSafeInteger(plan.expiresAt) || plan.expiresAt <= Date.now()) return false;
      this.#activate(plan);
      await storage.setAlarm(plan.expiresAt);
      await storage.put({ epoch: plan.epoch, plan });
      return true;
    });
  }

  async abort(epoch) {
    if (this.#plan?.epoch !== epoch) return;
    this.#stop();
    await this.ctx.storage.delete("plan");
  }

  fetch(request) {
    const owner = Number(request.headers.get("x-owner")), epoch = Number(request.headers.get("x-epoch"));
    if (!this.#live(epoch) || request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
        !this.#plan.incoming.some(p => p.owner === owner && p.grant === request.headers.get("x-grant"))) return no();
    const [client, server] = Object.values(new WebSocketPair());
    this.#incoming.get(owner)?.close(1000, "superseded");
    this.#incoming.set(owner, server);
    this.#view.restart(owner);
    const forget = () => { if (this.#incoming.get(owner) === server) this.#incoming.delete(owner); };
    server.binaryType = "arraybuffer";
    server.addEventListener("close", forget);
    server.addEventListener("error", forget);
    server.addEventListener("message", event => {
      if (this.#incoming.get(owner) !== server || !this.#live(epoch)) return server.close(1008, "stale");
      const reply = this.#view.receive(owner, event.data, Date.now());
      if (!reply) return server.close(1008, "invalid");
      this.#received++;
      server.send(JSON.stringify(reply));
    });
    server.accept();
    return new Response(null, { status: 101, webSocket: client });
  }

  publish(epoch, batch) {
    if (!this.#live(epoch) || !batch?.ok || !Array.isArray(batch.accepted) || batch.accepted.length > 32) return refuse("resync");
    const at = Date.now();
    if (this.#local.offer(batch, at) !== batch.accepted.length) return refuse("resync");
    this.#local.tick(at);
    for (const link of this.#outgoing.values()) {
      if (link.closed) return refuse("resync");
      link.offer(batch);
    }
    return { ok: true, accepted: batch.accepted.length };
  }

  pickMany(epoch, listeners, revision) {
    if (!this.#live(epoch) || this.#plan.revision !== revision) return refuse("resync");
    const seen = new Set();
    for (const item of listeners) {
      const key = item?.key, p = item?.position;
      if (!this.#view.allows(key) || seen.has(key.id) || !Number.isFinite(p?.x) ||
          !Number.isFinite(p.y) || !Number.isFinite(p.z)) return refuse("stale");
      seen.add(key.id);
    }
    const now = Date.now();
    this.#local.tick(now);
    const views = listeners.map(({ key, position }) => ({
      id: key.id, rows: this.#view.pick(key, now, position)
    }));
    return { ok: true, views };
  }

  stats() {
    if (!this.#plan || !this.#live(this.#plan.epoch)) return refuse("resync");
    const transport = { opens: 0, messages: 0, bytes: 0, replies: 0, failures: 0, baselines: 0, reconnects: 0 };
    for (const link of this.#outgoing.values()) {
      const s = link.stats();
      for (const key of Object.keys(transport)) transport[key] += s[key];
    }
    return { ok: true, transport, receivedBatches: this.#received, epoch: this.#plan.epoch };
  }

  async alarm() {
    if (this.#plan && this.#live(this.#plan.epoch)) return this.ctx.storage.setAlarm(this.#plan.expiresAt);
    this.#stop();
    await this.ctx.storage.delete("plan");
  }
}
