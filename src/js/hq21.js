// The usual room feed owns the claim, sign and sleeping slot. Only an active
// claim with no preset gets the hearth. The door hides the first GPU upload.
(() => {
  "use strict";
  const BL = window.BL, { mat4 } = BL.math;
  const key = "HQ-21";
  // A rotated 25 cm terrain cell can reach 15 cm inside the nominal walls.
  // Inset the lining and its solids together, keeping the island mesh intact.
  const fit = {x:.94,y:1,z:.96};
  const modelToWorld = mat4.create(), clip = mat4.create(), eye = {x:0,y:0,z:0};
  const blocks = [], seats = [];
  let root, room, wallShift, camera, headquarters, solidProps, bed, original, crew;
  let gate, art, loading, model, pass, context, waitForDraw, terminal, desk, screen;
  let ready=false, approaching=false, inside=false, coldTime=0, waiting=0, failed=false;
  const pictures = async () => {
    const image = new Image(), patio = new Image();
    image.src = BL.hq21Glass;
    patio.src = BL.hq21Patio;
    await Promise.all([BL.deferred.load("hq-hearth"),image.decode(),patio.decode()]);
    return {image,patio};
  };
  const load = async () => {
    const token = loading = {};
    try {
      // The hosted page carries only the two URLs. Start both pictures
      // alongside the model so opening the door costs one network round trip.
      const ready = await pictures();
      if (loading === token) art = ready;
    } catch {
      if (loading === token) fallback();
    } finally {
      if (loading === token) loading = null;
    }
  };
  const attach = (hub, hq, solids, view, actors) => {
    root = hub;
    camera = view;
    room = hq.mainRooms.hearthRoom || hq.rooms.find(r => r.roomKey === key);
    wallShift = room.width/2-3;
    headquarters = hq;
    solidProps = solids;
    crew = actors;
    bed = hq.mattresses.find(b => b.room === room && !b.bunk);
    const rotation = {x:0,y:-room.angle,z:0};
    const position = {x:room.x,y:room.floor + .012,z:room.z};
    mat4.fromTRS(modelToWorld, position, rotation, fit);
  };
  // Keep both network slots. Fit the sleeper to the right pillow and
  // place the standing spot in the aisle.
  const widen = () => {
    const width=bed.sleep.width, x=bed.x-room.x, z=bed.z-room.z;
    const across=(x*bed.cr-z*bed.sr+width+wallShift)*fit.x-wallShift;
    const along=(x*bed.sr+z*bed.cr)*fit.z;
    original = {x:bed.x, z:bed.z, walkAt:bed.walkAt, collisionBoxes:bed.collisionBoxes, sleep:bed.sleep};
    bed.x=room.x+across*bed.cr+along*bed.sr;
    bed.z=room.z-across*bed.sr+along*bed.cr;
    const side=width*fit.x/2+.5;
    bed.walkAt=bed.standAt={x:bed.x+bed.cr*side,y:bed.y,z:bed.z-bed.sr*side};
    const boxes=new Float64Array(18);
    boxes.set(bed.collisionBoxes);
    boxes[0]-=width;
    boxes.copyWithin(12,6,12);
    boxes[12]-=width; boxes[15]-=width;
    for (let i=0;i<boxes.length;i+=3) {
      boxes[i]*=fit.x;
      boxes[i+2]*=fit.z;
    }
    // The shared sleep solver fits the head against box 1. Give this bed
    // its own dimensions so the other rooms keep the stock pillow.
    const {z:offset,w,d,top,surface}=model.pillow;
    const pillowZ=offset*fit.z, pillowTop=top+modelToWorld[13]-bed.y;
    bed.sleep={...bed.sleep, surface:surface+modelToWorld[13]-bed.y, pillowZ, pillowTop};
    boxes[4]=bed.sleep.surface;
    boxes.set([-w*fit.x,bed.sleep.surface,pillowZ-d*fit.z,w*fit.x,pillowTop,pillowZ+d*fit.z],6);
    bed.collisionBoxes=boxes;
    bed.node.cameraHidden=true;
    bed.hearth=true;
  };
  const furnish = (hq,solids) => {
    if (original) return;
    widen();
    const rotation={x:0,y:-room.angle,z:0};
    const position={x:room.x,y:modelToWorld[13],z:room.z};
    // Collider-only nodes belong to solidProps, outside the render graph.
    // The game already handles the mattress and its pillow.
    const heights = [0,.73,.675,1.95,null,null,null,.84,2.25];
    const hits = model.hits;
    for (let i=1;i<hits.length;i++) {
      const [x0,x1,z0,z1,h=heights[i]] = hits[i];
      const geometry = BL.models.box({w:x1-x0,h,d:z1-z0,color:"#643622",offset:{x:(x0+x1)/2,y:h/2,z:(z0+z1)/2}});
      const node=BL.scene.createNode({position,rotation,geometry,scale:fit});
      // The firebox is a wall. Steering around it pushes the walker into the chairs.
      if (i===3) node.noPass=true;
      blocks.push(node);
      solids.add(node);
    }
    // Use the fixed HQ bench interaction. The movable lounge chairs have their own drag and ownership system.
    const at = (x,z) => ({x:room.x+x*modelToWorld[0]+z*modelToWorld[8],
      z:room.z+x*modelToWorld[2]+z*modelToWorld[10]});
    const fire=at(model.fireX,model.hearth);
    screen=at(-2.431-model.shift,1.826);
    for (const {x,z,a,adult,angle,seatY,aisle} of model.chairs) {
      const front=adult ? .122 : .065*a;
      const centre=at(x+front*Math.cos(angle),z-front*Math.sin(angle));
      seats.push({
        kind:"bench", hearthChair:adult ? "armchair" : "little chair", fire, adult, ...centre,
        // Reach the armchair from the central aisle. Walk closer to the little chair to choose it.
        sitFrom:adult ? at(aisle+.44-model.shift,z+.32) : at(x+.25,z),
        poseArms:adult ? restArms : null,
        viewFocus:at(x,z+(adult ? .39 : -.34)),
        y:position.y+seatY, floor:room.floor,
        ry:Math.atan2(fire.x-centre.x,fire.z-centre.z), seatFront:.461*a-front,
        // Step out opposite the gap between the chairs, clear of the tall backrest.
        walkAt:adult ? at(-.45,model.hearth+.12) : at(aisle,z), sitter:null
      });
    }
    hq.seats.push(...seats);
  };
  // The screen and the chairs share an aisle. Check reach at the approach
  // points, but aim at the furniture itself from the player's feet.
  const alignment = (target,x,z,fx,fz) => {
    const dx=target.x-x,dz=target.z-z;
    return (fx*dx+fz*dz)/Math.hypot(dx,dz);
  };
  const nearby = (x,feet,z,reach) => {
    if (!inside || !ready || Math.abs(feet-room.floor)>=.7) return null;
    if (desk?.action.reading) return desk.action;
    const fx=camera.target.x-camera.position.x,fz=camera.target.z-camera.position.z;
    let best=.5*Math.hypot(fx,fz), action=null;
    if (desk) {
      const score=alignment(screen,x,z,fx,fz);
      if (score>best) { best=score; action=desk.action; }
    }
    for (const seat of seats) {
      if (seat.busy || seat.sitter) continue;
      const limit=desk && seat.adult ? reach : Math.min(reach,1.5);
      if ((seat.sitFrom.x-x)**2+(seat.sitFrom.z-z)**2>=limit*limit) continue;
      const score=alignment(seat,x,z,fx,fz);
      if (score>best) { best=score; action=seat; }
    }
    return action;
  };
  // The jointed sleeves sit on the two curved rails, 49 cm
  // either side of the cushion. The wrists fall just beyond the rounded ends.
  const restArms = cave => {
    const p=cave.parts;
    if (!cave.modelled || !p.forearmL || !p.forearmR || !p.fingersL?.quaternion || !p.fingersR?.quaternion) return;
    p.armL.rotation.x=p.armR.rotation.x=-.46;
    p.armL.rotation.y=-.31; p.armR.rotation.y=.31;
    p.armL.rotation.z=.47; p.armR.rotation.z=-.47;
    p.forearmL.rotation.x=p.forearmR.rotation.x=-.84;
    BL.math.quat.fromEuler(p.fingersL.quaternion,.22,-1.88,0);
    BL.math.quat.fromEuler(p.fingersR.quaternion,.22,1.88,0);
  };
  const sit = (seat,crew,pilot) => {
    if (!crew.sitPlayer(seat)) return;
    seat.recline=seat.adult && seat.sitter.modelled ? -.09 : 0;
    if (pilot.view==="first-person") {
      pilot.turnToward(seat.fire.x,room.floor+.68,seat.fire.z);
      return;
    }
    // Look across the seat, keeping the camera in front of the writing desk.
    const orbit=pilot.orbit;
    const yaw=-room.angle-Math.PI/2+(seat.adult ? .33 : -.24);
    const delta=yaw-orbit.yaw;
    orbit.tYaw=orbit.yaw+Math.atan2(Math.sin(delta),Math.cos(delta));
    orbit.tPitch=seat.adult ? .32 : .38;
    orbit.tDist=2.68;
  };
  // Keep gear clear of the furniture and the close desk view. Track the
  // parts in case the driven body changes during either interaction.
  let stowed=null;
  const gear = (parts,on) => {
    const hide=BL.scene.hideFromCamera;
    if (parts.club) hide(parts.club,gear,on);
    if (parts.gun) hide(parts.gun,gear,on);
    if (parts.gunFlash) hide(parts.gunFlash,gear,on);
    if (parts.chukTrail) for (const node of parts.chukTrail) hide(node,gear,on);
  };
  const stow = parts => {
    if (parts===stowed) return;
    if (stowed) gear(stowed,false);
    stowed=parts;
    if (stowed) gear(stowed,true);
  };
  const step = (dt,p,feet,actor,hub,hq,solids,view,actors) => {
    // A transfer invalidates the old gate, seats, bed transform and any
    // pending model upload before we bind to the new door's local frame.
    const target=hq.mainRooms.hearthRoom;
    if (root && (target ? room!==target : room.roomKey!==key)) leave();
    if (!root) attach(hub,hq,solids,view,actors);
    const site=headquarters.mainRooms.sites.get(room);
    if (!site?.layout || (site.portable ? site.builtIn!=="hearth" : site.layout.room!==key) ||
        site.expiresAt || site.daysAway || site.layout.palette) {
      if (gate) reset();
      failed=false;
      return;
    }
    if (failed) return;
    const dx=p.x-room.x,dz=p.z-room.z;
    if (!gate) {
      if (dx*dx+dz*dz>400 || feet<room.floor-2 || feet>room.ceiling+2) return;
      gate=BL.hq21Door(root,room,solidProps);
    }
    const x=(dx*modelToWorld[0]+dz*modelToWorld[2])/fit.x,z=(dx*modelToWorld[8]+dz*modelToWorld[10])/fit.z;
    const resting=actor?.camp?.seat?.hearthChair || actor?.bedroll===bed;
    if (resting) feet=room.floor;
    const level=feet>=room.floor-.5 && feet<room.ceiling;
    const delta=z-gate.z;
    inside=level && z> -4.8 && delta<0 && Math.abs(x)<(z>4.5?1.65:room.width/2+.35);
    if (inside && pass) {
      if (!terminal) {
        try { terminal=pass.enter(); }
        catch { return fallback(); }
      }
      desk=ready && actor && x> -1.78-wallShift && x<.25-wallShift && Math.abs(z-1.75)<1.1 ? terminal : null;
      terminal.step(dt,desk && actor.hop<.03 && !actor.camp?.seat ? actor : null,x/fit.x,z/fit.z);
    } else if (terminal) leaveDesk();
    stow(inside && actor && (resting || desk?.action.reading) ? actor.parts : null);
    // The bed cat stands in for the owner's follower. The crew restores normal
    // visibility before this step each frame, including the first step outside.
    if (inside && pass && actor?.pet && !actor.pet.drive && (actor.npc || actor).homeBed===bed)
      actor.pet.node.visible=false;
    approaching=level && Math.abs(x)<(gate.open?2.65:1.6) && Math.abs(delta)<(gate.open?3.25:2.46);
    if (approaching || inside) {
      coldTime=0;
      if (!art && !loading) load();
      if (!ready && (waiting+=dt)>6) return fallback();
    } else if (art && (coldTime+=dt)>24 && !gate.open) {
      release(); art=null; waiting=0;
    }
    // Hold the panel clear of the third-person camera crossing the threshold.
    const e=camera.position;
    const eyeZ=((e.x-room.x)*modelToWorld[8]+(e.z-room.z)*modelToWorld[10])/fit.z;
    const crossing=gate.open && level && Math.abs(x)<room.width/2+.3 && z> -4.8 && z<gate.z+6 &&
      (inside ? eyeZ>gate.z-.7 : eyeZ<gate.z+.7);
    const session=BL.bedroomSession, access=session?.gates.get(room.roomKey);
    const deny=access && !access.enter && !access.inside;
    const requested=access && session.connected ? access.mask & 1 : !deny && (approaching || crossing);
    gate.move(dt,ready && requested,deny);
  };
  // A detached editor owns its own GL resources. Never attach a second
  // gate, widen the island bed, register solids or start the terminal.
  const preview = async (scene, target, signal) => {
    const images = await pictures();
    signal.throwIfAborted();
    const matrix = mat4.create(), projection = mat4.create(), local = {x:0,y:0,z:0};
    mat4.fromTRS(matrix, {x:0,y:.012,z:0}, {x:0,y:-Math.PI,z:0}, fit);
    const distance = target.radius-Math.hypot(target.entrance.x,target.entrance.z)-.37;
    let model = BL.hq21Model(distance/fit.z,(target.width/2-3)/fit.x), pass;
    scene.hearthPreview = (gl,view,viewProj,eyeViewProj,applyView,fromEye) => {
      if (!pass) {
        pass = BL.hq21Pass(gl,model,images.image,images.patio,fromEye,applyView,matrix,true);
        model = null;
      }
      const p = view.position;
      local.x = -p.x/fit.x; local.y = p.y-.012; local.z = -p.z/fit.z;
      mat4.multiply(projection,viewProj,matrix);
      pass.render(projection,local,1,eyeViewProj,p,null,0);
    };
    signal.addEventListener("abort", () => {
      scene.hearthPreview = null;
      pass?.dispose();
    }, {once:true});
  };
  const draw = (gl,scene,view,viewProj,day,eyeViewProj,applyView,fromEye) => {
    if (scene.hearthPreview) return scene.hearthPreview(gl,view,viewProj,eyeViewProj,applyView,fromEye);
    if (scene!==root || view!==camera || !art) return;
    if (ready && !inside && !gate.open && !approaching) return;
    const p=view.position, dx=p.x-room.x, dz=p.z-room.z;
    eye.x=(dx*modelToWorld[0]+dz*modelToWorld[2])/(fit.x*fit.x);
    eye.y=p.y-modelToWorld[13];
    eye.z=(dx*modelToWorld[8]+dz*modelToWorld[10])/(fit.z*fit.z);
    mat4.multiply(clip,viewProj,modelToWorld);
    if (!pass) {
      try {
        if (!model) {
          model=BL.hq21Model(gate.z/fit.z,wallShift/fit.x);
          return;
        }
        context=gl;
        pass=BL.hq21Pass(gl,model,art.image,art.patio,fromEye,applyView,modelToWorld);
        furnish(headquarters,solidProps);
      } catch {
        gl.bindVertexArray(null);
        gl.activeTexture(gl.TEXTURE0);
        return fallback();
      }
      model=null;
    }
    pass.render(clip,eye,.68+.32*(day ?? 1),eyeViewProj,p,terminal,gate.slide/fit.x);
    // One non-blocking fence guards the first upload and draw. No timed reveal.
    if (!ready) {
      if (!waitForDraw) {
        waitForDraw=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        gl.flush();
      } else {
        const result=gl.clientWaitSync(waitForDraw,0,0);
        if (result===gl.ALREADY_SIGNALED || result===gl.CONDITION_SATISFIED) {
          gl.deleteSync(waitForDraw); waitForDraw=null; ready=true; waiting=0;
        }
      }
    }
  };
  const leaveDesk = () => {
    terminal.pause();
    desk=terminal=null;
  };
  const release = () => {
    stow(null);
    if (terminal) leaveDesk();
    if (waitForDraw) context.deleteSync(waitForDraw);
    waitForDraw=context=null; ready=false;
    pass?.dispose(); pass=model=null;
  };

  const reset = () => {
    gate?.dispose();
    gate=loading=art=screen=null;
    approaching=inside=false;
    coldTime=waiting=0;
    release();
    for (const node of blocks) solidProps.remove(node);
    for (const seat of seats) {
      if (seat.sitter) crew.standPlayer(seat.sitter);
      const index=headquarters.seats.indexOf(seat);
      if (index>=0) headquarters.seats.splice(index,1);
    }
    seats.length=blocks.length=0;
    if (original) {
      Object.assign(bed,original);
      bed.standAt=bed.privateRoom ? null : bed.walkAt;
      bed.node.cameraHidden=bed.hearth=false;
      original=null;
    }
  };
  // A missing module, unsupported image or stalled GPU leaves an ordinary
  // room for this visit. Never strand a player behind the sliding door.
  const fallback = () => { reset(); failed=true; };
  const leave = () => {
    reset();
    root=camera=room=headquarters=solidProps=bed=crew=null;
    failed=false;
  };
  const deskView = (size,pilot) => {
    if (!terminal) return;
    // Backing out of the armchair can put the orbit behind the desk wall.
    // Bring the eye along the sightline without changing the chosen orbit.
    if (pilot.view==="orbit" && !pilot.looking) {
      const p=camera.position,t=camera.target;
      const limit=-2.46*fit.x-wallShift;
      const x=(p.x-room.x)*modelToWorld[0]+(p.z-room.z)*modelToWorld[2];
      if (x<limit) {
        const tx=(t.x-room.x)*modelToWorld[0]+(t.z-room.z)*modelToWorld[2];
        if (tx>limit) {
          const f=(limit-x)/(tx-x);
          p.x+=(t.x-p.x)*f; p.y+=(t.y-p.y)*f; p.z+=(t.z-p.z)*f;
        }
      }
    }
    terminal.view(camera,size);
  };
  BL.hq21 = {nearby,sit,step,draw,release,leave,deskView,preview,get desk() { return desk; }};
})();
