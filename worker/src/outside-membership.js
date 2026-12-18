// Bridge a committed #1485 snapshot to #1483 and #1484 in one synchronous swap. The trusted host
// supplies verified display, join time, voice opt-in and publication permission for the exact session.
// Membership by itself never grants audio. The roster is one logical outside source across owners.
import { OWNERS } from "./partition-policy.js";
const positive = n => Number.isSafeInteger(n) && n > 0;

export function outsideMembership(identity, now = Date.now) {
  let epoch = 0, members = new Map();

  function replace(snapshot) {
    if (snapshot?.ok !== true || !positive(snapshot.epoch) || snapshot.epoch <= epoch ||
        !Array.isArray(snapshot.members) || !Array.isArray(snapshot.held) ||
        snapshot.members.length + snapshot.held.length > 1024) return null;
    const next = new Map(), at = now(), changed = new Set();
    for (const group of [snapshot.members, snapshot.held]) {
      const held = group === snapshot.held;
      for (const p of group) {
        if (!positive(p?.id) || !positive(p.owner) || p.owner > OWNERS || !positive(p.generation) ||
            !positive(p.expiresAt) || p.expiresAt <= at || p.zone !== "outside" || p.awaiting !== false ||
            p.state !== (held ? "held" : "active") || next.has(p.id) || typeof p.session !== "string" ||
            !/^[A-Za-z0-9_-]{16,64}$/.test(p.session)) return null;
        const profile = identity(p.id, p.session);
        // A locally revoked identity disappears even if the directory has not released its lease.
        if (!profile) continue;
        if (typeof profile.display !== "string" || !profile.display.length || profile.display.length > 128 ||
            !positive(profile.since) || profile.since > at) return null;
        const eligible = !held && profile.eligible === true;
        const row = { id: p.id, session: p.session, owner: p.owner, generation: p.generation, zone: "outside",
          expiresAt: p.expiresAt, state: p.state, held, body: p.body, display: profile.display, since: profile.since,
          eligible, canPublish: eligible && profile.canPublish === true };
        next.set(p.id, row);
        const old = members.get(p.id);
        if (!old || old.owner !== row.owner || old.generation !== row.generation || old.session !== row.session ||
            old.eligible !== eligible || old.canPublish !== row.canPublish || old.held !== held) changed.add(p.id);
      }
    }
    for (const id of members.keys()) if (!next.has(id)) changed.add(id);
    members = next;
    epoch = snapshot.epoch;
    return [...changed];
  }

  function committed(id) {
    const p = members.get(id);
    return p && !p.held && p.expiresAt > now() ? p : null;
  }

  function rosterView() {
    const rows = [], at = now();
    let active = false;
    for (const p of members.values()) if (p.expiresAt > at) {
      rows.push({ id: p.id, zone: p.zone, display: p.display, since: p.since, held: p.held });
      if (!p.held) active = true;
    }
    return { rows, active };
  }

  return { replace, committed, rosterView, get epoch() { return epoch; } };
}
