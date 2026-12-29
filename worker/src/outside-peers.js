// Remote bodies are a listener-specific view, never Room players. Only public
// fields and committed poses go to browsers. Keep their independent cursors
// through graph refreshes and clear them on a zone change or an ambiguous lease.
import { fenced } from "./linked-zones.js";
import { lookZone, readLook } from "./outside-look.js";
import { seenTogether } from "./protocol.js";

export function outsidePeers(room) {
  const profiles = new Map(), seen = new Map();
  const delivered = new WeakMap(), looks = new WeakMap();
  const send = (p, reset, add, remove, ps, poses) => {
    if (p.held || room.players.get(p.id) !== p) return false;
    const frame = poses ? room.stateOf(poses) : { t: "state", now: Date.now() };
    frame.ps = ps;
    frame.outside = { reset, add, remove };
    return room.send(p.ws, frame);
  };
  function clear(p) {
    delivered.delete(p);
    if (seen.delete(p)) send(p, true, [], [], []);
  }
  return {
    clear,
    cursor(p) { return delivered.get(p) || 0; },
    sees(p, id, generation) {
      return !!generation && profiles.get(id)?.generation === generation &&
        seen.get(p)?.get(id)?.generation === generation && !room.players.has(id);
    },
    reset() { for (const p of seen.keys()) clear(p); },
    install(plan) {
      profiles.clear();
      for (const p of plan.profiles) if ("island:" + p.home !== room.islandName) profiles.set(p.id, p);
    },
    receive(p, rows, cursor) {
      let known = seen.get(p);
      const reset = !known;
      if (reset) seen.set(p, known = new Map());
      const add = [], remove = [], ps = [];
      let poses;
      for (const id of known.keys()) {
        if (profiles.has(id) && !room.players.has(id)) continue;
        known.delete(id);
        remove.push(id);
      }
      for (const row of rows) {
        const actor = profiles.get(row.id);
        if (!actor || room.players.has(row.id) || actor.owner !== row.owner || actor.generation !== row.generation) continue;
        const { id, login, display, body } = actor;
        // A player who has left for another place comes once more, with that place's name.
        const zone = lookZone(row.look);
        if (!seenTogether(p.zone, zone) || fenced(zone, row.x, row.y, row.z)) {
          if (known.delete(id)) remove.push(id);
          continue;
        }
        if (row.look) {
          // Up to one decoded sample per approved profile, shared by all
          // listeners here. Never pass the control row to stateOf.
          let sample = looks.get(actor);
          if (sample?.look !== row.look) {
            const pose = readLook(row.look);
            const bare = row.look.endsWith(";");
            if (!pose || !bare && !!pose.g !== body.startsWith("gorilla:")) continue;
            pose.id = id;
            sample = { look: row.look, pose };
            looks.set(actor, sample);
          }
          (poses ||= []).push(sample.pose);
        }
        const prior = known.get(id);
        if (!prior || prior.generation !== actor.generation || prior.body !== body || prior.zone !== zone ||
            prior.display !== display || prior.login !== login) {
          add.push({ id, login, display, body, generation: actor.generation, zone,
            x: row.x, y: row.y, z: row.z, yaw: row.yaw });
          known.set(id, { generation: actor.generation, login, display, body, zone });
        }
        ps.push(id, row.x, row.y, row.z, row.yaw);
      }
      if ((reset || add.length || remove.length || ps.length) && !send(p, reset, add, remove, ps, poses)) {
        // The page did not get the membership delta either. Rebuild both
        // identity and pose on the next successful home read.
        delivered.delete(p);
        seen.delete(p);
        return 0;
      }
      delivered.set(p, cursor);
      return ps.length / 5;
    }
  };
}
