// Local Maxis rehearsal. Only ticketed previews share seats and arrivals.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,{lerp,clamp}=BL.math;
  const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
  const time=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");

  // Cloned rigs share a small set of anonymous looks. Don't claim a real seat or a remote slot.
  const audience=(room,ticketed=false)=>{
    const group=S.createNode(),guests=[],actors=[],looks=11;
    S.addChild(room.root,group);
    let enabled=true,clock=0,reaction="",elapsed=0,motion=0,travel=0,revision=0,alternate=false;
    const moving=direction=>{
      if(guests.length!==room.seats.length||motion)return;
      if(direction<0&&!enabled)return;
      enabled=group.visible=true;motion=direction;travel=0;
      if(direction>0)alternate=false;
      revision++;
    };
    let booked=null,self=0;
    const taken=i=>enabled&&(ticketed?booked?.[i]!=null&&booked[i].id!==self:!alternate||i%2===1)&&!room.seats[i].sitter;
    const assign=(places,id)=>{booked=places;self=id;revision++;};
    const react=name=>{reaction=name;elapsed=0;};
    const add=(i,look)=>{
      const bucketSeat=ticketed&&booked?.[i]?.id?!!booked[i].popcorn:i%3===1;
      if(guests[i])S.removeChild(group,guests[i].body.root);
      const seat=room.seats[i],body=BL.models.caveman(BL.contributors.traitsFor(look||"maxis-extra-"+(i*7%looks)));
      const {root,parts,traits}=body;
      parts.club.visible=parts.gun.visible=false;
      if(parts.shinR)BL.bodyFrameV2.poseSeatedLegs(parts,"seated");
      else parts.legL.rotation.x=parts.legR.rotation.x=-Math.PI/2;
      parts.armL.rotation.x=parts.armR.rotation.x=parts.shinR?BL.bodyFrameV2.restArm:-.76;
      if(bucketSeat){
        const bucket=S.createNode({geometry:BL.dressing.maxis("bucket")});
        const corn=S.createNode({geometry:BL.dressing.maxis("serving")});
        corn.position.y=.113;S.addChild(bucket,corn);S.addChild(root,bucket);
        const h=traits.height;
        Object.assign(bucket.position,{x:-.2*h,y:parts.armR.position.y-.18*h,z:.41*h});
        bucket.scale.x=bucket.scale.y=bucket.scale.z=h;
        if(parts.forearmR)BL.crew.reachArm(body,parts.armR,parts.forearmR,BL.math.quat.create(),-.34*h,bucket.position.y,.41*h,-.65,-1,-.1);
      }
      const hip=root.position.y,y=seat.y+traits.height*.08;
      Object.assign(root.position,{x:seat.x,y,z:seat.z});root.rotation.y=seat.ry;
      S.addChild(group,root);
      const actor={id:i,bucket:bucketSeat,duck:0,lean:0,x:seat.x,y:seat.y,z:seat.z,height:y-seat.y+parts.head.position.y+body.gunHeadBounds.max[1],radius:.3};
      const arms=[parts.armL,parts.armR].map((arm,index)=>{
        const fore=index?parts.forearmR:parts.forearmL;
        return {arm,fore,q:BL.math.quat.create(),prior:arm.quaternion,bend:fore?.rotation.x,rest:arm.rotation.x,side:index?-1:1};
      });
      guests[i]={look,seat,body,actor,arms,y,hip,path:BL.maxisStage.route(room,seat,i),up:false,leaving:false,holding:actor.bucket,
        delay:(i*17%23)*.018,tempo:16+i*13%9,pace:3.04+(i*7%9)*.035,phase:i*2.4,turn:(seat.viewYaw-Math.atan2(seat.x,seat.z+14.25))*.55};
    };
    const gesture=g=>{
      const t=elapsed-g.delay;
      const k=ease(t*5)*ease((2.35-t)*3),beat=Math.sin(t*g.tempo+g.phase),p=g.body.parts;
      const cheer=reaction==="cheer"||reaction==="ovation"&&g.actor.id%5===2;
      const h=g.body.traits.height,clap=!cheer&&(reaction==="clap"||reaction==="ovation");
      if(cheer||clap)p.head.rotation.x+=k*(cheer?-.16:.065*beat);
      if(reaction==="laugh")p.head.rotation.x-=k*(.24+.15*beat);
      if(reaction==="boo")p.head.rotation.y+=k*.4*Math.sin(t*11);
      for(const a of g.arms){
        if(a.side<0&&g.holding)continue;
        if(!k){
          a.arm.quaternion=a.prior;a.arm.rotation.x=a.rest;if(a.fore)a.fore.rotation.x=a.bend;
          continue;
        }
        const x=clap&&!g.holding?.13+.095*beat:cheer?.38+.06*beat:.26;
        const y=cheer?.43+.06*beat:clap?-.04:reaction==="laugh"?-.13+.05*beat:-.23;
        if(a.fore)BL.crew.reachArm(g.body,a.arm,a.fore,a.q,a.side*h*lerp(.31,x,k),
          a.arm.position.y+h*lerp(-.31,y,k),h*lerp(.23,cheer?.2:.42,k),a.side*.8,-1,-.1);
        else a.arm.rotation.x=lerp(a.rest,cheer?-2.7:-1.35+.18*beat,k);
      }
    };
    const update=(dt,lite=false)=>{
      if(!enabled)return;
      clock+=dt;elapsed+=dt;
      // Build at most one fresh template each frame. Subsequent seats only need clones.
      const end=Math.min(room.seats.length,guests.length+(guests.length<looks?1:3));
      const now=ticketed?performance.now():0;
      while(guests.length<end)add(guests.length,booked?.[guests.length]?.look);
      if(ticketed)for(let i=0;i<guests.length;i++){
        const v=booked?.[i];
        if(v?.look&&v.id!==self&&(guests[i].look!==v.look||guests[i].actor.bucket!==!!v.popcorn)){add(i,v.look);break;}
      }
      actors.length=0;
      if(motion)travel+=dt;
      let walking=false;
      for(const g of guests){
        const {seat,body,phase}=g;
        if(reaction&&elapsed>=2.8)gesture(g);
        const {actor,path}=g;
        const total=path[path.length-1].d;
        const visitor=booked?.[actor.id];
        let distance=visitor?.id&&!visitor.arrived?Math.min(total,(now-visitor.since)*.00345):total;
        if(motion){
          g.leaving=motion<0;
          const offset=motion>0?actor.id:room.seats.length-1-actor.id;
          const run=(travel-offset*.21)*g.pace;
          if(run<total)walking=true;
          distance=motion>0?run:total-run;
        }
        const local=elapsed-g.delay;
        const rise=reaction==="ovation"&&!motion?ease(local*3)*ease((2.35-local)*3):0;
        if(distance<total||motion||rise||g.up||body.root.position.z!==seat.z||body.root.position.y!==g.y)
          BL.maxisStage.pose(room,g,distance,rise,dt);
        body.root.visible=taken(actor.id)&&distance>=0;
        if(!body.root.visible)continue;
        actors.push(g.actor);
        const head=body.parts.head;
        if(lite&&!reaction&&!actor.duck&&!motion)continue;
        const glance=Math.max(0,Math.sin(clock*.57+phase*1.6)-.91);
        head.rotation.y=(motion&&g.up?0:g.turn)+.064*Math.sin(clock*.79+phase)+(actor.id%2?3:-3)*glance;
        head.rotation.x=-.08+.035*Math.sin(clock*1.7+phase)+.11*Math.max(0,Math.sin(clock*.68+phase)-.82)*5;
        if(reaction&&elapsed<2.8)gesture(g);
        head.rotation.z=0;
        if(actor.duck>0){
          actor.duck=Math.max(0,actor.duck-dt);
          const duck=actor.duck<.48?Math.sin(Math.PI*actor.duck/.48):0;
          head.rotation.x+=duck*.72;head.rotation.z=duck*actor.lean;
          if(!motion&&!rise)body.root.position.y=g.y-.17*duck;
        }
        head.geometry=(clock+phase)%(3.8+actor.id%7*.27)<.12?body.headClosed:body.headOpen;
      }
      if(motion&&!walking){if(motion<0){enabled=group.visible=false;actors.length=0;}motion=0;revision++;}
      if(elapsed>=2.8)reaction="";
    };
    return {actors,react,taken,moving,assign,get revision(){return revision;},get busy(){return motion!==0;},
      half:()=>{alternate=true;enabled=group.visible=true;revision++;},
      body:id=>guests[id]?.body,update,get enabled(){return enabled;},
      toggle:()=>{motion=0;alternate=false;revision++;enabled=group.visible=!enabled;if(!enabled){actors.length=0;for(const g of guests)g.body.root.visible=false;}},
      dispose:()=>{S.removeChild(room.root,group);actors.length=guests.length=0;}};
  };

  // Reuse the five authored lights. The screen washes the front rows in a slowly filtered frame colour.
  const house=(room,video)=>{
    const L=room.lighting,initial={sky:L.sky,ground:L.ground,lights:L.lights,ambientFloor:L.ambientFloor,directStrength:L.directStrength};
    L.sky=L.sky.slice();L.ground=L.ground.slice();L.lights=L.lights.slice();
    let ctx=null;
    const colour=[.48,.56,.48,.48,.56,.48,.48,.56,.48,.22,.2,.17];
    let level=0,from=0,goal=0,elapsed=0,until=0,last=-1;
    const set=dim=>{if(+dim===goal)return;from=level;goal=+dim;elapsed=0;};
    const update=dt=>{
      if(!goal&&!level)return;
      const previous=level;
      elapsed+=dt;level=lerp(from,goal,ease(elapsed/(goal?1.45:1.22)));
      if(previous!==level)room.dimLamps(level);
      until-=dt;
      if(until<=0&&video.readyState>=2&&!video.seeking&&last!==video.currentTime){
        last=video.currentTime;until=.22;
        if(!ctx){
          const sample=document.createElement("canvas");sample.width=3;sample.height=2;
          ctx=sample.getContext("2d",{willReadFrequently:true});
          if(!ctx)return;
        }
        ctx.drawImage(video,0,0,3,2);
        const rgb=ctx.getImageData(0,0,3,2).data;
        // Upper and lower halves share a lamp on each side. Light reflected
        // off the stage follows the bottom edge, with a slower falloff.
        for(let i=0;i<3;i++){
          const left=rgb[i]+rgb[i+12],right=rgb[i+8]+rgb[i+20];
          colour[i]=.14+(left+right+rgb[i+4]+rgb[i+16])/1530*1.45;
          colour[i+3]=.06+left/510*.62;
          colour[i+6]=.06+right/510*.62;
          colour[i+9]=(rgb[i+12]+rgb[i+16]+rgb[i+20])/765;
        }
      }
      L.ambientFloor=initial.ambientFloor*(1-.8*level);
      L.directStrength=initial.directStrength*(1-.84*level);
      const blend=level?1-Math.exp(-dt*5):1,bounce=level?1-Math.exp(-dt*3):1;
      for(let i=0;i<3;i++){
        L.sky[i]=initial.sky[i]*(1-.7*level);
        L.ground[i]=lerp(L.ground[i],initial.ground[i]*(1-.75*level)+.095*level*colour[i+9],bounce);
        L.lights[4+i]=lerp(L.lights[4+i],lerp(initial.lights[4+i],colour[i],level),blend);
        for(let j=1;j<5;j++){
          const k=j*8+4+i;
          const tint=j<3?initial.lights[k]*.14+colour[j*3+i]:initial.lights[k]*.64;
          L.lights[k]=lerp(L.lights[k],lerp(initial.lights[k],tint,level),blend);
        }
      }
    };
    return {set,update,get dim(){return !!goal;},get level(){return level;},dispose:()=>{room.dimLamps(0);Object.assign(L,initial);}};
  };

  // The renderer fades a glass beam along local +X. Hang the lens just below the
  // rear truss and spread the beam towards the picture, above the sightlines.
  const shaft=(room,renderer)=>{
    const M=BL.models,g=M.geometry(),ink=BL.math.hexToRgb("#e7f4ff");
    const lens=S.createNode({position:{x:0,y:7.04,z:7.6},rotation:{x:0,y:Math.PI/2,z:0}});
    S.addChild(room.root,lens);
    const casing=S.createNode({geometry:M.box({w:.84,h:.45,d:.66,color:"#473a2a",offset:{x:-.48,y:0,z:0}})});
    const bracket=S.createNode({geometry:M.box({w:.13,h:1.15,d:.18,color:"#6f5135",offset:{x:-.5,y:.74,z:0}})});
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,y=Math.cos(a),z=Math.sin(a);
      M.pushVert(g,0,y*.105,z*.105);M.pushVert(g,21.7,-2.79+y*3.38,z*6.1);
    }
    for(let i=0;i<48;i+=2)M.face(g,[i,(i+2)%48,(i+2)%48+1,i+1],ink,{emissive:1});
    g.lightBeam=24;g.roundBeam=true;g.smooth=true;g.glass=.043;g.castShadow=false;
    const beam=S.createNode({geometry:g,visible:false});
    const bulb=S.createNode({geometry:M.box({w:.08,h:.21,d:.21,color:"#ecfbff",emissive:1})});
    S.addChild(lens,casing,bracket,beam);S.addChild(beam,bulb);
    const speck=M.box({w:.012,h:.012,d:.012,color:"#ffeac3",emissive:.88});speck.castShadow=false;
    const motes=Array.from({length:64},(_,i)=>{
      const n=S.createNode({geometry:speck}),x=1+(i*29%64)*.27;
      n.position.x=x;n.position.z=.21*x*Math.sin(i*1.77);
      S.addChild(beam,n);return n;
    });
    let t=0,power=0;
    const update=(dt,intensity)=>{
      power=lerp(power,intensity,1-Math.exp(-dt*7));
      beam.visible=power>.025;
      if(!beam.visible)return;
      t+=dt;beam.glow=power;
      bulb.glow=power*(1.3+.035*Math.sin(t*7.4));
      for(let i=0;i<motes.length;i++){
        const n=motes[i],x=n.position.x;
        const drift=t*(.15+i%7*.032);
        n.position.y=x*(-.129+.076*Math.cos(i*4.3+drift));
        n.position.z=x*(.19*Math.sin(i*1.77)+.044*Math.sin(drift+i));
        n.scale.x=n.scale.y=n.scale.z=power*(.62+.38*Math.sin(i+t*1.7));
      }
    };
    return {update,dispose:()=>{
      S.removeChild(room.root,lens);
      for(const part of [casing.geometry,bracket.geometry,g,bulb.geometry,speck])renderer.releaseGeometry(part);
    }};
  };

  // Preserve the idle artwork. Fit a single planar picture inside its frame, with black bars for other aspects.
  const projector=(room,video,renderer)=>{
    const root=S.createNode({position:{...room.screen.position},visible:false});
    const surface={dynamic:true,asset:{load:()=>video},rect:[-.5,-.5,1,1]};
    const picture=S.createNode({geometry:{verts:[-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],
      faces:[{i:[0,1,2,3],color:[0,0,0],emissive:0}],lines:[],castShadow:false,imageSurface:surface}});
    const matte=S.createNode({geometry:BL.models.box({w:13.4,h:7.05,d:.03,color:"#080605"})});
    picture.position.z=.04;
    S.addChild(root,matte,picture);S.addChild(room.root,root);
    const show=on=>{
      if(on){
        const ratio=video.videoWidth/video.videoHeight;
        picture.scale.x=Math.min(13.4,7.05*ratio);picture.scale.y=picture.scale.x/ratio;
      }
      root.visible=on;room.setMedia(on,on);
    };
    return {show,get blocked(){return surface.mediaErrorCode;},dispose:()=>{
      show(false);S.removeChild(room.root,root);
      // Release the texture and its video immediately, even on rapid re-entry
      // before the director's next pass over unused geometry.
      renderer.releaseGeometry(picture.geometry);renderer.releaseGeometry(matte.geometry);
      surface.asset=null;
    }};
  };

  const create=({room,camera,renderer,audio,onOpen,pilot,avatar,plan,select,exit,collect,release:releaseSeat,reels=[]})=>{
    const crowd=audience(room,!!exit),panel=document.createElement("section");
    panel.className="maxis-show";panel.setAttribute("aria-label","Local screening");
    panel.innerHTML=`<video playsinline preload="auto" aria-label="Maxis film"></video>
      <div class="mx-dock">
        <div class="mx-line"><strong>MAXIS</strong><span data-status role="status">Local rehearsal</span>
          <button type="button" data-desk>Host desk</button>
          <button type="button" data-view>Remote view</button>
          <button data-fold aria-expanded="true" type="button">Hide</button></div>
        <div class="mx-controls">
          <div class="mx-line"><button type="button" data-play>Play</button>
            <input type="range" min="0" max="1" step=".05" value="0" aria-label="Seek film" data-seek>
            <span data-clock>0:00 / 0:00</span>
            <button type="button" data-wide>Fullscreen</button></div>
          <div class="mx-line mx-tools">
            <button type="button" data-light>Dim lights</button>
            <button type="button" data-crowd>Audience</button>
            <button type="button" data-sound>Unmute</button>
            <input type="range" min="0" max="1" step=".05" value=".45" data-volume aria-label="Film volume">
            <button type="button" data-reel>Film</button>
          </div>
          <div class="mx-line mx-files" hidden><select aria-label="Practice film"></select>
            <button type="button" data-browse>Local file</button>
            <input hidden type="file" accept="video/mp4,video/webm"></div>
        </div>
      </div>`;
    document.body.appendChild(panel);
    const q=s=>panel.querySelector(s),video=q("video"),lights=house(room,video),screen=projector(room,video,renderer),beam=shaft(room,renderer);
    const play=q("[data-play]"),seek=q("[data-seek]"),wide=q("[data-wide]"),status=q("[data-status]"),light=q("[data-light]"),
      clock=q("[data-clock]"),population=q("[data-crowd]"),sound=q("[data-sound]"),volume=q("[data-volume]"),
      files=q(".mx-files"),choose=q("select"),file=q("[type=file]"),fold=q("[data-fold]");
    BL.shown.watch("film",files);
    let url="",point=0,host=false,open=false,disposed=false,generation=0,muted=true,roomMuted=false;
    let title="",shown=-1,loaded=false,angle=0,centering=0;
    const view=q("[data-view]"),policy={muted:false,tomatoes:true,lite:false};
    const stage=BL.maxisStage.stage(room,renderer);let closed=false;
    const stress=BL.maxisSnacks.trial();
    const react=name=>{
      if(!crowd.actors.length)return;
      crowd.react(name);
      if(!policy.muted)audio.cue(name==="ovation"?"clap":name);
    };
    let framed=null,aspect=0;
    const look=(x,y,z,tx,ty,tz)=>{
      framed=null;panel.classList.remove("mx-framed");
      const dist=Math.hypot(x-tx,y-ty,z-tz);
      pilot.look({target:{x:tx,y:ty,z:tz},yaw:Math.atan2(x-tx,z-tz),pitch:Math.asin((y-ty)/dist),dist});
    };
    const booth={x:0,y:3.35,z:8.5};
    const frame=seat=>{
      aspect=renderer.size.width/Math.max(1,renderer.size.height);
      framed=BL.maxisStage.sightline(seat,aspect,innerHeight<=530);pilot.look(framed);
      panel.classList.add("mx-framed");
    };
    const screenView=()=>{angle=0;frame(booth);};
    const centerSeat=()=>{centering=.35;};
    view.onclick=()=>{
      if(avatar.camp.seat){
        if(exit&&framed)pilot.endLook();
        else centerSeat();
        return;
      }
      if(angle===0){
        const p=avatar.root.position,yaw=avatar.root.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
        const side=innerHeight>innerWidth?2.55:1.7;
        look(p.x-side*c+.95*s,p.y+1.1,p.z+side*s+.95*c,p.x+.24*s,p.y+.56,p.z+.24*c);
        command();angle=1;
      }else if(angle===1){look(0,5.2,-12,0,3,4);angle=2;}
      else screenView();
    };
    const events=new AbortController(),listen=(el,name,fn)=>el.addEventListener(name,fn,{signal:events.signal});
    const command=()=>{host=true;point=1.25;};
    const setLights=dim=>{lights.set(dim);light.textContent=dim?"Lights up":"Dim lights";light.setAttribute("aria-pressed",String(dim));};
    const changeSound=()=>{
      video.muted=roomMuted||muted;
      sound.textContent=roomMuted?"Game muted":muted?"Unmute":"Mute";
      sound.disabled=roomMuted;
    };
    const refresh=()=>{
      play.disabled=seek.disabled=!loaded;
      wide.disabled=!loaded&&!open;
      play.textContent=video.ended?"Replay":video.paused?"Play":"Pause";
      const duration=loaded?video.duration:0;
      seek.max=String(duration||1);seek.value=String(video.currentTime||0);
      clock.textContent=time(video.currentTime||0)+" / "+time(duration);
    };
    const load=(blob,name)=>{
      playback.reset();closed=true;generation++;video.pause();screen.show(false);setLights(false);loaded=false;host=false;point=0;
      if(url)URL.revokeObjectURL(url);
      title=name;status.textContent="Loading "+name;
      url=URL.createObjectURL(blob);video.src=url;refresh();
    };
    const fail=message=>{
      playback.resetClock();closed=false;video.pause();loaded=false;screen.show(false);setLights(false);refresh();
      status.textContent=message;files.hidden=false;
    };
    listen(video,"loadeddata",()=>{
      if(video.currentSrc!==url)return;
      if(!Number.isFinite(video.duration)||!video.duration||video.videoWidth>1280||video.videoHeight>720){
        fail("Choose a film up to 1280 × 720.");return;
      }
      loaded=true;screen.show(true);status.textContent=title;refresh();if(playback.ready())playFilm();
    });
    listen(video,"error",()=>fail("Film unavailable. Choose an MP4 or WebM."));
    listen(video,"timeupdate",refresh);
    listen(video,"playing",()=>{closed=false;status.textContent=title;refresh();});
    listen(video,"pause",refresh);
    listen(video,"ended",()=>{if(playback.advance())return;playback.resetClock();closed=true;react("ovation");setLights(false);host=false;point=0;refresh();});
    const playFilm=()=>{
      command();
      if(playback.blocked){status.textContent="Reconnect or take over at the host desk.";return;}
      playback.command(video.ended?0:video.currentTime,video.paused);
      if(!video.paused){video.pause();return;}
      if(!video.currentTime||video.ended)setLights(true);
      const token=++generation;
      video.play().catch(()=>{if(token===generation&&!disposed&&video.paused){status.textContent="Press Play to retry.";setLights(false);}});
    };
    play.onclick=()=>{
      const slot=plan.shows[0],now=Date.now();
      if(slot?.interval){status.textContent="Resume the show at the host desk.";return;}
      if(slot&&slot.start>now&&slot.start-now<=300000){status.textContent="The film starts after the countdown.";return;}
      playFilm();
    };
    const pause=interval=>{
      command();
      if(interval){playback.resetClock();video.pause();setLights(false);return;}
      if(loaded&&video.paused){setLights(true);playFilm();}
      else if(!loaded){status.textContent="Showtime · Choose a local film.";files.hidden=false;}
    };
    const finish=()=>{
      closed=true;playback.resetClock();stress.stop();video.pause();setLights(false);host=false;point=0;
      if(loaded)video.currentTime=0;
      status.textContent="Show closed";react("ovation");
    };
    const desk=BL.maxisEvents.desk({capacity:room.seats.length,panel,plan,onOpen,pause,finish,react,stress,policy,crowd});
    const options=q(".mx-desk");
    const updateMap=BL.maxisStage.map(options,room,crowd,avatar,seat=>{
      desk.hide();pilot.endLook();return select(seat);
    });
    const playback=BL.maxisPlayback.create({panel,video,files,choose,load,status,listen,audio,canPlay:()=>loaded});
    seek.oninput=()=>{if(playback.blocked)return;command();playback.command(+seek.value,!video.paused);video.currentTime=+seek.value;};
    light.onclick=()=>{command();setLights(!lights.dim);};
    population.onclick=()=>{crowd.toggle();stress.stop();shown=-1;};
    video.volume=+volume.value;changeSound();
    sound.onclick=()=>{muted=!muted;changeSound();};
    volume.oninput=()=>{video.volume=+volume.value;muted=!video.volume;changeSound();};
    for(const reel of reels)choose.add(new Option(reel.name));
    choose.hidden=!reels.length;
    choose.onchange=()=>{playback.clearList();const r=reels[choose.selectedIndex];if(r)load(r.blob,r.name);files.hidden=true;};
    q("[data-reel]").onclick=()=>{files.hidden=!files.hidden;};
    q("[data-browse]").onclick=()=>file.click();
    // Keep a single reachable button when the remote gets out of the way.
    // A manual fold stays folded. Keyboard focus, scrubbing and the desk hold it open.
    const dock=q(".mx-dock");
    let idle=0,automatic=false,folded=false,dragging=false;
    const foldDock=(small,auto=false)=>{
      folded=small;automatic=auto;idle=0;
      panel.classList.toggle("mx-folded",small);
      fold.textContent=small?"Controls":"Hide";fold.setAttribute("aria-expanded",String(!small));
    };
    const wake=()=>{idle=0;if(automatic)foldDock(false);};
    fold.onclick=()=>foldDock(!folded);
    listen(panel,"pointerdown",e=>{
      if(e.target===fold)return;
      dragging=true;wake();
    });
    const release=()=>{dragging=false;idle=0;};
    listen(window,"pointerup",release);listen(window,"pointercancel",release);listen(window,"blur",release);
    listen(panel,"keydown",wake);listen(panel,"focusin",()=>{idle=0;});
    listen(dock,"pointermove",()=>{idle=0;});
    listen(video,"pause",wake);listen(video,"waiting",wake);listen(video,"playing",()=>{idle=0;});
    const hideIdle=dt=>{
      if(desk.open||video.paused||video.readyState<3||!files.hidden||dragging){wake();return;}
      if(folded)return;
      if(dock.contains(document.activeElement)&&document.activeElement.matches(":focus-visible")){idle=0;return;}
      idle+=dt;if(idle>=3)foldDock(true,true);
    };
    const close=()=>{
      if(desk.open){desk.hide();return;}
      if(!open)return;
      open=false;wake();panel.classList.remove("mx-wide");wide.textContent="Fullscreen";
      if(document.fullscreenElement===panel)document.exitFullscreen().catch(()=>{});
      ticket?.fullscreen(false);onOpen(false);refresh();
      (loaded?wide:q("[data-reel]")).focus({preventScroll:true});
    };
    wide.onclick=()=>{
      if(open){close();return;}
      open=true;panel.classList.add("mx-wide");wide.textContent="Return to room";ticket?.fullscreen(true);onOpen(true);
      // The viewport view also works on phones without element fullscreen.
      if(document.fullscreenEnabled&&!document.fullscreenElement)panel.requestFullscreen().catch(()=>{});
    };
    listen(document,"fullscreenchange",()=>{if(open&&document.fullscreenElement!==panel)close();});
    listen(panel,"keydown",e=>{
      if(e.key==="Escape"&&(open||desk.open)){e.preventDefault();close();}
      e.stopPropagation();
    });
    listen(panel,"click",e=>{if(e.target.tagName==="BUTTON"&&e.detail&&!open)e.target.blur();});
    refresh();
    const ticket=exit?BL.maxisTicket.create({room,avatar,panel,camera,pilot,select,exit,onOpen,crowd,load,collect,
      preview:seat=>{if(seat)frame(seat);else pilot.endLook();},
      reset:()=>{close();generation++;playback.reset();video.pause();releaseSeat();}}):null;
    if(ticket){
      q("[data-desk]").hidden=population.hidden=true;
      panel.hidden=true;
    }else if(reels.length)load(reels[0].blob,reels[0].name);
    else {status.textContent="Choose an MP4 or WebM up to 720p.";files.hidden=false;}
    const update=(dt,mute)=>{
      if(centering>0&&(centering-=dt)<=0&&avatar.camp.seat){
        frame(avatar.camp.seat);
      }
      if(framed&&!pilot.looking){framed=null;panel.classList.remove("mx-framed");}
      if(framed){
        if(aspect!==renderer.size.width/Math.max(1,renderer.size.height))frame(ticket?.preview||avatar.camp.seat||booth);
        camera.fov=framed.fov;
      }
      hideIdle(dt);
      const nextView=avatar.camp.seat?(exit&&framed?"Seat view":"Center view"):angle===0?"Remote view":angle===1?"Audience view":"Screen view";
      if(view.textContent!==nextView)view.textContent=nextView;
      point=Math.max(0,point-dt);
      if(roomMuted!==mute){roomMuted=mute;changeSound();}
      if(loaded&&screen.blocked)fail("Unable to project this film.");
      lights.update(dt);beam.update(dt,loaded&&!policy.lite&&!closed?lights.level:0);
      ticket?.update(dt);crowd.update(dt,policy.lite);audio.setDucked(!video.paused);
      const count=crowd.actors.length+(avatar.camp.seat?1:0);
      desk.update(count);updateMap();stage.update(dt,plan.shows[0],closed&&!ticket?.preview);playback.update();
      audio.crowd(crowd.actors.length>0&&!policy.muted);
      audio.screening(camera,crowd.actors,!video.paused&&!video.ended&&video.readyState>=3);
      if(count!==shown){
        shown=count;population.textContent=crowd.enabled?"Seats "+count+"/"+room.seats.length:"Fill seats";
        population.setAttribute("aria-pressed",String(crowd.enabled));
      }
    };
    const dispose=()=>{
      disposed=true;generation++;events.abort();close();ticket?.dispose();playback.dispose();video.pause();video.removeAttribute("src");video.load();
      if(url)URL.revokeObjectURL(url);
      audio.crowd(false);audio.screening(camera,crowd.actors,false);panel.remove();stage.dispose();beam.dispose();screen.dispose();crowd.dispose();lights.dispose();audio.setDucked(false);
    };
    return {update,dispose,close,screenView,centerSeat,policy,stress,ticket,get open(){return open||desk.open||!!ticket?.busy;},get host(){return host;},
      get pointing(){return ease((1.25-point)/.23)*ease(point/.36);},actors:()=>crowd.actors,body:crowd.body,
      stats:()=>({ticket:ticket?.seat,guests:crowd.actors.length,walking:crowd.busy,lite:policy.lite,level:lights.level,loaded,open,desk:desk.open,stress:stress.stats(),playing:!video.paused,host,point})};
  };
  BL.maxisShow={create,audience,house};
})();
