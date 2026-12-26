// A private namespace for the isolated campaign only. Never exported from either
// island Worker. The controller proves each slot once per lease serial. No public
// sign-in, player database, user-selected identity, SFU or production Room binding.
import { copyOnce } from "../crowd/copy.js";
import { sha256Hex } from "./crypto.js";
import { Room } from "./room.js";
import { Inspector } from "./inspector.js";
import { MAX_PLAYERS, parseClientMessage } from "./protocol.js";
import { CROWD_ORIGIN } from "./crowd-fixtures.js";

const allowed = new Set(["ENVIRONMENT", "SITE_ORIGIN", "CROWD_ROOM_MODE", "CROWD_CONTROLLER", "CROWD_ROOMS"]);
const partitioned = new Set([...allowed, "CROWD_RUN", "CROWD_MOTION_LIMITS", "CROWD_INSPECTOR", "MOVEMENT_CONTROL", "MOTION_CONTROL", "MOVEMENT_OWNER_LIMIT"]);
const refused = () => new Response(null, { status: 404 });
const idOf = slot => 2 ** 40 + slot;
const slotOf = n => n - 2 ** 40;
const closed = "fixtures-closed";
const workload = new Set(["here", "body", "pose", "zone", "react"]);
const actions = new Set(["hub", "prop", "duel", "shot", "swing"]);

export default { fetch: refused };

// A separate per-run namespace. Execute the real Inspector ingestion and
// watched detail path without opening a viewer or binding the island.
export class CrowdInspector extends Inspector {
  fetch() { return refused(); }
  async report(raw) {
    if (this.env.ENVIRONMENT !== "crowd-staging" || this.env.SITE_ORIGIN !== CROWD_ORIGIN ||
        this.ctx.id.name !== "global" || !this.env.CROWD_INSPECTOR || raw?.cls !== "Room")
      throw new Error("Private reports only");
    await super.report(raw);
    return { watchUntil: Date.now() + 5000 };
  }
}

// Synthetic diagnostics only. Keep fixed words from the first 120 characters.
// No identifiers, stack, URLs, arbitrary error names or argument values.
const vocabulary = new Set(("a aborted after already an another as at back be because been before being body by call calls canceled " +
  "cancelled cannot channel closed code completed connection connections context could cpu data dead deadline disconnected " +
  "disposed do does done durable during end ended error exceeded exception execution expected expired failed failure for from " +
  "has have in incoming input internal interrupted invalid io is it its limit limits lost many memory message network no not " +
  "object objects of on one only operation or other outgoing overloaded pending promise received reply request requests reset " +
  "response returned rpc running serialization serialize service session socket sql storage stream stub subrequests terminated " +
  "that the this time timed timeout to too transaction type unavailable unexpected until updated use was websocket when while " +
  "with worker would resolve due transient issue remote node destination still never generate script will depth actor event " +
  "allowed simultaneous open queued inactivity tasks without completing bad state broken peer idle evicted hibernation alarm " +
  "such table database locked busy full constraint execute then function callback parameter rpcpromise").split(" "));
const identity = value => value;
function rejection(error, method, source) {
  const at = Date.now();
  try {
    const { name, message, remote, retryable, overloaded, disconnected } = error ?? {};
    const words = typeof message === "string" ? message.slice(0, 120).toLowerCase().split(/\s+/) : [];
    return { at, method, source,
      name: ["Error", "TypeError", "RangeError", "AbortError", "DataCloneError", "TimeoutError", "DOMException"].includes(name) ? name : "other",
      message: words.map(w => w.replace(/^[("']+|[.,:;!?)"']+$/g, "")).map(w => vocabulary.has(w) ? w : "?").join(" ").slice(0, 120),
      remote: remote === true, retryable: retryable === true, overloaded: overloaded === true, disconnected: disconnected === true };
  } catch {
    return { at, method, source, name: "other", message: "" };
  }
}

// A late losing copy may reject before the fault that stopped the home.
function remember(log, item) {
  if (!log) return { first: item, count: 1, recent: [] };
  log.count++;
  if (log.recent.length === 3) log.recent.shift();
  log.recent.push(item);
  return log;
}

const ops = new Set("admit read renew recover resume move hold release travel counts snapshot revision interaction socketLookup socketMove socketRenew socketRevoke socketRoute socketVerify socketCounts".split(" "));
const codes = new Set("disabled identity no-pose operation recover stale batch busy checkpoint claim claimed confirm-first destination full inactive ineligible missing receipt ticket transfer unprepared".split(" "));
export function observedMovement(service) {
  let rejected = null, refused = null;
  return {
    diagnostics: () => ({ rejected, refused }),
    command(request) {
      const op = ops.has(request?.op) ? request.op : "other";
      function answer(value) {
        if (!value?.ok || value.recover)
          refused = remember(refused, { op, at: Date.now(), recover: !!value?.recover,
            code: codes.has(value?.code) ? value.code : "other" });
        return value;
      }
      try {
        const result = service.command(request);
        return result?.then ? result.then(answer, error => {
          rejected = remember(rejected, rejection(error, op, "reply"));
          throw error;
        }) : answer(result);
      } catch (error) {
        rejected = remember(rejected, rejection(error, op, "call"));
        throw error;
      }
    }
  };
}

// Only a Phase B deployment passes limits. A Room cannot turn one lost
// receipt or a wake into free writes. Reserve in SQLite before forwarding,
// charge one input for each possible frame write and one pick per group
// plus its directory read. Never throttle successful measurements.
export function limitedMotion(storage, service, limits, home) {
  const { homes, batches, picks } = limits;
  if (!Number.isInteger(homes) || homes < 2 || homes > 4 ||
      batches > 48 * 1920 || picks > 144 * 1920 ||
      ![batches, picks].every(n => Number.isInteger(n) && n > 0 && n % 128 === 0))
    throw new Error("Invalid private motion limits");
  const credit = { batches: 0, picks: 0 }, used = { batches: 0, picks: 0 };
  // A wake loses the whole unspent balance. Read the durable high-water
  // marks once, then count attempted dispatches, including lost replies.
  const sql = storage.sql;
  if (home <= homes) {
    sql.exec("create table if not exists fixture_budget (id integer primary key, used integer not null)");
    for (const row of sql.exec("select id, used from fixture_budget").toArray())
      used[row.id === 1 ? "batches" : "picks"] = row.used;
  }
  let exhausted;
  function spend(key, units) {
    if (home > homes || !Number.isInteger(units) || units < 1 || units > 33) throw new Error("Private motion scope");
    if (credit[key] < units) {
      const reserved = sql.exec(`insert into fixture_budget values (?,128) on conflict(id)
        do update set used=used+128 where used+128<=? returning used`, key === "batches" ? 1 : 2, limits[key]).toArray();
      if (!reserved.length) {
        exhausted ??= key;
        throw new Error("Private motion allowance exhausted");
      }
      credit[key] += 128;
    }
    credit[key] -= units;
    used[key] += units;
  }
  let rejected = null;
  function dispatch(method, args, key, units) {
    let source = "budget";
    try {
      if (key) spend(key, units);
      source = "call";
      const result = service[method](...args);
      // Observe the rejection without consuming or disposing a successful RPC value.
      // workerd RPC thenables require a callable success handler, even when observing failures.
      if (result?.then) return result.then(identity, error => {
        rejected = remember(rejected, rejection(error, method, "reply"));
        throw error;
      });
      return result;
    } catch (error) {
      rejected = remember(rejected, rejection(error, method, source));
      throw error;
    }
  }
  return {
    exhausted: () => exhausted,
    used: () => ({ ...used }),
    rejections: () => rejected,
    // A linked call passes no method here. The home charges it before it is sent.
    fetch: request => service.fetch(request),
    charge: spend,
    shared() { return dispatch("shared", arguments); },
    sync() { return dispatch("sync", arguments); },
    input() { return dispatch("input", arguments, "batches", 1); },
    pickHome(epoch, listeners) {
      return dispatch("pickHome", arguments, "picks", 1 + new Set(listeners.map(row => row.key.owner)).size);
    },
    pickMany() { return dispatch("pickMany", arguments, "picks", 2); }
  };
}

export class CrowdRoom extends Room {
  // Set while the latest lab crossing waits for its movement pass, the first to begin after it.
  #settling = null;
  // At most one renewal per live batch leader. A wake loses the cache,
  // never the controller's spent tickets or the socket's lease serial.
  #renewals = new WeakMap();
  #since = Date.now();
  #alarms = 0;
  // The longest wait for storage.sync() since this object started: the writes then outstanding, the alarm
  // they set and the output gate that holds this object's replies behind them. One sample at a time, taken
  // as a measured renewal arrives. sync() writes nothing and holds no input lock.
  #confirm = 0;
  #confirming = 0;

  static initialCast(ctx) {
    if (ctx.id.name.startsWith("island:"))
      return Array.from({ length: 1000 }, (_, i) => ({ handle: "fixture-" + (i + 1) }));
    const first = (Number(ctx.id.name.split(":")[2]) - 1) * MAX_PLAYERS;
    return Array.from({ length: MAX_PLAYERS }, (_, i) => ({ handle: "fixture-" + (first + i + 1) }));
  }

  constructor(ctx, env) {
    const name = /^fixtures:([0-9a-f]{32}):([1-9]|[12]\d|3[0-2])$/.exec(ctx.id.name);
    const split = env.CROWD_ROOM_MODE === "partitioned";
    const props = split && ctx.id.name === "island-props";
    const home = /^island:([1-9]|[12]\d|3[0-2])$/.exec(ctx.id.name);
    if (env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
        typeof env.CROWD_CONTROLLER?.getByName !== "function" ||
        !Object.keys(env).every(k => (split ? partitioned : allowed).has(k)) ||
        (split ? !home && !props || typeof env.CROWD_RUN !== "string" || !/^[0-9a-f]{32}$/.test(env.CROWD_RUN) ||
          !env.MOVEMENT_CONTROL?.command || !env.MOTION_CONTROL?.sync || !new.target.propSurface?.sweep :
          !name || env.CROWD_ROOM_MODE !== "isolated")) throw new Error("Isolated campaign required");
    // The private subclass can opt in to the same staging pilot only with
    // its dedicated services. No site storage, real auth or audience binding.
    const limits = split && !props && env.CROWD_MOTION_LIMITS ? JSON.parse(env.CROWD_MOTION_LIMITS) : null;
    if (limits) env = { ...env, MOVEMENT_CONTROL: observedMovement(env.MOVEMENT_CONTROL),
      MOTION_CONTROL: limitedMotion(ctx.storage, env.MOTION_CONTROL, limits, Number(home[1])) };
    super(ctx, split ? { ...env, ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", MOVEMENT_AUTHORITY: "1",
      ...(env.CROWD_INSPECTOR ? { INSPECTOR: env.CROWD_INSPECTOR, INSPECTOR_IDS: String(idOf(0)) } : {}),
      ROOM: env.CROWD_ROOMS, INTERACTION_PILOT: "1", DUEL_PILOT: "1", SERVER_PROPS: "1" } : env);
    if (props) { this.fenced = true; return; }
    if (split && (!this.motion || !this.authority || !this.socketHome)) throw new Error("Missing movement pilot");
    this.run = split ? env.CROWD_RUN : name[1];
    this.home = Number(split ? home[1] : name[2]);
    this.overLimit = limits && this.home > limits.homes;
    this.motionLimit = limits && env.MOTION_CONTROL.exhausted;
    this.motionUsed = limits && env.MOTION_CONTROL.used;
    this.motionRejections = limits && env.MOTION_CONTROL.rejections;
    this.movementDiagnostics = limits && env.MOVEMENT_CONTROL.diagnostics;
    this.first = split ? 0 : (this.home - 1) * MAX_PLAYERS;
    this.end = split ? 1000 : this.first + MAX_PLAYERS;
    this.fenced = true;
    ctx.blockConcurrencyWhile(async () => {
      this.fenced = !!await ctx.storage.get(closed);
      this.expireFixtures();
      // Room restores sockets synchronously but reclaims their movement
      // assignments in the background. Include that first pass in cold
      // startup. Leave time for inspection within the original deadline.
      if (!this.fenced && this.motion && this.players.size) {
        let timer;
        try {
          await Promise.race([this.motion.settled(), new Promise(resolve => { timer = setTimeout(resolve, 1500); })]);
        } finally { clearTimeout(timer); }
      }
      await this.scheduleAlarm();
    });
  }

  // Room restores seenAt from join time. A metered here frame persists
  // hereAt in the attachment even when the next sweep wakes a cold Room.
  heardAt(p) {
    return Math.max(super.heardAt(p), p.hereAt);
  }

  attachment(p) {
    // The layout reader requires an observed pose even for a quiet player.
    // Preserve the sequence alongside its saved coordinates through a wake.
    return { ...super.attachment(p), fixtureUntil: p.fixtureUntil, fixtureSerial: p.fixtureSerial,
      poseSeq: p.poseSeq || 0, visits: p.visits || 0 };
  }

  roomZoneChanged(p, from) {
    super.roomZoneChanged(p, from);
    if (from === p.zone) return;
    if (p.zone === "lab") p.visits = (p.visits || 0) + 1;
    if (this.motion && (p.zone === "lab" || from === "lab")) {
      // The pass in flight may have begun before this crossing. The one behind it cannot have, and with
      // none in flight this change starts its own before the turn ends.
      const settling = this.#settling = Promise.resolve(this.motion.passing()).then(() => this.motion.passing());
      this.background(settling.then(() => { if (this.#settling === settling) this.#settling = null; }));
    }
  }

  liveFixture(p, at) {
    const slot = slotOf(p.id);
    return !this.fenced && slot >= this.first && slot < this.end &&
      p.login === "fixture-" + (slot + 1) && p.fixtureUntil > at;
  }

  expireFixtures() {
    const now = Date.now();
    for (const p of this.players.values()) if (!this.liveFixture(p, now)) this.evict(p, "expired");
  }

  nextAlarm(now = Date.now()) {
    let next = super.nextAlarm(now) ?? Infinity;
    for (const p of this.players.values()) if (p.fixtureUntil) next = Math.min(next, p.fixtureUntil);
    return Number.isFinite(next) ? next : null;
  }

  async alarm() {
    this.#alarms++;
    this.expireFixtures();
    await super.alarm();
  }

  webSocketMessage(ws, data) {
    const p = this.byWs(ws);
    if (!p) return;
    if (!this.liveFixture(p, Date.now())) return this.evict(p, "expired");
    const msg = typeof data === "string" && data.length <= 16384 && parseClientMessage(data);
    if (!msg || !workload.has(msg.t) && !(this.socketHome && actions.has(msg.t) &&
        (msg.t !== "prop" || msg.k === "k") && (msg.t !== "duel" || !msg.to || slotOf(msg.to) >= 0 && slotOf(msg.to) < 1000)))
      return this.evict(p, "fixture protocol");
    return super.webSocketMessage(ws, data);
  }

  // The caller holds only an opaque ticket. A forged home must not burn it.
  async #redeem(batch, onCopy) {
    if (this.overLimit || this.fenced || batch?.run !== this.run || !Array.isArray(batch.items) ||
        !batch.items.length || batch.items.length > MAX_PLAYERS ||
        !batch.items.every(i => Number.isInteger(i?.slot) && i.slot >= this.first && i.slot < this.end))
      return null;
    const redeem = () => this.env.CROWD_CONTROLLER.getByName("campaign").redeemFixtures(batch);
    const proof = onCopy ? await copyOnce(redeem, batch.before, onCopy) : await redeem();
    if (!proof || this.fenced || proof.until <= Date.now()) return null;
    return proof;
  }

  // Bound only to a trusted generator. Never forward the incoming request to Room.
  // As in Room, one player's upgrades keep their order and nobody else waits for them.
  // A lock round the join would keep every reply back until a whole burst is in.
  async fetch(request) {
    if (this.ctx.id.name === "island-props") return refused();
    const who = await this.#admit(request);
    if (!who) return refused();
    const join = this.#join(who, this.joins.get(who.id));
    this.joins.set(who.id, join);
    try { return await join; }
    catch (error) {
      // The caller never gets its end of this connection, so its player leaves at once.
      const p = this.players.get(who.id);
      if (p?.fixtureSerial === who.fixtureSerial) this.evict(p, "expired");
      throw error;
    } finally { if (this.joins.get(who.id) === join) this.joins.delete(who.id); }
  }

  async #admit(request) {
    if (request.method !== "GET" || request.url !== CROWD_ORIGIN + "/fixture" ||
        request.headers.get("Upgrade")?.toLowerCase() !== "websocket" || request.headers.has("Origin"))
      return null;
    const h = request.headers;
    if (!["x-machine", "x-slot", "x-serial"].every(key => /^\d{1,15}$/.test(h.get(key)))) return null;
    const proof = await this.#redeem({ run: h.get("x-run"), machine: Number(h.get("x-machine")),
      serial: Number(h.get("x-serial")), items: [{ slot: Number(h.get("x-slot")), ticket: h.get("x-ticket") }] });
    if (!proof) return null;
    const { slot, fixture, display } = proof.items[0], id = idOf(slot);
    const headers = new Headers();
    if (this.socketHome) {
      if (Number(h.get("x-player-home")) !== this.home || !h.get("x-player-home-key")) return null;
      headers.set("x-player-home", String(this.home));
      headers.set("x-player-home-key", h.get("x-player-home-key"));
    }
    const who = { id, login: fixture, display, contributor: false, fixtureUntil: proof.until, fixtureSerial: proof.serial };
    return !this.socketHome || await this.socketHome.verify(who, headers) ? who : null;
  }

  async #join(who, prior) {
    if (prior) try { await prior; } catch { /* the next upgrade can still proceed */ }
    if (this.players.get(who.id)?.fixtureSerial >= who.fixtureSerial || this.fenced ||
        Date.now() >= who.fixtureUntil) return refused();
    const result = await super.acceptPlayer(new Request(CROWD_ORIGIN + "/room"), who);
    this.expireFixtures();
    return result;
  }

  // A new proof extends an existing connection without resetting token buckets.
  async renew(batch, measure = false) {
    this.#inbound.renew++;
    if (batch?.delivery === undefined) return this.#extend(batch, measure);
    if (this.fenced || this.overLimit || batch.run !== this.run || !Number.isSafeInteger(batch.before) ||
        !Number.isSafeInteger(batch.serial) || !Array.isArray(batch.items) || !batch.items.length ||
        batch.items.length > MAX_PLAYERS || !batch.items.every(i => Number.isInteger(i?.slot) &&
          typeof i.ticket === "string" && i.ticket.length === 43)) return false;
    const actor = this.players.get(idOf(batch.items[0].slot));
    if (!actor) return false;
    const digest = await sha256Hex(JSON.stringify([measure, batch]));
    const prior = this.#renewals.get(actor), now = Date.now();
    if (now >= batch.before || !this.liveFixture(actor, now) || actor.held) return false;
    let pending;
    if (prior?.serial === batch.serial) {
      if (prior.digest !== digest) return false;
      pending = prior.pending;
    } else {
      if (actor.fixtureSerial >= batch.serial || prior?.serial > batch.serial ||
          !batch.items.every(i => this.players.get(idOf(i.slot))?.fixtureUntil >= batch.before)) return false;
      // Only this Room can read back its own redemption. Neither a join
      // nor a second room can turn an already burned ticket into a login.
      pending = this.#extend({ ...batch, delivery: crypto.randomUUID() }, measure, true);
      this.#renewals.set(actor, { serial: batch.serial, digest, pending });
    }
    const result = await pending, at = Date.now();
    if (!result || this.overLimit || this.fenced || at >= batch.before || !batch.items.every(i => {
      const p = this.players.get(idOf(i.slot));
      return p && !p.held && this.liveFixture(p, at) && p.fixtureSerial === batch.serial;
    })) return false;
    return result;
  }

  async #extend(batch, measure, keyed = false) {
    const start = measure && Date.now();
    if (measure && !this.#confirming) {
      this.#confirming = start;
      const confirmed = () => {
        this.#confirm = Math.max(this.#confirm, Date.now() - start);
        this.#confirming = 0;
      };
      this.ctx.storage.sync().then(confirmed, confirmed);
    }
    let redeemCopies = 0;
    const proof = await this.#redeem(batch, keyed ? () => { redeemCopies++; } : null);
    if (!proof) return false;
    const players = proof.items.map(item => this.players.get(idOf(item.slot))), now = Date.now();
    if (!players.every(p => p && !p.held && this.liveFixture(p, now) && p.fixtureSerial < proof.serial)) return false;
    for (const p of players) {
      p.fixtureSerial = proof.serial;
      p.fixtureUntil = proof.until;
      p.ws.serializeAttachment(this.attachment(p));
    }
    const saved = measure && Date.now();
    await this.scheduleAlarm();
    const done = Date.now();
    if (this.fenced || done >= proof.until) return false;
    const result = measure ? { ok: true, redeemMs: now - start, saveMs: saved - now, alarmMs: done - saved,
      entered: start, left: done, since: this.#since, alarms: this.#alarms,
      confirm: this.#confirm, confirming: this.#confirming && done - this.#confirming } : { ok: true };
    if (keyed) result.redeemCopies = redeemCopies;
    return keyed || measure ? result : true;
  }

  async stopFixtures(run) {
    if (run !== this.run) return null;
    this.fenced = true;
    await this.ctx.storage.put(closed, true);
    this.expireFixtures();
    return this.fixtureCounts(run);
  }

  // Count arrivals before dispatch, including ignored hints and stale frames.
  // Like motion stats these reset on a cold start, which invalidates a hold.
  // Include routine inspections and renewals in the comparison with the
  // provider's total. The binding counts remote duels at its own entry.
  #inbound = { fixtureView: 0, renew: 0, outsideEvents: 0,
    hubFrame: 0, hubProp: 0, reportIslandCpu: 0, inspectWatch: 0 };
  outsideEvents(events) {
    this.#inbound.outsideEvents++;
    return this.socketHome ? super.outsideEvents(events) : 0;
  }
  duelPose(id, actor, generation) {
    return this.socketHome ? super.duelPose(id, actor, generation) : null;
  }
  duelDelivery(target, actor, revision, frames) {
    if (this.socketHome) return super.duelDelivery(target, actor, revision, frames);
  }
  hubFrame(frame) {
    this.#inbound.hubFrame++;
    return this.socketHome ? super.hubFrame(frame) : false;
  }
  hubProp(input) {
    this.#inbound.hubProp++;
    return this.socketHome ? super.hubProp(input) : false;
  }
  reportIslandCpu(reading) {
    this.#inbound.reportIslandCpu++;
    return this.socketHome ? super.reportIslandCpu(reading) : false;
  }
  inspectWatch(until) {
    this.#inbound.inspectWatch++;
    return super.inspectWatch(until);
  }

  #motionReady = 0;
  #propsFrame = 0;
  motionReady(epoch) {
    this.#motionReady++;
    if (this.socketHome) return super.motionReady(epoch);
  }
  propsFrame(token, seq, data) {
    this.#propsFrame++;
    return this.socketHome ? super.propsFrame(token, seq, data) : false;
  }

  // Private point-in-time view for a trusted operator. Synthetic ordinals
  // only, never a public identity or a position history. Read on demand.
  fixtureView(run) {
    this.#inbound.fixtureView++;
    if (run !== this.run || this.fenced) return null;
    if (this.#settling) return this.#afterTransition(run);
    return this.#snapshot(run, 0);
  }

  // The zone changes synchronously, the same change's movement admission or release does not.
  // Take one snapshot after that work within the original inspection deadline. Never re-read a
  // failed sample or initiate a pass. The snapshot still includes all failures and missing owners.
  // Wait for that one pass, never for passes to stop: Room snapshots keep them chained for as long as
  // players move. A crossing made during the wait has a later pass, and the snapshot follows it there.
  async #afterTransition(run) {
    const start = Date.now();
    while (this.#settling) await this.#settling;
    return this.#snapshot(run, Date.now() - start);
  }

  #snapshot(run, transitionMs) {
    if (this.fenced) return null;
    const at = Date.now(), rows = [];
    for (const p of this.players.values()) {
      if (!this.liveFixture(p, at)) continue;
      rows.push({ slot: slotOf(p.id), movementOwner: this.motion?.assignment(p)?.owner ?? null, x: p.x, z: p.z, held: !!p.held, crossing: !!p.blendTo,
        outside: p.zone === "outside", lab: p.zone === "lab", visits: p.visits || 0, body: !!p.body, poses: p.poseSeq || 0 });
    }
    return { run, at, owner: this.home, partitioned: !!this.motion, inspected: !!this.env.CROWD_INSPECTOR,
      transitionMs, inbound: { ...this.#inbound },
      callbacks: { motionReady: this.#motionReady, propsFrame: this.#propsFrame },
      motion: this.motion?.stats() ?? null, exhausted: this.motionLimit?.(),
      rejections: this.motionRejections?.(), movement: this.movementDiagnostics?.(), used: this.motionUsed?.(), rows };
  }

  fixtureCounts(run) {
    if (run !== this.run) return null;
    return { run, fenced: this.fenced, players: this.players.size, sockets: this.ctx.getWebSockets().length };
  }
}
