// One accepted block lights the three fixtures from the hourglass to the vault.
// Geometry and scratch are shared across frames. Each visitor selects their own visible detail.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene, P = BL.pokerModels;
  const DURATION = 15000;
  const ramp = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const reflection = M.cached(() => {
    const g = M.panel({ w: 1, h: 1, tilesX: 1, tilesY: 1, color: "#ffab50", emissive: .8 });
    g.castShadow = false;
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
    const pen = canvas.getContext("2d"), glow = pen.createRadialGradient(32,32,0,32,32,32);
    glow.addColorStop(0,"#ffd599"); glow.addColorStop(.32,"rgba(255,170,65,.76)");
    glow.addColorStop(.72,"rgba(246,109,24,.22)"); glow.addColorStop(1,"rgba(246,109,24,0)");
    pen.fillStyle = glow; pen.fillRect(0,0,64,64);
    g.imageSurface = { rect: [-.5,-.5,1,1], fallback: () => canvas, cutout: true, soft: true, blend: "add", bright: .24 };
    return g;
  });
  const chipEdge = M.cached(() => M.merge(P.geometry().chip, M.lathe({
    segments: 24, color: "#ffc270", emissive: .84, profile: [[.171,.036],[.171,.049],[.163,.0555]]
  })));
  const patch = (parent,x,y,z,width,length,floor = true) => {
    const n = S.createNode({geometry:reflection(),position:{x,y,z}});
    if (floor) n.rotation.x = -Math.PI/2;
    n.scale.x = width; n.scale.y = length; n.visible = false;
    S.addChild(parent,n); return n;
  };
  const intensity = (node, value) => {
    node.visible = value > .002;
    node.smokeOpacity = value;
  };
  // A single ring of gold links shared by every table. The links sit just above the leather welt.
  const links = M.cached(() => {
    const g = M.geometry(), gold = BL.math.hexToRgb("#ffc266"), ivory = BL.math.hexToRgb("#fff1bd");
    g.castShadow = false;
    const point = (a, r) => M.pushVert(g, (P.RAIL_A+r)*Math.cos(a), P.RAIL_TOP+.004, (P.RAIL_B+r)*Math.sin(a));
    const step = Math.PI/32;
    for (let i = 0; i < 64; i++) {
      const a = step*i, b = a+step*.87, jewel = i % 8 === 0;
      const indices = jewel
        ? [point(a,0), point((a+b)/2,-.075), point(b,0), point((a+b)/2,.075)]
        : [point(a,-.018), point(b,-.018), point(b,.018), point(a,.018)];
      M.face(g, indices, jewel ? ivory : gold, { emissive: 1 });
    }
    return g;
  });
  // Only shown, paid hands qualify. Card ids run deuce through ace in each suit.
  // A royal on the board counts once at a split table, too.
  const royal = (s, j) => {
    const seat = s.seats[j];
    if (!s.result?.revealed || !seat?.inHand || seat.folded || s.board.length !== 5) return false;
    for (let suit = 0; suit < 4; suit++) {
      let mask = 0;
      for (let k = 0; k < 7; k++) {
        const c = k < 5 ? s.board[k] : seat.cards?.[k-5];
        const rank = c - 13*suit - 8;
        if (Number.isInteger(c) && rank >= 0 && rank < 5) mask |= 1 << rank;
      }
      if (mask === 31) return true;
    }
    return false;
  };
  const evening = (room, lite) => {
    const root = room.hall.root, fans = [], pools = [], power = new Float32Array(room.tables.length);
    if (!lite) {
      const pair = BL.pokerFloor.entrancePair(), x = BL.pokerFloor.COIN_X;
      // Canvas sorts whole stone faces by centroid, which cuts coplanar coin decals in half.
      // WebGL keeps the mirrored bay centres, with the lettering facing the entrance.
      for (const side of [1,-1]) for (let i = 0; i < 5; i++) {
        const n = S.createNode({ geometry: pair, position: { x: 0, y: BL.pokerFloor.Y+.008, z: side*(24-4*i) }, sightHidden: true });
        n.glow = .69; S.addChild(root,n); fans.push(n);
      }
      for (const side of [-1,1]) pools.push(patch(root,side*x,.037,0,2.2,5));
    }
    const ring = S.createNode({ geometry: links(), sightHidden: true });
    ring.visible = false; S.addChild(root,ring);
    const spill = lite ? null : patch(root,0,.035,0,3.6,5.2);
    const centre = lite || !room.hall.compass ? null : patch(root,0,.038,0,7.8,7.8);
    let arrival = 0, winner = -1, age = 0, duration = 2.8, last = 0, midnight = 0;
    // No replay on entry, resume or a clock correction. The room shares UTC midnight.
    const clock = now => {
      const crossed = last > 0 && now > last && now-last < 2000 && Math.floor(now/86400000) > Math.floor(last/86400000);
      last = Math.max(last,now);
      if (crossed) midnight = 9;
      return crossed;
    };
    const celebrate = (i, special = false) => {
      duration = special ? 5.6 : 2.8;
      const p = room.tables[i].root.position;
      winner = i; age = 0;
      ring.position.x = p.x; ring.position.z = p.z;
      if (spill) { spill.position.x = p.x*.67; spill.position.z = p.z; }
    };
    let lit = true;
    const update = (dt, entering, calm, hall, blockAge = Infinity, record = 0, jubilee = 0) => {
      midnight = hall ? Math.max(0,midnight-dt) : 0;
      const night = ramp((9-midnight)/2)*ramp(midnight/3);
      const gala = hall ? Math.max(record,jubilee,night) : 0;
      const block = hall ? ramp(blockAge/900)*ramp((5600-blockAge)/2400) : 0;
      const pulse = Math.max(gala,block);
      if (room.hall.compass) {
        room.hall.compass.glow = .86+1.12*pulse;
        room.hall.pedestal.glow = .84+.82*pulse;
      }
      if (centre) intensity(centre,hall ? .22+.34*pulse : 0);
      if (arrival < 4 || block || gala || lit) {
        arrival = entering && !calm && hall ? Math.min(4,arrival+dt) : 4;
        lit = arrival < 4 || pulse > 0;
        const u = arrival < 4 ? arrival/4 : Math.min(1,blockAge/2800);
        const z = 27-22*ramp(u), strength = calm || !hall ? 0 : ramp(u*6)*ramp((1-u)*6);
        for (const n of fans) n.glow = .69+.48*gala+.22*block+strength*.61*ramp(1-Math.abs(n.position.z-z)/4);
        for (const n of pools) { n.position.z = z; intensity(n,.19*strength); }
      }
      for (let i = 0; i < power.length; i++) power[i] = calm || !hall ? 0 : Math.max(0,power[i]-dt*.65);
      if (winner < 0) return;
      age += dt;
      const strength = hall ? ramp(age/.38)*ramp((duration-age)/1.45) : 0;
      ring.visible = hall && age < duration;
      ring.glow = calm ? .82 : .55+1.4*strength;
      if (spill) intensity(spill,calm ? 0 : .4*strength);
      if (!calm) power[winner] = Math.max(power[winner],strength*.84);
      if (!ring.visible) winner = -1;
    };
    return { update, celebrate, power, clock, get night() { return midnight ? ramp((9-midnight)/2)*ramp(midnight/3) : 0; } };
  };
  const create = room => {
    const fixtures = new Float32Array(3), tables = new Float32Array(room.tables.length);
    const surfaces = room.tables.map(table => ({
      felt: patch(table.root,0,P.FELT_Y+.006,0,1.85,.94),
      rail: patch(table.root,0,P.RAIL_TOP+.003,0,.46,.065),
      brass: patch(table.pinstripe,0,P.FELT_Y+.008,0,.26,.023),
      marble: patch(room.hall.root,table.root.position.x*.66,.035,table.root.position.z,2.7,5)
    }));
    const vault = patch(room.hall.vaultDoor,0,2.35,.76,1.15,3.65,false);
    const originalChip = room.tables[0].chips[0].geometry, brightChip = chipEdge();
    let seed = 0, startTime = -Infinity, height = 0, hash = "", active = false;
    const start = (now, value) => { startTime = now; height = value; hash = ""; seed = value >>> 0; };
    const update = (now, elapsed, calm, narrow, salon, camera, watched) => {
      const age = Math.max(0, now-startTime), on = age < DURATION;
      if (!on && !active) {
        for (const n of room.sparkle) n.glow = .92 + (calm ? 0 : .12*Math.sin(elapsed*.78+n.ring*1.7+n.fixture));
        return;
      }
      active = on;
      // A socket header and a REST header can arrive in either order. Accept only this height's hash.
      if (on && !hash) {
        const socket = BL.mempool.state, chain = BL.chain.snapshot;
        hash = (socket.height === height && socket.tipHash) || (chain.height === height && chain.tipHash) || "";
        if (hash) seed = BL.math.fnv1a(hash) >>> 0;
      }
      const firstBank = seed & 1, cut = (seed >>> 1) & 3;
      const settle = ramp((DURATION-age)/(calm ? 2700 : 2100));
      for (let i = 0; i < 3; i++) {
        const delay = calm ? 0 : (2-i)*850;
        fixtures[i] = salon < 0 ? ramp((age-delay)/(calm ? 1300 : 500)) * settle : 0;
      }
      for (const n of room.sparkle) {
        const rise = calm ? 1 : ramp((age-(2-n.fixture)*850-((n.ring+cut)&3)*95)/320);
        const power = rise * fixtures[n.fixture];
        n.geometry = power > .008 ? n.amber : n.prism;
        n.glow = .92 + (calm ? 0 : .12*Math.sin(elapsed*.78+n.ring*1.7+n.fixture)) + 1.7*power;
      }
      const eye = camera.position, fx = camera.target.x-eye.x, fy = camera.target.y-eye.y, fz = camera.target.z-eye.z;
      let bestRay = -1, bestScore = -Infinity, nearest = watched, nearDistance = Infinity;
      if (narrow && on && salon < 0) {
        // Pick the lit shaft whose middle is most nearly in the view. A chair looking
        // down still gets its tabletop reflection when the whole fixture is above the screen.
        for (let i = 0; i < room.rays.length; i++) {
          const n = room.rays[i]; if (fixtures[n.fixture] < .01) continue;
          const x = n.midX-eye.x, y = n.midY-eye.y, z = n.midZ-eye.z;
          const score = (x*fx+y*fy+z*fz)/Math.max(.01,Math.hypot(x,y,z));
          if (score > bestScore) { bestScore=score; bestRay=i; }
        }
        if (watched < 0) for (let i=0;i<P.TABLES.length;i++) {
          const p=P.TABLES[i], d=(eye.x-p.x)**2+(eye.z-p.z)**2;
          if (d<nearDistance) { nearest=i; nearDistance=d; }
        }
      }
      for (let i=0;i<room.rays.length;i++) {
        const n=room.rays[i], power=fixtures[n.fixture];
        n.visible=power>.002 && (!narrow || i===bestRay);
        n.smokeOpacity=power; n.glow=1+.8*power;
      }
      for (let i=0;i<tables.length;i++) {
        const table=room.tables[i], p=P.TABLES[i], s=surfaces[i];
        const delay=calm ? 0 : (24-p.z)/48*1800 + ((i&1)===firstBank ? 100 : 500);
        const local=age-delay;
        const power=salon<0 ? ramp(local/(calm ? 1300 : 550))*settle : 0;
        tables[i]=power;
        const detail=(!narrow || i===nearest) ? power : 0;
        // The travelling highlight settles along the outer edge, clear of the dealer's board.
        const side=(i&1) ? -1 : 1, sweep=calm ? .5 : ramp(local/2400);
        const angle=(side<0 ? Math.PI : 0) + ((seed&8) ? 1 : -1)*(sweep*2.6-1.3);
        const x=Math.cos(angle), z=Math.sin(angle);
        s.rail.position.x=P.RAIL_A*x; s.rail.position.z=P.RAIL_B*z;
        s.rail.rotation.y=Math.atan2(-P.RAIL_B*x,-P.RAIL_A*z);
        s.brass.position.x=.994*x; s.brass.position.z=.994*z;
        s.brass.rotation.y=Math.atan2(-x,-z);
        s.felt.position.x=P.FELT_A*.58*x; s.felt.position.z=P.FELT_B*.54*z;
        s.marble.position.z=p.z+z*1.6; s.marble.rotation.y=side*.27;
        intensity(s.rail,detail*.96); intensity(s.brass,detail); intensity(s.felt,detail*.26); intensity(s.marble,detail*.42);
        for (const chip of table.chips) {
          const dx=chip.position.x/P.FELT_A-x*.68, dz=chip.position.z/P.FELT_B-z*.68;
          const glint=detail*ramp(1-(dx*dx+dz*dz)*1.7);
          chip.geometry=glint>.012 ? brightChip : originalChip; chip.glow=glint>.012 ? glint : 1;
        }
      }
      // The vault catches the last reflection as the table banks dim.
      const vaultLight=salon<0 ? ramp((age-(calm?0:2500))/(calm?1300:1000))*ramp((DURATION-age)/950) : 0;
      vault.position.x=calm ? 0 : ((seed&1)?1:-1)*(.75-1.5*ramp((age-11200)/3800));
      intensity(vault,.62*vaultLight);
    };
    return { start, update, fixtures, tables };
  };
  // Hold the crossing until a common room-clock beat. Header timestamps are miner
  // estimates. Never use them to replay an old event on arrival or after a tab wakes.
  // Eight paired lanterns read the final eight nibbles in bridge order.
  const cadence = (hash,index) => (parseInt(hash[hash.length-8+(index&7)],16)||0)/15;
  const milestone = height => height>0 && height%210000===0 ? 2 : height>0 && height%2016===0 ? 1 : 0;
  const procession = (lanterns, crowns, salons) => {
    const C = BL.pokerCrossing, beats = lanterns.map(n => 5 + 10 * C.progress(n.position.z));
    let epoch = -Infinity, struck = false, active = false, tone = 1, occasion = 0;
    const accents=new Float32Array(beats.length);
    const pulse = (age, at, half) => ramp(1 - Math.abs(age - at) / half);
    const start = (now, height, hash="") => {
      occasion=milestone(height);
      for(let i=0;i<accents.length;i++)accents[i]=hash.length===64?cadence(hash,i>>1):.5;
      epoch = Math.ceil(now / 4000) * 4000;
      active = true; struck = false;
      tone = .88 + (height % 7) * .02;
    };
    const step = (now, calm, audio, audible) => {
      if (!active) return Infinity;
      const t = (now - epoch) * .001;
      // The last chapel garden bay fades out at about 22.73 s.
      const done = t >= 23;
      const still = calm ? .38 * pulse(t, 10, 10) : 0;
      for (let i = 0; i < crowns.length; i++) crowns[i].glow = 1 + .66 * (calm ? still : pulse(t, 3.8, 2.5));
      for (let i = 0; i < lanterns.length; i++) {
        const lead=pulse(t,beats[i],1.65), response=pulse(t,beats[i]+1.63,.92);
        const echo=occasion ? .18*occasion*pulse(t,19.8-.27*(beats[i]-5),1.24) : 0;
        lanterns[i].glow=1+1.8*tone*(calm?still:lead*(.78+.44*accents[i])+response*.46*accents[i]+echo);
      }
      const crest=pulse(t,17.5,4.5),after=occasion*.23*pulse(t,20.3,1.65);
      salons.blockGlass(calm?still:crest+after);
      if (!struck && t >= 17) {
        struck = true;
        if (audible && t < 17.65) audio.blockChime(C.FRONT_Z, -C.X, true, occasion);
      }
      active = !done;
      return done ? Infinity : t;
    };
    return { start, step, pulse };
  };
  BL.pokerBlockLight = { royal, evening, create, procession, cadence, milestone };
})();
