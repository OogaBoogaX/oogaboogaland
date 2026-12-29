// Only the island room grants a chair. Its accepted player poses are the tow input,
// so a page can neither place furniture directly nor move another player's chair.
import "../../src/js/outlook-chairs.js";
const chairs = globalThis.BL.outlookChairs;

export const parse = ({ i, mode }) => Number.isInteger(i) && i >= 0 && i < chairs.homes.length &&
  (mode === "drag" || mode === "sit" || mode === "drop") ? { t: "outlook", i, mode } : null;

// One socket carries the layout across hibernation. Transfer it before that
// socket leaves. No database write, idle timer or copy per spectator.
export function restore(room, now) {
  if (room.aquarium) return;
  for (const p of room.players.values()) if (p.outlook) {
    room.chairKeeper = p;
    room.chairs = p.outlook;
    for (const s of room.chairs) if (s.owner) {
      const owner = room.players.get(s.owner);
      if (owner) owner.chair = s;
      else chairs.release(s, now);
    }
    return;
  }
  room.chairs = chairs.create();
}
function publish(room, p, s) {
  if (!room.chairKeeper) {
    room.chairKeeper = p;
    p.outlook = room.chairs;
  }
  room.saveLater(room.chairKeeper);
  room.broadcast({ t: "outlook", seat: s });
}
export function deadline(room) {
  let next = Infinity;
  if (room.chairKeeper) for (const s of room.chairs) if (s.returnAt) next = Math.min(next, s.returnAt);
  return next;
}
export function settle(room, now) {
  if (deadline(room) > now) return;
  const blocked = home => {
    for (const p of room.players.values()) if (p.visible && p.inHub && p.body &&
        Math.abs(p.y - home.floor) < 1.6 && Math.hypot(p.x - home.x, p.z - home.z) < 1.25) return true;
    return false;
  };
  for (const s of room.chairs) if (s.returnAt && s.returnAt <= now) {
    const count = chairs.settle(s, room.chairs, now, blocked);
    if (count) publish(room, room.chairKeeper, s);
    else room.saveLater(room.chairKeeper);
    if (count === 2) publish(room, room.chairKeeper, room.chairs[s.i ^ 1]);
  }
}
export function leave(room, p, disconnect = false, now = Date.now()) {
  if (!room.chairs) return;
  if (p.chair) {
    const s = p.chair;
    p.chair = null;
    chairs.release(s, now);
    publish(room, p, s);
    if (s.returnAt) room.later(room.scheduleAlarm());
  }
  if (disconnect && room.chairKeeper === p) {
    room.chairKeeper = null;
    delete p.outlook;
    for (const next of room.players.values()) if (next !== p && !next.held) {
      next.outlook = room.chairs;
      room.chairKeeper = next;
      room.saveLater(next);
      return;
    }
    // With no socket to own the return alarm, start the next visit at home,
    // just as a fresh room would after hibernation.
    room.chairs = chairs.create();
  }
}
export function command(room, p, msg) {
  if (!room.chairs) return;
  const s = room.chairs[msg.i];
  if (msg.mode === "drop") {
    if (s.owner === p.id) leave(room, p, false, p.seenAt);
    return;
  }
  if (p.cabinet || !p.inHub || !p.visible || !p.body || p.body.startsWith("gorilla:") || p.ko ||
      p.chair || p.seenAt < p.chairAfter ||
      !chairs.take(s, p.id, msg.mode, p.x, p.y, p.z, room.chairs)) {
    room.send(p.ws, { t: "outlook", refused: msg.i });
    return;
  }
  p.chair = s;
  p.chairAfter = p.seenAt + 150;
  publish(room, p, s);
}
export function pose(room, p) {
  const s = p.chair;
  if (!s) return;
  if (s.mode === "sit") {
    if (Math.abs(p.y - chairs.homes[s.i].floor) > 1.4 || Math.hypot(p.x - s.x, p.z - s.z) > 1.65) leave(room, p, false, p.seenAt);
    return;
  }
  const x = s.x, z = s.z, ry = s.ry;
  // A blocked step keeps the last legal pose. Only a genuine departure
  // (a warp out of reach, for instance) ends the claim without a drop.
  if (chairs.departed(s, p.x, p.y, p.z)) return leave(room, p, false, p.seenAt);
  // A reversed grip arrives as a pose at the old chair facing back down
  // the path. Allow for the distance walked between network poses.
  const swap = Math.cos(p.yaw - s.ry - s.grip) < -0.5 && Math.hypot(p.x - x, p.z - z) <= s.length + 0.05;
  if (swap ? !chairs.reverse(s, room.chairs, p.x, p.z, p.yaw) : !chairs.tow(s, room.chairs, p.x, p.z)) return;
  if (s.x !== x || s.z !== z || s.ry !== ry) publish(room, p, s);
}
