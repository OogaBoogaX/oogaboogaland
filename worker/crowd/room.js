// Private partitioned binding only. Expose a finite RPC surface so every
// entry can be counted without also counting local calls inside the Room.
// The same context owns the sockets, alarm and storage. No extra RPC hop.
import { DurableObject } from "cloudflare:workers";
import { CrowdRoom as Fixture } from "../src/crowd-room.js";
export { default, CrowdInspector } from "../src/crowd-room.js";

export class CrowdRoom extends DurableObject {
  #room;
  #events = { rpc: 0, propsUpdate: 0, fixtureCounts: 0, stopFixtures: 0,
    fetch: 0, alarm: 0, messages: 0, closes: 0, errors: 0 };

  constructor(ctx, env) {
    super(ctx, env);
    this.#room = new Fixture(ctx, env);
  }

  fetch(request) { this.#events.fetch++; return this.#room.fetch(request); }
  alarm() { this.#events.alarm++; return this.#room.alarm(); }
  webSocketMessage(ws, data) { this.#events.messages++; return this.#room.webSocketMessage(ws, data); }
  webSocketClose(ws, code, reason, clean) {
    this.#events.closes++;
    return this.#room.webSocketClose(ws, code, reason, clean);
  }
  webSocketError(ws, error) { this.#events.errors++; return this.#room.webSocketError(ws, error); }

  // The fixture reports the nine method counters and two callbacks. Count
  // the remaining three RPCs here, and compare their sum to the entry count.
  fixtureView(run) {
    this.#events.rpc++;
    const view = this.#room.fixtureView(run);
    if (view) Object.assign(view.inbound, this.#events);
    return view;
  }
  fixtureCounts(run) {
    this.#events.rpc++;
    this.#events.fixtureCounts++;
    return this.#room.fixtureCounts(run);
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
  duelPose(id, actor, generation) { this.#events.rpc++; return this.#room.duelPose(id, actor, generation); }
  duelDelivery(target, actor, revision, frames) {
    this.#events.rpc++;
    return this.#room.duelDelivery(target, actor, revision, frames);
  }
  hubFrame(frame) { this.#events.rpc++; return this.#room.hubFrame(frame); }
  hubProp(input) { this.#events.rpc++; return this.#room.hubProp(input); }
  reportIslandCpu(reading) { this.#events.rpc++; return this.#room.reportIslandCpu(reading); }
  inspectWatch(until) { this.#events.rpc++; return this.#room.inspectWatch(until); }
  motionReady(epoch) { this.#events.rpc++; return this.#room.motionReady(epoch); }
  propsFrame(token, seq, data) { this.#events.rpc++; return this.#room.propsFrame(token, seq, data); }
}
