// Private partitioned binding only. Expose a finite RPC surface so every
// entry can be counted without also counting local calls inside the Room.
// The same context owns the sockets, alarm and storage. No extra RPC hop.
import { DurableObject } from "cloudflare:workers";
import { CrowdRoom as Fixture } from "../src/crowd-room.js";
export { default, CrowdInspector } from "../src/crowd-room.js";

export class CrowdRoom extends DurableObject {
  #room;
  // Same-home duels call the fixture directly. Count only the two duel
  // methods that enter through this binding, including rejected requests.
  #events = { rpc: 0, duelPose: 0, duelDelivery: 0, propsUpdate: 0, fixtureCounts: 0, stopFixtures: 0,
    fetch: 0, alarm: 0, messages: 0, closes: 0, errors: 0 };
  // Kept since the object started, so a read that arrives late still finds them. confirm is the longest
  // wait for storage.sync(): the writes then outstanding, the output gate that holds this object's replies
  // and calls behind them, and the alarm those writes set. gap is the longest pause between two socket
  // messages. Slow counts the ones that reached a second. Last and At are the size and the end of the
  // latest of those. confirmPending is how long the sample in flight has waited when the gauges are read.
  #gauges = { since: Date.now(), confirm: 0, confirmSlow: 0, confirmLast: 0, confirmAt: 0, confirmPending: 0,
    gap: 0, gapSlow: 0, gapLast: 0, gapAt: 0 };
  // Alarm writes, counted where they reach storage. Earlier counts a write that moved the alarm ahead of
  // the one in place, or set one where there was none: the platform confirms that kind before this
  // object's replies and calls go on.
  #alarm = { at: Infinity, sets: 0, earlier: 0 };
  // This home's calls to the shared props room, counted where they are sent.
  #outbound = { propsReads: 0, propsSends: 0 };
  #confirming = 0;
  #sampled = 0;
  #message = 0;

  // The binding itself, except that a call to the props room is counted on its way out.
  static counted(rooms, outbound) {
    const props = stub => ({ propsUpdate(q) {
      outbound[q?.after === undefined ? "propsSends" : "propsReads"]++;
      return stub.propsUpdate(q);
    } });
    const getByName = name => name === "island-props" ? props(rooms.getByName(name)) : rooms.getByName(name);
    const bound = new Map();
    return new Proxy(rooms, { get(target, key) {
      if (key === "getByName") return getByName;
      const value = Reflect.get(target, key, target);
      if (typeof value !== "function") return value;
      if (!bound.has(key)) bound.set(key, value.bind(target));
      return bound.get(key);
    } });
  }

  constructor(ctx, env) {
    super(ctx, env);
    const storage = ctx.storage, setAlarm = storage.setAlarm.bind(storage);
    storage.setAlarm = (at, ...options) => {
      const alarm = this.#alarm;
      alarm.sets++;
      if (at < alarm.at) alarm.earlier++;
      alarm.at = at;
      return setAlarm(at, ...options);
    };
    this.#room = new Fixture(ctx, env.CROWD_ROOMS ?
      { ...env, CROWD_ROOMS: CrowdRoom.counted(env.CROWD_ROOMS, this.#outbound) } : env);
  }

  // One sample at a time, at most ten a second, taken as an event arrives. sync() writes nothing and
  // holds no input lock: it settles when the writes made before it are confirmed.
  #watch() {
    const now = Date.now();
    if (this.#confirming || now - this.#sampled < 100) return now;
    this.#confirming = this.#sampled = now;
    const done = () => {
      this.#confirming = 0;
      this.#note("confirm", Date.now() - now);
    };
    this.ctx.storage.sync().then(done, done);
    return now;
  }
  #note(key, ms) {
    const g = this.#gauges;
    if (ms > g[key]) g[key] = ms;
    if (ms < 1000) return;
    g[key + "Slow"]++;
    g[key + "Last"] = ms;
    g[key + "At"] = Date.now();
  }

  fetch(request) { this.#events.fetch++; return this.#room.fetch(request); }
  async alarm() {
    this.#watch();
    this.#events.alarm++;
    const sets = this.#alarm.sets;
    try { return await this.#room.alarm(); }
    // A run that set no alarm leaves none in place.
    finally { if (this.#alarm.sets === sets) this.#alarm.at = Infinity; }
  }
  webSocketMessage(ws, data) {
    const now = this.#watch();
    this.#events.messages++;
    if (this.#message) this.#note("gap", now - this.#message);
    this.#message = now;
    return this.#room.webSocketMessage(ws, data);
  }
  webSocketClose(ws, code, reason, clean) {
    this.#events.closes++;
    return this.#room.webSocketClose(ws, code, reason, clean);
  }
  webSocketError(ws, error) { this.#events.errors++; return this.#room.webSocketError(ws, error); }

  // The fixture reports the other seven method counters and two callbacks.
  #read(now) {
    return { gauges: { ...this.#gauges, confirmPending: this.#confirming && Math.max(0, now - this.#confirming),
      alarmSets: this.#alarm.sets, alarmEarlier: this.#alarm.earlier },
      outbound: { ...this.#outbound } };
  }
  fixtureView(run) {
    this.#watch();
    this.#events.rpc++;
    const view = this.#room.fixtureView(run);
    return view instanceof Promise ? view.then(result => this.#measured(result)) : this.#measured(view);
  }
  #measured(view) {
    if (view) Object.assign(view.inbound, this.#events);
    return view && Object.assign(view, this.#read(Date.now()));
  }
  // A fenced home has no view left. Its counts still carry the gauges, for the read after a stop.
  fixtureCounts(run) {
    const now = this.#watch();
    this.#events.rpc++;
    this.#events.fixtureCounts++;
    const counts = this.#room.fixtureCounts(run);
    return counts && Object.assign(counts, this.#read(now));
  }
  stopFixtures(run) {
    this.#events.rpc++;
    this.#events.stopFixtures++;
    return this.#room.stopFixtures(run);
  }
  propsUpdate(q) {
    this.#events.rpc++;
    this.#events.propsUpdate++;
    return this.#room.propsUpdate(q);
  }
  renew(batch) { this.#events.rpc++; return this.#room.renew(batch); }
  outsideEvents(events) { this.#events.rpc++; return this.#room.outsideEvents(events); }
  duelPose(id, actor, generation) {
    this.#events.rpc++;
    this.#events.duelPose++;
    return this.#room.duelPose(id, actor, generation);
  }
  duelDelivery(target, actor, revision, frames) {
    this.#events.rpc++;
    this.#events.duelDelivery++;
    return this.#room.duelDelivery(target, actor, revision, frames);
  }
  hubFrame(frame) { this.#events.rpc++; return this.#room.hubFrame(frame); }
  hubProp(input) { this.#events.rpc++; return this.#room.hubProp(input); }
  reportIslandCpu(reading) { this.#events.rpc++; return this.#room.reportIslandCpu(reading); }
  inspectWatch(until) { this.#events.rpc++; return this.#room.inspectWatch(until); }
  motionReady(epoch) { this.#events.rpc++; return this.#room.motionReady(epoch); }
  propsFrame(token, seq, data) { this.#events.rpc++; return this.#room.propsFrame(token, seq, data); }
}
