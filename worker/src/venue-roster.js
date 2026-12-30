// Enlarged staging venues publish one roster per audience per turn of the
// batching timer. Nothing private is serialized before checking the current
// suite generation. The personal welcome and reliable game events stay separate.
import { zoneOf } from "./poker-suites.js";
import { BLEND, sightOf } from "./protocol.js";

const group = p => p.suite ? p.suite.index + "/" + p.suite.generation : "";
const lookScope = p => group(p) + ":" + (BLEND.sameFrame(p.zone, "arcade.hall") ? "arcade.hall" : sightOf(p.zone));
const identity = p => [p.id, p.login, p.display && p.display !== p.login ? p.display : "", zoneOf(p)];
function visible(room, p, stale) {
  const row = identity(p);
  const v = room.view(p);
  // Most arrivals have no body, voice or status. Omit default fields and
  // use the existing client defaults when they are absent.
  const extra = {};
  for (const k of ["g", "gx", "j", "pet", "w", "sg", "v", "va", "r", "voice", "muted", "hand",
    "handTone", "handEmoji", "ko", "call", "blendTo", "blendK"]) if (v[k]) extra[k] = v[k];
  if (v.f !== undefined) extra.f = v.f;
  if (v.r === 0) extra.r = 0;
  if (v.d !== undefined) extra.d = v.d;
  if (v.hp !== 100) extra.hp = v.hp;
  const details = Object.keys(extra).length;
  if (v.body || details) {
    row.push(v.body, stale ? null : v.x, stale ? null : v.y, stale ? null : v.z, stale ? null : v.yaw);
    if (details) row.push(extra);
  }
  return row;
}

export function venueRoster(room, bodyName, defer = setTimeout, cancel = clearTimeout) {
  const fresh = new WeakSet(), pending = new Set(), drivers = new Map(), handles = new WeakMap();
  const crossed = new WeakMap();
  let timer = null, rebuild = false;
  let equipment = null;
  function index(p, remove = false) {
    const was = handles.get(p);
    if (was) {
      const set = drivers.get(was);
      set.delete(p);
      if (!set.size) drivers.delete(was);
      handles.delete(p);
    }
    if (!remove && p.body) {
      const key = bodyName(p.body).toLowerCase();
      if (!drivers.has(key)) drivers.set(key, new Set());
      drivers.get(key).add(p);
      handles.set(p, key);
    }
  }
  function mark(id) {
    if (!rebuild) {
      pending.add(id);
      if (pending.size > 2 * room.capacity) { rebuild = true; pending.clear(); }
    }
    if (timer === null) timer = defer(flush, 80);
  }
  function flush() {
    if (timer === null) return;
    cancel(timer);
    timer = null;
    const packets = new Map(), rows = new Map(), gone = [], looks = new Map();
    if (equipment) for (const p of room.players.values()) {
      if (!p.equipment || !p.equipmentReady) continue;
      const key = lookScope(p);
      if (!looks.has(key)) looks.set(key, []);
      looks.get(key).push(equipment(p));
    }
    for (const id of pending) if (!room.players.has(id)) gone.push(id);
    for (const p of room.players.values()) {
      if (p.held) continue;
      const full = fresh.has(p.ws) || rebuild;
      fresh.delete(p.ws);
      const audience = group(p), key = (full ? "full:" : "delta:") + audience;
      let data = packets.get(key);
      if (!data && (full || pending.size)) {
        const players = [];
        for (const id of full ? room.players.keys() : pending) {
          const q = room.players.get(id);
          if (!q) continue;
          let row = rows.get(id);
          if (!row) {
            row = { audience: group(q), public: identity(q), visible: visible(room, q, crossed.get(q) === (q.poseSeq || 0)) };
            rows.set(id, row);
          }
          players.push(row.audience === audience ? row.visible : row.public);
        }
        data = JSON.stringify({ t: "venue-roster", full, players, gone: full ? [] : gone });
        packets.set(key, data);
      }
      // A broken stream cannot safely consume later deltas. Resume gets a new full frame.
      let ok = !data || room.send(p.ws, data);
      if (ok && equipment) {
        const scope = lookScope(p);
        let saved = looks.get(scope);
        if (typeof saved !== "string") {
          saved = JSON.stringify({ t: "equipment", kind: "snapshot", venue: true, rows: saved || [] });
          looks.set(scope, saved);
        }
        ok = room.send(p.ws, saved);
      }
      if (!ok) {
        try { p.ws.close(1011, "roster"); } catch { /* already closing */ }
      }
    }
    pending.clear();
    rebuild = false;
    equipment = null;
  }
  return {
    index, flush,
    awaiting: p => crossed.get(p) === (p.poseSeq || 0),
    looks(row) {
      equipment = row;
      if (timer === null) timer = defer(flush, 80);
    },
    owners: handle => drivers.get(handle) || [],
    welcome(p) { fresh.add(p.ws); mark(p.id); },
    body(p) { index(p); mark(p.id); },
    zone(p, sameFrame) {
      if (!sameFrame) crossed.set(p, p.poseSeq || 0);
      mark(p.id);
    },
    leave(p) { index(p, true); mark(p.id); }
  };
}
