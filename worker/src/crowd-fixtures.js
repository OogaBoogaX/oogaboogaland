// Private synthetic slot proofs only. A generator can request an initial
// connection once per lease serial. No GitHub identity, island
// credential, database or provider binding is created by this module.
import { randomToken, sameString, sha256Hex } from "./crypto.js";
export const CROWD_ORIGIN = "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev";

// The issuer keeps one private signing key in its own per-run storage. A
// signature is the ticket. A consumed ticket cannot be replayed on a wake.
const encode = new TextEncoder();
async function signedTickets(state, lease, machine, items) {
  const { run, publishers } = state.plan;
  const key = await crypto.subtle.importKey("raw", encode.encode(state.fixtureKey),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Promise.all(items.map(async ({ slot }) => {
    const claims = ["fixture-v1", CROWD_ORIGIN, run, machine, lease.serial, lease.until, slot, slot < publishers];
    const mac = await crypto.subtle.sign("HMAC", key, encode.encode(JSON.stringify(claims)));
    return btoa(String.fromCharCode(...new Uint8Array(mac))).replaceAll("+", "-").replaceAll("/", "_").slice(0, 43);
  }));
}

export async function fixtureBatch(state, request, redeem, now) {
  const { plan, slots } = state, { run, machine, serial, items } = request;
  if (state.reason || state.phase === "drain" || !state.monitor?.samples || run !== plan.run ||
      !Number.isInteger(machine) || machine < 0 || machine >= plan.machines ||
      !Array.isArray(items) || !items.length || items.length > 32) return null;
  const lease = slots[machine];
  if (!lease || serial !== lease.serial || now < lease.issued || now >= lease.until) return null;
  const first = Math.floor(machine * plan.players / plan.machines);
  const end = Math.floor((machine + 1) * plan.players / plan.machines);
  // A renewal may have two deliveries. Only the same private operation
  // and ordered slots can read back its receipt during the old lease.
  // An upgrade never carries a key and cannot collect a spent proof.
  const id = request.delivery, kind = redeem ? "redeemed" : "issuedBatches";
  if (id !== undefined && (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id) ||
      !(now < lease.renewUntil))) return null;
  const receipt = id && lease[kind]?.[id];
  if (receipt && (receipt.length !== items.length || receipt.some((slot, i) => items[i]?.slot !== slot))) return null;
  const proofs = lease.proofs || {}, seen = new Set();
  for (const item of items) {
    const slot = item?.slot;
    if (!Number.isInteger(slot) || slot < first || slot >= end || seen.has(slot)) return null;
    seen.add(slot);
    if (redeem) {
      if ((receipt ? proofs[slot] !== null : !proofs[slot]) || typeof item.ticket !== "string" ||
          !/^[A-Za-z0-9_-]{43}$/.test(item.ticket)) return null;
    } else if (receipt ? !proofs[slot] : Object.hasOwn(proofs, slot)) return null;
  }
  if (!state.fixtureKey) {
    if (redeem) return null;
    state.fixtureKey = randomToken();
  }
  const tickets = await signedTickets(state, lease, machine, items);
  const hashes = await Promise.all(tickets.map(ticket => sha256Hex(ticket)));
  if (Date.now() >= lease.until || id && Date.now() >= lease.renewUntil) return null;
  if (redeem && items.some(({ slot }, i) => !sameString(tickets[i], items[i].ticket) ||
      !receipt && !sameString(proofs[slot], hashes[i]))) return null;

  // Validate the whole batch before burning any ticket. A spent slot stays
  // spent through a wake or a lost reply. The next lease discards this map.
  if (id && !receipt) (lease[kind] ??= {})[id] = items.map(item => item.slot);
  lease.proofs = proofs;
  const result = items.map(({ slot }, i) => {
    if (!receipt) proofs[slot] = redeem ? null : hashes[i];
    if (!redeem) return { slot, ticket: tickets[i] };
    const n = slot + 1;
    return { slot, fixture: "fixture-" + n, display: "Test Ooga " + n,
      publisherSlot: slot < plan.publishers };
  });
  return { run, machine, serial, until: lease.until, items: result };
}
