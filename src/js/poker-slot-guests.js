// Aquarium regulars. The room clock drives the stools, the demo displays
// and the waiter together. No guest has a wallet or sends a game action.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,L=BL.pokerGalleryLifts;
  const F=BL.pokerSlotFloor,schedule=BL.pokerService,floor=L.lower,pi=Math.PI,trip=schedule.period*.001;
  const up=schedule.up*.001,transfer=16,ramp=.65;
  const mix=(a,b,k)=>a+(b-a)*k;
  const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
  const put=(root,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});
    S.addChild(root,n);return n;
  };
  const box=(x,y,z,w,h,d,color,emissive=.32)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const brass="#e2ac5c",silver="#c9dee5",rubber="#202234";
  // Handle centres in the aid's frame. The rollator has a matching pair.
  const bars={x:.28,y:.825,z:-.15},cane={x:0,y:.785,z:-.045};
  const aid=(walker,color)=>{
    const bits=[];
    if(walker){
      // Rollator with rubber tyres, hand brakes, a sling and a striped bag.
      for(const s of [-1,1]){
        const x=bars.x*s;
        for(const z of [-.16,.26]){
          bits.push(M.beam(x,.09,z,x,.82,-.12,.041,silver,.47),
            box(x,.077,z,.062,.145,.14,rubber),box(x,.077,z,.074,.066,.069,brass));
        }
        bits.push(box(x,bars.y,bars.z,.066,.063,.24,rubber),box(x,.753,-.18,.035,.023,.15,brass),
          box(x,.27,.06,.045,.045,.46,color),box(x,.49,.06,.055,.051,.41,silver));
      }
      bits.push(box(0,.48,.06,.54,.057,.32,rubber),box(0,.385,.17,.46,.21,.19,color),
        box(0,.42,.27,.45,.035,.017,brass),box(0,.635,.07,.59,.04,.045,silver));
    }else{
      bits.push(M.beam(0,.04,0,0,.76,0,.052,color,.55),box(0,.045,0,.076,.09,.076,rubber),
        box(0,.72,0,.067,.05,.067,brass),box(cane.x,cane.y,cane.z,.081,.068,.2,brass),
        box(0,.75,-.14,.07,.11,.065,brass),box(0,.69,-.12,.063,.038,.07,brass));
    }
    return M.merge(...bits);
  };
  // Park the aid on the inside of a pair. Drinks arrive from outside.
  const cast=[
    ["Pearl","#8647a0","#f3efe6","#b58057",true],
    ["Roy","#294366","#c0c6cc","#db9966",false],
    ["Mabel","#007d77","#ded5c0","#8a563d",false],
    ["Hal","#7d3836","#d3d4d7","#bc8352",true],
    ["Vera","#a33960","#f6dfca","#e8b889",true],
    ["Sol","#376653","#b2b4ba","#70442f",false]
  ];
  const makeChair=(m,i)=>{
    const side=i%2?1:-1,cells=new Uint8Array(3*m.game.line.length);
    const approach=m.place.point(side*1.55,4.75);
    const aisle=m.place.cs>.9?{x:approach.x,z:-22}:{x:m.place.sn>0?-23.4:11.4,z:approach.z};
    return {m,seat:m.seat,park:m.place.point(-side*.86,1.55),
      back:m.seat.node.position.z,rest:m.place.stool.z,approach,aisle,
      stop:m.place.point(side*1.55,1.96),
      demo:{cells,next:new Uint8Array(cells.length),last:new Uint8Array(cells.length),opening:{},finale:{},delay:0,serial:-1,age:0,bet:1,win:0,symbol:-1,demo:true}};
  };
  const makeGuest=(basement,index,chairs)=>{
    const [name,color,hair,skin,walker]=cast[index],lady=index%2===0;
    const outfit=lady?{style:"dress",main:color,shoes:rubber,pearls:true,hair:index===2?"down":"up",shine:"#c58494"}:
      {style:"suit",main:color,low:"#343246",tie:brass,lapel:"#525364"};
    const traits=BL.pokerCrowdModels.cavemanTraits("slot-"+index,name,outfit,
      {hair,skin,slim:lady,cleanShaven:lady,bald:lady || index===3,height:lady?1.04:1.11});
    // Wire frames and temples, leaving the eyes free to blink.
    traits.dress.mark=(k,v)=>{
      const rim=k.color(index%3?brass:"#603743");
      for(const x of [-1,4]){
        v.fill(x,x+3,1,1,6,6,rim);v.fill(x,x+3,4,4,6,6,rim);
        for(const u of [x,x+3])v.fill(u,u,2,3,6,6,rim);
      }
      v.fill(2,4,4,4,6,6,rim);
      for(const x of [-1,7])v.fill(x,x,3,3,2,6,rim);
      if(index===3){
        v.fill(-1,7,6,7,-1,6,k.color(color));v.fill(-1,7,6,6,7,8,rim);
      }
    };
    const g=BL.pokerCrowd.barGuest(basement,chairs[F.move(index).to].seat,traits);
    let seed=0;
    g.seed=spin=>{seed=Math.imul(spin+47,2654435761)^Math.imul(index+3,1597334677);};
    g.draw=n=>{
      seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
      return (seed>>>0)%n;
    };
    g.seatedY=g.root.position.y;
    g.aid=put(basement,aid(walker,walker?color:"#70402b"));
    g.chairs=chairs;g.index=index;g.walker=walker;g.sitting=true;
    g.grip=walker?bars:cane;
    g.hand=BL.math.quat.create();g.leftHand=walker?BL.math.quat.create():null;
    g.restL=g.parts.forearmL.rotation.x;g.skip=-1;
    // A thumb button on the chair saves reaching across the full deck.
    const remote=put(g.root,M.merge(box(0,0,0,.15,.061,.21,rubber),
      box(0,.035,.01,.106,.026,.106,"#ffc24a",.95)),.29,.17,.38);
    g.remote=remote;
    return g;
  };
  // Only the guest slides in. Player anchors stay at the normal eye
  // distance. The visible cushion and its walk block always travel together.
  const scoot=(chair,k)=>{
    const delta=.58*k;
    chair.m.seat.node.position.z=chair.back-delta;
    chair.m.place.stool.z=chair.rest-delta;
    return delta;
  };
  // Both roots face the same way. Pitch the grip about the cane tip and
  // subtract the hip height each frame so the step never lifts a hand off it.
  const seatedArm=BL.math.quat.create();
  const hold=(g,arm,forearm,q,x,y,z,side,stand)=>{
    const rest=forearm.rotation.x;
    BL.crew.reachArm(g,arm,forearm,q,x,y,z,.72*side,-1,-.2);
    if(stand<1){
      BL.math.quat.fromEuler(seatedArm,arm.rotation.x,0,arm.rotation.z);
      BL.math.quat.slerpTo(q,seatedArm,1-stand);
      forearm.rotation.x=mix(rest,forearm.rotation.x,stand);
    }
  };
  // Walk out beside the stool, round the end of the pair and through
  // the clear inner aisles. Walk time follows distance, including turns.
  const poseGuest=(g,seconds,calm,own,taken,walks,ms)=>{
    const idx=g.index,p=g.parts,root=g.root;
    const move=F.moveOf(Math.floor(ms/F.interval),idx),plan=F.move(move);
    const walk=Math.max(0,seconds-move*F.interval*.001),remaining=plan.seconds-walk;
    const to=g.chairs[plan.to],from=g.chairs[plan.from],walking=remaining>0;
    const spin=Math.floor((ms/F.beatMs-idx)/F.count)*F.count+idx;
    const age=(ms-spin*F.beatMs)*.001;
    const show=!(remaining<1.8 && (own===to.seat || taken(to.seat)) ||
      walk<1.8 && (own===from.seat || taken(from.seat)));
    root.visible=g.aid.visible=show;
    g.spot=to.seat;
    if(!show){g.skipSpin=spin;return;}
    const stand=ease(walk/1.1)*ease(remaining/1.1);
    const sit=stand<.48,leg=walks[(move%F.cycle+F.cycle)%F.cycle];
    if(walking)follow(leg,Math.max(leg.start,walk));
    const step=walking && !calm?stride.speed*Math.sin(4.9*(walk-1.1)):0;
    if(g.sitting!==sit){BL.pokerModels.spectatorLegs(p,sit);g.sitting=sit;}
    if(!sit){p.legR.rotation.x=.28*step;p.legL.rotation.x=-.28*step;}
    if(p.skirt)p.skirt.rotation.x=-.8*(1-stand);
    const yaw=walking?stride.face:to.seat.yaw;
    const exit=walk<.9?scoot(from,1-ease(walk/.9)):0;
    const enter=remaining<.9?scoot(to,1-ease(remaining/.9)):0;
    const x=(walking?stride.x:to.seat.x)-exit*from.m.place.sn-enter*to.m.place.sn;
    const z=(walking?stride.z:to.seat.z)-exit*from.m.place.cs-enter*to.m.place.cs;
    const park=walk<plan.seconds*.5?from.park:to.park;
    root.position.x=x;root.position.z=z;root.rotation.y=yaw;
    root.position.y=floor+mix(g.seatedY,g.baseY,stand)+.024*Math.abs(step);
    const aid=g.aid,side=g.walker?0:-.31,reach=g.walker?.52:.32;
    aid.position.x=mix(park.x,x+Math.cos(yaw)*side+Math.sin(yaw)*reach,stand);
    aid.position.z=mix(park.z,z-Math.sin(yaw)*side+Math.cos(yaw)*reach,stand);
    aid.position.y=floor+(g.walker?0:.046*Math.max(0,step));
    aid.rotation.y=yaw;aid.rotation.x=g.walker?0:.11*step;
    const playing=remaining<.25 && g.skipSpin!==spin && F.pull(spin)===plan.to;
    const tap=playing && !calm?Math.max(0,1-age*3):0;
    p.head.rotation.z=0;
    p.head.rotation.x=-.22+.36*stand+.11*tap;
    p.head.rotation.y=calm?0:.11*Math.sin(seconds*.88+idx);
    p.armL.rotation.z=g.armLZ;p.armR.rotation.z=g.armRZ;
    p.armL.rotation.x=g.walker?-1.49+.27*tap:mix(-1.49+.27*tap,-.23+.21*step,stand);
    p.armR.rotation.x=-.62;
    if(stand>0){
      const h=g.grip,c=Math.cos(aid.rotation.x),s=Math.sin(aid.rotation.x);
      const y=aid.position.y-root.position.y+h.y*c-h.z*s,z=reach+h.y*s+h.z*c;
      hold(g,p.armR,p.forearmR,g.hand,side-h.x,y,z,-1,stand);
      if(g.walker)hold(g,p.armL,p.forearmL,g.leftHand,h.x,y,z,1,stand);
    }
    g.remote.visible=!walking;
    if(playing){
      const demo=to.demo,game=to.m.game,R=BL.pokerSlotRules;
      if(demo.serial!==spin){
        g.seed(spin);
        R.play(game,game.seed,game.bets[0],spin,0,game.board.start,g.draw,demo);
        demo.offer=demo.delay=0;
      }
      // Give the longest two-part animation time to finish and cheer
      // before the next 15-second start, without adding a second pull.
      demo.age=age*(demo.seals===7?1650:1000)-demo.delay;
      if(demo.seals===7 && !BL.pokerSlotFeatures.stories[game.id].quick && demo.route<0 && demo.age>=demo.duration){
        demo.delay=demo.duration;demo.age-=demo.delay;
        BL.pokerSlotFeatures.advance(game,demo,0,g.draw,demo);
      }
      to.m.demo=demo;
      // Lift both fists clear of the head. A held drink overrides the right arm below.
      const beat=demo.age*.001-BL.pokerSlotRules.length(demo)*.001;
      if(!calm && demo.win>demo.bet && beat>0 && beat<2.15){
        const cheer=ease(beat/.28)*(1-ease((beat-1.54)/.61));
        const wave=Math.sin(beat*(idx%2?10:7));
        root.position.y+=cheer*(.035+.035*wave);
        p.armL.rotation.x-=cheer*(1.04+.29*wave);
        p.armL.rotation.z+=cheer*(.72+.12*wave);
        p.armR.rotation.x-=cheer*(1.97-.29*wave);
        p.armR.rotation.z-=cheer*(.72-.12*wave);
        p.head.rotation.z=.12*wave*cheer;
        p.head.rotation.x+=cheer*(.21*wave-.16);
        p.head.rotation.y+=cheer*.32;
      }
    }
  };
  const fork={x:35,z:-35.6},aisleYaw=Math.atan2(-14,13.6);
  const mat=BL.pokerTerrace.aquariumMat;
  // Round only the corners between clear runs. The bend stays inside the
  // triangle formed by the corner and its two tangent points. Sample once,
  // then use the same distance and heading lookup as the rooftop staff.
  const curve=points=>{
    const x=[],z=[],dx=[],dz=[],at=[];
    let length=0;
    const sample=(u,v,du,dv)=>{
      const n=x.length,len=Math.hypot(du,dv);
      if(!len)return;
      if(n)length+=Math.hypot(u-x[n-1],v-z[n-1]);
      x.push(u);z.push(v);dx.push(du/len);dz.push(dv/len);at.push(length);
    };
    const first=points[0],end=points.length-1;
    sample(first.x,first.z,points[1].x-first.x,points[1].z-first.z);
    for(let i=1;i<end;i++){
      const a=points[i-1],b=points[i],c=points[i+1];
      const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-b.x,vz=c.z-b.z;
      const u=Math.hypot(ux,uz),v=Math.hypot(vx,vz),r=Math.min(3.5,.45*u,.45*v);
      const ax=b.x-r*ux/u,az=b.z-r*uz/u,cx=b.x+r*vx/v,cz=b.z+r*vz/v;
      const steps=Math.ceil(12*r);
      for(let j=0;j<=steps;j++){
        const k=j/steps,p=mix(ax,b.x,k),q=mix(az,b.z,k),s=mix(b.x,cx,k),t=mix(b.z,cz,k);
        sample(mix(p,s,k),mix(q,t,k),s-p,t-q);
      }
    }
    const a=points[end-1],b=points[end];
    sample(b.x,b.z,b.x-a.x,b.z-a.z);
    return {x,z,dx,dz,at,length};
  };
  // Stay in the inner aisles until level with the outside of a pair.
  // Approach from behind on the side opposite the walker, stop beside
  // the stool, then walk the same swept path back for the empties.
  const route=(guests,round)=>{
    // Two patrons may change seats during a service trip. Visit the
    // other four and retrace the same path to collect their glasses.
    const patrons=[],chairs=[],aisle=[],paths=[],legs=[],take=[],give=[];
    let distance=0;
    for(let j=2;j<6;j++){
      const g=guests[(2*round+j)%F.count];
      patrons.push(g);
    }
    const entry={x:21,z:-22},corner={x:11.4,z:-22};
    for(let i=0;i<4;i++){
      const prev=chairs[i-1],origin=prev?prev.aisle:corner;
      let nearest=i,best=Infinity;
      for(let j=i;j<4;j++){
        const g=patrons[j],q=g.chairs[F.move(F.moveOf(2*round,g.index)).to];
        const d=Math.hypot(origin.x-q.aisle.x,origin.z-q.aisle.z);
        if(d<best){nearest=j;best=d;}
      }
      const g=patrons[nearest];
      patrons[nearest]=patrons[i];patrons[i]=g;
      const q=g.chairs[F.move(F.moveOf(2*round,g.index)).to];
      chairs.push(q);aisle.push(q.aisle);
      const points=prev?[prev.stop,prev.approach,prev.aisle]:[fork,entry,corner];
      const path=curve([...points,q.aisle,q.approach,q.stop]);
      paths.push(path);distance+=path.length;
    }
    const last=chairs[3],rest=curve([last.stop,last.approach,aisle[3]]);
    // Arrive at the fork in time to take either car or the shaft.
    const hold=2.2,pause=12;
    const speed=2*(distance+rest.length)/(up-transfer-10*ramp-8*hold-pause);
    let end=transfer,heading=aisleYaw;
    const walk=(path,reverse,target,wait)=>{
      const yaw=target?Math.atan2(target.seat.x-target.stop.x,target.seat.z-target.stop.z):aisleYaw+pi;
      const time=path.length/speed+ramp;
      legs.push({path,reverse,yaw,heading,start:end,time});
      heading=yaw;end+=time+wait;
      return end-wait;
    };
    for(let i=0;i<chairs.length;i++)take[i]=walk(paths[i],false,chairs[i],hold);
    walk(rest,false,{seat:last.stop,stop:aisle[3]},pause);
    for(let i=chairs.length-1;i>=0;i--)give[i]=walk(paths[i+1] || rest,true,chairs[i],hold);
    walk(paths[0],true,null,0);
    return {legs,patrons,take,give};
  };
  const stride={x:0,z:0,face:0,moving:false,speed:0};
  const walkRoute=(run,t)=>{
    const legs=run.legs;
    let j=legs.length-1;
    while(j && t<legs[j].start)j--;
    follow(legs[j],t);
  };
  const follow=(leg,t)=>{
    const length=leg.path.length,age=Math.min(leg.time,t-leg.start);
    // Smooth acceleration and braking without slowing the middle of a long crossing.
    const tail=Math.min(age,leg.time-age),u=tail/ramp;
    const progress=tail<ramp?ramp*u*u*u*(1-.5*u):tail-.5*ramp;
    const speed=length/(leg.time-ramp),d=age<leg.time/2?progress*speed:length-progress*speed;
    BL.rollerMotion.along(leg.path,leg.reverse?length-d:d,stride);
    stride.speed=speed*ease(u);
    const tangent=stride.face+(leg.reverse?pi:0);
    stride.face=turn(turn(leg.heading,tangent,ease(age/.85)),leg.yaw,ease(1-(leg.time-age)/.85));
  };
  const trayPoint=new Float64Array(3);
  const handoff=(g,slot,glass,t,take,give,round,calm)=>{
    if(!g.root.visible && t>=take && t<give+2)g.skip=round;
    const served=g.skip!==round;
    const held=served?ease((t-take-.35)/1.3)-ease((t-give-.35)/1.3):0;
    slot.visible=!held;
    glass.visible=held>0;
    const amount=served?1-.5*ease((t-take-5)/1.2)-.5*ease((t-give+5)/1.2):1;
    BL.pokerTerrace.fillGlass(slot,amount);
    if(!held)return;
    BL.pokerTerrace.fillGlass(glass,amount);
    const p=g.parts,root=g.root.position,h=g.traits.height,yaw=g.spot.yaw,c=Math.cos(yaw),s=Math.sin(yaw);
    const sip=calm?0:ease(t-take-4)-ease(t-take-6)+ease(t-give+6)-ease(t-give+4);
    const pos=glass.position,at=slot.position;
    BL.math.mat4.transformPoint(trayPoint,slot.parent.world,at.x,at.y,at.z);
    const dx=mix(-.33,-.056,sip)*h,dz=mix(.44,.35,sip)*h;
    pos.x=mix(trayPoint[0],root.x+c*dx+s*dz,held);
    pos.z=mix(trayPoint[2],root.z-s*dx+c*dz,held);
    pos.y=mix(trayPoint[1],root.y+mix(.23,glass.kind>=2?.35:.5,sip)*h,held)+.1*Math.sin(pi*held);
    glass.rotation.x=-.59*sip;glass.rotation.y=yaw;
    const x=pos.x-root.x,z=pos.z-root.z;
    BL.crew.reachArm(g,p.armR,p.forearmR,g.hand,c*x-s*z,pos.y-root.y+.102,s*x+c*z,-.72,-1,-.2);
    p.head.rotation.x+=.29*held-.2*sip;
  };
  // Sweep around the two banks of terrace seats and through the open
  // door in one curve. Stay between the east plinths and the table signs.
  // Separate approaches let the loaded tray turn out past the last stool
  // without the waiter having to reverse in place.
  const barRoutes=bar=>{
    // Pass midway between the new fire lounges on terrace columns two and five.
    const lane=L.inner+3.5*L.tile;
    const aisle=[fork,{x:35,z:-27},{x:lane,z:-19},{x:lane,z:-8},
      {x:35,z:-2.1},{x:28,z:-.8},{x:19.2,z:-1.7},
      {x:18.75,z:-8},{x:19.4,z:-15},{x:18.7,z:-21.5}];
    const stop={x:mat.x,z:bar.z+bar.hz+1.49};
    return {
      incoming:curve([...aisle,{x:mat.x,z:-26.8},stop]),
      outgoing:curve([...aisle,{x:17.95,z:-26.8},{x:17.95,z:-30.9},stop])
    };
  };
  // The same four glasses move between the tray and the service end.
  // The bartender controls the liquid while the glasses are off the tray.
  const atBar=(slot,glass,i,t,lip)=>{
    // Fill the back row of the tray first on the return trip.
    const unload=ease((t-i*1.15)/1.05),load=ease((t-11-(3-i)*1.15)/1.05);
    const k=unload-load;
    slot.visible=k===0;glass.visible=k>0;
    if(!k)BL.pokerTerrace.fillGlass(slot,load);
    else{
      if(load>0)BL.pokerTerrace.fillGlass(glass,1);
      const p=glass.position,a=slot.position;
      BL.math.mat4.transformPoint(trayPoint,slot.parent.world,a.x,a.y,a.z);
      // Lift vertically before crossing other glasses, then set down.
      const across=ease((k-.18)/.64),lift=ease(Math.min(k,1-k)/.26);
      p.x=mix(trayPoint[0],mat.x+(i-1.5)*mat.spacing,across);
      p.y=mix(trayPoint[1],mat.y,across)+.43*lift;
      p.z=mix(trayPoint[2],lip,across);
      glass.rotation.x=glass.rotation.y=0;
    }
    return Math.sin(pi*k);
  };
  const leg=(path,start,time,heading,yaw,reverse=false)=>({path,start,time,heading,yaw,reverse});
  // All three alternatives share the same fork on each landing. A
  // reserved lift is already parked when the server starts walking.
  const crossing=(car,returning)=>{
    const x=L.centre(car)-.86;
    const approach=curve([fork,{x,z:-37.7},{x,z:-42.45}]);
    const ground=curve([fork,{x:L.wellEdge-1.4,z:-32.5},{x:L.wellEdge-1.4,z:-28.5}]);
    const lower=curve([fork,{x:L.wellEdge+2.6,z:-34.3},{x:L.wellEdge+2.6,z:-28.5}]);
    const from=returning?aisleYaw+pi:pi,to=returning?0:aisleYaw;
    return {
      enter:leg(approach,0,5,from,pi),exit:leg(approach,11,5,0,to,true),
      launch:leg(returning?lower:ground,0,5,from,pi/2),
      land:leg(returning?ground:lower,11,5,-pi/2,to,true)
    };
  };
  const cross=(paths,car,t,returning)=>{
    const path=paths[car?car.number:0],a=returning?floor:.04,b=returning?.04:floor;
    if(t<5)follow(car?path.enter:path.launch,t);
    else if(t>=11)follow(car?path.exit:path.land,t);
    else{
      stride.speed=0;
      if(car){
        stride.x=car.x-.86;stride.z=-42.45;
        stride.face=pi*(1-ease((t-5.8)/2.3));
        return car.body.position.y;
      }
      // Drift out over the open well before dropping. On the way up,
      // clear the upper lip before crossing back onto the tiles.
      const age=returning?11-t:t-5;
      stride.x=L.wellEdge-1.4+4*ease(age/1.65);stride.z=-28.5;
      stride.face=pi/2-pi*ease((t-6.5)/3);
      return .04+.56*ease(age/.65)-(.60-floor)*ease((age-1.65)/4.35);
    }
    return t<5?a:b;
  };
  const create=(basement,lifts,taken,beam,aquarium)=>{
    const landing=lifts.root,chairs=basement.slots.map(makeChair);
    const guests=cast.map((_,i)=>makeGuest(basement,i,chairs));
    const walks=Array.from({length:F.cycle},(_,i)=>{
      const plan=F.move(i);
      return leg(curve(plan.path),1.1,plan.seconds-2.2,chairs[plan.from].seat.yaw,chairs[plan.to].seat.yaw);
    });
    const server=BL.agent.create({groundAt:()=>0,x:fork.x,z:fork.z,managed:true,form:"ape",scale:1});
    const waiter={agent:server,root:server.root,parts:server.parts,type:"waiter"};
    BL.pokerCrowd.dressStaff(waiter,true);
    S.addChild(landing,server.root);
    const glasses=waiter.drinks.map((_,i)=>{
      const glass=BL.pokerTerrace.makeCocktail(i,{x:0,y:0,z:0});
      S.addChild(landing,glass);return glass;
    });
    aquarium.glasses=glasses;
    const trips=Array.from({length:F.cycle/2},(_,i)=>route(guests,i));
    const down=[crossing(0,false),crossing(1,false)],back=[crossing(0,true),crossing(1,true)];
    const bar=BL.pokerModels.FURNITURE.find(f=>f.kind==="bar"),paths=barRoutes(bar);
    const lip=BL.pokerTerrace.counterZ(bar.z)+mat.offset,arrive=up+transfer+27,leave=trip-27;
    const collect=leg(paths.incoming,up+transfer,27,0,pi),deliver=leg(paths.outgoing,leave,27,pi,pi,true);
    let clock=-1;
    const update=(dt,ms,calm,own)=>{
      const seconds=ms*.001;
      // Absorb small network clock corrections without reversing the
      // stride. A resumed tab rejoins the route at the current stop.
      clock=Math.abs(seconds-clock)>1?seconds:clock+dt+Math.max(-.12*dt,Math.min(.12*dt,seconds-clock-dt));
      const round=Math.floor(clock/trip),t=clock-round*trip,run=trips[round%trips.length];
      for(let i=0;i<chairs.length;i++){
        chairs[i].m.demo=null;
        scoot(chairs[i],0);
      }
      for(let i=0;i<guests.length;i++){
        const g=guests[i];
        g.parts.armR.quaternion=g.parts.armL.quaternion=null;
        g.parts.forearmR.rotation.x=0;
        g.parts.forearmL.rotation.x=g.restL;
        poseGuest(g,clock,calm,own,taken,walks,ms);
      }
      aquarium.time=t-arrive;
      const serving=t>=transfer && t<up,loading=t>=arrive && t<leave;
      let y=.04,flight=-1;
      if(serving){
        walkRoute(run,t);y=floor;
      }else if(t<transfer || t>=up && t<up+transfer){
        const returning=t>=up,age=returning?t-up:t;
        const car=lifts.waiterCar(round*schedule.period+(returning?schedule.up:0));
        y=cross(returning?back:down,car,age,returning);
        if(!car && !calm && beam && !beam.still && age>=4.35 && age<11.65)flight=age-4.35;
      }else if(loading){
        follow(collect,arrive);
      }else follow(t<arrive?collect:deliver,t);
      const code=flight>=0;
      if(code!==(server.form==="code"))server.setForm(code?"code":"ape");
      server.poseManaged(dt,stride.x,y,stride.z,stride.face,calm?0:stride.speed,false,true);
      const parts=server.parts;
      server.chest.rotation.x=Math.min(.31,server.chest.rotation.x);
      parts.armR.rotation.x=BL.pokerCrowdModels.TRAY_ARM-server.chest.rotation.x;
      if(beam){
        if(code && (flight<1 || flight>6.3))beam.show(3,stride.x,y,stride.z,stride.face,flight<1?flight:flight-6.3,flight>6.3,server.root);
        else beam.hide(3);
      }
      let reach=0;
      for(let i=0;i<glasses.length;i++){
        const glass=waiter.drinks[i],take=run.take[i],give=run.give[i];
        if(serving){
          const guest=run.patrons[i];
          handoff(guest,glass,glasses[i],t,take,give,round,calm);
          if(guest.skip===round)continue;
          reach=Math.max(reach,ease(1-Math.min(Math.abs(t-take-1),Math.abs(t-give-1))));
        }else if(loading){
          reach=Math.max(reach,atBar(glass,glasses[i],i,t-arrive,lip));
        }else{
          glasses[i].visible=false;glass.visible=true;
          BL.pokerTerrace.fillGlass(glass,t<transfer || t>=leave?1:0);
        }
      }
      // The gait eases from the last frame's pose. Set the reach
      // relative to the chest so it can't build up above the tray.
      if(!calm && reach>0)parts.armL.rotation.x=-server.chest.rotation.x-1.15*reach;
    };
    return {update,server,guests,liveGeometry:set=>server.liveGeometry(set),dispose:()=>server.dispose()};
  };
  BL.pokerSlotGuests={create};
})();
