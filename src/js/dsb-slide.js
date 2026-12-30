// Bellyflop Classic. Local controls and scoring, shared rider poses in the DSB exterior.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,{clamp,lerp,quat}=BL.math,SEA=BL.dsbCoast.LEVEL,TAU=2*Math.PI;
  const AIR=1200,TOP_SPEED=46,LIFT_TICKS=324;
  const PICKUP=3.5,RETURN=6.1,THROW=1.35,BOUNCE=.95;
  // Spare visual gait codes between pet mounts and ladders. The stride mix carries
  // progress, so a spectator joining mid-ride needs no start event or private timer.
  const MIN_RANGE=144,EXTRA_RANGE=61;
  const LIFT=1710,DIVE=1711,CHUTE=1712,FLIGHT=CHUTE+100,PICKING_UP=FLIGHT+9;
  const SAILING=PICKING_UP+EXTRA_RANGE+1,SHORE=SAILING+EXTRA_RANGE+1;
  const names=["Back cork left","Backflip","Back cork right","Left twist","","Right twist","Front cork left","Front flip","Front cork right"];
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const set=(v,x,y,z)=>{v.x=x;v.y=y;v.z=z;};
  // A flat smack, a second wet crack a few milliseconds later, then the
  // low boom of the displaced water. Bake once, ahead of the first impact.
  const slapBuffer=ctx=>{
    const rate=ctx.sampleRate,buffer=ctx.createBuffer(2,Math.floor(rate*.72),rate),rand=BL.math.mulberry32(777);
    const cutoff=1-Math.exp(-TAU*1600/rate);
    for(let channel=0;channel<2;channel++){
      const data=buffer.getChannelData(channel);
      let low=0;
      for(let i=0;i<data.length;i++){
        const t=i/rate,noise=rand()*2-1;
        low+=(noise-low)*cutoff;
        const crack=1.7*Math.exp(-t*76)+1.1*Math.exp(-Math.abs(t-.014)*250)+.5*Math.exp(-Math.abs(t-.039)*115);
        const slap=(noise*.58+low*2)*crack+Math.sin(TAU*386*t)*.49*Math.exp(-t*47);
        const boom=Math.sin(TAU*(53*t+4.8*(1-Math.exp(-t*34))))*1.25*Math.exp(-t*11);
        data[i]=Math.tanh(slap+boom+low*1.4*Math.exp(-t*7))*Math.min(1,t*3000,(.72-t)*20);
      }
    }
    return buffer;
  };
  // The scene's existing weather master owns gesture activation, mute and suspension.
  // One stereo loop feeds the wash and the lower, buffeting wind.
  const sound=(ctx,master)=>{
    const tone=ctx.createOscillator(),note=ctx.createGain(),noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),wash=ctx.createGain();
    const howl=ctx.createBiquadFilter(),wind=ctx.createGain(),rate=ctx.sampleRate;
    const smack=slapBuffer(ctx),hit=ctx.createGain();
    hit.gain.value=2.25;hit.connect(master);
    let strike=null;
    const arm=()=>{
      strike?.disconnect();strike=ctx.createBufferSource();strike.buffer=smack;strike.connect(hit);
    };
    const buffer=ctx.createBuffer(2,rate*3,rate),rand=BL.math.mulberry32(817);
    // Short independent bursts of froth in each ear over a slower rolling swell.
    for(let channel=0;channel<2;channel++){
      const data=buffer.getChannelData(channel);
      let froth=0;
      const decay=Math.exp(-1/(rate*.017));
      for(let i=0;i<data.length;i++){
        if(rand()<28/rate)froth=rand();
        froth*=decay;
        const u=TAU*i/data.length;
        data[i]=(rand()*2-1)*(.58+.12*Math.sin(5*u+channel)+.09*Math.sin(11*u)+.38*froth);
      }
    }
    noise.buffer=buffer;noise.loop=true;filter.type="lowpass";filter.Q.value=-3;
    howl.type="bandpass";howl.Q.value=.72;
    note.gain.value=wash.gain.value=wind.gain.value=0;
    tone.connect(note);note.connect(master);noise.connect(filter);filter.connect(wash);wash.connect(master);
    noise.connect(howl);howl.connect(wind);wind.connect(master);
    tone.start();noise.start();
    const horn=ctx.createOscillator(),alarm=ctx.createGain();
    horn.type="triangle";alarm.gain.value=0;horn.connect(alarm);alarm.connect(master);horn.start();
    // Change from a long wail to a yelp at the swimmer. Follow the ride
    // clock so cancelling the ride also cancels every future sweep.
    const siren=t=>{
      const now=ctx.currentTime;
      const sweep=t*.87+1.65*clamp(t-2,0,1.6);
      horn.frequency.setTargetAtTime(830-302*Math.cos(TAU*sweep),now,.026);
      alarm.gain.setTargetAtTime(t<0?0:smooth((t-.52)/1.7)*(.36-.16*smooth((t-PICKUP)/2)),now,.046);
    };
    const cue=(from,to,seconds)=>{
      const t=ctx.currentTime,f=tone.frequency,g=note.gain;
      f.cancelScheduledValues(t);f.setValueAtTime(from,t);f.exponentialRampToValueAtTime(to,t+seconds);
      g.cancelScheduledValues(t);g.setValueAtTime(0,t);g.linearRampToValueAtTime(.14,t+.015);g.linearRampToValueAtTime(0,t+seconds);
    };
    const rush=(level,hz,gust=0,pitch=240)=>{
      const t=ctx.currentTime;
      wash.gain.setTargetAtTime(level,t,.08);filter.frequency.setTargetAtTime(hz,t,.09);
      wind.gain.setTargetAtTime(gust,t,.12);howl.frequency.setTargetAtTime(pitch,t,.12);
    };
    const glide=v=>rush(.12+.59*v,800+3600*v,1.25*v*v,120+310*v);
    const slap=()=>{strike.start();rush(1.05,4700);};
    const stop=()=>{strike?.disconnect();strike=null;siren(-1);rush(0,400);};
    return {cue,rush,glide,arm,slap,siren,stop,dispose:()=>{stop();horn.stop();alarm.disconnect();hit.disconnect();noise.stop();tone.stop();wash.disconnect();wind.disconnect();note.disconnect();}};
  };
  const create=({models,land,noderunner,avatar,pilot,crew,camera,input,fx,waterInteraction,renderer})=>{
    const {track,ambulance,spray,plume,lift}=models,{boat,pad}=ambulance,{start,end}=track,body=avatar.root,p=body.position,parts=avatar.parts;
    const west=land.harborDecks.find(d=>d.id==="west"),east=land.harborDecks.find(d=>d.id==="east");
    const quay=land.harborDecks.find(d=>d.id==="quay");
    const lane=(west.x+east.x)/2,dock=quay.z+quay.d/2+5.5;
    const mouth=land.harborDecks.reduce((z,d)=>Math.max(z,d.z+d.d/2),0)+11;
    const c=Math.cos(end.yaw),s=Math.sin(end.yaw),eye=camera.position,target=camera.target;
    // Discard the spiral's full turns before blending into the boat's heading.
    const launchYaw=Math.atan2(s,c);
    const at={},ahead={},pose=quat.create(),turn=quat.create(),off=new Float32Array(3);
    const belly=avatar.bodyHeight*.21;
    // Look over the brink to the spiral instead of into the back of the tank.
    const lip={},run={};
    track.sample(2.4,lip);track.sample(39,run);
    const heading=Math.atan2(run.x-lip.x,run.z-lip.z),hx=Math.sin(heading),hz=Math.cos(heading);
    // On the summit in front of the pad, looking at its sign past the Portara's pillar.
    const padYaw=lift.yaw-.3,padX=lift.x+3.4*Math.sin(padYaw),padZ=lift.z+3.4*Math.cos(padYaw);
    const padView={position:{x:padX,y:land.heightAt(padX,padZ),z:padZ},yaw:padYaw,pitch:.18,dist:5};
    const topX=lip.x-2.6*hx,topY=lip.y+13,topZ=lip.z-2.6*hz;
    const topCamera=mix=>{
      const tall=renderer.size.height>renderer.size.width;
      const span=tall?1.36:1.12;
      set(eye,lerp(eye.x,topX,mix),lerp(eye.y,topY,mix),lerp(eye.z,topZ,mix));
      set(target,lerp(target.x,topX+hx*6,mix),lerp(target.y,topY-12,mix),lerp(target.z,topZ+hz*6,mix));
      camera.fov=lerp(camera.fov,span,mix);
    };
    const returnView={position:noderunner.dropOff,yaw:noderunner.building.yaw+.41,pitch:-.2,dist:5};
    // Open sand between the last mooring and the coils and barrels uphill.
    const bank={x:-51,z:45.7,y:land.heightAt(-51,45.7)},sand=M.particleGeometry("#f3d29d",.089,.04);
    const mist=M.particleGeometry("#eaffff",.065,.35);
    const panel=document.getElementById("dsb-dive"),title=panel.querySelector("strong"),help=panel.querySelector("small");
    const result=panel.querySelector("output"),meter=panel.querySelector("progress"),touch=matchMedia("(pointer: coarse)").matches;
    const state={phase:"idle",moves:0,score:1,unique:0,airTicks:0,range:0};
    let readout=-1,tick=0,remainder=0,distance=0,speed=0,boost=0,jet=false,seen=0,points=0,last=-1;
    let move=4,progress=0,duration=0,landX=0,landZ=0,wake=0;
    const skip=panel.querySelector('[data-action="dsb-skip-lift"]'),ticket=document.getElementById("dsb-ticket");
    const headline=ticket.querySelector("strong"),description=ticket.querySelector("p"),board=ticket.querySelector("button");
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let ticketTime=0,originX=0,originY=0,originZ=0,flips=0,twists=0,corks=0;
    // Boarding runs on negative ticks ahead of the lift. From beside the pad the Ooga walks onto the
    // piston while the camera eases round. A replay from the booth crosses the island under a fade.
    const from={x:0,y:0,z:0,yaw:0,bendX:0,bendZ:0,span:0,fov:0,eye:{x:0,y:0,z:0},target:{x:0,y:0,z:0}};
    let boarding=0,away=false,fade=0;
    const dismiss=()=>{ticket.hidden=true;ticketTime=0;};
    const count=(n,name)=>n+" "+name+(n===1?"":"s");
    const offer=(completed,far=false)=>{
      originX=p.x;originY=p.y;originZ=p.z;ticketTime=completed?15:12;
      headline.textContent=completed?"Bellyflop Classic · "+state.score+"/10":"Olympus Bellyflop Classic";
      description.textContent=completed
        ?(state.moves?[flips&&count(flips,"flip"),twists&&count(twists,"twist"),corks&&count(corks,"corkscrew")].filter(Boolean).join(" · "):"A textbook belly flop!")+"\n"+state.range+" m through the air"
        :far?"Step onto the pad beside the Portara to ride."
        :"Ready for a 94 m plunge?\nThe lift takes you straight to the top.";
      board.textContent=completed?"Ride Again":"Ride Slide";board.hidden=far;
      ticket.hidden=false;
    };
    const targets=[lift.dock,lift.wheel,lift.pod];
    const picker=BL.weaponTargets.create(targets.map(node=>({node,owner:models}))),ray={},hit={};
    const hitTest=(x,y,solids)=>{
      renderer.ray(x,y,camera,ray);
      const {ox,oy,oz,dx,dy,dz}=ray;
      if(!picker.ray(hit,ox,oy,oz,dx,dy,dz,camera.far))return false;
      for(let t=.5;t<hit.distance-.1;t+=.5)if(oy+t*dy<land.heightAt(ox+t*dx,oz+t*dz))return false;
      return solids.segmentClear(ox,oy,oz,hit.x,hit.y,hit.z,.01,.01,lift.shell);
    };
    const atDock=(radius=5)=>{
      const x=p.x-lift.x,z=p.z-lift.z;
      return Math.abs(p.y-avatar.baseY-lift.y)<2&&x*x+z*z<radius*radius&&x*Math.sin(lift.yaw)+z*Math.cos(lift.yaw)>-.5;
    };
    // The sign can be tapped from across the summit. Only an Ooga at the pad can board.
    const invite=hit=>{
      if(!hit)return false;
      offer(false,!atDock());return true;
    };
    const label=(touch?"Ride Slide":"Space · Ride Slide")+"\nLift to the top";
    let context=null,master=null,audio=null;
    const startSound=()=>{
      if(context&&!audio)audio=sound(context,master);
      audio?.arm();
      if(state.phase==="lift"){audio?.cue(85,350,.25);audio?.rush(.65,2400);}
      else audio?.glide(speed/TOP_SPEED);
    };
    const connect=(ctx,gain)=>{
      context=ctx;master=gain;
      // The Slide click can itself be the gesture that opens the weather context.
      if(state.phase==="slide"||state.phase==="lift")startSound();
    };
    const phase=(name,label,hint)=>{
      tick=0;readout=-1;state.phase=name;title.textContent=label;help.textContent=hint;
    };
    const finish=(completed=false)=>{
      if(state.phase==="idle")return;
      // Stepping off the lift leaves the Ooga at the pad. Every later exit is the ride's own, at the booth.
      const view=state.phase==="lift"?padView:returnView;
      fade=0;lift.reset();skip.hidden=true;
      audio?.stop();state.phase="idle";panel.hidden=true;document.body.classList.remove("dsb-riding");
      body.quaternion=null;BL.scene.hideFromCamera(parts.head,state,false);boat.visible=spray.root.visible=plume.root.visible=false;
      crew.recoverDragged(avatar);crew.poseWeapon(avatar);
      if(jet)crew.wearJetpack(avatar,BL.hubModels.jetpack(),BL.hubModels.jetFlame());
      pilot.setExternalControl(false);pilot.setActive(true);input.reset();waterInteraction.clear();
      pilot.navigate(view);pilot.showAct();
      if(completed){audio?.cue(420,840,.22);offer(true);}
    };
    const stand=()=>BL.crew.poseGait(avatar,BL.crew.GAIT.stand);
    const dive=()=>{
      fade=0;stand();lift.reset();skip.hidden=true;
      phase("slide","Bellyflop Classic",touch?"Push up for turbo · Hold directions in the air":"Hold W or ↑ for turbo · Steer in the air");
      result.textContent="TURBO";meter.value=0;
      audio?.glide(speed/TOP_SPEED);
    };
    const skipLift=()=>{if(state.phase==="lift")dive();};
    const nearest=(a,b)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a));
    // The rider's side of the ticks before the lift moves. The camera starts from the walk's own view.
    const approach=()=>{
      const q=lift.pod.position,k=1-tick/boarding;
      if(away){
        fade=1-Math.abs(2*k-1);
        if(k>=.5){stand();place(q.x,q.y+avatar.bodyHeight*.5,q.z,body.rotation.y);return;}
        quat.fromEuler(pose,0,from.yaw,0);place(from.x,from.y+avatar.bodyHeight*.5,from.z,from.yaw);
        Object.assign(eye,from.eye);Object.assign(target,from.target);camera.fov=from.fov;
        return;
      }
      // Bend toward the open front of the pad. A straight walk from its side would cross the sign's posts.
      const rest=1-k,mix=smooth(k),cx=from.bendX,cz=from.bendZ;
      const dx=rest*(cx-from.x)+k*(q.x-cx),dz=rest*(cz-from.z)+k*(q.z-cz);
      const course=Math.hypot(dx,dz)>.05?nearest(from.yaw,Math.atan2(dx,dz)):from.yaw;
      let yaw=lerp(from.yaw,course,smooth(k*4));
      yaw=lerp(yaw,nearest(yaw,lift.yaw-Math.PI),smooth((k-.7)/.3));
      BL.crew.poseGait(avatar,BL.crew.GAIT.walk,from.span*k*2.9);
      quat.fromEuler(pose,0,yaw,0);
      place(rest*rest*from.x+2*k*rest*cx+k*k*q.x,lerp(from.y,q.y,Math.min(1,k*6))+avatar.bodyHeight*.5,rest*rest*from.z+2*k*rest*cz+k*k*q.z,yaw);
      const a=from.eye,b=from.target;
      set(eye,lerp(a.x,eye.x,mix),lerp(a.y,eye.y,mix),lerp(a.z,eye.z,mix));
      set(target,lerp(b.x,target.x,mix),lerp(b.y,target.y,mix),lerp(b.z,target.z,mix));
      camera.fov=lerp(from.fov,camera.fov,mix);
    };
    // The piston clears the pad and its sign vertically, then crosses above the tank and
    // settles at the lip. Blend into the existing plunge camera before release.
    const ascent=t=>{
      const u=Math.max(0,tick)/LIFT_TICKS,rise=smooth((u-.09)/.76),across=smooth((u-.36)/.55),dock=smooth((u-.7)/.3);
      const q=lift.pod.position,yaw=lerp(lift.yaw-Math.PI,at.yaw,across);
      const pressure=Math.sin(Math.PI*rise);
      // Pass above the rolled rim, then lower the platform vertically into the trough.
      set(q,lerp(lift.x,at.x,across),lerp(lift.y,at.y+.05,rise)+pressure*15+6*rise*(1-dock),lerp(lift.z,at.z,across));
      lift.pod.rotation.y=yaw;lift.jet.visible=pressure>.01;
      lift.jet.scale.y=pressure*(3.8+.35*Math.sin(t*48));
      lift.exhaust(t,pressure);
      quat.fromEuler(pose,0,yaw,0);limbs(.28+pressure*.6,.23+pressure*1.15,0);
      place(q.x,q.y+avatar.bodyHeight*.5,q.z,yaw);
      const tall=renderer.size.height>renderer.size.width;
      const sweep=smooth((u-.1)/.42),angle=lift.yaw+rise*.63,r=(tall?6.9:5.7)+pressure*1.2;
      set(eye,q.x+Math.sin(angle)*r,q.y+3+sweep*(tall?10:7.5),q.z+Math.cos(angle)*r);
      set(target,q.x,q.y+2.05-sweep*2.4,q.z);
      camera.fov=lerp(tall?1.44:1.1,tall?1.19:1,sweep);topCamera(dock);
      meter.value=rise;
      const altitude=Math.round(q.y-SEA);
      if(readout!==altitude){readout=altitude;result.textContent=altitude+" m";}
      if(tick<0)approach();
    };
    const begin=()=>{
      if(state.phase!=="idle"||pilot.player!==avatar)return false;
      dismiss();
      away=!atDock();
      set(from,p.x,p.y-avatar.baseY,p.z);from.yaw=body.rotation.y;
      Object.assign(from.eye,eye);Object.assign(from.target,target);from.fov=camera.fov;
      input.reset();pilot.setActive(false);pilot.setExternalControl(true);
      // Clear steering, jump state and articulated walking poses before crew updates pause.
      if(reduced.matches)crew.relocatePlayer(start,start.yaw);
      else crew.relocatePlayer(from,from.yaw);
      jet=crew.removeJetpack(avatar);
      parts.club.visible=parts.gun.visible=false;parts.armR.quaternion=parts.armL.quaternion=null;
      camera.up=null;camera.fov=1.08;
      state.moves=state.unique=state.airTicks=state.range=0;state.score=1;
      remainder=distance=boost=points=seen=progress=duration=wake=0;last=-1;move=4;speed=7;
      flips=twists=corks=0;
      body.quaternion=pose;
      panel.hidden=false;document.body.classList.add("dsb-riding");
      if(reduced.matches)dive();
      else{
        phase("lift","Olympus Express",touch?"Straight to the top!":"Enter to skip lift");
        const aside=Math.abs((from.x-lift.x)*Math.cos(lift.yaw)-(from.z-lift.z)*Math.sin(lift.yaw)),front=4.2*Math.min(1,aside/1.2);
        from.bendX=lift.x+front*Math.sin(lift.yaw);from.bendZ=lift.z+front*Math.cos(lift.yaw);
        from.span=.8*(Math.hypot(from.bendX-from.x,from.bendZ-from.z)+front);
        boarding=tick=away?-60:-clamp(Math.round(24*from.span),30,150);
        skip.hidden=false;track.sample(1.25,at);ascent(0);
      }
      startSound();
      return true;
    };

    // A direction commits a full turn. Score once, at completion. Repeats still count,
    // but only changing direction and combining axes can reach a perfect ten.
    const trick=axes=>{
      if(!duration){
        const x=Math.abs(axes.x)>.38?Math.sign(axes.x):0,y=Math.abs(axes.y)>.38?Math.sign(axes.y):0;
        if(!x&&!y)return;
        const needed=x&&y?116:x?84:98;
        if(AIR-state.airTicks<needed)return;
        move=4+3*y+x;duration=needed;
        title.textContent=names[move];
      }
      if(++progress<duration)return;
      const fresh=!(seen&(1<<move)),combo=move%3!==1&&Math.abs(move-4)>1;
      if(fresh){state.unique++;seen|=1<<move;}
      points+=(combo?6:4)+(fresh?4:0)+(last===move?0:1);
      if(combo)corks++;else if(move%3===1)flips++;else twists++;
      state.moves++;state.score=Math.min(10,1+Math.floor(points/10));last=move;
      result.textContent=state.score+"/10 · "+state.moves+(state.moves===1?" move":" moves");
      audio?.cue(360+state.moves*28,combo?1100:780,.13);
      title.textContent=names[move]+" ✓";duration=progress=0;
    };
    const splash=()=>{
      phase("splash","BELLY FLOP!",state.range+" m flight · Ambulance inbound");
      audio?.slap();meter.value=1;
      for(let i=0;i<3;i++)waterInteraction.emit(landX,SEA,landZ,.6+i*.8,.94,2+i*.5,0,0,0,-1,0,0,7);
      boat.visible=true;
    };
    const step=axes=>{
      tick++;
      if(state.phase==="lift"){
        if(tick===0){fade=0;stand();}
        if(tick===30){
          audio?.cue(110,720,.72);audio?.rush(.16,1450,.72,340);
          for(let i=0;i<24;i++){
            const a=i*TAU/24,x=Math.sin(a),z=Math.cos(a);
            fx.spawnParticle(mist,lift.x+x*.87,lift.y,lift.z+z*.87,3*x,1+i%4,3*z,.65,1,3,lift.y-.2);
          }
        }
        if(tick===280){audio?.cue(990,660,.22);audio?.rush(.12,900);}
        if(tick===LIFT_TICKS)dive();
      }else if(state.phase==="slide"){
        if(tick<=96)return;
        const turbo=axes.y>.35||axes.sprint;
        // Gravity accelerates the long plunge. Water jets carry the rider up
        // the return hill, with drag increasing at speed.
        track.sample(distance+2.4,at);
        const acceleration=9.81*Math.sin(at.pitch)+(turbo?6.8:3.6)-.0036*speed*speed;
        speed=clamp(speed+acceleration/120,7,TOP_SPEED);
        distance+=speed/120;
        if(turbo)boost+=speed/120;
        if(distance+2.4<track.length)return;
        state.range=Math.round(MIN_RANGE+EXTRA_RANGE*Math.min(1,boost/(track.length-2.4)));
        landX=end.x+s*state.range;landZ=end.z+c*state.range;
        BL.scene.hideFromCamera(parts.head,state,false);spray.root.visible=false;
        phase("air","10 seconds to show off",touch?"Up/down flips · Side twists · Diagonal corks":"W/S flip · A/D twist · Diagonals corkscrew");
        audio?.cue(240,920,.48);audio?.rush(0,660,.31,260);
        result.textContent="1/10 · 0 moves";
      }else if(state.phase==="air"){
        trick(axes);state.airTicks++;
        if(state.airTicks===AIR)splash();
      }else if(state.phase==="splash"){
        if(tick===55)audio?.rush(.64,2600);
        if(tick===162)audio?.rush(.58,1400);
        if(tick===268){title.textContent="Sea ambulance";help.textContent="Scoop deployed!";audio?.rush(.2,680);}
        if(tick!==PICKUP*120)return;
        audio?.rush(.38,680);
        phase("rescue","Sea ambulance",state.unique+(state.unique===1?" style":" styles")+" · Returning to Noderunner");
      }else if(state.phase==="rescue"&&tick===RETURN*120){
        audio?.siren(-1);audio?.cue(150,1250,.38);audio?.rush(0,1200,.32,430);
        phase("shore","Express discharge","Next stop · DJ booth");
      }else if(state.phase==="shore"){
        if(tick===THROW*120){
          audio?.cue(210,60,.16);audio?.rush(.24,1050);
          for(let i=0;i<32;i++){
            const a=i*2.4,v=1+i%6;
            fx.spawnParticle(sand,bank.x,bank.y+.1,bank.z,Math.sin(a)*v,1+i%5,Math.cos(a)*v,.7,1,14,bank.y);
          }
        }
        if(tick===(THROW+BOUNCE)*120)finish(true);
      }
    };

    const limbs=(reach,spread,tuck,parts=avatar.parts)=>{
      parts.armL.rotation.x=parts.armR.rotation.x=-reach;
      parts.armL.rotation.z=spread;parts.armR.rotation.z=-spread;
      parts.legL.rotation.x=parts.legR.rotation.x=-tuck;
      parts.legL.rotation.z=spread*.19;parts.legR.rotation.z=-spread*.19;
      parts.head.rotation.x=-reach*.16;
    };
    // Pivot through the middle of the torso, not the feet, including for tall visitors.
    const place=(x,y,z,yaw,rider=avatar)=>{
      const root=rider.root;
      quat.rotateVec(off,root.quaternion,0,rider.bodyHeight*.5-rider.baseY,0);
      set(root.position,x-off[0],y-off[1],z-off[2]);root.rotation.y=yaw;
    };
    const guestAt={};
    const chute=(rider,along,dive,at)=>{
      track.sample(along,at);
      const yaw=at.yaw,dx=Math.sin(yaw),dz=Math.cos(yaw);
      const lift=lerp(rider.bodyHeight*.5,rider.bodyHeight*.21,dive)+Math.sin(Math.PI*dive)*.82;
      quat.fromEuler(rider.root.quaternion,dive*(Math.PI/2+at.pitch),yaw,0);
      limbs(2.9*dive,.23,0,rider.parts);
      const x=at.x+dx*Math.sin(at.pitch)*lift,y=at.y+Math.cos(at.pitch)*lift,z=at.z+dz*Math.sin(at.pitch)*lift;
      place(x,y,z,yaw,rider);
    };
    const ride=t=>{
      const dive=smooth(t/.8);
      chute(avatar,Math.min(track.length,distance+1.25+1.15*dive),dive,at);
      // Cut on the dive. Follow the rider's head with the horizon level and
      // look through each bend, continuing along the tangent past the lip.
      if(t<.3)topCamera(1);
      else{
        BL.scene.hideFromCamera(parts.head,state,true);
        const h=avatar.traits.height,fast=smooth((speed-7)/(TOP_SPEED-7));
        quat.rotateVec(off,pose,0,parts.head.position.y+.19*h,-.1*h);
        set(eye,p.x+off[0],p.y+off[1],p.z+off[2]);
        const look=distance+2.4+4.6+fast*2.6,beyond=Math.max(0,look-track.length);
        track.sample(Math.min(track.length,look),ahead);
        const reach=beyond*Math.cos(end.pitch);
        set(target,ahead.x+s*reach,ahead.y+.32-beyond*Math.sin(end.pitch),ahead.z+c*reach);
        camera.fov=(renderer.size.height>renderer.size.width?1.57:1.24)+fast*.28;
        spray.update(at,camera,Math.tan(camera.fov*.5)*renderer.size.width/renderer.size.height,t,distance,speed/TOP_SPEED);
      }
      meter.value=Math.min(1,boost/(track.length-2.4));
      const speedKmh=Math.round(speed*3.6);
      if(readout!==speedKmh){
        readout=speedKmh;audio?.glide(speed/TOP_SPEED);
        result.textContent=(boost>0?"Turbo · ":"")+speedKmh+" km/h";
      }
    };
    const flying=(rider,q,u,trick,k)=>{
      const flip=Math.floor(trick/3)-1,twist=trick%3-1;
      quat.fromEuler(q,Math.PI/2+end.pitch*(1-smooth(u*4))+TAU*flip*k,launchYaw,0);
      quat.fromAxisAngle(turn,0,1,0,TAU*twist*k);quat.multiply(q,q,turn);
      const curl=Math.sin(Math.PI*k),fan=smooth(u*6);
      limbs(2.9*(1-fan)+curl*.85,lerp(.23,1.52,fan)*(1-curl*.85),Math.abs(flip)*curl*1.5,rider.parts);
    };
    const flight=()=>{
      camera.fov=1.08;
      const u=state.airTicks/AIR,arc=u*(1-u),yaw=launchYaw;
      const along=state.range*u+belly*Math.sin(end.pitch)*(1-u);
      const x=end.x+s*along,y=lerp(end.y+belly*Math.cos(end.pitch),SEA+.14,u)+352*arc,z=end.z+c*along;
      flying(avatar,pose,u,move,duration?smooth(progress/duration):0);
      place(x,y,z,yaw);
      const angle=yaw+smooth(u*1.65)*2.45,r=5.8+arc*3;
      set(eye,x-Math.sin(angle)*r,y+3+Math.cos(u*TAU)*1.2,z-Math.cos(angle)*r);
      set(target,x,y-.45,z);
      meter.value=1-u;
      const tenths=Math.ceil((AIR-tick)/12);
      if(readout!==tenths){readout=tenths;help.textContent=(tenths/10).toFixed(1)+" s · "+(touch?"↕ flip · ↔ twist · ↗ corkscrew":"W/S flip · A/D twist · Mix both");}
    };
    const discharge=(t,bx,by,bz,yaw,rider)=>{
      const belly=rider.bodyHeight*.21;
      // Fire over the timber crossbeam. One sandy bounce clears the
      // stacked barrels between the beach and the DJ console.
      const q=returnView.position,first=t<THROW,k=first?t/THROW:(t-THROW)/BOUNCE;
      const h=4*k*(1-k),air=first?k:1,roll=first?0:k;
      const x=first?lerp(bx,bank.x,k):lerp(bank.x,q.x,k),z=first?lerp(bz,bank.z,k):lerp(bank.z,q.z,k);
      const y=first?lerp(by,bank.y+belly,k)+h*10.5:lerp(bank.y+belly,q.y+rider.bodyHeight*.5,k)+h*4.2;
      quat.fromEuler(rider.root.quaternion,Math.PI*.5+TAU*air+Math.PI*1.5*smooth(roll),lerp(yaw,returnView.yaw-Math.PI,smooth(roll)),0);
      limbs(1.6*h,1.36*(1-smooth(roll)),h*.87,rider.parts);place(x,y,z,yaw,rider);
      if(rider!==avatar)return;
      const close=smooth(roll),r=lerp(touch?11:8,5,close),angle=lerp(.66,returnView.yaw,close);
      set(eye,x+Math.sin(angle)*r,y+lerp(3.6,-.65,close),z+Math.cos(angle)*r);
      set(target,x,y+.55,z);
    };
    const rescue=(t,pickup,shore,rider,ambulance,landX,landZ)=>{
      const {boat,pad}=ambulance,belly=rider.bodyHeight*.21;
      const u=pickup?0:shore?1:1-(1-t/RETURN)**1.45;
      // Head north for home past the fishing boat working off the pier heads, then swing into the
      // channel. Match the cubic's final tangent and speed to the straight run between the two piers.
      const bend=72/(72+mouth-dock),v=Math.min(1,u/bend),a=1-v,along=1.86;
      const yaw0=Math.atan2(10,-65),reach=3.35;
      const x0=landX+along*Math.sin(yaw0)-reach*Math.cos(yaw0),z0=landZ+along*Math.cos(yaw0)+reach*Math.sin(yaw0);
      const x=lerp(x0,lane,v*v*(3-2*v))+30*v*a*a;
      const z=a*a*a*z0+3*v*a*a*(z0-65)+3*v*v*a*(mouth+24)+v*v*v*mouth
        -(mouth-dock)*Math.max(0,(u-bend)/(1-bend));
      const yaw=v===1?-Math.PI:Math.atan2(10*a*a+2*v*a*(lane-x0-10),-65*a*a+2*v*a*(mouth+89-z0)-24*v*v);
      // Arrive bow first, skip off the wake and brake alongside the swimmer.
      const dx=Math.sin(yaw),dz=Math.cos(yaw),left=pickup?Math.max(0,2.45-t):0;
      const approach=left>.9?39.6*(left-.45):22*left*left;
      const jump=pickup?clamp((t-1.32)/.76,0,1):0,skip=4*jump*(1-jump);
      const clock=pickup?t:shore?PICKUP+RETURN+t:PICKUP+t;
      set(boat.position,x-approach*dx,SEA+.06*Math.sin(clock*5)+skip*1.55,z-approach*dz);
      boat.rotation.y=yaw;boat.rotation.x=skip*(jump-.5)*.96;
      ambulance.run(clock,pickup?Math.min(1,left/.9):shore?0:Math.min(1,(RETURN-t)*2));
      if(!shore&&rider===avatar)audio?.siren(clock);
      const deploy=pickup?smooth((t-1.76)/.55):0,lift=pickup?smooth((t-2.45)/.98):1;
      const retract=pickup?smooth((t-2.86)/.54):1,out=deploy*(1-retract);
      const launch=shore?1-smooth(t/.5):pickup?0:smooth((t-RETURN+.18)/.18);
      const deck=1.16+out*(.71-2.12*(1-smooth((t-2.47)/.38)));
      ambulance.lift(reach*out,deck+launch*1.15,-launch*.67);
      const bx=x-dx*along+dz*pad.position.x,bz=z-dz*along-dx*pad.position.x;
      const by=boat.position.y+deck+belly+launch*1.15;
      if(shore){discharge(t,bx,SEA+2.31+belly,bz,yaw,rider);return;}
      const py=pickup?Math.max(SEA+.16,by):by;
      quat.fromEuler(rider.root.quaternion,Math.PI/2,lerp(launchYaw,yaw,lift),0);
      const waiting=pickup&&t<2.45;
      limbs(0,1.5-lift*1.34,0,rider.parts);place(waiting?landX:bx,waiting?SEA+.16:py,waiting?landZ:bz,yaw,rider);
      if(rider!==avatar)return;
      const focusX=waiting?landX:bx,focusZ=waiting?landZ:bz;
      const angle=yaw+lerp(-1.32,-.29,smooth(u*3)),r=touch?13:8.4;
      set(eye,focusX-Math.sin(angle)*r,SEA+4.45,focusZ-Math.cos(angle)*r);
      set(target,focusX+dx*1.35,SEA+1.1,focusZ+dz*1.35);
      if(pickup){
        plume.update(landX,SEA,landZ,t);spray.burst(landX,SEA,landZ,t);
        // Pull back with the rising water, closing on the stretcher as it falls.
        const wide=(1-Math.max(0,1-t/.61)**3)*(1-smooth((t-1.32)/1.13));
        const tall=renderer.size.height>renderer.size.width,back=wide*(tall?32:33);
        eye.x-=Math.sin(angle)*back;eye.z-=Math.cos(angle)*back;eye.y+=wide*6.5;
        target.x+=wide*6*smooth((t-1.02)/.6);target.y+=wide*17.5*(1-smooth((t-1.25)/.8));
        camera.fov=1.08+wide*(tall?.36:.2);
      }
    };
    // The chute uses hundredths of a percent along the same arc the mesh uses.
    // The boat needs the landing range as well as its phase to round the piers.
    const share=v=>{
      if(state.phase==="lift"&&tick<0)return;
      let gait=LIFT,mix=0;
      if(state.phase==="slide"){
        if(tick<96){gait=DIVE;mix=Math.round(100*smooth(tick/96));}
        else{
          const along=Math.min(9999,Math.round(10000*(distance+2.4)/track.length));
          gait=CHUTE+Math.floor(along/100);mix=along%100;
        }
      }else if(state.phase==="air"){
        gait=FLIGHT+move;mix=duration?Math.round(100*smooth(progress/duration)):0;
      }else if(state.phase==="splash"||state.phase==="rescue"){
        const pickup=state.phase==="splash";
        gait=(pickup?PICKING_UP:SAILING)+state.range-MIN_RANGE;
        mix=Math.round(100*tick/(120*(pickup?PICKUP:RETURN)));
      }else if(state.phase==="shore"){gait=SHORE;mix=Math.round(100*tick/(120*(THROW+BOUNCE)));}
      v[17]=gait;v[22]=mix;
    };
    // Draw only visible outdoor bodies. Release before the remote pool restores
    // normal gaits, even on cancellation, scene changes or a lost connection.
    const guests=[],pods=[],boats=[],plumes=[],targetPose=quat.create();
    let podCount=0,boatCount=0,plumeCount=0;
    const releaseGuests=()=>{
      while(guests.length)guests.pop().root.quaternion=null;
      while(podCount)pods[--podCount].visible=false;
      while(boatCount)boats[--boatCount].boat.visible=false;
      while(plumeCount)plumes[--plumeCount].root.visible=false;
    };
    const showGuests=(remotes,dt)=>{
      const list=remotes?.actors(),blend=list?.length?1-Math.exp(-10*dt):0;
      for(let i=0;list&&i<list.length;i++){
        const id=list[i].id,rec=BL.net.remotes.get(id);
        if(!rec?.visualBody||!rec.visual||rec.poseZone!=="dsb-outside"||rec.zone!==rec.poseZone)continue;
        const code=rec.visual[17],u=rec.visual[22]/100;
        if(code<LIFT||code>SHORE)continue;
        const rider=remotes.body(id);
        if(!rider?.root.visible)continue;
        guests.push(rider);
        const root=rider.root,pos=root.position,g=rider.slidePose??={q:quat.create(),phase:0,value:0};
        root.quaternion=g.q;
        if(code===LIFT){
          const pod=pods[podCount]??=models.guestPod();podCount++;
          pod.visible=true;pod.rotation.y=root.rotation.y;
          set(pod.position,pos.x,pos.y-rider.baseY,pos.z);
          quat.fromEuler(g.q,0,root.rotation.y,0);limbs(.65,1.1,0,rider.parts);
        }else if(code<FLIGHT){
          // Ease distance, not a chord through the wall of a tight bend.
          const dive=code===DIVE?u:1;
          const along=code===DIVE?1.25+1.15*u:track.length*(code-CHUTE+u)/100;
          g.value=g.phase===CHUTE&&Math.abs(along-g.value)<10?lerp(g.value,along,blend):along;
          chute(rider,g.value,dive,guestAt);
        }else if(code<PICKING_UP){
          const away=(pos.x-end.x)*s+(pos.z-end.z)*c;
          flying(rider,targetPose,clamp(away/MIN_RANGE,0,1),code-FLIGHT,u);
          quat.slerpTo(g.q,targetPose,g.phase===FLIGHT?blend:1);
        }else{
          const pickup=code<SAILING,shore=code===SHORE;
          const range=MIN_RANGE+(shore?0:code-(pickup?PICKING_UP:SAILING));
          const t=u*(pickup?PICKUP:shore?THROW+BOUNCE:RETURN);
          g.value=g.phase===code&&Math.abs(t-g.value)<.5?lerp(g.value,t,blend):t;
          const craft=boats[boatCount]??=models.guestBoat();boatCount++;
          const x=end.x+s*range,z=end.z+c*range;
          craft.boat.visible=true;
          rescue(g.value,pickup,shore,rider,craft,x,z);
          if(pickup&&g.value<2.35){
            const splash=plumes[plumeCount]??=models.guestPlume();plumeCount++;
            splash.update(x,SEA,z,g.value);
          }
        }
        g.phase=code===LIFT||code>=PICKING_UP?code:code<FLIGHT?CHUTE:FLIGHT;
      }
    };
    const update=(dt,time)=>{
      models.flow(time,renderer.quality==="low");
      if(!ticket.hidden){
        if(!ticket.contains(document.activeElement))ticketTime-=dt;
        if(ticketTime<=0||Math.hypot(p.x-originX,p.y-originY,p.z-originZ)>2)dismiss();
      }
      if(state.phase==="idle")return;
      const axes=pilot.controls.read();
      // The director caps a frame at 100 ms. Preserve the ten-second window at
      // 10–30 fps too, but never try to make up time from a suspended tab.
      remainder+=Math.min(dt,.1)*120;
      while(remainder>=1&&state.phase!=="idle"){remainder--;step(axes);}
      const t=tick/120;
      if(state.phase==="idle")return;
      if(state.phase==="lift")ascent(t);
      else if(state.phase==="slide")ride(t);
      else if(state.phase==="air")flight();
      else rescue(t,state.phase==="splash",state.phase==="shore",avatar,ambulance,landX,landZ);
      if(state.phase==="rescue"){
        wake+=dt;
        if(wake>.045){
          wake=0;
          const yaw=body.rotation.y,dx=Math.sin(yaw),dz=Math.cos(yaw);
          for(let side=-1;side<=1;side+=2){
            const x=p.x+side*dz*1.35,z=p.z-side*dx*1.35;
            waterInteraction.emit(x,SEA,z,.45,.75,1.4,dx,dz,1);
            fx.spawnParticle(mist,x,SEA+.14,z,side*dz*2-dx*3,2,side*-dx*2-dz*3,.45,2,9,SEA);
          }
        }
      }
    };
    return {state,track,lift,boat,pad,bank,share,releaseGuests,showGuests,lights:ambulance.lights,spray:spray.root,plume:plume.root,padView,rideRoot:models.ride,atDock,label,hitTest,invite,dismiss,get offered(){return !ticket.hidden;},get fade(){return fade;},begin,skipLift,finish,connect,update,get active(){return state.phase!=="idle";},dispose:()=>{releaseGuests();dismiss();finish();audio?.dispose();models.dispose();}};
  };
  BL.dsbSlide={create};
})();
