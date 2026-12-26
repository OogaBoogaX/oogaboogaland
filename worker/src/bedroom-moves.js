// Binding-only commits run on the island. The privacy controller owns the
// admitted set and the safe return to the hall. Never trust a client list.
import { changeRoom, insideBedroom } from "./main-room.js";
import { editing, editLayout } from "./bedroom-layouts.js";
import { personalArt, refreshOtherDoors } from "./bedroom-features.js";
import { pilot } from "./bedroom-laptop.js";
import * as protocol from "./protocol.js";

const { interiors } = protocol;
const occupied = (room, key, item) => {
  if (interiors?.occupied(room, key, item)) return true;
  // A seat decision started before the input gate may still be awaiting D1.
  for (const p of room.players.values())
    if (p.interiorBusy?.key === key && item === "worktop" && p.interiorBusy.i === 16) return true;
  return false;
};
const admitted = (room, p, key) => p && p.body && p.inHub && !p.held && p.visible &&
  insideBedroom(key, p) && room.bedrooms?.rooms.get(key)?.owner === p.id && room.bedrooms.occupants(key).includes(p.id);

const intersects = (r, p, parts) => {
  const x = -p.x * r.cos - p.z * r.sin;
  const z = p.x * r.sin - p.z * r.cos - r.radius;
  return parts.some(b => !b.access && globalThis.BL.roomPlacement.covers(b, x, z, 0.38));
};
const clear = (room, key, ids) => {
  for (const p of room.players.values()) {
    if (ids && !ids.includes(p.id)) continue;
    if (p.interior?.key === key || p.interiorBusy?.key === key) interiors?.leave(room, p);
  }
  room.bedrooms?.evacuate(key, ids);
};
const changed = (room, key) => {
  // Announce a committed change, never the editor's draft or slot names.
  for (const id of room.bedrooms?.occupants(key) || [])
    room.send(room.players.get(id).ws, { t: "bedroom-changed", key });
  room.feeds?.delete("rooms");
};
// A different design can have identical public decor. Refresh its circuits
// and mechanisms even after evacuation has emptied the admitted set.
const replaced = (room, key) => {
  room.refreshBedroomLighting?.(key, true);
  interiors?.refreshLayout?.(room, key);
  changed(room, key);
};

// Evacuate both doors even if the new owner's guest list would admit a
// former occupant. Never carry furniture, seats or lighting over a swap.
export const transferred = async (room, keys) => {
  for (const key of keys) clear(room, key);
  await room.bedrooms?.refresh();
  for (const key of keys) replaced(room, key);
};

export const commitAndRefresh = async (room, id, body) => {
  const result = await room.ctx.blockConcurrencyWhile(() => commit(room, id, body));
  if (result && (body.action === "move" || body.action === "accept"))
    await refreshOtherDoors(room, [body.source, body.room]);
  return result;
};

// The input gate covers the occupancy decision, conditional D1 commit,
// relocation and admission refresh. A losing write never expels anyone.
export const commit = async (room, id, body) => {
  if (!editing(room.env)) return null;
  const { action, item, room: key, source, operation } = body;
  const gates = room.bedrooms;
  // The standalone loopback editor has no privacy or relocation service.
  // It can save in isolation, never while another player could be affected.
  if (!gates && room.players.size > (room.players.has(id) ? 1 : 0)) return null;
  if (action === "move" || action === "accept") {
    // Already inside the island input gate. Stage 1's external caller
    // refreshes by RPC, but waiting on ourselves would stall this transfer.
    if (!await changeRoom(room.env, id, body, false)) return null;
    await transferred(room, [source, key]);
    return true;
  }
  if (action !== "layout") return null;
  const placing = operation === "place" || operation === "resolve" || operation === "arrange";
  const items = operation === "arrange" ? Object.keys(body.changes || {}) : [item];
  if (placing) {
    const p = room.players.get(id);
    if (gates && !admitted(room, p, key) || !items.length) return null;
    for (const id of items) if (typeof id !== "string" || !Object.hasOwn(globalThis.BL.roomPlacement.home, id) ||
        occupied(room, key, id)) return null;
  }
  const laptop = pilot(room.env, id);
  const write = () => editLayout(room.env.DB, id, { ...body, action: operation }, laptop, personalArt(room.env));
  const state = placing && interiors ? await interiors.withLayoutEdit(room, key, items, write) : await write();
  if (!state) return null;
  const live = !state.retained && state.active === body.index;
  const replacing = operation === "select" || operation === "restore" || operation === "resolve" && live;
  if (replacing) {
    clear(room, key);
    await gates?.refresh();
    replaced(room, key);
    return state;
  }
  if (placing && gates && live) {
    const slot = state.slots[state.active];
    const { footprint, defaults, simpleStudy, studyPlacements } = globalThis.BL.roomPlacement;
    const simple = simpleStudy(slot.base, laptop);
    const placed = simple ? studyPlacements(slot.base, slot.placements, key) : slot.placements;
    const parts = [], initial = defaults(slot.base, key, simple);
    for (const id of items) if (id !== "rug")
      parts.push(...footprint(id, placed[id] || initial[id], slot.base, simple));
    const r = gates.rooms.get(key);
    const affected = gates.occupants(key).filter(actor => intersects(r, room.players.get(actor), parts));
    if (affected.length) clear(room, key, affected);
  }
  // The circuit subscription is tied to the library version, even if only
  // an inactive slot was deleted and the visible design stayed the same.
  room.refreshBedroomLighting?.(key, false);
  // Only deleting a slot before the active design shifts its index. Keep
  // seats attached to that design without exposing its index in the feed.
  if (operation === "delete" && body.index <= state.active) interiors?.refreshLayout?.(room, key, state.active);
  if (placing && live) changed(room, key);
  return state;
};
