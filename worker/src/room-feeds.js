// Shared readings: what every page of a room reads on a timer and finds the same (worn looks, HQ rooms, the moderation stamp, the
// contribution stats, Merge Rock's merges and the two casino lobbies), read once by the room and sent over the sockets
// the pages already hold, where each page would otherwise ask the Worker for itself: a request is billed, and what a
// room sends is not. On with `ROOM_FEEDS=1`, which the welcome says (`feeds-v1`); a page the room does not offer them to,
// or that hears nothing back, asks the Worker as before (src/js/room-feeds.js).
//
// A page asks for one by name (`feed { k }`) only when the last one it was sent has grown old. The room answers from the
// reading it holds while that is younger than the kind's `ms`, else reads anew (feed-sources.js) and sends the reading to
// everyone who asked for that kind in the last KEEP_MS, so whichever page's timer comes round first asks for all of them.
// The room keeps no timer or alarm for this and nothing in storage: with nobody asking it reads nothing, and after it has
// slept the next ask starts again. A reading that fails is said (`no`), and not tried again for RETRY_MS.
import { takeToken } from "./protocol.js";

export const FEATURE = "feeds-v1";
export const KEEP_MS = 10 * 60000, RETRY_MS = 15000;
// How long one reading answers for, ms: a little under the age at which a page asks again (its `read(kind, age)`).
export const FEEDS = new Map([["worn", 20000], ["rooms", 13000], ["rooms-v2", 13000], ["decisions", 24000], ["stats", 40000], ["merges", 200000], ["poker", 40000], ["blackjack", 40000]]);
// Asks a second from one page, and at once: a page that opens the casino asks for all it needs together.
const ASK_HZ = 1, ASK_BURST = 12;
// A reading longer than this goes gzipped, as the Worker's own reply would have.
const PACK_AT = 16384;

export const parse = (msg) => FEEDS.has(msg.k) ? { t: "feed", k: msg.k } : null;

const base64 = (bytes) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
};
const pack = async (text) => text.length < PACK_AT ? `"d":${text}`
  : `"z":"${base64(new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()))}"`;

/** One page's ask. `read(kind, room)` resolves to the reading as JSON text. Never rejects: a rejection ends the socket. */
export const message = async (room, p, kind, read) => {
  const now = Date.now();
  if (room.env?.ROOM_FEEDS !== "1" || !takeToken(p.feedBucket ||= { tokens: ASK_BURST, at: now }, ASK_HZ, now, ASK_BURST)) return;
  room.feeds ||= new Map();
  if (!room.feeds.has(kind)) room.feeds.set(kind, { at: -Infinity, body: "", reading: false, askers: new Map() });
  const feed = room.feeds.get(kind);
  const line = () => `{"t":"feed","k":"${kind}","age":${Date.now() - feed.at},${feed.body || '"no":1'}}`;
  feed.askers.set(p.id, now + KEEP_MS);
  if (feed.reading) return;
  if (now - feed.at < (feed.body ? FEEDS.get(kind) : RETRY_MS)) { room.send(p.ws, line()); return; }
  feed.reading = true;
  try { feed.body = await pack(await read(kind, room)); } catch { feed.body = ""; }
  feed.reading = false;
  feed.at = Date.now();
  const text = line();
  for (const [id, until] of feed.askers) {
    const q = room.players.get(id);
    if (q && until > feed.at) room.send(q.ws, text); else feed.askers.delete(id);
  }
};
