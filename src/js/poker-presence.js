// The Ember Den's seating rule: which chair a remote player's sent position is, and which remote each chair is
// honoured for. It reads a seat's occupancy, `bot`, `name` and `id` and a remote's `id`, `display`, `login`, `zone`, `body` and
// position, nothing else, and it allocates nothing, so the scene can run it every frame.
(() => {
  "use strict";
  const BL = window.BL;
  // Remote poses send the hip height less the standing leg length. On the current chairs the longest
  // shins put the soles at 0.030 m. Allow for pose rounding, keeping feet on the floor outside the range.
  const MIN_CHAIR_Y = 0.02, CHAIR_Y = 0.18, RADIUS = 0.5, BAND = 0.1, R2 = RADIUS * RADIUS;
  // For one release, a page from before the Ooga-scale chairs still reads as seated: it sends soles at OLD_CHAIR_Y on
  // its own chair ring, 6 by 4.2 m round the same tables at the old even angles, and chair s there is chair s here.
  // This page sends only the new height. Remove both with the next release.
  const OLD_CHAIR_Y = 0.45;
  const OLD_SEATS = Object.freeze(Array.from({ length: 9 }, (_, i) => {
    const a = -Math.PI / 2 + 0.55 + i * (Math.PI * 2 - 1.1) / 8;
    return Object.freeze({ x: Math.cos(a) * 6, z: Math.sin(a) * 4.2 });
  }));
  // `table * seats.length + seat` for a position on a chair's spot at chair height, or -1.
  const seatAt = (tables, seats, x, y, z) => {
    for (let t = 0; t < tables.length; t++) {
      const feet=y-(tables[t].y || 0);
      const chairs=feet>=MIN_CHAIR_Y && feet<=CHAIR_Y+BAND ? seats : Math.abs(feet-OLD_CHAIR_Y)<=BAND ? OLD_SEATS : null;
      if(!chairs)continue;
      const tx = x - tables[t].x, tz = z - tables[t].z;
      for (let s = 0; s < seats.length; s++) {
        const dx = tx - chairs[s].x, dz = tz - chairs[s].z;
        if (dx * dx + dz * dz <= R2) return t * seats.length + s;
      }
    }
    return -1;
  };
  // A hosted seat carries its player's name as the server took it at their first join, up to 32 characters (their
  // display name, else their login), and a table seen only in the summary carries a label ("Player 3") for every
  // person; a name that is empty or missing never matches.
  const LABEL = /^Player [1-9]$/;
  const named = (name, rec, summary) => {
    if (typeof name !== "string" || !name) return false;
    if (summary && LABEL.test(name)) return true;
    return !!rec.display && (name === rec.display || name.length === 32 && rec.display.length > 32 && rec.display.startsWith(name)) || !!rec.login && name === rec.login;
  };
  // `input.remotes` is walked with `forEach` (the room's Map, or an array), never an iterator, through the one
  // `consider` made here, which reads the call's input and owner from these two while `resolve` runs.
  let cur = null, into = null;
  const consider = (rec) => {
    if (rec.zone !== cur.zone || !rec.body) return;
    const k = seatAt(cur.tables, cur.seats, rec.x, rec.y, rec.z);
    if (k < 0) return;
    const n = cur.seats.length, t = (k / n) | 0, seat = cur.seatOf(t, k % n);
    // Live, only a human seat that is not the visitor's and carries the remote's name, or at a table this page only
    // sees in the lobby's summary (`followed` is the one it follows) a seat named by its label alone or one the summary
    // has not yet shown taken; or an NPC's who is out of the hand (`npcIdle`), whose chair the remote has just sat down in; practising, only a chair this page has empty.
    if (cur.live ? !seat ? !(cur.followed >= 0 && t !== cur.followed) : seat.bot ? !(cur.npcIdle && cur.npcIdle(t, k % n)) : seat.id === cur.heroId || !(seat.login && seat.login === rec.login) && !named(seat.name, rec, t !== cur.followed) : seat) return;
    if (!into[k] || rec.id < into[k].id) into[k] = rec;
  };
  const resolve = (input, owner) => {
    for (let i = 0; i < owner.length; i++) owner[i] = null;
    cur = input; into = owner;
    input.remotes.forEach(consider);
    cur = into = null;
    return owner;
  };
  // 0 standing (at no chair), 1 seated (the chair's owner), 2 hidden (at a chair someone else owns).
  const stateOf = (tables, seats, owner, remote) => {
    const k = seatAt(tables, seats, remote.x, remote.y, remote.z);
    return k < 0 ? 0 : owner[k] === remote ? 1 : 2;
  };
  // Beyond the full rig pool only a chair with a figure of its own can
  // replace the sitter. Practice and a late summary can leave it empty.
  const overflowVisible = (input, owner, rec, places, models) => {
    const n = input.seats.length, k = seatAt(input.tables, input.seats, rec.x, rec.y, rec.z);
    if (k >= 0) return owner[k] === rec && !input.seatOf((k / n) | 0, k % n);
    const chair = BL.blackjackTable.nearChair(places, rec.x, rec.z, .3, rec.y);
    if (chair < 0) return true;
    const seats = BL.blackjackRules.SEATS, i = (chair / seats) | 0;
    const feet = rec.y - (places[i].y || 0);
    return feet < MIN_CHAIR_Y || feet > CHAIR_Y + BAND || !models[i].occupied(chair % seats);
  };
  // Spend the finite body pool on the visible bank, nearest first. Give an
  // incumbent two metres of slack so neighbours at the cutoff keep their rigs.
  const nearby = (limit, listener, camera = null, worldY = null) => {
    const people = [], range = new Float64Array(limit);
    return (remotes, bodies, visible) => {
      const eye = listener();
      const fx = camera ? camera.target.x-camera.position.x : 0, fz = camera ? camera.target.z-camera.position.z : 0;
      const forward = Math.hypot(fx,fz);
      people.length = 0;
      for (const rec of remotes.values()) {
        if (!rec.body || !visible(rec)) continue;
        const x = rec.x-eye.x, y = (worldY ? worldY(rec.x, rec.y, rec.z) : rec.y)-eye.y, z = rec.z-eye.z, d2 = x*x+y*y+z*z;
        let j = people.length;
        // Even with the incumbent allowance a distant arrival cannot make the cut.
        if (j === limit && d2 >= (range[j-1]+2)**2) continue;
        const distance = Math.sqrt(d2);
        // At similar range prefer a distant guest ahead. Leave the nearest
        // tables alone and fade the penalty through turns and overhead views.
        const behind = distance > 10 && forward > .01
          ? Math.min(1,(distance-10)*.2)*Math.max(0,-(x*fx+z*fz)/(distance*Math.max(1,forward))) : 0;
        const d = distance + 4*behind - (bodies.has(rec.id) ? 2 : 0);
        if (j === limit && d >= range[j-1]) continue;
        while (j && d < range[j-1]) {
          if (j < limit) { people[j] = people[j-1]; range[j] = range[j-1]; }
          j--;
        }
        people[j] = rec; range[j] = d;
      }
      return people;
    };
  };
  BL.pokerPresence = Object.freeze({ nearby, CHAIR_Y, OLD_CHAIR_Y, OLD_SEATS, RADIUS, BAND, seatAt, resolve, stateOf, overflowVisible });
})();
