// A busy venue has one authority for admission, games and suite membership.
// Bound each listener's state frames independently of that authority's headcount.
// Only absolute poses are coalesced. Commands and reliable events bypass this path.
import { poseTier, POSE_HELD, POSE_REDUCED, POSE_EVERY, NEAR_POSE_M } from "./protocol.js";

const ROWS = 96, PRIORITY = 32;
const audience = p => p.suite ? p.suite.index + "/" + p.suite.generation : "gallery";

export function venueMotion(room) {
  const totals = { ticks: 0, receivers: 0, rows: 0, deferred: 0, bytes: 0, failures: 0 };
  const sources = new Map(), views = new WeakMap(), free = [];
  const urgent = [], regular = [], pick = [];
  let common = null;
  let sequence = 0, size = room.capacity;
  for (let i = size - 1; i >= 0; i--) free.push(i);

  function drop(p) {
    const row = sources.get(p);
    if (row) free.push(row.slot);
    sources.delete(p);
    views.delete(p);
  }

  function collect(all) {
    const groups = new Map();
    for (const p of all) {
      if (room.venueRoster?.awaiting(p)) continue;
      const key = audience(p);
      let row = sources.get(p);
      if (!row) {
        // A capacity reduction during drain must still serve existing guests.
        row = { slot: free.length ? free.pop() : size++, p };
        sources.set(p, row);
      }
      // Lifts, handoffs, seats and pet removal can change without input.
      // Pet motion itself uses poseSeq like the rest of a browser pose.
      if (row.key !== key || row.body !== p.body || row.zone !== p.zone || row.hasPet !== !!p.pet ||
          row.x !== p.x || row.y !== p.y || row.z !== p.z) {
        row.key = key; row.body = p.body; row.zone = p.zone; row.hasPet = !!p.pet;
        row.x = p.x; row.y = p.y; row.z = p.z;
        row.spot = row.revision = ++sequence;
      } else if (row.seq !== p.poseSeq || row.yaw !== p.yaw) row.revision = ++sequence;
      row.seq = p.poseSeq; row.yaw = p.yaw;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return groups;
  }

  // In a packed public crowd every pair is full tier. Bound the diameter
  // using one rectangle instead of testing each pair. Private suites and
  // poker audiences continue to use independent cursors.
  function packed(group) {
    if (!room.venueRoster || !group || group.length < PRIORITY) return false;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const { p } of group) {
      if (p.zone !== group[0].p.zone || p.pokerVoice != null || p.pokerNear != null) return false;
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    }
    return (x1 - x0) ** 2 + (z1 - z0) ** 2 <= NEAR_POSE_M ** 2;
  }

  function broadcast(group) {
    if (!common || common.sent.length < size) common = { sent: new Float64Array(size), cursor: 0 };
    const { sent, cursor } = common;
    pick.length = 0;
    let deferred = 0;
    for (let i = 0; i < group.length; i++) {
      const at = (cursor + i) % group.length, row = group[at];
      views.delete(row.p);
      if (sent[row.slot] === row.revision) continue;
      if (pick.length === ROWS) { deferred++; continue; }
      pick.push(row.p);
      sent[row.slot] = row.revision;
      common.cursor = at + 1;
    }
    if (!pick.length) return false;
    const encoded = JSON.stringify(room.stateOf(pick));
    let live = 0;
    for (const { p } of group) {
      if (p.held || p.travel) continue;
      if (!room.send(p.ws, encoded, true)) {
        // A single failed socket needs its own baseline, never a replay
        // to the entire crowd. Failure of that baseline forces a resume.
        totals.failures++;
        room.venueRoster.welcome(p);
      } else live++;
    }
    totals.receivers += live;
    totals.rows += live * pick.length;
    totals.bytes += live * encoded.length;
    totals.deferred += live * deferred;
    pick.length = 0;
    return live > 0 && deferred > 0;
  }

  function deliver(all) {
    const tick = ++totals.ticks;
    let owed = false;
    const groups = collect(all);
    if (packed(groups.get("gallery"))) {
      owed = broadcast(groups.get("gallery"));
      groups.delete("gallery");
    } else common = null;
    for (const [key, group] of groups) {
      // Reuse encodings for adjacent listeners receiving exactly the same
      // rows. Nothing serialized crosses a tick or an audience boundary.
      let encoded = null;
      pick.length = 0;
      for (const { p: r } of group) {
        if (r.held || r.travel) continue;
        let view = views.get(r);
        if (!view || view.key !== key || view.ws !== r.ws || view.sent.length < size) {
          view = { key, ws: r.ws, sent: new Float64Array(size), at: new Uint32Array(size), cursor: 0, retry: false };
          views.set(r, view);
        }
        const sent = view.sent;
        urgent.length = regular.length = 0;
        let due = 0, next = view.cursor;
        for (let j = 0; j < group.length; j++) {
          const i = (view.cursor + j) % group.length, row = group[i], p = row.p;
          const last = sent[row.slot];
          if (last === row.revision) continue;
          const tier = poseTier(r, p);
          if (tier === POSE_HELD && last >= row.spot) continue;
          due++;
          if (tier === POSE_REDUCED && last && tick - view.at[row.slot] < POSE_EVERY) continue;
          if (urgent.length < PRIORITY && tier !== POSE_HELD &&
              (r === p || p.pokerVoice != null || (p.x - r.x) ** 2 + (p.z - r.z) ** 2 <= NEAR_POSE_M ** 2)) {
            urgent.push(row);
          } else if (regular.length < ROWS) {
            row.index = i;
            regular.push(row);
          }
        }
        const count = Math.min(ROWS, urgent.length + regular.length);
        if (due > count) {
          totals.deferred += due - count;
        }
        if (!count) {
          if (due) owed = true;
          continue;
        }
        regular.length = count - urgent.length;
        if (regular.length) next = regular[regular.length - 1].index + 1;
        let same = pick.length === count;
        pick.length = count;
        for (let i = 0; i < count; i++) {
          const row = i < urgent.length ? urgent[i] : regular[i - urgent.length];
          if (pick[i] !== row.p) same = false;
          pick[i] = row.p;
        }
        if (!same) encoded = JSON.stringify(room.stateOf(pick));
        if (!room.send(r.ws, encoded, true)) {
          totals.failures++;
          if (!view.retry) owed = true;
          view.retry = true;
          continue;
        }
        view.retry = false;
        view.cursor = next;
        if (due > count) owed = true;
        for (let i = 0; i < count; i++) {
          const row = i < urgent.length ? urgent[i] : regular[i - urgent.length];
          sent[row.slot] = row.revision;
          view.at[row.slot] = tick;
        }
        totals.receivers++;
        totals.rows += count;
        totals.bytes += encoded.length;
      }
    }
    urgent.length = regular.length = pick.length = 0;
    if (owed) { room.dirty = true; room.scheduleFlush(); }
  }
  return { deliver, drop, stats: () => ({ ...totals }) };
}
