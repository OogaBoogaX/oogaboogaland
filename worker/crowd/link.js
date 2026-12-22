// One private socket for a call that repeats many times a second (#1485, #1486). A received message is
// billed at a twentieth of an RPC. The object that answers runs the method an RPC would, with its checks,
// so a link carries no authority of its own. Only calls that are safe to repeat belong here: when a link
// is late or lost, the same call goes by RPC.
const RETRY = 5000, LATE = 1000;

// The calling side. ask() is null while no socket is open. The caller then uses RPC.
export function linkTo(connect) {
  let socket = null, next = 0, turn = 0, serial = 0;
  const waiting = new Map();
  function drop() {
    const old = socket, lost = [...waiting.values()];
    turn++;
    socket = null;
    waiting.clear();
    try { old?.close(1000, "done"); } catch { /* Already disconnected. */ }
    for (const { reject } of lost) reject(new Error("Network connection lost"));
  }
  async function open() {
    if (socket || Date.now() < next) return;
    next = Date.now() + RETRY;
    const mine = ++turn;
    let ws;
    try {
      ws = (await connect()).webSocket;
      ws?.accept();
    } catch { return; }
    if (!ws) return;
    if (mine !== turn) return ws.close(1000, "late");
    socket = ws;
    ws.addEventListener("message", event => {
      const [n, value] = JSON.parse(event.data);
      waiting.get(n)?.resolve(value);
      waiting.delete(n);
    });
    const lost = () => { if (socket === ws) drop(); };
    ws.addEventListener("close", lost);
    ws.addEventListener("error", lost);
  }
  return {
    open,
    drop,
    get ready() { return !!socket; },
    get waiting() { return waiting.size > 0; },
    ask(...call) {
      const [oldest] = waiting.values();
      if (oldest && Date.now() - oldest.at >= LATE) drop();
      if (!socket) return null;
      return new Promise((resolve, reject) => {
        waiting.set(++serial, { resolve, reject, at: Date.now() });
        try { socket.send(JSON.stringify([serial, ...call])); }
        catch { drop(); }
      });
    }
  };
}

// One pair at most, as with two RPCs. The second is always an RPC, and the first then ends with its answer.
export function either(ask, stalled, rpc) {
  let copy = null;
  const again = () => copy ??= rpc();
  return late => {
    if (late) {
      const sent = again();
      stalled();
      return sent;
    }
    const sent = ask();
    return sent ? sent.catch(again) : rpc();
  };
}

// The answering side. Hibernation lets an object sleep between calls. A caller has one socket here.
export function acceptLink(ctx, tag) {
  const [client, server] = Object.values(new WebSocketPair()), replaced = ctx.getWebSockets(tag);
  ctx.acceptWebSocket(server, [tag]);
  for (const old of replaced) old.close(1000, "replaced");
  return new Response(null, { status: 101, webSocket: client });
}

export async function answer(ws, data, calls) {
  let reply;
  try {
    const [n, op, ...args] = JSON.parse(data);
    if (!Object.hasOwn(calls, op)) throw new Error("Unknown call");
    reply = JSON.stringify([n, await calls[op](...args)]);
  } catch { return ws.close(1011, "failed"); }
  // The caller may have closed while this ran. It asks again by RPC.
  if (ws.readyState === 1) ws.send(reply);
}

// A home reads the membership revision once, then each owner's node checks its own listeners against it.
export async function readHome(revision, groups, pick) {
  const r = await revision();
  if (!r.ok || !Number.isSafeInteger(r.revision) || r.revision < 1) return { ok: false, code: "directory" };
  const parts = await Promise.all([...groups].map(([owner, group]) => pick(owner, group, r.revision)));
  return parts.find(p => !p.ok) || { ok: true, views: parts.flatMap(p => p.views) };
}
