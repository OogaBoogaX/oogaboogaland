// The zones whose players the movement link carries between numbered homes (island-motion.js), and what a position in
// each means. The link's own label stays `outside` whatever the zone: a player keeps one membership everywhere, and the
// zone travels with their pose (outside-look.js). Who sees whom is `seenTogether`'s, in protocol.js.
import { BLEND } from "./protocol.js";
import { STUDIO_ZONE } from "./studio-policy.js";
import { hqPrivate } from "./hq-fence.js";
import "../../src/js/zone-map.js";

export const LANDS = new Set(["outside", "between", "rainforest", "rainforest-under", "bifrost", "repos", "disc", "mirror",
  "lab", "factory", "dsb", "byzantine-keep", "btcu"]);
const landOf = zone => zone.startsWith("dsb-") ? "dsb" : BLEND.group(zone);

/** Whether a home links players in `zone`. The destinations with a Room of their own (socket-home.js) are not here.
 *  `UNLINKED_LANDS` names lands to leave out, with commas. The island itself always is linked. */
export function linkedZone(zone, env) {
  if (zone === "outside") return true;
  const land = landOf(zone);
  return zone !== STUDIO_ZONE && LANDS.has(land) && !(env?.UNLINKED_LANDS || "").split(",").includes(land);
}

/** Whether positions in `zone` are in coordinates of its own, not the island scene's. */
export const ownFrame = zone => typeof zone === "string" && linkedZone(zone) &&
  (zone.includes(".") || zone.startsWith("dsb-") || zone === "byzantine-keep" || zone === "btcu");

/** HQ's rock stands in the island scene alone: the same numbers in another land are open ground or sea. */
export const fenced = (zone, x, y, z) => !ownFrame(zone) && hqPrivate(x, y, z);

/** What to add to a position in `zone` for its scene's own coordinates (Valhodl and university areas report from their middles). */
export const offsetOf = globalThis.BL.zoneMap.offsetOf;
