// Which voices a listener receives when the room allows more than it plays at once (`net.state.voiceNearest`, from
// `VOICE_NEAREST` on the Worker). Pure: voice.js gives the ids the room allows and the distance to each. The room still
// decides whom a page may hear, and every other player is still seen.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // Someone new must be this much nearer than a voice chosen last time, so two players at one distance never trade places.
  const KEEP = 0.8;

  /** The ids of `ids` left out: all but those `always` names and the `limit` nearest others. `distance` is Infinity for
   *  someone with no known place, and they come last. `chosen` holds whoever was not left out last time. */
  const leaveOut = (ids, limit, always, distance, chosen) => {
    const rows = [];
    for (const id of ids) if (!always(id)) {
      const held = chosen.has(id), d = distance(id);
      rows.push({ id, held, d: held ? d * KEEP : d });
    }
    if (rows.length <= limit) return new Set();
    rows.sort((a, b) => (a.d === b.d ? 0 : a.d - b.d) || b.held - a.held || a.id - b.id);
    return new Set(rows.slice(limit).map((row) => row.id));
  };

  BL.voiceNearest = { leaveOut };
})();
