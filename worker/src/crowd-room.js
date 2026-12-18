// A private namespace for the isolated campaign only. Never exported from either
// island Worker. The controller proves each slot once per lease serial. No public
// sign-in, player database, user-selected identity, SFU or production Room binding.
import { Room } from "./room.js";
import { MAX_PLAYERS, parseClientMessage } from "./protocol.js";
import { CROWD_ORIGIN } from "./crowd-fixtures.js";

const allowed = new Set(["ENVIRONMENT", "SITE_ORIGIN", "CROWD_ROOM_MODE", "CROWD_CONTROLLER"]);
const refused = () => new Response(null, { status: 404 });
const idOf = slot => 2 ** 40 + slot;
const slotOf = n => n - 2 ** 40;
const closed = "fixtures-closed";
const workload = new Set(["body", "pose", "zone", "react"]);

export class CrowdRoom extends Room {
  static initialCast(ctx) {
    const first = (Number(ctx.id.name.split(":")[2]) - 1) * MAX_PLAYERS;
    return Array.from({ length: MAX_PLAYERS }, (_, i) => ({ handle: "fixture-" + (first + i + 1) }));
  }

  constructor(ctx, env) {
    const name = /^fixtures:([0-9a-f]{32}):([1-9]|[12]\d|3[0-2])$/.exec(ctx.id.name);
    if (!name || env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
        env.CROWD_ROOM_MODE !== "isolated" || typeof env.CROWD_CONTROLLER?.getByName !== "function" ||
        !Object.keys(env).every(k => allowed.has(k))) throw new Error("Isolated campaign required");
    super(ctx, env);
    this.run = name[1];
    this.first = (Number(name[2]) - 1) * MAX_PLAYERS;
    this.fenced = true;
    ctx.blockConcurrencyWhile(async () => {
      this.fenced = !!await ctx.storage.get(closed);
      this.expireFixtures();
      await this.scheduleAlarm();
    });
  }

  attachment(p) {
    return { ...super.attachment(p), fixtureUntil: p.fixtureUntil, fixtureSerial: p.fixtureSerial };
  }

  liveFixture(p, at) {
    const slot = slotOf(p.id);
    return !this.fenced && slot >= this.first && slot < this.first + MAX_PLAYERS &&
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
    this.expireFixtures();
    await super.alarm();
  }

  webSocketMessage(ws, data) {
    const p = this.byWs(ws);
    if (!p) return;
    if (!this.liveFixture(p, Date.now())) return this.evict(p, "expired");
    if (typeof data !== "string" || data.length > 16384 || !workload.has(parseClientMessage(data)?.t))
      return this.evict(p, "fixture protocol");
    return super.webSocketMessage(ws, data);
  }

  // The caller holds only an opaque ticket. A forged home must not burn it.
  async #redeem(batch) {
    if (this.fenced || batch?.run !== this.run || !Array.isArray(batch.items) ||
        !batch.items.length || batch.items.length > MAX_PLAYERS ||
        !batch.items.every(i => Number.isInteger(i?.slot) && i.slot >= this.first && i.slot < this.first + MAX_PLAYERS))
      return null;
    const proof = await this.env.CROWD_CONTROLLER.getByName("campaign").redeemFixtures(batch);
    if (!proof || this.fenced || proof.until <= Date.now()) return null;
    return proof;
  }

  // Bound only to a trusted generator. Never forward the incoming request to Room.
  fetch(request) {
    return this.ctx.blockConcurrencyWhile(() => this.#join(request));
  }

  async #join(request) {
    if (request.method !== "GET" || request.url !== CROWD_ORIGIN + "/fixture" ||
        request.headers.get("Upgrade")?.toLowerCase() !== "websocket" || request.headers.has("Origin"))
      return refused();
    const h = request.headers;
    if (!["x-machine", "x-slot", "x-serial"].every(key => /^\d{1,15}$/.test(h.get(key)))) return refused();
    const proof = await this.#redeem({ run: h.get("x-run"), machine: Number(h.get("x-machine")),
      serial: Number(h.get("x-serial")), items: [{ slot: Number(h.get("x-slot")), ticket: h.get("x-ticket") }] });
    if (!proof) return refused();
    const { slot, fixture, display } = proof.items[0], id = idOf(slot);
    if (this.players.get(id)?.fixtureSerial >= proof.serial) return refused();
    const result = await super.acceptPlayer(new Request(CROWD_ORIGIN + "/room"), {
      id, login: fixture, display, contributor: false, fixtureUntil: proof.until, fixtureSerial: proof.serial
    });
    this.expireFixtures();
    return result;
  }

  // A new proof extends an existing connection without resetting token buckets.
  async renew(batch) {
    const proof = await this.#redeem(batch);
    if (!proof) return false;
    const players = proof.items.map(item => this.players.get(idOf(item.slot))), now = Date.now();
    if (!players.every(p => p && !p.held && this.liveFixture(p, now) && p.fixtureSerial < proof.serial)) return false;
    for (const p of players) {
      p.fixtureSerial = proof.serial;
      p.fixtureUntil = proof.until;
      p.ws.serializeAttachment(this.attachment(p));
    }
    await this.scheduleAlarm();
    return !this.fenced && Date.now() < proof.until;
  }

  async stopFixtures(run) {
    if (run !== this.run) return null;
    this.fenced = true;
    await this.ctx.storage.put(closed, true);
    this.expireFixtures();
    return this.fixtureCounts(run);
  }

  // Private point-in-time view for a trusted operator. Synthetic ordinals
  // only, never a public identity or a position history. Read on demand.
  fixtureView(run) {
    if (run !== this.run || this.fenced) return null;
    const at = Date.now(), rows = [];
    for (const p of this.players.values()) {
      if (!this.liveFixture(p, at)) continue;
      rows.push({ slot: slotOf(p.id), x: p.x, z: p.z, held: !!p.held, crossing: !!p.blendTo,
        outside: p.zone === "outside", body: !!p.body, poses: p.poseSeq || 0 });
    }
    return { run, at, owner: this.first / MAX_PLAYERS + 1, rows };
  }

  fixtureCounts(run) {
    if (run !== this.run) return null;
    return { run, fenced: this.fenced, players: this.players.size, sockets: this.ctx.getWebSockets().length };
  }
}
