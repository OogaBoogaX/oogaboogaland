// Aquarium regulars. The room clock drives the stools, the demo displays
// and the waiter together. No guest has a wallet or sends a game action.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,L=BL.pokerGalleryLifts;
  const schedule=BL.pokerService,floor=L.lower,pi=Math.PI,trip=schedule.period*.001;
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
  const aid=(walker,color)=>{
    const bits=[];
    if(walker){
      // Rollator with rubber tyres, hand brakes, a sling and a striped bag.
      for(const s of [-1,1]){
        const x=.28*s;
        for(const z of [-.16,.26]){
          bits.push(M.beam(x,.09,z,x,.82,-.12,.041,silver,.47),
            box(x,.077,z,.062,.145,.14,rubber),box(x,.077,z,.074,.066,.069,brass));
        }
        bits.push(box(x,.825,-.15,.066,.063,.24,rubber),box(x,.753,-.18,.035,.023,.15,brass),
          box(x,.27,.06,.045,.045,.46,color),box(x,.49,.06,.055,.051,.41,silver));
      }
      bits.push(box(0,.48,.06,.54,.057,.32,rubber),box(0,.385,.17,.46,.21,.19,color),
        box(0,.42,.27,.45,.035,.017,brass),box(0,.635,.07,.59,.04,.045,silver));
    }else{
      bits.push(M.beam(0,.04,0,0,.76,0,.052,color,.55),box(0,.045,0,.076,.09,.076,rubber),
        box(0,.72,0,.067,.05,.067,brass),box(0,.785,-.045,.081,.068,.2,brass),
        box(0,.75,-.14,.07,.11,.065,brass),box(0,.69,-.12,.063,.038,.07,brass));
    }
    return M.merge(...bits);
  };
  // Each guest has two favourite stools, with the walking aid parked
  // between them. The drinks come from the other side of the chair.
  const cast=[
    [8,"Pearl","#8647a0","#f3efe6","#b58057",true],
    [1,"Roy","#294366","#c0c6cc","#db9966",false],
    [2,"Mabel","#007d77","#ded5c0","#8a563d",false],
    [3,"Hal","#7d3836","#d3d4d7","#bc8352",true],
    [5,"Vera","#a33960","#f6dfca","#e8b889",true],
    [4,"Sol","#376653","#b2b4ba","#70442f",false]
  ];
  const makeGuest=(basement,index)=>{
    const [bank,name,color,hair,skin,walker]=cast[index],lady=index%2===0;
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
    const chairs=[0,1].map(i=>{
      const m=basement.slots[2*bank+i],side=i?1:-1;
      const cells=new Uint8Array(3*m.game.line.length);
      return {m,seat:m.seat,park:m.place.point(-side*(walker?.88:.56),1.55),
        back:m.seat.node.position.z,rest:m.place.stool.z,
        stop:m.place.point(side*1.55,1.96),approach:m.place.point(side*1.78,5.1),
        demo:{cells,serial:-1,age:0,bet:1,win:0,symbol:-1,demo:true}};
    });
    const g=BL.pokerCrowd.barGuest(basement,chairs[0].seat,traits);
    let seed=0;
    g.seed=spin=>{seed=Math.imul(spin+47,2654435761)^Math.imul(index+3,1597334677);};
    g.draw=n=>{
      seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
      return (seed>>>0)%n;
    };
    g.seatedY=g.root.position.y;
    g.aid=put(basement,aid(walker,walker?color:"#70402b"));
    g.chairs=chairs;g.index=index;g.walker=walker;g.sitting=true;
    g.hand=BL.math.quat.create();g.skip=-1;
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
  // Stagger the changes of seat until the last glass is back on the tray.
  const chairIndex=(idx,round)=>(round+idx-Math.floor(idx/2))&1;
  const poseGuest=(g,seconds,calm,own,taken)=>{
    const idx=g.index,p=g.parts,root=g.root;
    const tick=seconds+trip-118-(idx%2)*10,round=Math.floor(tick/trip);
    const walk=tick-round*trip,b=chairIndex(idx,round);
    const to=g.chairs[b],from=g.chairs[1-b],walking=walk<7 && !calm;
    from.m.demo=to.m.demo=null;
    const busy=own===to.seat || taken(to.seat);
    const show=!busy && !(walking && (own===from.seat || taken(from.seat)));
    root.visible=g.aid.visible=show;
    g.spot=to.seat;
    if(!show){scoot(from,0);scoot(to,0);return;}
    const a=from.seat,d=to.seat;
    const k=walking?ease((walk-.65)/5.7):1;
    const stand=walking?ease(walk/.85)-ease((walk-6.15)/.85):0;
    const step=stand*Math.sin(7.3*walk),sit=stand<.48;
    if(g.sitting!==sit){BL.pokerModels.spectatorLegs(p,sit);g.sitting=sit;}
    if(!sit){p.legR.rotation.x=.28*step;p.legL.rotation.x=-.28*step;}
    if(p.skirt)p.skirt.rotation.x=-.8*(1-stand);
    const yaw=turn(turn(a.yaw,d.yaw,k),Math.atan2(d.x-a.x,d.z-a.z),stand);
    const exit=scoot(from,walking?1-ease(walk/.68):0);
    const enter=scoot(to,walking?ease((walk-6.32)/.68):1);
    const x=mix(a.x,d.x,k)-exit*from.m.place.sn-enter*to.m.place.sn;
    const z=mix(a.z,d.z,k)-exit*from.m.place.cs-enter*to.m.place.cs;
    root.position.x=x;root.position.z=z;root.rotation.y=yaw;
    root.position.y=floor+mix(g.seatedY,g.baseY,stand)+.024*Math.abs(step);
    const aid=g.aid,side=g.walker?0:-.31,reach=g.walker?.52:.32;
    aid.position.x=mix(mix(from.park.x,to.park.x,k),x+Math.cos(yaw)*side+Math.sin(yaw)*reach,stand);
    aid.position.z=mix(mix(from.park.z,to.park.z,k),z-Math.sin(yaw)*side+Math.cos(yaw)*reach,stand);
    aid.position.y=floor+(g.walker?0:.046*Math.max(0,step));
    aid.rotation.y=yaw;aid.rotation.x=g.walker?0:.11*step;
    const period=8+idx,clock=seconds+idx*3.7,spin=Math.floor(clock/period),age=clock-spin*period;
    const tap=calm || walking?0:Math.max(0,1-Math.min(age,period-age)*3);
    p.head.rotation.z=0;
    p.head.rotation.x=-.22+.36*stand+.11*tap;
    p.head.rotation.y=calm?0:.11*Math.sin(seconds*.88+idx);
    p.armL.rotation.z=g.armLZ;p.armR.rotation.z=g.armRZ;
    p.armL.rotation.x=mix(-1.49+.27*tap,g.walker?-1.07:-.23+.21*step,stand);
    p.armR.rotation.x=mix(-.62,-1.07,stand);
    g.remote.visible=!walking;
    if(!walking && walk>7+age){
      const demo=to.demo,game=to.m.game,R=BL.pokerSlotRules;
      if(demo.serial!==spin){
        g.seed(spin);
        demo.serial=spin;
        demo.path=g.draw(game.paths.length);
        demo.symbol=R.demo(game,demo.path,g.draw,demo.cells);
        demo.win=demo.symbol<0?0:R.pay[demo.symbol];
        demo.correction=g.draw(8)===0;
      }
      demo.age=age*1000;to.m.demo=demo;
      // Lift both fists clear of the head. A held drink overrides the right arm below.
      const beat=age-BL.pokerSlotRules.length(demo)*.001;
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
    // North then one side wall. Two visits per side cover both chair layouts.
    const east=round<2,lane=east?11.4:-23.4;
    const patrons=(east?[1,0,2,3]:[1,0,4,5]).map(i=>guests[i]);
    const chairs=patrons.map(g=>g.chairs[chairIndex(g.index,round)]);
    const aisle=chairs.map((q,i)=>i<2?{x:q.approach.x,z:-22}:{x:lane,z:q.approach.z});
    const paths=[],legs=[],take=[],give=[];
    let distance=0;
    for(let i=0;i<chairs.length;i++){
      const prev=chairs[i-1],q=chairs[i];
      const points=prev?[prev.stop,prev.approach,aisle[i-1]]:
        [fork,{x:21,z:-22}];
      if(i===2)points.push({x:lane,z:-22});
      const path=curve([...points,aisle[i],q.approach,q.stop]);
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
    const landing=lifts.root,guests=cast.map((_,i)=>makeGuest(basement,i));
    const server=BL.agent.create({groundAt:()=>0,x:fork.x,z:fork.z,managed:true,form:"ape",scale:1});
    const waiter={agent:server,root:server.root,parts:server.parts,type:"waiter"};
    BL.pokerCrowd.dressStaff(waiter,true);
    S.addChild(landing,server.root);
    const glasses=waiter.drinks.map((_,i)=>{
      const glass=BL.pokerTerrace.makeCocktail(i,{x:0,y:0,z:0});
      S.addChild(landing,glass);return glass;
    });
    aquarium.glasses=glasses;
    const trips=Array.from({length:4},(_,i)=>route(guests,i));
    const down=[crossing(0,false),crossing(1,false)],back=[crossing(0,true),crossing(1,true)];
    const bar=BL.pokerModels.FURNITURE.find(f=>f.kind==="bar"),paths=barRoutes(bar);
    const lip=BL.pokerTerrace.counterZ(bar.z)+mat.offset,arrive=up+transfer+27,leave=trip-27;
    const collect=leg(paths.incoming,up+transfer,27,0,pi),deliver=leg(paths.outgoing,leave,27,pi,pi,true);
    let clock=-1;
    const update=(dt,seconds,calm,own)=>{
      // Absorb small network clock corrections without reversing the
      // stride. A resumed tab rejoins the route at the current stop.
      clock=Math.abs(seconds-clock)>1?seconds:clock+dt+Math.max(-.12*dt,Math.min(.12*dt,seconds-clock-dt));
      const round=Math.floor(clock/trip),t=clock-round*trip,run=trips[round%trips.length];
      for(let i=0;i<guests.length;i++){
        const g=guests[i];
        g.parts.armR.quaternion=null;
        g.parts.forearmR.rotation.x=0;
        poseGuest(g,seconds,calm,own,taken);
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
          handoff(run.patrons[i],glass,glasses[i],t,take,give,round,calm);
          reach=Math.max(reach,ease(1-Math.min(Math.abs(t-take-1),Math.abs(t-give-1))));
        }else if(loading){
          reach=Math.max(reach,atBar(glass,glasses[i],i,t-arrive,lip));
        }else{
          glasses[i].visible=false;glass.visible=true;
          BL.pokerTerrace.fillGlass(glass,t<transfer || t>=leave?1:0);
        }
      }
      if(!calm)parts.armL.rotation.x-=1.15*reach;
    };
    return {update,liveGeometry:set=>server.liveGeometry(set),dispose:()=>server.dispose()};
  };
  BL.pokerSlotGuests={create};
})();
