// One private socket from each island home to the props room, instead of a billed call for every loose-piece frame
// (#1485) and one to every other home for each batch of public events (#1487), which the props room passes on.
// A received message is billed at a twentieth of a call. Off unless HOME_RELAY=1. Everything still has its RPC:
// a home whose socket is closed is called, and one that cannot send makes the calls itself.
import { acceptLink, answer, linkTo } from "./link.js";
import { PROP_ROOM } from "../src/prop-world.js";
import { homeName } from "../src/socket-home.js";

const STALE = 2000, HELD = 262144;
const on = env => env.HOME_RELAY === "1";
// The same methods at either end, on the Room itself or on its stub. Each checks what it is given.
const calls = {
  props: (room, [token, seq], data) => room.propsFrame(token, seq, data),
  events: (room, events) => room.outsideEvents(events)
};
const known = name => Object.hasOwn(calls, name);
const encoder = new TextEncoder(), decoder = new TextDecoder();

// A length, that much JSON, then the bytes it came with. Text on the same socket is an ordinary linked call.
export function pack(head, data = new ArrayBuffer(0)) {
  const text = encoder.encode(JSON.stringify(head)), bytes = new Uint8Array(4 + text.length + data.byteLength);
  new DataView(bytes.buffer).setUint32(0, text.length);
  bytes.set(text, 4);
  bytes.set(new Uint8Array(data), 4 + text.length);
  return bytes.buffer;
}
export function unpack(buffer) {
  const end = 4 + new DataView(buffer).getUint32(0);
  return [JSON.parse(decoder.decode(new Uint8Array(buffer, 4, end - 4))), buffer.slice(end)];
}

// The home's end. Open while its players follow the pieces, when a waiting read kept it awake before.
export function relayHome(room) {
  if (!on(room.env)) return null;
  let socket = null, wanted = false, asked = 0;
  const link = linkTo(async () => {
    const response = await room.env.ROOM.getByName(PROP_ROOM).fetch(new Request("https://room.internal/link", {
      headers: { Upgrade: "websocket", "x-home": room.islandName.slice(7) } }));
    const ws = response.webSocket;
    if (!ws) return response;
    ws.binaryType = "arraybuffer";
    // Ahead of the link's own listener, which reads the answers to calls.
    ws.addEventListener("message", event => {
      if (typeof event.data === "string") return;
      event.stopImmediatePropagation();
      const [[name, value], data] = unpack(event.data);
      if (known(name)) calls[name](room, value, data);
    });
    // Read frames by RPC again at once, not at the next renewal.
    const lost = () => { if (socket === ws && wanted) room.serverProps?.renew([]); };
    ws.addEventListener("close", lost);
    ws.addEventListener("error", lost);
    socket = ws;
    return response;
  });
  return {
    get ready() { return link.ready; },
    open() {
      wanted = true;
      if (asked && Date.now() - asked > STALE) link.drop();
      link.open();
    },
    close() {
      wanted = false;
      link.drop();
    },
    // One update at a time, as propHome makes them. Null while the socket is closed.
    props(q) {
      const sent = link.ask("props", q);
      if (!sent) return null;
      asked = Date.now();
      return sent.finally(() => { asked = 0; });
    },
    // Each home's own value. False when the caller has to make the calls.
    post(name, homes) {
      if (!link.ready || socket.bufferedAmount > HELD) return false;
      try { socket.send(pack([name, homes])); } catch { return false; }
      return true;
    }
  };
}

// The props room's end. It can hibernate between messages.
export function relayHub(room) {
  if (room.ctx.id?.name !== PROP_ROOM || !on(room.env)) return null;
  function push(home, name, value, data) {
    const ws = room.ctx.getWebSockets("home:" + home).find(ws => ws.readyState === 1);
    if (!ws) return false;
    try { ws.send(pack([name, value], data)); } catch { return false; }
    return true;
  }
  return {
    push,
    accept: request => homeName(Number(request.headers.get("x-home"))) &&
      request.headers.get("Upgrade")?.toLowerCase() === "websocket" ?
        acceptLink(room.ctx, "home:" + request.headers.get("x-home")) : new Response("Not found", { status: 404 }),
    message(ws, message) {
      if (typeof message === "string") return answer(ws, message, { props: q => room.propsUpdate(q) });
      const [[name, homes]] = unpack(message);
      if (name !== "events") return;
      for (const [home, value] of homes) if (homeName(home) && !push(home, name, value))
        room.background(calls[name](room.env.ROOM.getByName(homeName(home)), value).catch(() => {}));
    }
  };
}
