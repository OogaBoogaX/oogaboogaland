// A group shares one local hearing plan, never a link or a provider reference.
// Keep the ordinary planner for outdoor grants, incomplete admissions and an
// adversarial number of distinct crossing positions.
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import { audienceRoom, fromRail, overhearing, pokerSuites, tableListeners, toRail, voiceLinked, voicePeers } from "./protocol.js";
import { STUDIO_ZONE } from "./studio-policy.js";

// Every listener input consumed by voicePeers except self and mutual consent.
// A suite's admission generation is part of the key even at the same table.
const profile = p => JSON.stringify([p.zone, !!p.body, p.blendTo, p.blendK || 0, p.pokerVoice,
  p.pokerNear, p.suite?.index, p.suite?.generation, overhearing(p)]);

export function venueAudience(room) {
  if (!(room.capacity > 32) || !multiplayerRuntime(room.env) || room.copy || room.chatSources?.length) return;
  const now = Date.now(), groups = new Map(), byId = new Map(), active = [];
  let studio = 0;
  for (const p of room.players.values()) {
    const v = p.voice;
    if (!v.sub && !v.track) continue;
    if (!v.sub || v.track && !v.pub || p.held || p.travel || p.zone === "outside" || p.call ||
        p.suiteEntry || p.outdoor?.state === "open") return;
    if (room.socketHome && !(p.seat?.until > now && p.seat.source === room.ctx.id.name)) return;
    const key = profile(p);
    let group = groups.get(key);
    if (!group) {
      if (groups.size >= 64) return;
      group = { key, sample: p, n: 0, speakers: new Map(), counts: new Map(), rail: [], table: [] };
      groups.set(key, group);
    }
    if (p.zone === STUDIO_ZONE) studio++;
    group.n++;
    byId.set(p.id, group);
    active.push(p);
  }
  if (!active.length) return;
  for (const group of groups.values()) {
    // The sample is a distinct object so the common list includes every
    // eligible speaker. Each receiver excludes itself before playback.
    const p = { ...group.sample };
    for (const id of voicePeers(active, room.studio, null, p).get(p.id)) {
      const q = room.players.get(id), other = byId.get(id);
      group.speakers.set(id, q.voice.gen || 0);
      group.counts.set(other, (group.counts.get(other) || 0) + 1);
      if (fromRail(p, q)) group.rail.push(id);
      if (toRail(p, q)) group.table.push(id);
    }
    group.near = tableListeners(active, p);
  }
  const bridge = room.siteBridge();
  function extra(p) {
    const linked = [];
    if (!p.voice.sub || !room.links?.get(p.id)?.size) return linked;
    const local = byId.get(p.id).speakers;
    for (const id of room.links.get(p.id)) if (room.players.get(id)?.voice.track &&
        !local.has(id) && voiceLinked(room.audibleLinks || room.links, p.id, id)) linked.push(id);
    bridge?.plan(new Map([[p.id, linked]]), p);
    return linked;
  }
  return { groups, byId, studio, extra };
}

// Count the people hearing each speaker whose voices that speaker cannot
// hear back. This includes asymmetric floor/table permissions. Then correct
// only the edges affected by mutual consent, never the entire pair matrix.
function quietListeners(room, groups, byId) {
  const quiet = new Map();
  const add = (id, n) => quiet.set(id, (quiet.get(id) || 0) + n);
  for (const group of groups.values()) for (const id of group.speakers.keys())
    add(id, group.n - (byId.get(id).counts.get(group) || 0));
  for (const [id, group] of byId) {
    const wants = room.links?.get(id);
    if (!wants) continue;
    const speaking = room.players.get(id).voice.track;
    for (const other of wants) {
      if (!room.players.get(other)?.voice.track || !voiceLinked(room.audibleLinks || room.links, id, other)) continue;
      if (!group.speakers.has(other)) {
        if (!speaking) add(other, 1);
      } else if (speaking && !byId.get(other).speakers.has(id)) add(other, -1);
    }
  }
  return quiet;
}

// The WebSocket orders changes. A wake, failed write, replacement socket,
// session restart or transition from an ordinary list requires a fresh base.
export function sendVenueAudience(room, { groups, byId, studio, extra }) {
  const previous = room.commonVoices, bridge = room.siteBridge(), quiet = quietListeners(room, groups, byId);
  room.commonVoices = new Map();
  for (const [key, group] of groups) {
    const old = previous?.get(key), put = [], drop = [];
    for (const [id, gen] of group.speakers) if (old?.speakers.get(id) !== gen) put.push(id, gen);
    if (old) for (const id of old.speakers.keys()) if (!group.speakers.has(id)) drop.push(id);
    group.put = put;
    group.drop = drop;
    group.previous = old?.version;
    group.version = {};
    room.commonVoices.set(key, { speakers: group.speakers, version: group.version });
  }
  // Pre-encode the potentially large common part only once, then append each
  // socket's private additions and counts. The receiver excludes itself.
  const prefix = frame => JSON.stringify({ t: "voice-shared", ...frame }).slice(0, -1);
  for (const p of room.players.values()) {
    const v = p.voice;
    if (room.env.VOICE_ROOM_PILOT === "1") room.voiceMovement(p, room.motion?.assignment(p));
    bridge?.observe(p);
    if (p.awaitingWelcome) continue;
    if (!v.sub) {
      p.commonVoice = null;
      if (p.sent !== "" && room.send(p.ws, { t: "voice", peers: [], gens: [] })) p.sent = "";
      continue;
    }
    const group = byId.get(p.id), { speakers, version, put, drop } = group;
    const others = audienceRoom.ears(room, p.id) + (bridge?.listeners(p) || 0);
    let listeners;
    if (p.zone === STUDIO_ZONE) {
      listeners = studio - 1 + others;
      for (const id of room.links?.get(p.id) || []) if (byId.has(id) && room.players.get(id).zone !== STUDIO_ZONE &&
          voiceLinked(room.audibleLinks || room.links, p.id, id)) listeners++;
    }
    const ears = listeners === undefined ? (quiet.get(p.id) || 0) + others : 0;
    const more = [];
    const linked = extra(p);
    bridge?.keepPlaying(p, linked);
    for (const id of linked) {
      const gen = room.voiceSource(id)?.gen || bridge?.movingGen(id) || 0, bump = v.reopened?.[id] || 0;
      more.push([id, gen < 0 ? gen - bump : gen + bump]);
    }
    for (const key in v.reopened) {
      const id = Number(key);
      if (id !== p.id && speakers.has(id)) more.push([id, speakers.get(id) + v.reopened[id]]);
    }
    const fields = { ...(room.aquarium ? { zone: pokerSuites.zoneOf(p) } : {}),
      ...(listeners === undefined ? {} : { listeners }), ...(ears ? { ears } : {}) };
    if (group.rail.length) {
      const rail = group.rail.filter(id => !voiceLinked(room.audibleLinks || room.links, p.id, id));
      if (rail.length) fields.rail = rail;
    }
    if (group.near) fields.near = group.near;
    if (group.table.length) {
      fields.table = group.table;
      if (Array.isArray(p.pokerNear)) fields.tables = group.table.map(id => room.players.get(id).pokerVoice);
    }
    const tail = JSON.stringify({ more, ...fields });
    const prior = p.commonVoice;
    const base = group.previous && prior?.version === group.previous && prior.socket === p.ws &&
      prior.sub === v.sub && prior.delta === v.delta && p.sent === "shared";
    if (base && !put.length && !drop.length && tail === prior.tail) { prior.version = version; continue; }
    let text;
    if (!v.delta) {
      // Older clients still receive the ordinary list, with no self entry.
      const all = new Map(speakers);
      all.delete(p.id);
      for (const [id, gen] of more) all.set(id, gen);
      const peers = [...all.keys()].sort((a, b) => a - b);
      text = JSON.stringify({ t: "voice", peers, gens: peers.map(id => all.get(id)), ...fields });
    } else {
      if (!base && !group.full) {
        const rows = [];
        for (const [id, gen] of speakers) rows.push(id, gen);
        group.full = prefix({ reset: true, put: rows });
      }
      const head = base ? group.delta ||= prefix({ put, drop }) : group.full;
      text = head + "," + tail.slice(1);
    }
    if (room.send(p.ws, text)) {
      p.commonVoice = { version, socket: p.ws, sub: v.sub, delta: v.delta, tail };
      p.sent = "shared";
    }
  }
}
