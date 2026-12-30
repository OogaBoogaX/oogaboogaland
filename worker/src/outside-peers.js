// Remote bodies are a listener-specific view, never Room players. Only public
// fields and committed poses go to browsers. Keep their independent cursors
// through graph refreshes and clear them on a zone change or an ambiguous lease.
import { fenced } from "./linked-zones.js";
import { lookZone, readLook, sameStatus, WELL } from "./outside-look.js";
import { outsideGear } from "./outside-gear.js";
import { seenTogether } from "./protocol.js";

// A sample that draws nothing fits any body.
const fits = (pose, gorilla) => pose.g ? gorilla : !gorilla || !(pose.j || pose.w || pose.sg || pose.r || pose.pet || pose.v);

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
  // What an account wears, to each page here that has them in view and has not been told. A message of its own: a page
  // from before it keeps 32 hats, and these would leave no room for its own home's.
  const gear = outsideGear(room, dress => {
    for (const [p, known] of seen) if (!p.held && room.players.get(p.id) === p)
      for (const [id, row] of dress) {
        const peer = known.get(id);
        if (peer && peer.gear < row.revision && !room.players.has(id) && room.send(p.ws, { t: "outside-equipment", ...row }))
          peer.gear = row.revision;
      }
  });
  function clear(p) {
    delivered.delete(p);
    if (seen.delete(p)) send(p, true, [], [], []);
  }
  return {
    clear,
    cursor(p) { return delivered.get(p) || 0; },
    // How many players of other homes this one's page has in view.
    count(p) { return seen.get(p)?.size || 0; },
    sees(p, id, generation) {
      return !!generation && profiles.get(id)?.generation === generation &&
        seen.get(p)?.get(id)?.generation === generation && !room.players.has(id);
    },
    reset() { for (const p of seen.keys()) clear(p); },
    install(plan) {
      profiles.clear();
      for (const p of plan.profiles) if ("island:" + p.home !== room.islandName) profiles.set(p.id, p);
      gear.keep(profiles);
    },
    receive(p, rows, cursor) {
      let known = seen.get(p);
      const reset = !known;
      if (reset) seen.set(p, known = new Map());
      const add = [], remove = [], ps = [], after = [];
      let poses;
      gear.tick();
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
        let status = WELL, blendTo = null, blendK = 0;
        if (row.look) {
          // Up to one decoded sample per approved profile, shared by all
          // listeners here. Never pass the control row to stateOf.
          let sample = looks.get(actor);
          if (sample?.look !== row.look) {
            const pose = readLook(row.look);
            if (!pose || !fits(pose, body.startsWith("gorilla:"))) continue;
            pose.id = id;
            sample = { look: row.look, pose };
            looks.set(actor, sample);
          }
          (poses ||= []).push(sample.pose);
          status = sample.pose.status || WELL;
          if (sample.pose.blendTo) ({ blendTo, blendK } = sample.pose);
        }
        const prior = known.get(id);
        if (!prior || prior.generation !== actor.generation || prior.body !== body || prior.zone !== zone ||
            prior.display !== display || prior.login !== login) {
          const { gear: _, ...shown } = status;
          add.push({ id, login, display, body, generation: actor.generation, zone,
            x: row.x, y: row.y, z: row.z, yaw: row.yaw, ...(sameStatus(status, WELL) ? {} : shown), ...(blendTo ? { blendTo, blendK } : {}) });
          known.set(id, { generation: actor.generation, login, display, body, zone, status, gear: prior?.gear || 0, blendTo, blendK });
        } else {
          if (prior.blendTo !== blendTo || prior.blendK !== blendK) {
            after.push({ t: "blend", id, to: blendTo, k: blendK });
            prior.blendTo = blendTo; prior.blendK = blendK;
          }
          if (status !== prior.status) {
            const { hp, ko, hand, handTone, handEmoji } = status, was = prior.status;
            if (hp !== was.hp || ko !== was.ko) after.push({ t: "hp", id, v: hp, ko });
            if (hand !== was.hand || handTone !== was.handTone || handEmoji !== was.handEmoji)
              after.push({ t: "hand", id, on: hand, tone: handTone, e: handEmoji });
            prior.status = status;
          }
        }
        const peer = known.get(id), dress = peer.gear < peer.status.gear && gear.get(id, peer.status.gear);
        if (dress) {
          after.push({ t: "outside-equipment", ...dress });
          peer.gear = dress.revision;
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
      for (const message of after) room.send(p.ws, message);
      delivered.set(p, cursor);
      return ps.length / 5;
    }
  };
}
