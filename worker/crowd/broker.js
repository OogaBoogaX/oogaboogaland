// In the private generator coordinator only. The browser gets one endpoint
// capability, never the controller, SFU client, run fence or provider IDs.
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";
import { sessionGone } from "../src/sfu.js";
import { copyOnce } from "./copy.js";
import { BATCH } from "./matrix.js";

const id = v => typeof v === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const description = (s, type) => s?.type === type && typeof s.sdp === "string" &&
  s.sdp.length <= 131072 && s.sdp.startsWith("v=0") && s.sdp;
const same = (a, b) => ["run", "slot", "machine", "serial", "until"].every(k => a?.[k] === b[k]);

// One supervised process per run. The independently fenced provider must
// own a dedicated app, arm expiry before allocation and inventory even lost
// replies. An in-memory session count alone can never certify deletion.
export function mediaBroker({ environment, origin, run, controller, controllers = { getByName: () => controller },
  provider, players = 200, commit }) {
  if (!Number.isInteger(players) || players < 2 || players > 200 || environment !== "crowd-staging" || origin !== CROWD_ORIGIN || typeof run !== "string" ||
      !/^[a-f0-9]{32}$/.test(run) || provider?.environment !== environment || provider.run !== run ||
      !["arm", "register", "fence", "status"].every(k => typeof provider[k] === "function") ||
      !["newSession", "newTracks", "renegotiate"].every(k => typeof provider.client?.[k] === "function") ||
      typeof provider.client.release !== "function" &&
        !["getSession", "closeTracks"].every(k => typeof provider.client[k] === "function") ||
      !["claimMedia", "checkMedia"].every(k => typeof controller?.[k] === "function")) return null;
  const client = provider.client, members = new Map(), ends = new Map();
  let fenced = false, pending = 0;
  const live = m => !fenced && members.get(m.key.slot) === m && Date.now() < m.key.until;

  // Best effort on the fast path. Inventory and forced cleanup stay with
  // the independent provider, including unknown, partial and late opens.
  const queue = [];
  let sweeping = 0;
  function release(session) {
    if (!session.id || queue.length >= 1600) return;
    pending++;
    queue.push(session);
    if (sweeping < 8) void sweep();
  }
  async function sweep() {
    sweeping++;
    while (queue.length) {
      await inspect(queue.pop());
      pending--;
    }
    sweeping--;
  }
  async function inspect(session) {
    try {
      if (client.release) { await client.release(session.id); return; }
      const mids = new Set(session.mids);
      try {
        const state = await client.getSession(session.id, true);
        for (const t of state.tracks || []) if (t.status !== "inactive" && id(t.mid)) mids.add(t.mid);
      } catch (e) { if (sessionGone(e)) return; }
      if (mids.size) await client.closeTracks(session.id, [...mids].slice(0, BATCH), true);
    } catch { /* independent sweep */ }
  }

  function close(m) {
    if (members.get(m.key.slot) !== m) return;
    if (round) { abortRound(); return; }
    members.delete(m.key.slot);
    clearTimeout(m.timer);
    for (const s of m.sessions) if (!s.closed) void release(s);
    // Losing an approved source invalidates its subscribers' measurement.
    // Close their receiving peers without touching unrelated publications.
    for (const other of members.values()) for (const s of other.sessions) {
      if (!s.closed && s.sources.includes(m)) { s.closed = true; void release(s); }
    }
  }

  async function authorized(m, s) {
    const current = () => live(m) && !s.closed && s.sources.every(p => live(p) && p.ready);
    if (!current() || await controller.checkMedia({ ...m.key,
      sources: s.sources.map(p => ({ slot: p.key.slot, serial: p.key.serial })) }) !== true || !current()) throw new Error();
  }

  // Backpressure before creating provider sessions. Keep one bounded
  // queue across all publishers and all seven receiver batches.
  const waiting = [];
  let allocating = 0;
  async function turn(fn) {
    if (allocating >= 96) {
      if (waiting.length >= 1600) throw new Error();
      await new Promise(resolve => waiting.push(resolve));
    } else allocating++;
    try { return await fn(); }
    finally {
      if (waiting.length) waiting.shift()();
      else allocating--;
    }
  }
  function open(m, s, tracks, offer) {
    return turn(async () => {
      if (!s.established) await create(m, s);
      return tracks ? negotiate(m, s, tracks, offer) : establish(m, s, offer);
    });
  }

  // The provider session alone. A close during the calls must still reach
  // a session that arrives late, so check again before leaving it.
  async function create(m, s) {
    m.sessions.push(s);
    await authorized(m, s);
    const key = { ...m.key, batch: s.batch, until: s.until ?? Math.min(m.key.until, ...s.sources.map(p => p.key.until)) };
    s.arm = key;
    if (await provider.arm(key) !== true) throw new Error();
    await authorized(m, s);
    const result = await client.newSession(key);
    if (!id(result?.sessionId)) throw new Error();
    s.id = result.sessionId;
    if (await provider.register(key, s.id) !== true || !live(m) || s.closed) throw new Error();
  }

  // A listener's own transport, before any source is ready. No track yet.
  async function establish(m, s, offer) {
    await authorized(m, s);
    const reply = await client.establish(s.id, offer), channel = reply?.dataChannel;
    const sdp = description(reply?.sessionDescription, "answer");
    // The page has already opened this channel. Any other allocation, or a
    // further exchange still to come, is not the transport it asked for.
    if (!sdp || channel?.errorCode || channel?.id !== 0 || channel.dataChannelName !== "server-events" ||
        reply.requiresImmediateRenegotiation) throw new Error();
    await authorized(m, s);
    s.established = true;
    return { ...m.key, sdp };
  }

  async function negotiate(m, s, tracks, offer) {
    await authorized(m, s);
    const reply = await client.newTracks(s.id, offer ?
      { sessionDescription: { type: "offer", sdp: offer }, tracks } : { tracks });
    if (!Array.isArray(reply?.tracks) || reply.tracks.length !== tracks.length ||
        reply.tracks.some(t => t?.errorCode || !id(t?.mid))) throw new Error();
    s.mids = reply.tracks.map(t => t.mid);
    const sdp = description(reply.sessionDescription, offer ? "answer" : "offer");
    if (!sdp || new Set(s.mids).size !== tracks.length) throw new Error();
    await authorized(m, s);
    if (offer) {
      if (s.mids[0] !== tracks[0].mid) throw new Error();
      return { ...m.key, sdp };
    }
    // Provider response ordering is not an identity guarantee.
    const ordered = tracks.map(t => reply.tracks.find(r => r.sessionId === t.sessionId && r.trackName === t.trackName)?.mid);
    if (ordered.includes(undefined) || new Set(ordered).size !== tracks.length) throw new Error();
    return { ...m.key, sdp, mids: ordered };
  }

  // Only the coordinator sees the complete session inventory. Keep the
  // original hard deadlines until a compare-and-swap covering every session
  // succeeds. A lost acknowledgement or a missing participant fences the run.
  let round;
  function abortRound() {
    const current = round;
    round = null;
    for (const row of current.rows) row?.resolve(false);
    void inventory(run, true);
  }

  async function commitRound(current) {
    const rows = current.rows, keys = rows.map(r => r.next);
    const valid = () => round === current && rows.every(r => live(r.m));
    // Send a leg unanswered after one second once more, on a fresh stub and inside the leases it replaces.
    // The id tells its receiver this round's repeat from another round.
    const id = crypto.randomUUID(), until = Math.min(...rows.map(r => r.m.key.until));
    const leg = (kind, send) => copyOnce(send, until, () => {
      if (!valid()) throw new Error();
      if (commit) commit[kind] = (commit[kind] || 0) + 1;
    });
    const control = (kind, request) => leg(kind, copy =>
      (copy ? controllers.getByName("campaign") : controller).renewMedia({ run, keys, ...request }));
    pending++;
    try {
      const start = commit && Date.now();
      if (await control("claimCopies", { round: id }) !== true || !valid()) throw new Error();
      const changes = [], sessions = [];
      for (const { m, next } of rows) for (const s of m.sessions) {
        const until = Math.min(next.until, ...s.sources.map(p => keys[p.key.slot].until));
        if (s.closed || !s.accepted || s.arm.until <= Date.now() || until <= s.arm.until) throw new Error();
        changes.push({ id: s.id, previous: s.arm, next: { ...next, batch: s.batch, until } });
        sessions.push(s);
      }
      const authorized = commit && Date.now();
      if (await leg("registryCopies", () => provider.renew(run, changes, id)) !== true || !valid()) throw new Error();
      const registered = commit && Date.now();
      if (await control("verifyCopies", { verify: true }) !== true || !valid()) throw new Error();
      if (commit) {
        const verified = Date.now();
        Object.assign(commit, { start, verified, authorizeMs: authorized - start,
          registryMs: registered - authorized, verifyMs: verified - registered });
      }
      for (let i = 0; i < sessions.length; i++) sessions[i].arm = changes[i].next;
      for (const { m, next, resolve } of rows) {
        clearTimeout(m.timer);
        Object.assign(m.key, next);
        m.timer = setTimeout(() => close(m), next.until - Date.now());
        resolve(true);
      }
      round = null;
    } catch {
      if (round === current) abortRound();
    } finally { pending--; }
  }

  function bind(lease, slot) {
    if (fenced || queue.length >= 1600 || lease?.run !== run || !Number.isInteger(slot) || slot < 0 || slot >= players ||
        slot < lease.first || slot >= lease.end || !Number.isSafeInteger(lease.until) ||
        lease.until <= Date.now() || lease.until > Date.now() + 10000) return null;
    const key = { run, machine: lease.machine, serial: lease.serial, until: lease.until, slot };
    const m = { key, sessions: [], batches: new Map(), early: new Map(), ready: false };
    ends.set(slot, lease.until);
    let used = false;
    async function invoke(q, fn, session) {
      if (round || !same(q, key) || !live(m)) return null;
      pending++;
      try { return await fn(); }
      catch {
        // A close while newSession/newTracks was pending can precede the
        // allocation. Sweep again when the delayed response finally arrives.
        if (session && (members.get(slot) !== m || session.closed)) void release(session);
        close(m);
        return null;
      } finally { pending--; }
    }
    return {
      environment, protocol: "isolated-sfu-v1",
      async begin(q) {
        if (used || fenced || !same(q, key) || members.has(slot) || Date.now() >= key.until) return false;
        used = true;
        members.set(slot, m);
        m.timer = setTimeout(() => close(m), key.until - Date.now());
        return invoke(q, async () => {
          const config = await controller.claimMedia(key);
          if (!live(m) || !config || config.publish !== q.publish || !Array.isArray(q.listen) ||
              !!config.continuous !== !!q.continuous || config.continuous && typeof provider.renew !== "function" ||
              !!config.early !== !!q.early || config.early && typeof client.establish !== "function" ||
              q.listen.length !== config.listen.length || config.listen.some((n, i) => n !== q.listen[i]) ||
              !["frames", "bytes", "micros"].every(k => q.reserve?.[k] === config.reserve[k])) throw new Error();
          m.config = config;
          return true;
        });
      },
      publish(q) {
        const s = { batch: -1, sources: [], mids: [] };
        return invoke(q, () => {
          if (!m.config?.publish || m.sender || !id(q.mid) || !description(q, "offer")) throw new Error();
          m.sender = s;
          return open(m, s, [{ location: "local", mid: q.mid, trackName: "tone" }], q.sdp)
            .then(reply => { s.offered = true; return reply; });
        }, s);
      },
      ready(q) {
        return invoke(q, async () => {
          if (!m.sender?.offered || m.ready) throw new Error();
          await authorized(m, m.sender);
          m.ready = m.sender.accepted = true;
          return true;
        });
      },
      // One transport for each batch, opened while the publishers connect.
      // It ends with the first of the leases that batch will need.
      establish(q) {
        const s = { batch: q?.batch, sources: [], mids: [] };
        return invoke(q, () => {
          const start = s.batch * BATCH;
          if (!m.config?.early || !Number.isInteger(s.batch) || s.batch < 0 || start >= m.config.listen.length ||
              m.early.has(s.batch) || !description(q, "offer")) throw new Error();
          m.early.set(s.batch, s);
          s.until = Math.min(key.until, ...m.config.listen.slice(start, start + BATCH).map(n => ends.get(n)));
          return open(m, s, null, q.sdp);
        }, s);
      },
      pull(q) {
        const s = m.early.get(q?.batch) ?? { batch: q?.batch, sources: [], mids: [] };
        return invoke(q, async () => {
          const start = s.batch * BATCH;
          if (!m.config || !Number.isInteger(s.batch) || s.batch < 0 || start >= m.config.listen.length ||
              m.batches.has(s.batch) || m.config.early && !s.established) throw new Error();
          m.batches.set(s.batch, s);
          s.sources = m.config.listen.slice(start, start + BATCH).map(n => members.get(n));
          if (!s.sources.every(p => p?.ready) || s.sources.some(p => p.key.until < s.until)) throw new Error();
          const reply = await open(m, s, s.sources.map(p =>
            ({ location: "remote", sessionId: p.sender.id, trackName: "tone" })));
          s.offered = true;
          return reply;
        }, s);
      },
      accept(q) {
        return invoke(q, async () => {
          const s = m.batches.get(q.batch);
          if (!s?.offered || !description(q, "answer")) throw new Error();
          s.offered = false;
          await authorized(m, s);
          await client.renegotiate(s.id, q.sdp);
          await authorized(m, s);
          s.accepted = true;
          return true;
        });
      },
      renew(q, next) {
        if (!live(m) || !same(q, key) || pending || members.size !== players || !m.config?.continuous ||
            m.sessions.length !== Number(m.config.publish) + Math.ceil(m.config.listen.length / BATCH) ||
            round?.rows[slot] || typeof provider.renew !== "function" || typeof controller.renewMedia !== "function" ||
            next?.run !== run || next.slot !== slot || next.machine !== key.machine ||
            !Number.isSafeInteger(next.serial) || next.serial <= key.serial ||
            !Number.isSafeInteger(next.until) || next.until <= key.until || next.until > Date.now() + 10000) return false;
        round ??= { rows: Array(players), size: 0 };
        return new Promise(resolve => {
          round.rows[slot] = { m, next: { run, machine: key.machine, slot, serial: next.serial, until: next.until }, resolve };
          if (++round.size === players) void commitRound(round);
        });
      },
      close(q) {
        if (same(q, key)) {
          used = true;
          close(m);
          if (m.sessions.length && provider.retire)
            Promise.resolve().then(() => provider.retire(key)).catch(() => {});
        }
      }
    };
  }

  async function inventory(name, stop) {
    if (name !== run || !stop && !fenced) return null;
    if (stop) {
      if (round) {
        for (const row of round.rows) row?.resolve(false);
        round = null;
      }
      fenced = true;
      for (const m of members.values()) close(m);
    }
    try {
      const row = await (stop ? provider.fence(run) : provider.status(run));
      if (pending || row?.run !== run || row.fenced !== true ||
          ![row.sessions, row.tracks].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
      return { run, fenced: true, sessions: row.sessions, tracks: row.tracks };
    } catch { return null; }
  }
  return { bind, fence: name => inventory(name, true), status: name => inventory(name, false) };
}
