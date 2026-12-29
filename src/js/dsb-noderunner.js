// Historical blue waterfront taverna/pergola adapted to the approved harbor facade.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,{block,sign}=BL.dsbModels;
  // One grid for both the DJ and the line of dancers. Signed-out pages use
  // the midpoint of the trip to the same clock. No listener sets the tempo.
  const createTiming=()=>{
    let request=null,next=0,grid=null,offset=0;
    const rhythm={beat:0,rate:2,playing:true,analysed:false,energy:0};
    const poll=async start=>{
      const controller=request=new AbortController();
      const timer=setTimeout(()=>controller.abort(),4000);
      try{
        const response=await fetch("/api/dsb/timing",{credentials:"omit",signal:controller.signal});
        if(!response.ok)throw Error("Timing unavailable");
        const {now,grid:g}=await response.json(),end=Date.now();
        if(request!==controller||controller.signal.aborted)return;
        if(!g){grid=null;return;}
        if(!Number.isFinite(now)||!Number.isSafeInteger(g.beat)||!Number.isFinite(g.at)||Math.abs(now-g.at)>6000||
           !Number.isFinite(g.period)||g.period<315||g.period>750||!Number.isFinite(g.strength)||g.strength<0||g.strength>1||
           !Number.isFinite(g.measured)||now-g.measured<0||now-g.measured>4500)return;
        offset=now-(start+end)/2;
        grid=g;
      }catch{
        if(request===controller)next=Date.now()+10000;
      }finally{
        clearTimeout(timer);
        if(request===controller)request=null;
      }
    };
    const stop=()=>{request?.abort();request=null;grid=null;};
    const update=(wanted,roomTime)=>{
      if(!wanted){if(request||grid)stop();return null;}
      const now=Date.now();
      if(!request&&now>=next){next=now+3000;poll(now);}
      if(!grid)return null;
      const time=roomTime??now+offset;
      if(Math.abs(time-grid.measured)>8000){grid=null;return null;}
      rhythm.beat=(grid.beat+(time-grid.at)/grid.period+64)%64;
      rhythm.rate=1000/grid.period;
      rhythm.energy=.32+.68*grid.strength;
      return rhythm;
    };
    return {update,stop};
  };
  const create=({root,land,camera})=>{
    const building=land.buildings.find(b=>b.name==="Noderunner waterfront");
    const group=S.createNode({position:{x:building.x,y:0,z:building.z},rotation:{x:0,y:building.yaw,z:0}});
    S.addChild(root,group);
    const c=Math.cos(building.yaw),s=Math.sin(building.yaw),glows=[],contacts=[];
    const at=(x,z)=>({x:building.x+c*x+s*z,z:building.z-s*x+c*z});
    const ground=(x,z)=>land.heightAt(building.x+c*x+s*z,building.z-s*x+c*z);
    const foot=(color,x,z,w,h,d)=>{
      // Seat every prop's bottom on the highest sampled footprint corner.
      const y=Math.max(ground(x-w/2,z-d/2),ground(x+w/2,z-d/2),ground(x-w/2,z+d/2),ground(x+w/2,z+d/2));
      contacts.push({x,z,w,d,y});return block(group,color,x,y+h/2,z,w,h,d);
    };
    const roof=building.floor+4.65;
    block(group,"#2b6599",0,building.floor+5.08,0,11.4,.22,8.3);
    // Match existing sign/arcade conventions for Canvas painter-order fallback.
    sign(group,"NODERUNNER",0,building.floor+3.85,4.12,.9,"#4fb7d5").depthBias=-.6;
    // Keep the approved screen frame; one uncached live-text mesh sits on its face.
    block(group,"#78543b",0,building.floor+2.3,4.14,5.8,2.5,.22);
    const screenFace=block(group,"#142d35",0,building.floor+2.3,4.28,5.35,2.1,.12);
    const screen=S.createNode({position:{x:0,y:building.floor+2.245,z:4.38},scale:{x:.9,y:.7,z:1}});screen.depthBias=-.6;S.addChild(group,screen);
    // The building foundation sits well above the promenade. Level a short
    // stage against it, using solid cabinets and a continuous front lip.
    const floor=ground(0,5.4)+.67;
    block(group,"#48302c",0,floor-.51,5.28,7.54,1.02,2.1);
    block(group,"#c17c47",0,floor-.059,5.28,7.56,.118,2.14);
    block(group,"#563325",0,floor+.54,5.837,4.8,1.08,.84);
    block(group,"#243145",0,floor+1.105,5.837,4.94,.108,.92);
    for(const x of [-3.15,3.15]){
      block(group,"#111728",x,floor+1.16,5.19,1.12,2.32,1.02);
      block(group,"#222844",x,floor+1.16,5.69,.98,2.19,.04);
    }
    // Portable radio on the left speaker, facing the dance floor.
    const radioY=floor+2.32;
    block(group,"#b54931",-3.15,radioY+.34,5.19,1.26,.68,.42);
    block(group,"#f5d8a0",-3.15,radioY+.34,5.41,1.14,.55,.04);
    for(let i=0;i<6;i++)block(group,"#433d44",-3.63+i*.09,radioY+.34,5.44,.045,.4,.03);
    block(group,"#284959",-2.89,radioY+.42,5.44,.45,.16,.03);
    block(group,"#74ffff",-2.92,radioY+.42,5.46,.04,.15,.02,.6);
    for(const x of [-3,-2.77])block(group,"#ad6432",x,radioY+.2,5.45,.12,.12,.08);
    block(group,"#abbac3",-3.49,radioY+1.01,5.14,.045,.85,.045).rotation.z=.38;
    // Slender outdoor pergola: road remains beyond the front posts.
    for(const x of [-4.6,4.6])for(const z of [4.45,6.45]){
      const y=ground(x,z);contacts.push({x,z,w:.18,d:.18,y});
      block(group,"#2f6fa5",x,(y+roof)/2,z,.18,roof-y,.18);
    }
    for(const z of [4.45,5.1,5.75,6.45])block(group,"#7e5c3c",0,roof,z,9.4,.15,.16);
    for(const x of [-4.6,0,4.6])block(group,"#2f6fa5",x,roof-.12,5.45,.16,.18,2.25);
    for(const x of [-4.4,4.4]){
      const bench=foot("#e7ddc8",x,5.3,1.15,.65,.6);
      block(group,"#386ea0",x,bench.position.y+.58,5.03,1.15,.6,.12);
      const lamp=block(group,"#ffe2a4",x,roof-.38,6.4,.24,.34,.24,.1);glows.push(lamp);
    }
    // Small port details beside the equipment, clear of the promenade and doors.
    for(const x of [-5,5]){
      const crate=foot("#8b7047",x,3.65,.75,.7,.65);
      block(group,"#c5ab79",x,crate.position.y+.2,3.65,.8,.12,.7);
    }
    const show=S.createNode({position:{...group.position},rotation:{...group.rotation}});
    S.addChild(root,show);
    const band=BL.dsbPerformance.create({root:show,ground,floor,camera}),spots=[at(-2,6.9),at(2,6.9)];
    const source=at(0,5.84);source.y=floor+1.4;
    const interactionFloor=ground(0,7);
    const dropOff=at(1.4,10.65);dropOff.y=ground(1.4,10.65);
    const review=at(0,9.5);review.y=land.heightAt(review.x,review.z);
    const solids=BL.solidProps.create();S.updateWorld(group);solids.add(group);solids.sync();
    const timing=createTiming();
    let audio=null,distance=Infinity,tempo=null;
    const near=p=>{const dx=p.x-building.x,dz=p.z-building.z,lx=c*dx-s*dz,lz=s*dx+c*dz;return Math.abs(lx)<4&&lz>4.6&&lz<11&&Math.abs(p.y-interactionFloor)<3;};
    // Collect only bodies the existing remote pool actually drew on the floor.
    // Reuse the slots and drop the references after posing this frame.
    const visitors=[];
    const gather=remotes=>{
      const list=remotes.actors();
      let n=0;
      for(let i=0;i<list.length;i++){
        const actor=list[i],rec=BL.net.remotes.get(actor.id);
        if(!rec||rec.zone!=="dsb-outside"||rec.poseZone!==rec.zone||rec.bodyKind!=="ooga"||!near(actor))continue;
        const cave=remotes.body(actor.id);
        if(!cave?.root.visible)continue;
        const slot=visitors[n]||(visitors[n]={});n++;
        const dx=actor.x-building.x,dz=actor.z-building.z;
        slot.x=c*dx-s*dz;slot.z=s*dx+c*dz;
        slot.move=rec.dance===1||rec.dance===2?rec.dance:0;
        slot.cave=slot.move?cave:null;
      }
      return n;
    };
    return {group,building,source,review,dropOff,contacts,solids,screen,screenFace,
      onTrack:band.onTrack,releasePose:band.releasePose,lights:o=>band.lights(o,spots),near,
      createAudio:(context,master)=>audio=BL.dsbRadio.create(context,master),
      update:(dt,listener,state,lampFactor,avatar=null,move=0,remotes=null)=>{
        distance=Math.hypot(listener.x-source.x,listener.y-source.y,listener.z-source.z);
        if(audio)audio.update(dt,distance,state.audioEnabled);
        const dx=listener.x-building.x,dz=listener.z-building.z;
        const eye=camera?.position||listener;
        const visible=state.exterior!==false&&Math.hypot(eye.x-source.x,eye.z-source.z)<42;
        const shared=visible&&remotes&&BL.net.state.room==="live"&&BL.net.state.dance;
        const count=shared?gather(remotes):0;
        let lead=move;
        for(let i=0;i<count;i++)lead=Math.max(lead,visitors[i].move);
        const roomTime=shared?BL.net.serverNow():null;
        const live=audio?.status.startsWith("LIVE");
        // A spectator can be looking at the party with their own radio off.
        const party=shared&&(lead>0||count>0);
        const wanted=visible&&(party||distance<42&&live&&audio.rhythm.playing)&&
          BL.net.state.backend&&!document.hidden;
        tempo=timing.update(wanted,roomTime);
        const clock=tempo?.beat??(shared?roomTime%32000/500:null);
        const rhythm=party?tempo:tempo&&live?tempo:audio?.rhythm;
        band.update(dt,rhythm,visible,c*dx-s*dz,s*dx+c*dz,live,clock,lead,visitors,count,party);
        if(avatar&&move)band.dance(avatar);
        for(let i=0;i<count;i++){
          const v=visitors[i];
          if(v.cave)band.dance(v.cave);
          v.cave=null;
        }
        for(let i=0;i<glows.length;i++)glows[i].glow=lampFactor*.65;
        return lead===2;
      },
      clearSegment:(ax,az,bx,bz,y,h,actor)=>solids.segmentClear(ax,y,az,bx,land.heightAt(bx,bz),bz,actor?.bodyRadius||.4,h),
      get audio(){return audio;},
      get stats(){return {distance,bpm:tempo?tempo.rate*60:null,beat:tempo?.beat??null,target:audio?audio.stats.target:0,level:audio?audio.stats.level:0,sources:audio?audio.stats.sources:0};},
      dispose:()=>{timing.stop();band.releasePose();solids.remove(group);S.removeChild(root,show);S.removeChild(root,group);}
    };
  };
  BL.dsbNoderunner={create,createTiming};
})();
