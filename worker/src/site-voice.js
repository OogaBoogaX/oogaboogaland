// Private Room-to-Room microphone resolution. The roster never sees media references. Public
// outside listeners share an acoustic space. Other eligible pairs require the island's mutual link.
import { inVoice, voiceLinked } from "./protocol.js";
import { accountRoom, splitIsland } from "./socket-home.js";
import { STUDIO_ZONE, studioCanSpeak, studioHostAllowed } from "./studio-policy.js";

const publicPlayer = p => p && !p.held && !p.travel && !p.suite && !p.suiteEntry && !p.roomLock;
const outside = p => p.zone === "outside" && !!p.body && !p.blendTo && !p.voice.passive;
// A paused account's links carry nothing either way (bedroom-privacy.js). Sound outside stays public.
const hears = (p, q, links) => !p.call && (outside(p) && q.outside ||
  !p.linksPaused && !q.paused && voiceLinked(links, p.id, q.id));
const bounded = async call => {
  let timer;
  try {
    const reply = Promise.resolve(call).then(value => {
      value?.[Symbol.dispose]?.();
      return value;
    });
    return await Promise.race([reply, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Voice grant unavailable")), 2000);
    })]);
  } finally { clearTimeout(timer); }
};

export function siteVoice(room) {
  const name = room.ctx.id.name;
  const remote = key => room.env.ROOM.getByName(key);
  const island = () => name === "island" ? room : remote("island");
  const routes = () => room.roster.voices();
  const seated = p => !room.socketHome || p.seat?.until > Date.now() && p.seat.source === name;
  const local = p => publicPlayer(p) && seated(p) && routes().get(p.id)?.source === name;
  const sourceGen = p => {
    if (!p.voice.pub || !p.voice.track || p.call) return 0;
    if (p.zone === STUDIO_ZONE && (!studioCanSpeak(room.studio, p) ||
        !studioHostAllowed(room.env, room.studio.hostId))) return 0;
    return p.voice.gen;
  };
  let timer, refreshing, ready = name === "island";
  const subscriptions = new WeakMap();

  // Admission precedes welcome, which normally requests the first roster.
  // A carried link needs both the listener's new route and this Room's link
  // snapshot before its first voice plan. Share the normal batched refresh.
  const arrivals = new Map();
  function prepareTransfer(p) {
    if (ready && local(p)) return true;
    if (arrivals.has(p) || arrivals.size >= room.capacity) return false;
    return new Promise(resolve => {
      const timer = setTimeout(() => finish(false), 1200);
      function finish(ok) {
        clearTimeout(timer);
        arrivals.delete(p);
        resolve(ok);
      }
      arrivals.set(p, finish);
      room.roster.changed();
    });
  }
  function admitTransfers() {
    for (const [p, finish] of arrivals) if (local(p)) finish(true);
  }

  // MID -> account alone cannot distinguish two consecutive publications from
  // that account. Keep only the current allocations' owner and generation in RAM.
  function allocated(p, kept, remote) {
    const saved = subscriptions.get(p) || new Map();
    for (const mid of saved.keys()) if (!Object.hasOwn(p.voice.mids, mid)) saved.delete(mid);
    for (const track of kept) {
      if (track.errorCode || typeof track.mid !== "string") continue;
      const row = remote?.get(track.id);
      if (row) saved.set(track.mid, { id: track.id, gen: row.gen, source: routes().get(track.id)?.source });
      else saved.delete(track.mid);
    }
    subscriptions.set(p, saved);
  }

  function retireReplaced(p) {
    const saved = subscriptions.get(p), v = p.voice, closed = [];
    for (const [mid, id] of Object.entries(v.mids || {})) {
      const row = saved?.get(mid), route = routes().get(id);
      if (!row && !room.voiceSource(id)?.remote) continue;
      if (row && row.id === id && row.gen === route?.gen && row.source === route.source &&
          room.voiceSource(id)?.remote) continue;
      // A cold Room no longer has the proof. Rebuild the subscription through
      // normal authorization even if the account appears unchanged to the page.
      saved?.delete(mid);
      closed.push(mid);
      delete v.mids[mid];
      const counts = v.reopened ||= {};
      counts[id] = (counts[id] || 0) + 1;
    }
    if (!closed.length) return;
    p.sent = null;
    room.receiverChanged?.(p);
    room.saveAttachment(p);
    room.background(room.queueClose(v.sub, closed));
  }

  // Lost revocation notifications must not leave an established remote subscription open.
  // Recheck only Rooms with outstanding subscriptions. Sender validation includes generation.
  function arm() {
    if (timer || !room.players.size || !routes().size) return;
    timer = setTimeout(() => {
      timer = null;
      room.background(verifyOpen());
    }, 5000);
  }
  async function verifyOpen() {
    // At most one liveness request per source Room, shared by all local listeners.
    const groups = new Map(), live = new Map();
    for (const p of room.players.values()) {
      for (const id of Object.values(p.voice.mids || {})) {
        const route = routes().get(id);
        if (!route?.gen || route.source === name || room.players.has(id)) continue;
        if (!groups.has(route.source)) groups.set(route.source, new Set());
        groups.get(route.source).add(id);
      }
    }
    if (!groups.size) return;
    const jobs = [...groups].map(async ([source, ids]) => {
      const versions = await bounded(remote(source).siteVersions());
      for (const row of versions) if (ids.has(row.id)) live.set(row.id, row);
    });
    await Promise.allSettled([...jobs, refresh(true)]);
    let changed = false;
    for (const p of room.players.values()) {
      const v = p.voice, closed = [];
      for (const [mid, id] of Object.entries(v.mids || {})) {
        const route = routes().get(id), verified = live.get(id);
        if (!groups.get(route?.source)?.has(id) || room.players.has(id)) continue;
        if (verified && route.gen === verified.gen && hears(p, verified, ready ? room.links : null)) continue;
        closed.push(mid);
        const counts = v.reopened ||= {};
        counts[id] = (counts[id] || 0) + 1;
        delete v.mids[mid];
      }
      if (!closed.length) continue;
      changed = true;
      p.sent = null;
      room.receiverChanged?.(p);
      room.saveAttachment(p);
      room.background(room.queueClose(v.sub, closed));
    }
    if (changed) room.updateVoice();
    arm();
  }

  function summary(p) {
    if (!publicPlayer(p) || !seated(p)) return null;
    return { audio: 1 | (inVoice(p) ? 2 : 0) | (p.muted ? 4 : 0) | (p.call ? 8 : 0),
      listener: !!p.voice.sub && !p.call, gen: sourceGen(p), outside: !p.call && outside(p), paused: !!p.linksPaused };
  }
  function observe(p) {
    const v = summary(p);
    const tag = v && [v.audio, v.listener, v.gen, v.outside, v.paused].join("/");
    if (tag !== p.siteVoiceTag) { p.siteVoiceTag = tag; room.roster.changed(); }
  }
  // Indoor listeners can hear remote accounts only by mutual link. Never
  // walk the complete site roster for every attendee of a packed venue.
  function candidates(p) {
    return outside(p) ? routes().keys() : ready && room.links.get(p.id);
  }
  function plan(desired, listener, requested) {
    const sources = routes();
    for (const p of listener ? [listener] : room.players.values()) {
      if (!p.voice.sub || !local(p)) continue;
      const ids = requested || candidates(p);
      if (!ids) continue;
      const peers = desired.get(p.id), seen = new Set(peers);
      for (const id of ids) {
        const q = sources.get(id);
        if (!q?.gen || q.source === name || room.players.has(id) || seen.has(id)) continue;
        if (hears(p, q, ready ? room.links : null)) peers.push(q.id);
      }
      if (peers.length !== seen.size) peers.sort((a, b) => a - b);
    }
    return desired;
  }
  function listeners(p) {
    if (!local(p)) return 0;
    let count = 0;
    const ids = candidates(p);
    if (ids) for (const id of ids) {
      const q = routes().get(id);
      if (q?.listener && q.source !== name && hears(p, q, ready ? room.links : null)) count++;
    }
    return count;
  }

  // Every receiving Room resolves its own requests, grouped by publishing Room. Only the
  // provider's publication session and track are returned, never its receive session.
  async function resolve(p, ids) {
    const results = new Map(), groups = new Map();
    if (!local(p) || !p.voice.sub) return results;
    const receiver = routes().get(p.id);
    for (const id of ids) {
      const route = routes().get(id);
      if (!route?.gen || route.source === name || room.players.has(id) || !hears(p, route, ready ? room.links : null)) continue;
      if (!groups.has(route.source)) groups.set(route.source, []);
      groups.get(route.source).push({ id, gen: route.gen });
    }
    await Promise.allSettled([...groups].map(async ([source, list]) => {
      const rows = await bounded(remote(source).sitePublications(p.id, name, list));
      if (room.players.get(p.id) !== p || routes().get(p.id) !== receiver || !local(p) || !p.voice.sub) return;
      for (const row of rows) {
        const route = routes().get(row.id);
        if (ids.has(row.id) && route?.source === source && route.gen === row.gen &&
            hears(p, route, ready ? room.links : null)) results.set(row.id, row);
      }
    }));
    if (results.size) arm();
    return results;
  }

  async function publications(listener, owner, requests) {
    const receiver = routes().get(listener);
    if (!receiver?.listener || receiver.source !== owner || owner === name ||
        !Array.isArray(requests) || !requests.length || requests.length > 64) return [];
    const linked = requests.filter(q => !receiver.outside || !routes().get(q.id)?.outside);
    const confirmed = linked.length ? await bounded(island().linkViewOf(listener)) : null;
    if (receiver !== routes().get(listener)) return [];
    const result = [];
    for (const q of requests) {
      const p = room.players.get(q.id);
      if (!local(p) || !q.gen || sourceGen(p) !== q.gen ||
          !(receiver.outside && outside(p) || !p.linksPaused && !receiver.paused && confirmed?.linked.includes(q.id))) continue;
      const row = { id: q.id, gen: q.gen, session: p.voice.pub, track: p.voice.track };
      if (room.env.VOICE_VERIFY_ROOM === "1" && receiver.outside && outside(p)) {
        const lease = p.roomVoice;
        if (!lease || lease.version !== q.gen || lease.expiresAt <= Date.now()) continue;
        row.proof = { key: lease.key, epoch: lease.epoch, version: lease.version, expiresAt: lease.expiresAt };
      }
      result.push(row);
    }
    return result;
  }

  function versions() {
    const rows = [];
    for (const p of room.players.values()) if (local(p) && sourceGen(p)) {
      rows.push({ id: p.id, gen: sourceGen(p), outside: outside(p), paused: !!p.linksPaused });
    }
    return rows;
  }

  let known, read = 0;
  async function refresh(poll = false) {
    if (name === "island" || !room.players.size) return;
    const seq = ++read;
    try {
      const version = await bounded(island().linkRevision());
      if (seq !== read || poll && ready && known === version) return;
      // A Commons read shares linkRead. It can supersede the snapshot without
      // notifying the players. Retry once before treating the read as lost.
      for (let attempt = 0; ; attempt++) {
        const pending = room.refreshLinks(), revision = room.linkRead;
        await bounded(pending);
        if (seq !== read) return;
        if (revision === room.linkRead) break;
        if (attempt) throw new Error("Link refresh superseded");
      }
      known = version;
      const first = !ready;
      ready = true;
      if (first) room.enforceStudio();
      admitTransfers();
    } catch {
      if (seq !== read) return;
      room.linkRead++;
      ready = false;
      room.links.clear();
      room.enforceStudio();
      return false;
    }
  }
  function invalidate() {
    if (room.env.ROSTER) {
      room.background(bounded(room.env.ROSTER.getByName("site").invalidateVoice()).catch(() => {}));
      return;
    }
    const peers = new Set();
    for (const route of routes().values()) if (route.source !== name) peers.add(route.source);
    for (const key of peers) room.background(bounded(remote(key).siteLinkRefresh()).catch(() => {}));
  }
  function changed() {
    for (const p of room.players.values()) if (p.voice.sub) retireReplaced(p);
    room.enforceStudio();
    arm();
    if (ready) admitTransfers();
    if (!ready && !refreshing && room.players.size) {
      refreshing = refresh().finally(() => { refreshing = null; });
      room.background(refreshing);
    }
  }
  // A returning player's roster can be empty or still name the previous Room.
  // Resolve a withdrawal privately, even when neither player is receiving audio.
  async function withdraw(id) {
    const target = await accountRoom(room.env, id, true);
    if (!target) return invalidate();
    if (target !== name && target !== "island") {
      try { if (await bounded(remote(target).siteLinkRefresh()) === false) invalidate(); }
      catch { invalidate(); }
    }
  }
  async function link(p, msg) {
    if (!seated(p) || !room.linkToken(p)) return;
    const peers = new Set(room.players.keys());
    if (local(p)) for (const id of routes().keys()) peers.add(id);
    const reply = await bounded(island().applyLink(p.id, msg, [...peers]));
    if (reply?.all === "unlinked") invalidate();
    else if (msg.t === "link" && !msg.on && splitIsland(room.env)) {
      if (reply) room.background(withdraw(msg.to));
    } else {
      const names = new Set();
      for (const r of routes().values()) if (r.source !== name && r.source !== "island" &&
          (msg.t === "link-all" || r.id === msg.to)) names.add(r.source);
      for (const key of names) room.background(bounded(remote(key).siteLinkRefresh()).catch(() => {}));
    }
    await refresh();
    if (reply && room.players.get(p.id) === p) room.sendLinks(p, reply.refused, reply.all, reply.n);
  }
  return { summary, observe, plan, listeners, resolve, publications, versions, changed, refresh, link, invalidate, allocated, prepareTransfer };
}
