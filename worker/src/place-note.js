// A signed note of a mainland or supported bridge position. The page keeps it (net.js) and hands it back
// with its next connection, so a reload, a deploy or a lost Room starts that player there instead of at the spawn.
// Nothing about the player is stored for it here: only the directory's one signing key. The note names no account, but
// its signature covers the account it was given to. It proves the player stood there within KEEP, not that they left
// last from there, so a Room that still has the player's record goes by that instead.
import { sameString, toBase64Url } from "./crypto.js";
import { seatCommand } from "./socket-home.js";
import { hqPrivate } from "./hq-fence.js";

const KEEP = 86400000;
// How long notes wait after the directory failed to answer, so that a crowd does not keep asking it.
const PAUSE = 5000;
const NOTE = /^\d{13}(?:_-?\d+(?:\.\d+)?){7}~[\w-]{43}$/;
const round = n => +n.toFixed(3);

export function placeNotes(room) {
  let key = null, resume = 0;
  // One call to the directory each time this object starts, which everybody who needs the key waits for.
  async function ask() {
    const r = await seatCommand(room.env, { op: "socketPlaceKey" });
    if (r.ok) return crypto.subtle.importKey("raw", new TextEncoder().encode(r.value), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    key = null;
    resume = Date.now() + PAUSE;
    return null;
  }
  async function signature(id, text) {
    const signer = await (key ??= ask());
    return signer && toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", signer, new TextEncoder().encode(id + ":" + text))));
  }
  return {
    // Called as the Room saves a pose, once a second at most and once more when the player stops.
    async give(p) {
      const a = p.outsideAnchor;
      if (!a || a.ashore || hqPrivate(a.x, a.y, a.z) || p.zone !== "outside" && !room.authority.onDeck(p)) return;
      const at = [a.x, a.y, a.z, a.yaw, a.fuel ?? 1].map(round).concat(a.recovering ? 1 : 0, a.nextTravel || 0).join("_");
      if (p.placeNoted === at || !key && Date.now() < resume) return;
      p.placeNoted = at;
      const text = Date.now() + "_" + at, sign = await signature(p.id, text);
      if (!sign) p.placeNoted = "";
      else if (room.players.get(p.id) === p) room.send(p.ws, { t: "place", note: text + "~" + sign });
    },
    // Before the Room makes a record for `who`. It decides where they start, so it asks during a pause too. A note that is absent, old, altered or another account's changes nothing.
    async take(who, note) {
      if (typeof note !== "string" || note.length > 200 || !NOTE.test(note)) return;
      const [text, sign] = note.split("~"), [at, x, y, z, yaw, fuel, recovering, nextTravel] = text.split("_").map(Number);
      if (at <= Date.now() - KEEP || !sameString(sign, await signature(who.id, text))) return;
      room.authority.place(who, { x, y, z, yaw }, { fuel, recovering: !!recovering, nextTravel });
      if (who.outsideAnchor) who.placeAt = at;
    }
  };
}
