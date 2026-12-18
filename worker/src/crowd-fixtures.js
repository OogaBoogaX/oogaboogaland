// Private synthetic slot proofs only. A generator can request an initial
// connection once per lease serial. No session, GitHub identity, island
// credential, database or provider binding is created by this module.
import { randomToken, sameString, sha256Hex } from "./crypto.js";
export const CROWD_ORIGIN = "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev";

export async function fixtureBatch(state, request, redeem, now) {
  const { plan, slots } = state, { run, machine, serial, items } = request;
  if (state.reason || state.phase === "drain" || !state.monitor?.samples || run !== plan.run ||
      !Number.isInteger(machine) || machine < 0 || machine >= plan.machines ||
      !Array.isArray(items) || !items.length || items.length > 32) return null;
  const lease = slots[machine];
  if (!lease || serial !== lease.serial || now < lease.issued || now >= lease.until) return null;
  const first = Math.floor(machine * plan.players / plan.machines);
  const end = Math.floor((machine + 1) * plan.players / plan.machines);
  const proofs = lease.proofs || {}, seen = new Set();
  for (const item of items) {
    const slot = item?.slot;
    if (!Number.isInteger(slot) || slot < first || slot >= end || seen.has(slot)) return null;
    seen.add(slot);
    if (redeem) {
      if (!proofs[slot] || typeof item.ticket !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(item.ticket)) return null;
    } else if (Object.hasOwn(proofs, slot)) return null;
  }
  const tickets = items.map(item => redeem ? item.ticket : randomToken());
  const hashes = await Promise.all(tickets.map(ticket => sha256Hex(ticket)));
  if (Date.now() >= lease.until) return null;
  if (redeem && items.some(({ slot }, i) => !sameString(proofs[slot], hashes[i]))) return null;

  // Validate the whole batch before burning any ticket. A spent slot stays
  // spent through a wake or a lost reply. The next lease discards this map.
  lease.proofs = proofs;
  const result = items.map(({ slot }, i) => {
    proofs[slot] = redeem ? null : hashes[i];
    if (!redeem) return { slot, ticket: tickets[i] };
    const n = slot + 1;
    return { slot, fixture: "fixture-" + n, display: "Test Ooga " + n,
      publisherSlot: slot < plan.publishers };
  });
  return { run, machine, serial, until: lease.until, items: result };
}
