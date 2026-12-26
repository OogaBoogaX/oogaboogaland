// The detached preview serializes this adapter into the built page.
// Node checks and visitors use the very same controller.
import "../src/js/room-art.js";

export const roomActions = (data, nodes, reduced) => globalThis.BL.roomArt.actionsFor(data, nodes, reduced);
