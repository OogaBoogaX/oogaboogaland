// Rooms off the Ember Den floor. Door landings and walk limits use the same room coordinates as the art.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const GOLD = "#b8893b", LACQUER = "#191713", IVORY = "#efe6d2", WALNUT = "#3c271e", ICE = "#9cc9e3";
  const {bounds,deck,outline}=BL.pokerTreasuryLayout;
  const ROOMS = [
    { name: "Cypherpunk Lounge", x: BL.pokerCrossing.X, z: BL.pokerCrossing.CHAPEL_Z, y: 0, ...BL.pokerCrossing.CHAPEL },
    { name: "Genesis Vault", x: 0, z: 0, y: 0, w: 13, d: 11, h: 5 },
    { name: "High Rollers", x: deck.centerX, z: deck.centerZ, y: BL.rollerMotion.height, w: deck.width, d: bounds.z1-bounds.z0, h: 6 }
  ];
  // Slot 1 keeps stable door and room indices. Its exhibits share the public floor.
  const TUBE = Object.freeze({ x: -22, z: -52.1 });
  const club = ROOMS[2], shaft = BL.pokerVault.LIFT;
  const onDeck = outline.inside;
  const onBridge = (x,z) => Math.abs(x-shaft.x)<=shaft.flat && z>=bounds.z1 && z<=shaft.sillZ;
  const inShaft=(x,z)=>Math.abs(z-shaft.z)<=shaft.half && Math.abs(x-shaft.x)<=shaft.cabinHalfAt(z-shaft.z);
  const roofHeight = (x,z,lite,carY=0) => {
    if (onDeck(x,z) || onBridge(x,z)) return club.y;
    if(inShaft(x,z))return carY;
    return BL.pokerVault.surfaceAt(x,lite);
  };
  // The hearth's light in the chapel, from the middle of the hearth wall: across, up from the floor, out into the nave.
  const HEARTH_LIGHT = Object.freeze({ x: 0, y: 2.08, z: 2.78 });
  // From, to, local x/z of the control, and local x/z where the player arrives. -1 is the main floor.
  const DOORS = [
    [-1, 0, ROOMS[0].x, BL.pokerCrossing.FRONT_Z, 0, 3.5, "Chapel"],
    [-1, 1, 0, outline.back+1.75, 0, 3.5, "Cold Storage"],
    [-1, 2, shaft.x-shaft.buttonX, shaft.z+shaft.half+.02, shaft.x-club.x, -38.7-club.z, "High Rollers"],
    [0, -1, 0, 5.1, -19.53, -34.0, "Back to the bar"],
    [1, -1, 0, 5.1, 0, outline.back+3.5, "Back to the treasury"],
    [2, -1, shaft.x-club.x-shaft.flat, bounds.z1-.38-club.z, shaft.x, shaft.floorExitZ, "Gaming floor"],
    [0, 0, .035, BL.pokerLoungeStone.tableZ(ROOMS[0])-.43, 0, 0, "Founders pass"]
  ];
  const mesh = (w, h, d, color, x, y, z, emissive = 0) => M.box({ w, h, d, color, emissive, offset: { x, y, z } });
  const add = (parent, geometry, x = 0, y = 0, z = 0) => {
    const n = S.createNode({ geometry, position: { x, y, z } }); S.addChild(parent, n); return n;
  };
  const letters = (text, cell, color, x, y, z) => {
    const g = BL.poolModels.carve(text, { joined:true, cell, color, emissive: 0.5 }); return M.moved(g.geometry, x - g.width / 2, y, z);
  };
  const cache = M.scopedMap();
  const interior = (id, lite) => {
    const key = id + ":" + lite;
    if (cache.has(key)) return cache.get(key);
    const r = ROOMS[id], a = r.w / 2, b = r.d / 2, ice = id === 1;
    const seats=[];
    const trim = ice ? "#7297ae" : GOLD, wall = ice ? "#263c4d" : LACQUER, parts = [], solids = [];
    const slab = (x, y, z, w, h, d, c, glow = 0) => parts.push(mesh(w, h, d, c, x, y, z, glow));
    const solid = (x, z, w, d) => solids.push({ x, z, w: w / 2, d: d / 2 });
    const bevel = (w, h, d, color, x, y, z, radius) => M.bevelBox({ w, h, d, color, bevel: radius, offset: { x, y, z } });
    const rail = (x, y, z, xx, yy, zz, width, color) => parts.push(M.beam(x, y, z, xx, yy, zz, width, color));
    const chair = (x, z, yaw, c) => {
      const seat = M.merge(bevel(0.96, 0.22, 0.88, WALNUT, 0, 0.24, 0, 0.05),
        bevel(0.79, 0.21, 0.69, c, 0, 0.44, 0.07, 0.08), bevel(0.89, 0.8, 0.24, c, 0, 0.71, -0.33, 0.09),
        bevel(0.13, 0.28, 0.7, c, -0.43, 0.54, 0.02, 0.05), bevel(0.13, 0.28, 0.7, c, 0.43, 0.54, 0.02, 0.05),
        mesh(0.73, 0.14, 0.65, trim, 0, 0.1, 0));
      if(ice){
        const tuft=[];
        for(let i=0;i<(lite?5:11);i++){
          const dx=(i/(lite?4:10)-.5)*.7;
          tuft.push(M.beam(dx,.93,-.16,dx*.94,.55+.04*Math.cos(i),-.10,.082,i%3?"#ced8d8":"#a1b6bf"));
        }
        parts.push(M.moved(M.turnedY(M.merge(...tuft),yaw),x,0,z));
      }
      parts.push(M.moved(M.turnedY(seat,yaw),x,0,z));
      solid(x, z, 1.05, 1.05);
    };
    const cylinder = (x, z, profile, c, glow = 0) => parts.push(M.moved(M.lathe({ profile, color: c, segments: lite ? 8 : 16, emissive: glow }), x, 0, z));
    if(!ice)slab(0,-.14,0,r.w,.28,r.d,"#354c32");
    if (!ice) {
      // The two-sided hearth mural covers the back wall. A room-height backing
      // face sorts over half that painting when Canvas sees it through the door.
      if(!lite)slab(0, r.h / 2, -b, r.w, r.h, 0.22, wall);
      // The front wall stands separately so the bar shelf can look into the same room.
      for (const s of [-1, 1]) {
        slab(s * a, r.h / 2, 0, 0.22, r.h, r.d, wall);

      }
      // The lounge vault opens between its marble ribs onto the casino sky.
    }
    if (id === 0) {
      // The exterior masonry backs the entrance glass. The nave shares that wall when the doors open.
      const firstFitting=parts.length, halfDepth=r.d/4;
      parts.push(BL.pokerSpeakeasy.interior(lite,r.w/2,r.d/2));
      for(const side of [-1,1]){
        for(let j=0;j<=BL.pokerCathedral.bayCount;j++){
          const {x,z}=BL.pokerCathedral.pier(r,side,j);
          solid(x,z,1.7,1.7);
        }
        for(let j=0;j<BL.pokerCathedral.bayCount;j++){
          const shrine=BL.pokerCathedral.shrineAt(r,side,j);
          solid(shrine.x,shrine.z,2*shrine.w,2*shrine.d);
        }
      }
      solid(0,-b+1.76,11.55,3.32);
      // Split wood lies across the sloping grate, with a third log bridging the two.
      parts.push(BL.hubModels.log(-1.16,.54,-halfDepth+1.38,.84,.72,-halfDepth+1.04,.14,"#392922"),
        BL.hubModels.log(-.87,.67,-halfDepth+1.03,1.17,.53,-halfDepth+1.41,.13,"#493027"),
        BL.hubModels.log(-.55,.81,-halfDepth+1.06,.75,.76,-halfDepth+1.39,.105,"#372823"));
      const lounge=BL.pokerLoungeStone;
      lounge.sectional(seats,solid,r);
      for (let i=-3; i<=3; i++) rail(i*.39,.23,-halfDepth+1.54,i*.39,.53,-halfDepth+1.53,.038,GOLD);
      rail(-1.25,.50,-halfDepth+1.53,1.25,.50,-halfDepth+1.53,.038,GOLD);
      // The hearth and surrounding architectural fittings follow the enlarged room.
      for(let i=firstFitting;i<parts.length;i++){
        const verts=parts[i].verts;
        for(let j=0;j<verts.length;j++)verts[j]*=2;
      }
      for(const s of [-1,1]){
        const x=s*lounge.sideTableX,z=lounge.sideTableZ(r);
        parts.push(M.moved(M.merge(BL.pokerCathedral.pedestal()),x,0,z));
        solid(x,z,.98,.91);
      }
    }
    const built = { seats, geometry:ice?null:BL.pokerMarble.staticMesh(M.merge(...parts)), solids };
    if (ice) built.tube = BL.pokerIce.tube(lite);
    cache.set(key, built);
    return built;
  };
  const fireplace=(room,r,lite)=>{
    const hearth=S.createNode({position:{x:0,y:0,z:-r.d/2},scale:{x:2,y:2,z:2}});
    S.addChild(room,hearth);
    const z=1.1;
    add(hearth,BL.pokerHearth.surround(BL.pokerHearth.crownY,lite),0,0,0);
    const fire=BL.pokerHearth.fire(lite);
    for(const p of fire.plumes){
      const node=add(hearth,p.geometry,p.x,.52,p.z+p.rz);
      node.scale.x=p.rx;node.scale.y=p.scaleY;node.scale.z=p.rz;
      node.rotation.y=Math.PI;
    }
    add(hearth,fire.behind,0,BL.pokerHearth.emblemY,.86);
    const coals=[];
    for(let k=0;k<37;k++){
      const x=1.29*Math.cos(k*2.4)*Math.sqrt((k+.5)/37),dz=.37*Math.sin(k*2.4)*Math.sqrt((k+.5)/37);
      coals.push(mesh(.12+(k%4)*.018,.069,.09,k%3?"#ac3a13":"#ffa13b",x,.45+(k%3)*.013,z+dz,k%3?.48:.88));
    }
    add(hearth,M.merge(...coals));
    const spark=mesh(.016,.034,.016,"#ffba58",0,0,0,1),sparks=[];
    spark.castShadow=false;
    for(let i=0;i<(lite?4:8);i++)sparks.push(add(hearth,spark));
    return (t,calm)=>{
      if(!room.visible)return 0;
      for(let i=0;i<sparks.length;i++){
        const n=sparks[i],life=(t*(.32+.035*(i%3))+i*.371)%1;
        n.visible=!calm && life>.04 && life<.95;
        if(!n.visible)continue;
        n.position.x=.82*Math.sin(i*12.9)+life*.12*Math.sin(t*1.67+i);
        n.position.y=.74+life*(.98+.40*Math.cos(i*2));
        n.position.z=1.25+.17*Math.cos(i*2.4)+.10*life*Math.sin(t+i);
        n.scale.x=n.scale.y=n.scale.z=Math.sin(Math.PI*life);
      }
      return fire.update(calm?0:t);
    };
  };
  const origin = i => i < 0 ? { x: 0, y: 0, z: 0 } : ROOMS[i];
  const build = (lite, furnishings, den, onLoungeReady, prepare) => {
    const steps = buildSteps(lite, furnishings, den, onLoungeReady, prepare, null);
    let step;
    do { step = steps.next(); } while (!step.done);
    return step.value;
  };
  const buildSteps = function* (lite, furnishings, den, onLoungeReady, prepare, slice, prepareGeometrySteps) {
    let tube, hearth, heirlooms, entry, wind, landscapes, exterior, gardens, gardenLife;
    const glasswork={};
    const chairs=[],roofSeats=[],windowLight=S.createNode({visible:false});
    windowLight.lights=new Float32Array(2*BL.pokerCathedral.bayCount*8);
    const root = S.createNode(), solids = [], targets = [], rooms = [];
    // The chapel is a whole second scene. Build it in slices on approach or during a room spawn.
    const lighting=new AbortController();
    let priming=true,approachFrame=0;
    const buildLounge=function* (slice){
      yield* BL.pokerTimelineGlass.prime(slice);
      priming=false;
      yield* BL.buildTasks.pause(slice);
      yield* BL.pokerLoungeStone.prepareSeats(slice);
      yield* BL.buildTasks.pause(slice);
      const r=ROOMS[0],entrance=rooms[0],g=interior(0,lite);
      yield* BL.buildTasks.pause(slice);
      entry=BL.pokerLoungeDoor.build(entrance,r,DOORS[0][3]-r.z-r.d/2);
      // The shut front leaves occlude the whole nave from the bridge and the forecourt. Keep the
      // doorway and its moving leaves drawable while Canvas skips the room behind them.
      const room=lite ? add(entrance,null) : entrance;
      room.geometry=g.geometry;solids[0]=g.solids;
      S.addChild(room,windowLight);
      yield* BL.buildTasks.pause(slice);
      if(!g.lawn)g.lawn=yield* BL.pokerLoungeGrass.buildSteps(r,lite,g.solids,slice);
      const meadow=BL.pokerLoungeGrass.install(room,r,g.lawn,lite);
      yield* BL.buildTasks.pause(slice);
      const {windows,rect}=yield* BL.pokerLoungeStone.outfit(room,r,lite,windowLight,slice);
      glasswork.windows=windows;
      yield* BL.buildTasks.pause(slice);
      wind=(time,calm,tier)=>{
        meadow(time,calm,tier);heirlooms.sway(time,calm);
        if(!windowLight.dust)return;
        // Pass a cloud over the shafts and their pool of reflected light.
        // Leave the panes and the personal wall art fixed.
        const shadow=calm?0:.5+.5*Math.sin(time*.23);
        windowLight.spill.smokeOpacity=1-.15*shadow;
        const shafts=windowLight.shafts;
        for(let i=0;i<shafts.length;i++){
          shafts[i].smokeOpacity=calm?.78:.82+.16*Math.sin(time*.23-i*.49);
        }
        for(let i=0;i<windowLight.dust.length;i++){
          const n=windowLight.dust[i],t=calm?0:time*(.21+i*.064);
          n.visible=tier==="high" || (tier==="medium" && i===0);
          if(!n.visible)continue;
          n.position.x=.19*Math.sin(t+i)+.047*Math.sin(t*3.2);
          n.position.y=.31*Math.sin(t*1.31+i*3);
          n.position.z=.12*Math.cos(t*.8+i);
          n.glow=1.04+.37*Math.sin(t*2.5+i*3);
        }
      };
      // Crop the bookmatched marble at the edges of each wall.
      const pitch=3.64;
      const wall=(cx,cz,yaw,left,right,base,top,halfSpan)=>{
        // Keep a full panel on the centerline.
        // Door openings crop this same grid, so their jambs match on both sides.
        const columns=2*Math.round(halfSpan/pitch-.5)+1;
        const width=2*halfSpan/columns;
        const dx=Math.cos(yaw),dz=-Math.sin(yaw);
        for(let j=Math.floor(base/pitch);j<Math.ceil(top/pitch);j++){
          const v=j*pitch;
          for(let i=Math.floor(left/width+.5);i<Math.ceil(right/width+.5);i++){
            const u=(i-.5)*width;
            const paper=BL.pokerSpeakeasy.wallTile(Math.max(0,(left-u)/width),Math.max(0,(base-v)/pitch),
              Math.min(1,(right-u)/width),Math.min(1,(top-v)/pitch));
            const tile=add(room,paper,cx+dx*u,v,cz+dz*u);
            tile.rotation.y=yaw;tile.scale.x=width;tile.scale.y=pitch;
          }
        }
      };
      const a=r.w/2,b=r.d/2,top=r.h-.12;
      for(const side of [-1,1])wall(side*(a-.15),0,-side*Math.PI/2,.14-b,b-.14,.02,top,b-.14);
      for(const seat of g.seats){
        const chair=add(room,seat.geometry,seat.x,0,seat.z); chair.rotation.y=seat.yaw; chair.chaiseExtension=seat.extension; chairs.push(chair);
      }
      yield* BL.buildTasks.pause(slice);
      hearth=fireplace(room,r,lite);
      yield* BL.buildTasks.pause(slice);
      const {table,toys,tent,blanket}=yield* BL.pokerLoungeStone.firesideTable(room,r,slice);
      yield* BL.buildTasks.pause(slice);
      heirlooms=yield* BL.pokerLoungeHeirlooms.createSteps(room,r,lite,g.solids,blanket,slice,windowLight);
      gardens=S.createNode({position:{x:r.x,y:r.y,z:r.z}});
      gardenLife=yield* BL.pokerLoungeExterior.gardenSteps(gardens,r,lite,slice);
      const occluders=chairs.concat(table,toys,tent,heirlooms.treeOccluders,heirlooms.items.filter(prop=>prop.footprint).map(prop=>prop.node));
      landscapes=BL.pokerTimelineGlass.install(room,r,windowLight,windows,rect,occluders,lite,g.lawn.ground,lighting.signal,glasswork,prepare);
      // The chapel's outside and its island stand in the world with the nave, seen from the hall and the bridge.
      // Built after the glass install: it hangs copies of the finished glasswork (windows, end murals, vault) and the entry's leaves.
      if(exterior)S.removeChild(root,exterior);
      exterior=(yield* BL.pokerLoungeExterior.buildSteps(r,glasswork,entry,lite,slice)).root;
      exterior.rotation.y=Math.PI/2;
      S.addChild(exterior,gardens);S.addChild(root,exterior);
      const surfaces=new Set();
      const gather=node=>{if(node.geometry)surfaces.add(node.geometry);for(const child of node.children)gather(child);};
      gather(entrance);gather(exterior);
      for(const geometry of surfaces){
        if(prepareGeometrySteps)yield* prepareGeometrySteps(geometry,slice,true);
        prepare(geometry,true);
        yield* BL.buildTasks.pause(slice);
      }
      onLoungeReady?.(heirlooms,landscapes,chairs,entry);
    };
    const lounge=BL.doorReady.create({code:"poker",scope:"poker",steps:buildLounge});
    const high=yield* BL.highRollers.buildSteps(root,lite,prepare,slice);
    roofSeats.push(...high.concert.visitors);
    if (slice) yield* BL.buildTasks.pause(slice);
    ROOMS.forEach((r, i) => {
      if(i===2){rooms.push(high.deck);solids.push(high.solids);return;}
      if(i===0){
        const nave=add(root,null,r.z,r.y,-r.x);nave.rotation.y=Math.PI/2;
        rooms.push(nave);solids.push([]);return;
      }
      const g = interior(i, lite), room = add(furnishings, g.geometry, r.x, r.y, r.z);
      rooms.push(room); solids.push(i===1 ? g.solids.slice() : g.solids);
      if (i===1) {
        tube = add(room, g.tube, TUBE.x, 0, TUBE.z);
        tube.visible = false;
      }
    });
    if (slice) yield* BL.buildTasks.pause(slice);
    const {car,rugHeight,liftPose,plantFeet,guardDoor,callButton,porters,guards,showStaff,disposeStaff}=BL.highRollers.lift(root,add,lite);
    // The chapel's own door is no control of the hall's, so it keeps an empty place among the targets as the way back
    // to the bar does.
    if (slice) yield* BL.buildTasks.pause(slice);
    const facade=BL.pokerTimelineGlass.facade(root,lite);
    DOORS.forEach(([from, to, x, z, , , label], i) => {
      if (i === 0 || i === 3) { targets.push(S.createNode()); return; }
      if (i === 1 || i === 4) { targets.push(S.createNode()); return; }
      const p = origin(from);
      if (i === 6) {
        const card = add(root, BL.pokerSpeakeasy.passCard(), p.z + z, p.y + .539, -p.x - x);
        card.rotation.x=-Math.PI/2;card.rotation.y=Math.PI/2+.20;
        targets.push(card); return;
      }
      if(i===2){targets.push(callButton);return;}
      if(i===5){
        const guard=porters[1].root;
        targets.push(add(root,null,guard.position.x,p.y,guard.position.z));return;
      }
      const parts = [mesh(1.9, 0.51, 0.12, LACQUER, 0, 0, 0), mesh(1.94, 0.045, 0.15, GOLD, 0, 0.27, 0),
        letters(label, Math.min(0.072, 0.44 / label.length), IVORY, 0, 0.09, -0.055)];
      const n = add(root, M.merge(...parts), p.x + x, p.y + 1.55, p.z + z);
      if (i === 3 || i === 4) n.rotation.y = Math.PI;
      targets.push(n);
    });
    // The two closed rooms have opaque walls behind the bar. The rooftop is visible from outside.
    const show = id => {
      if(id!==0)windowLight.visible=false;
      facade.visible=id<=0;
      if(id===1)rooms[2].visible=false;
      rooms[0].visible=id===0;rooms[1].visible=id<0;
      for (let i = 0; i < targets.length; i++) targets[i].visible = i===2 || i===5 ? id===-1 || id===2 : i !== 1 && i !== 4 && i !== 0 && i !== 3 && DOORS[i][0] === id && (i !== 6 || !den.pass);
    };
    // The first spans share their frame with the hall, its reflections and the
    // railway build. Space out the decodes here, even for a stationary visitor.
    const approach=(position,id)=>{
      if(lounge.ready || id!==-1 || BL.offlineLoungePack)return;
      const C=BL.pokerCrossing,out=C.worldZone(position.x,position.z)!==C.ZONE.HALL;
      if(!out){
        if(Math.abs(position.y)>=6)return;
        const d2=(position.x-C.HEAD_Z)**2+(position.z+C.X)**2;
        if(d2>=196 || d2>=64 && Math.abs(position.z+C.X)>=4)return;
      }
      if(priming && position.x>C.HEAD_Z-2*C.SPAN && approachFrame++%3)return;
      lounge.step(position.x>C.HEAD_Z?1:position.x<C.LOOKOUT.z?4:2);
    };
    // A saved crossing or nave has no approach walk. Borrow the director's entry
    // budget and return control between slices, before testing the saved feet.
    const finish=function* (slice){
      while(!lounge.ready && !BL.offlineLoungePack){
        yield* BL.buildTasks.pause(slice);
        lounge.step(Math.max(0,slice.until-performance.now()));
      }
    };
    // The nave drawn with the hall's view of it: inside, or through the open doors from the island.
    const nave=on=>{rooms[0].visible=windowLight.visible=on;};
    // The rooftop, hidden with the rest of the hall's side behind the fog bank.
    const chapelView=(eye,closed,inward)=>{
      // Keep the exterior wall and its glass when the doors open. The garden
      // can stay hidden until the eye turns toward the doorway or goes outside.
      const r=ROOMS[0];
      const inside=eye.y>r.y && eye.y<r.y+r.h-.5 &&
        Math.abs(eye.x-r.x)<r.w/2-.5 && Math.abs(eye.z-r.z)<r.d/2-.5;
      if(gardens)gardens.visible=!(inside && (closed || inward && windowLight.projector));
      if(windowLight.visible)heirlooms?.view(eye);
      // During loading the exterior is the fallback until the interior glass is complete.
      return closed && inside && !!windowLight.projector;
    };
    show(-1);
    const dispose=()=>{
      lighting.abort();lounge.reset();heirlooms?.dispose();disposeStaff();high.dispose();
    };
    const blockGlass = strength => {
      if (glasswork.outerPortrait) glasswork.outerPortrait.glow = 1 + .44 * strength;
      if (glasswork.entrance) glasswork.entrance.glow = 1 + .27 * strength;
      if (glasswork.hearth) glasswork.hearth.glow = 1 + .32 * strength;
      if (windowLight.spill) windowLight.spill.glow = 1 + .58 * strength;
    };
    return { blockGlass, facade, root, solids, targets, chairs, roofSeats, car, rugHeight, liftPose, plantFeet, guardDoor, porters, showStaff, approach, finish, nave, dispose, get ready(){return lounge.ready;}, get facadeReady(){return lounge.ready && glasswork.entranceSettled===true;}, get exterior(){return exterior;}, get hearth(){return hearth;}, get wind(){return wind;}, get gardenLife(){return gardenLife;},
      get heirlooms(){return heirlooms;}, get landscapes(){return landscapes;}, get entry(){return entry;}, get projector(){return windowLight.visible?windowLight.projector:null;}, windowLights:windowLight.lights, chapelView, tube, high, guards, show };
  };
  // Test the whole walking segment against furniture expanded by the visitor's body radius.
  const clear = (set, r, ax, az, bx, bz, radius, bounds = true, feet = 0) => {
    if (bounds && r === club && !outline.allows(bx,bz,radius+.14)) return false;
    ax -= r.x; az -= r.z; bx -= r.x; bz -= r.z;
    if (bounds && r !== club && (Math.abs(bx) > r.w / 2 - radius - 0.14 || bz < -r.d / 2 + radius + .14 || r !== ROOMS[0] && bz > r.d / 2 - radius - .14)) return false;
    for (const f of set) {
      if (feet >= f.top - BL.pilot.WALK.step) continue;
      const w = f.w + radius, d = f.d + radius;
      let x=ax-f.x, z=az-f.z, dx=bx-ax, dz=bz-az;
      // Test the step in the furniture's own axes, including the ends of the aisle.
      if (f.turn) {
        const {sin,cos}=f.turn, u=x*cos-z*sin, du=dx*cos-dz*sin;
        z=x*sin+z*cos; x=u;
        dz=dx*sin+dz*cos; dx=du;
      }
      if (f.oval) {
        x=(x-(f.chair?.position.x || 0))/w; z=(z-(f.chair?.position.z || 0))/d;
        const vx=dx/w, vz=dz/d, len=vx*vx+vz*vz;
        const t=len ? Math.max(0,Math.min(1,-(x*vx+z*vz)/len)) : 0;
        if ((x+t*vx)**2+(z+t*vz)**2 < 1) return false;
        continue;
      }
      if (Math.max(x,x+dx) <= -w || Math.min(x,x+dx) >= w || Math.max(z,z+dz) <= -d || Math.min(z,z+dz) >= d) continue;
      if (Math.abs(dx*z-dz*x) < Math.abs(dx)*d + Math.abs(dz)*w || !dx && !dz) return false;
    }
    return true;
  };
  // The chapel's own walk, for a step inside it or through its door (the island and the bridge outside are the
  // crossing's, poker-crossing.js): between the inner leaves while they stand part shut, through the door's slot in the
  // front wall, then clear of the nave's furniture. A diagonal cannot cut either jamb.
  const loungeWalk=(salons,ax,az,bx,bz,radius)=>{
    const r=ROOMS[0],sill=r.z+r.d/2,front=sill-radius-.14,half=BL.pokerLoungeDoor.half,plane=sill+.225;
    // A step wholly clear of the nave and of the doorway's mouth is the crossing's alone.
    const near=(x,z)=>Math.abs(x-r.x)<r.w/2 && z<=sill && z>=sill-r.d || Math.abs(x-r.x)<half+radius && z>sill && z<=plane+radius+.14;
    if(!near(ax,az) && !near(bx,bz))return true;
    const slope=az===bz?0:(bx-ax)/(bz-az);
    // Whether `ok` holds where the step meets z0 and z1 (both ends of a step along x).
    const span=(z0,z1,ok)=>az===bz?ok(ax)&&ok(bx):ok(ax+slope*(z0-az))&&ok(ax+slope*(z1-az));
    if(salons.entry){
      if(!salons.entry.clear(ax,az,bx,bz,radius))return false;
    }else if(Math.min(az,bz)<=plane+radius+.14 && Math.max(az,bz)>=plane-radius-.14)return false;
    const low=Math.max(front,Math.min(az,bz)),high=Math.min(sill,Math.max(az,bz));
    if(low<=high && !span(low,high,x=>Math.abs(x-r.x)<=half-radius))return false;
    if(Math.min(az,bz)>=front)return true;
    return clear(salons.solids[0],r,az>front?ax+slope*(front-az):ax,Math.min(front,az),
      bz>front?ax+slope*(front-az):bx,Math.min(front,bz),radius);
  };
  BL.pokerSalons = Object.freeze({ ROOMS, DOORS, HEARTH_LIGHT, TUBE, build, buildSteps, clear, loungeWalk, roofHeight, onDeck, onBridge, inShaft });
})();
