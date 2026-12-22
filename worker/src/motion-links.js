// A busy socket home's open links to its movement nodes and the directory (#1485). The topology offers them
// with a plan. Keep them only while poses flow: an open socket would hold an idle home awake and billed.
import { either, linkTo, readHome } from "../crowd/link.js";

const DIRECTORY = 0;

// A metered staging home pays for a call before it is sent, by either path, so its limits still hold.
export function motionLinks(streams, home, charge) {
  const links = new Map();
  const connect = owner => streams.fetch(new Request("https://motion.internal/link", { headers: {
    Upgrade: "websocket", "x-home": home, "x-owner": String(owner) } }));
  const ready = owners => owners.every(owner => links.get(owner)?.ready);
  // An answer that is lost, or that finds its link closed, rejects. The caller then uses RPC.
  const ask = async (owner, ...call) => {
    const sent = links.get(owner)?.ask(...call);
    if (!sent) throw new Error("Network connection lost");
    return sent;
  };
  function stalled() {
    for (const link of links.values()) if (link.waiting) link.drop();
  }
  return {
    keep(owners) {
      const wanted = new Set([DIRECTORY, ...owners]);
      for (const [owner, link] of links) if (!wanted.has(owner)) {
        link.drop();
        links.delete(owner);
      }
      for (const owner of wanted) {
        if (!links.has(owner)) links.set(owner, linkTo(() => connect(owner)));
        links.get(owner).open();
      }
    },
    close() {
      for (const link of links.values()) link.drop();
      links.clear();
    },
    input(owner, epoch, moves, rpc) {
      return either(() => ready([owner]) ? (async () => {
        charge?.("batches", 1);
        return ask(owner, "input", epoch, moves);
      })() : null, stalled, rpc);
    },
    view(epoch, groups, rpc) {
      return either(() => ready([DIRECTORY, ...groups.keys()]) ? (async () => {
        charge?.("picks", 1 + groups.size);
        return readHome(() => ask(DIRECTORY, "revision"), groups,
          (owner, group, revision) => ask(owner, "pick", epoch, group, revision));
      })() : null, stalled, rpc);
    }
  };
}
