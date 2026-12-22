// A signed note of where a numbered Room last accepted a player outside. The page keeps it (net.js) and hands it back
// with its next connection, so a reload, a deploy or a lost Room starts that player there instead of at the spawn.
// Nothing about the player is stored for it here: only the directory's one signing key. The note names no account, but
// its signature covers the account it was given to. It proves the player stood there within KEEP, not that they left
// last from there, so a Room that still has the player's record goes by that instead.
import { sameString, toBase64Url } from "./crypto.js";
import { seatCommand } from "./socket-home.js";

const KEEP = 86400000;
const NOTE = /^\d{13}(?:_-?\d+(?:\.\d+)?){7}~[\w-]{43}$/;
const round = n => +n.toFixed(3);

export function placeNotes(room) {
  let key = null;
  // One call to the directory each time this object starts. A failed one is asked again with the next note.
  async function signature(id, text) {
    if (!key) {
      const r = await seatCommand(room.env, { op: "socketPlaceKey" });
      if (!r.ok) return null;
      key = await crypto.subtle.importKey("raw", new TextEncoder().encode(r.value), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    }
    return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(id + ":" + text))));
  }
  return {
    // Called as the Room saves a pose, once a second at most and once more when the player stops.
    async give(p) {
      const a = p.outsideAnchor;
      if (!a || p.zone !== "outside") return;
      const at = [a.x, a.y, a.z, a.yaw, a.fuel ?? 1].map(round).concat(a.recovering ? 1 : 0, a.nextTravel || 0).join("_");
      if (p.placeNoted === at) return;
      p.placeNoted = at;
      const text = Date.now() + "_" + at, sign = await signature(p.id, text);
      if (!sign) p.placeNoted = "";
      else if (room.players.get(p.id) === p) room.send(p.ws, { t: "place", note: text + "~" + sign });
    },
    // Before the Room makes a record for `who`. A note that is absent, old, altered or another account's changes nothing.
    async take(who, note) {
      if (typeof note !== "string" || note.length > 200 || !NOTE.test(note)) return;
      const [text, sign] = note.split("~"), [at, x, y, z, yaw, fuel, recovering, nextTravel] = text.split("_").map(Number);
      if (at <= Date.now() - KEEP || !sameString(sign, await signature(who.id, text))) return;
      room.authority.place(who, { x, y, z, yaw }, { fuel, recovering: !!recovering, nextTravel });
    }
  };
}
