// The single writer of voiceLinks for the cross-Room coordinator (#1484). This is an internal seam only.
// Use the island's existing storage shape and limits. No second durable copy and no incoming ask in a player's view.
import { LINK_ACCOUNTS, LINK_BURST, LINK_HZ, LINK_WANTS, linkView, restoreLinks, storedLinks, takeToken, voiceLinked } from "./protocol.js";

// current(id) is a synchronous, server-owned membership lookup. The caller already validated the sending
// session. canLink checks the pair's access independently of whether either is shown in a roster.
export async function voiceConsent(storage, current, canLink, now) {
  let links = restoreLinks(await storage.get("voiceLinks"));
  const buckets = new Map();
  let pending = null, fault = false;

  function spend(id) {
    const at = now();
    if (!buckets.has(id)) {
      if (buckets.size >= LINK_ACCOUNTS) {
        for (const [key, bucket] of buckets) if (at - bucket.at >= 1000 * LINK_BURST / LINK_HZ) buckets.delete(key);
        if (buckets.size >= LINK_ACCOUNTS) return false;
      }
      buckets.set(id, { tokens: LINK_BURST, at });
    }
    return takeToken(buckets.get(id), LINK_HZ, at, LINK_BURST);
  }

  // A withdrawal takes effect before storage can yield. Additions grant nothing until acknowledged. If the
  // write throws, fail closed until the owner reloads the durable state. Concurrent commands get backpressure.
  async function save(next, withdrawing) {
    if (withdrawing) links = next;
    try {
      pending = storage.put("voiceLinks", storedLinks(next));
      await pending;
      links = next;
    } catch (error) {
      fault = true;
      throw error;
    } finally { pending = null; }
  }

  async function change(actor, msg, onWithdrawal) {
    const id = actor.id;
    if (fault || pending) return { refused: "unavailable" };
    if (!spend(id)) return { refused: "limited" };
    const wants = new Set(links.get(id));
    const eligible = (to) => {
      const target = current(to);
      return !!target && canLink(actor, target);
    };
    let all, n, refused, withdrawing;
    if (msg.t === "link") {
      if (!Number.isSafeInteger(msg.to) || msg.to <= 0 || msg.to === id || typeof msg.on !== "boolean") return { refused: "invalid" };
      if (wants.has(msg.to) === msg.on) return linkView(links, id);
      if (msg.on && !eligible(msg.to)) return { refused: "unavailable" };
      if (msg.on && wants.size >= LINK_WANTS) return { refused: "full" };
      withdrawing = !msg.on;
      if (withdrawing) wants.delete(msg.to);
      else wants.add(msg.to);
    } else if (msg.t === "link-all") {
      n = 0;
      for (const [to, asks] of links) {
        if (!asks.has(id) || wants.has(to) || !eligible(to)) continue;
        if (wants.size >= LINK_WANTS) { refused = "full"; break; }
        wants.add(to);
        n++;
      }
      if (!n && refused) return { refused };
      if (!n && !wants.size) return { ...linkView(links, id), all: "none", n: 0 };
      withdrawing = !n;
      all = withdrawing ? "unlinked" : "linked";
      if (withdrawing) { n = wants.size; wants.clear(); }
    } else return { refused: "invalid" };
    if (!links.has(id) && links.size >= LINK_ACCOUNTS) return { refused: "full" };
    const next = new Map(links);
    if (wants.size) next.set(id, wants);
    else next.delete(id);
    const write = save(next, withdrawing);
    if (withdrawing) onWithdrawal();
    await write;
    return { ...linkView(links, id), ...(all ? { all, n } : {}), ...(refused ? { refused } : {}) };
  }

  async function forget(id) {
    while (pending) await pending;
    if (fault) throw new Error("reload voice consent before deletion");
    const next = new Map(links);
    let changed = next.delete(id);
    for (const [other, wants] of next) {
      if (!wants.has(id)) continue;
      const keep = new Set(wants);
      keep.delete(id);
      if (keep.size) next.set(other, keep);
      else next.delete(other);
      changed = true;
    }
    if (changed) await save(next, true);
    buckets.delete(id);
  }

  return { change, forget, view: (id) => fault ? null : linkView(links, id),
    linked: (a, b) => !fault && voiceLinked(links, a, b) };
}
