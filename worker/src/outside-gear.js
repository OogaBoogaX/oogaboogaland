// What players on other homes wear. Their look names the revision of it alone (outside-look.js); the hat and wardrobe are
// read from D1 once for each, however many pages here have the player in view.
import { equipmentEnabled } from "./equipment-model.js";
import { readLooks } from "./equipment-store.js";

const RETRY = 5000, BATCH = 50;

/** `tell(rows)` is called with what a read brought, by account id. */
export function outsideGear(room, tell) {
  const rows = new Map(), wanted = new Map();
  let busy = false, due = 0;
  async function read() {
    busy = true;
    // Whoever else the same view asks for goes in the same query.
    await null;
    try {
      const asked = [...wanted].slice(0, BATCH), found = new Map();
      for (const row of await readLooks(room.env.DB, asked.map(([id]) => id))) if (wanted.has(row.id)) found.set(row.id, row);
      for (const [id, row] of found) {
        rows.set(id, row);
        if (row.revision >= wanted.get(id)) wanted.delete(id);
      }
      // A choice cleared or not yet readable is asked for again with the rest, not in a loop.
      // One changed again meanwhile is asked for at once.
      due = asked.some(([id, revision]) => wanted.get(id) === revision) ? Date.now() + RETRY : 0;
      if (found.size) tell(found);
    } catch { due = Date.now() + RETRY; }
    finally {
      busy = false;
      tick();
    }
  }
  function tick() {
    if (!busy && wanted.size && Date.now() >= due) room.background(read());
  }
  return {
    tick,
    /** What the account wears at that revision or a later one, or null while it is read. */
    get(id, revision) {
      const row = rows.get(id);
      if (row?.revision >= revision) return row;
      if (equipmentEnabled(room.env) && !(wanted.get(id) >= revision)) {
        wanted.set(id, revision);
        tick();
      }
      return null;
    },
    keep(ids) {
      for (const map of [rows, wanted]) for (const id of map.keys()) if (!ids.has(id)) map.delete(id);
    }
  };
}
