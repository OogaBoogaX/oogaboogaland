// A busy socket home's open links to its movement nodes and the directory (#1485). The topology offers them
// with a plan. Keep them only while poses flow: an open socket would hold an idle home awake and billed.
import { linkTo, readHome } from "../crowd/link.js";
import { unpackView } from "../crowd/view.js";

const DIRECTORY = 0;

// A metered staging home pays for a call before it is sent, by either path, so its limits still hold.
// input() and view() send one call and are null without every link they need. The home then uses RPC.
export function motionLinks(streams, home, charge, opening) {
  const links = new Map();
  // The owner each link was opened for, by every owner it serves. Owners on one node share a link and one view read.
  const via = new Map([[DIRECTORY, DIRECTORY]]);
  const connect = owner => {
    opening();
    return streams.fetch(new Request("https://motion.internal/link", { headers: {
      Upgrade: "websocket", "x-home": home, "x-owner": String(owner) } }));
  };
  const ready = owners => owners.every(owner => links.get(via.get(owner))?.ready);
  // An answer that is lost, or that finds its link closed, rejects.
  const ask = async (owner, ...call) => {
    const sent = links.get(via.get(owner))?.ask(...call);
    if (!sent) throw new Error("Network connection lost");
    return sent;
  };
  return {
    keep(owners, nodes) {
      const first = new Map();
      for (const owner of [...owners].sort((a, b) => a - b)) {
        const node = nodes?.get(owner) ?? owner;
        if (!first.has(node)) first.set(node, owner);
        via.set(owner, first.get(node));
      }
      const wanted = new Set([DIRECTORY, ...first.values()]);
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
    // A copy went by RPC. Give up the links still owing an answer.
    stalled() {
      for (const link of links.values()) if (link.waiting) link.drop();
    },
    input(owner, epoch, moves) {
      if (!ready([owner])) return null;
      charge?.("batches", 1);
      return ask(owner, "input", epoch, moves);
    },
    view(epoch, groups) {
      if (!ready([DIRECTORY, ...groups.keys()])) return null;
      const reads = new Map();
      for (const [owner, group] of groups) reads.set(via.get(owner), [...reads.get(via.get(owner)) || [], ...group]);
      charge?.("picks", 1 + reads.size);
      return readHome(() => ask(DIRECTORY, "revision"), reads,
        (owner, group, revision) => ask(owner, "pick", epoch, group, revision));
    },
    // The whole pass in one message to each node: its owners' new poses, then its listeners' view. Null as above.
    // `batches` holds an owner's moves, and only for an owner with some.
    pass(epoch, batches, groups) {
      if (!ready([...groups.keys()])) return null;
      const nodes = new Map();
      for (const [owner, group] of groups) {
        const node = via.get(owner);
        if (!nodes.has(node)) nodes.set(node, { owners: [], moves: [], listeners: [] });
        const part = nodes.get(node);
        part.listeners.push(...group);
        if (batches.has(owner)) { part.owners.push(owner); part.moves.push(batches.get(owner)); }
      }
      if (batches.size) charge?.("batches", batches.size);
      charge?.("picks", 1 + nodes.size);
      return Promise.all([...nodes].map(async ([node, { owners, moves, listeners }]) => {
        const reply = await ask(node, "pass", epoch, moves, listeners);
        return { inputs: reply.inputs, view: reply.view && unpackView(reply.view), owners };
      }));
    }
  };
}
