// Aquarium regulars. The room clock drives the stools, the demo displays
// and the waiter together. No guest has a wallet or sends a game action.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,L=BL.pokerGalleryLifts;
  const F=BL.pokerSlotFloor,schedule=BL.pokerService,floor=L.lower,pi=Math.PI,trip=schedule.period*.001;
  const up=schedule.up*.001,transfer=16,ramp=.65,serviceTime=2.6;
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
  const cast=[
    ["Pearl","#8647a0","#f3efe6","#b58057",true],
    ["Roy","#294366","#c0c6cc","#db9966",false],
    ["Mabel","#007d77","#ded5c0","#8a563d",false],
    ["Hal","#7d3836","#d3d4d7","#bc8352",true],
    ["Vera","#a33960","#f6dfca","#e8b889",true],
    ["Sol","#376653","#b2b4ba","#70442f",false]
  ];
  const makeChair=m=>{
    const cells=new Uint8Array(3*m.game.line.length);
    // Guests face the cabinet, so its +X is their right (the drinking
    // hand) on every wall. Keep the walker or cane on their left.
    const right=1.61,approach=m.place.point(right,4.75);
    const aisle=m.place.cs>.9?{x:approach.x,z:-22}:{x:m.place.sn>0?-23.4:11.4,z:approach.z};
    return {m,seat:m.seat,park:m.place.point(-.86,1.55),
      back:m.seat.node.position.z,rest:m.place.stool.z,approach,aisle,
      // Present the left shoulder to the guest with the tray tucked
      // to the other side, clear of the guest's head.
      stop:m.place.point(right,2.03),serveYaw:m.place.yaw-2.61,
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
  // A skater's bends ease in and out from straight (a cubic with its
  // handles most of the way to the corner, which spreads the turn wider
  // than handles on it), so his turn never starts or stops at once.
  // He skates through near-straight corners as one line and opens each
  // bend along both sides as far as each allows, so a short stub off a
  // seat no longer pinches the turn into a long aisle.
  const curve=(points,skate=false)=>{
    if(skate){
      const kept=[points[0]];
      for(let i=1;i<points.length-1;i++){
        const a=kept[kept.length-1],b=points[i],c=points[i+1];
        const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-b.x,vz=c.z-b.z;
        if(ux*vx+uz*vz<Math.cos(.26)*Math.hypot(ux,uz)*Math.hypot(vx,vz))kept.push(b);
      }
      kept.push(points[points.length-1]);
      points=kept;
    }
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
      const ri=skate?Math.min(6,.45*u):r,ro=skate?Math.min(6,.45*v):r;
      const ax=b.x-ri*ux/u,az=b.z-ri*uz/u,cx=b.x+ro*vx/v,cz=b.z+ro*vz/v;
      const steps=Math.ceil((skate?20:12)*Math.max(ri,ro));
      for(let j=0;j<=steps;j++){
        const k=j/steps;
        if(skate){
          const px=mix(ax,b.x,.8),pz=mix(az,b.z,.8),qx=mix(cx,b.x,.8),qz=mix(cz,b.z,.8);
          const e=(1-k)*(1-k),f=2*k*(1-k),g=k*k;
          sample(ax*e*(1-k)+3*k*e*px+3*g*(1-k)*qx+cx*g*k,az*e*(1-k)+3*k*e*pz+3*g*(1-k)*qz+cz*g*k,
            e*(px-ax)+f*(qx-px)+g*(cx-qx),e*(pz-az)+f*(qz-pz)+g*(cz-qz));
          continue;
        }
        const p=mix(ax,b.x,k),q=mix(az,b.z,k),s=mix(b.x,cx,k),t=mix(b.z,cz,k);
        sample(mix(p,s,k),mix(q,t,k),s-p,t-q);
      }
    }
    const a=points[end-1],b=points[end];
    sample(b.x,b.z,b.x-a.x,b.z-a.z);
    return {x,z,dx,dz,at,length};
  };
  // Sweep round the centre of the ice lens with the empty tray. Rotate
  // the loop to meet whichever aisle the last delivery came from.
  const centreLap=chair=>{
    const {stop,approach,aisle}=chair,x=aisle.x+6,z=aisle.z,d=Math.hypot(x,z);
    const point=(out,across)=>({x:-6+(x*out-z*across)/d,z:(z*out+x*across)/d});
    return curve([stop,approach,aisle,point(2,5),point(-5,4.5),
      point(-5,-4.5),point(2,-5),aisle,approach,stop],true);
  };
  // Turn out of the aisle in line with the guest's right shoulder,
  // then skate the same swept path back for the empties.
  const route=(guests,round)=>{
    // Two patrons may change seats during a service trip. Visit the
    // other four and retrace the same path to collect their glasses.
    const patrons=[],chairs=[],paths=[],legs=[],take=[],give=[];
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
      chairs.push(q);
      // An aisle short of the corner turns off before it, never doubling back.
      const points=prev?[prev.stop,prev.approach,prev.aisle]:q.aisle.x>corner.x?[fork,entry]:[fork,entry,corner];
      const path=curve([...points,q.aisle,q.approach,q.stop],true);
      paths.push(path);distance+=path.length;
    }
    const last=chairs[3],lap=centreLap(last),lapTime=lap.length/4.6+2;
    // Split the remaining time evenly between deliveries and pickups.
    // The return still meets the car or the shaft at the scheduled time.
    const speed=2*distance/(up-transfer-8*ramp-8*serviceTime-lapTime);
    let end=transfer,heading=aisleYaw;
    const skate=(path,reverse,target,wait)=>{
      const yaw=target?target.serveYaw:aisleYaw+pi;
      const time=path===lap?lapTime:path.length/speed+ramp;
      const leg=glide(path,end,time,heading,yaw,reverse,!!wait);
      leg.lap=path===lap;
      leg.diagonal=path===paths[0];
      // Now and then hop a half turn on a long run, skate backwards
      // looking over a shoulder, then step round again before the stop.
      const n=legs.length;
      if(!leg.lap && !leg.diagonal && time>=5.6 && (5*round+3*n)%7<3){
        leg.back=straightest(leg,1.2,time-4.4);
        leg.ahead=Math.min(leg.back+3.2,time-2.3);leg.dir=(round+n)%2?1:-1;
      }
      legs.push(leg);
      heading=yaw;end+=time+wait;
      return end-wait;
    };
    for(let i=0;i<chairs.length;i++)take[i]=skate(paths[i],false,chairs[i],serviceTime);
    give[3]=skate(lap,false,last,serviceTime);
    for(let i=2;i>=0;i--)give[i]=skate(paths[i+1],true,chairs[i],serviceTime);
    skate(paths[0],true,null,0);
    return {legs,patrons,take,give};
  };
  const stride={x:0,z:0,face:0,moving:false,speed:0,phase:0,bank:0,push:0,brake:0,edge:0,
    travel:0,spin:0,spiral:0,tuck:0,air:0,dip:0,look:0};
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
  // Bake a speed limit through each bend (v² / radius, and a top turn
  // rate), then a forward push and backward braking pass, then round
  // off the corners between them so the pace never changes at once.
  // Scale the resulting clock to the scheduled handoff so a late
  // arrival sees the same glide and stop.
  const glide=(path,start,time,heading,yaw,reverse=false,stop=false)=>{
    const n=Math.ceil(path.length/.24),ds=path.length/n;
    const v=new Float32Array(n+1),at=new Float32Array(n+1);
    let last=0;
    for(let i=0;i<=n;i++){
      BL.rollerMotion.along(path,reverse?path.length-i*ds:i*ds,stride);
      const angle=stride.face+(reverse?pi:0);
      if(i){
        const bend=Math.abs(turn(last,angle,1)-last)/ds;
        const rate=2.6/Math.max(.01,bend);
        v[i]=Math.sqrt(Math.min(4.5*4.5,5/Math.max(.01,bend),rate*rate,v[i-1]*v[i-1]+2*3.6*ds));
      }
      last=angle;
    }
    v[n]=0;
    for(let i=n-1;i>0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]*v[i+1]+2*6.5*ds));
    for(let pass=0;pass<4;pass++){
      let prev=v[0];
      for(let i=1;i<n;i++){const here=v[i];v[i]=.25*(prev+2*here+v[i+1]);prev=here;}
    }
    for(let i=1;i<=n;i++)at[i]=at[i-1]+2*ds/(v[i-1]+v[i]);
    const side=Math.sin(yaw-last)<0?-1:1;
    return {path,start,time,heading,yaw,reverse,stop,side,ds,v,at,rate:at[n]/time};
  };
  const ahead={x:0,z:0,face:0,moving:false};
  // When in a leg the next 2.5 m of path bends least, for the hop.
  const straightest=(leg,from,to)=>{
    const {path,reverse,ds,at,rate}=leg,s=reverse?-1:1;
    let best=Infinity,age=from;
    for(let i=0;i<at.length;i++){
      const a=at[i]/rate;
      if(a<from || a>to)continue;
      const u=reverse?path.length-i*ds:i*ds;
      BL.rollerMotion.along(path,u,stride);
      const face=stride.face;
      BL.rollerMotion.along(path,u+2.5*s,stride);
      const bend=Math.abs(turn(face,stride.face,1)-face);
      if(bend<best){best=bend;age=a;}
    }
    return age;
  };
  const onIce=(leg,t,calm)=>{
    const {path,reverse,ds,at,v,rate,side}=leg;
    const age=t-leg.start,left=leg.time-age;
    // Gather over one blade on the open diagonal, once each way.
    const twirl=calm || !leg.diagonal?0:reverse?4.03-left:age-1.65;
    const spin=stride.spin=ease(twirl/.38)*ease((2.38-twirl)/.4);
    // A spiral around the far edge of the lap, then a single jump
    // on the way out. Load the knees before takeoff and on landing.
    const mid=leg.lap && !calm?age-leg.time*.5:-10;
    const spiral=stride.spiral=ease((mid+2.6)/.88)*ease((1.26-mid)/.88);
    // The lap's jump turns a full circle; a backwards run starts with a
    // lower hop through half of one.
    const flight=leg.lap?.68:.46,jump=leg.lap?mid-2.22:leg.back && !calm?age-leg.back:-10;
    const half=leg.back && !calm?ease((jump+.06)/(flight+.12)):0;
    const round=leg.back && !calm?ease((age-leg.ahead)/.55):0;
    const back=half-round;
    stride.air=Math.max(0,4.905*jump*(flight-jump));
    stride.tuck=ease((jump+.09)/.24)*ease((flight+.12-jump)/.27);
    stride.dip=ease((jump+.5)/.31)*ease(-jump/.19)+ease((jump-flight)/.16)*ease((flight+.54-jump)/.38);
    const phase=age*pi/.69,drive=calm?0:ease(age/.48)*ease((left-.52)/.48)*
      (1-spin-spiral)*(1-ease((jump+.6)/.3)*ease((flight+.68-jump)/.34));
    // A short surge as the pushing leg straightens, then coast on the
    // other edge. The ripple runs out before the blades turn broadside.
    const seconds=Math.min(age-.015*drive*Math.sin(2*phase),leg.time)*rate;
    let i=0,j=at.length-1;
    while(j-i>1){const m=(i+j)>>1;if(at[m]>seconds)j=m;else i=m;}
    const dt=seconds-at[i],speed=mix(v[i],v[j],dt/(at[j]-at[i]));
    const d=i*ds+.5*dt*(v[i]+speed),s=reverse?-1:1,u=reverse?path.length-d:d;
    BL.rollerMotion.along(path,u,stride);
    BL.rollerMotion.along(path,u+s*.85,ahead);
    const tangent=stride.face+(reverse?pi:0),bend=turn(stride.face,ahead.face,1)-stride.face;
    stride.speed=Math.max(0,speed*rate*(1-.03*pi/.69*drive*Math.cos(2*phase)));
    const pressure=calm?0:Math.min(1,stride.speed/3);
    // Facing backwards, the same lean into the bend rolls the other way.
    // Ease the lean toward 16° at most, so a quick bend never tips him.
    const lean=Math.atan(bend*stride.speed*stride.speed/(.85*9.81))*.48;
    stride.bank=.28*Math.tanh(lean/.28)*pressure*(1-stride.tuck)*(1-2*back);
    stride.look=back*(leg.dir || 0);
    stride.phase=phase;
    stride.push=drive*pressure;
    const pivot=leg.stop && !calm?ease((.81-left)/.44):0;
    stride.brake=pivot*ease((left+.32)/.32);
    stride.edge=side*stride.brake;
    stride.travel=tangent;
    const facing=turn(leg.heading,tangent,ease(age/.55));
    // Keep travelling down the aisle as the body pivots. Settle toward
    // the patron only after the skid, before the glass leaves the tray.
    stride.face=leg.stop && !calm?
      turn(facing+side*1.42*pivot,leg.yaw,ease(-left/.32)):
      turn(facing,leg.yaw,ease(1-left/.65));
    stride.face+=2*pi*(s*ease((twirl-.21)/1.92)+(leg.lap?ease((jump+.06)/(flight+.12)):0))+
      (leg.back?leg.dir*pi*(half+round):0);
  };
  // A broadside blade shaves ice in the direction of travel. Keep the
  // launch point and velocity so the chips fly free of the turning feet.
  const shavings=parent=>{
    const limit=144,g=box(0,0,0,1,1,1,"#ccf7ff",.91);
    const data=new Float32Array(20*limit),chips=new Float32Array(6*limit);
    g.castShadow=false;
    const node=S.createNode({geometry:g,instanceData:data,instanceCount:0,instanceVersion:0,
      fixedInstanceCapacity:true,sightHidden:true,visible:false});
    S.addChild(parent,node);
    let carry=0,serial=0;
    const update=(boots,dt,active)=>{
      if(!active || dt<0 || dt>.25){node.instanceCount=carry=0;node.visible=false;return;}
      let count=node.instanceCount;
      const slip=stride.speed*stride.brake;
      if(slip>.15){
        const s=Math.sin(stride.travel),c=Math.cos(stride.travel);
        const rate=slip*186;
        carry+=dt*rate;
        while(carry>=1){
          carry--;
          if(count===limit)continue;
          const b=boots[serial++%2],a=serial*2.4;
          const spread=2.1*Math.sin(a),forward=.6+slip*(.63+.38*Math.cos(3*a));
          const j=6*count++;
          chips[j]=b.x+c*spread*.1;chips[j+1]=b.z-s*spread*.1;
          chips[j+2]=s*forward+c*spread;chips[j+3]=c*forward-s*spread;
          chips[j+4]=1.05+Math.min(2.6,slip)*(.65+.39*Math.sin(5*a));
          chips[j+5]=carry/rate-dt;
        }
      }else carry=0;
      let n=0;
      for(let i=0;i<count;i++){
        const j=i*6,v=chips[j+4],age=chips[j+5]+dt;
        chips[j+5]=age;
        const y=age*(v-5*age);
        if(y<0)continue;
        if(n!==i)chips.copyWithin(6*n,j,j+6);
        const o=20*n++,size=.01+.007*Math.abs(chips[j+2]+chips[j+3]);
        data[o]=data[o+10]=size;data[o+5]=size*1.33;
        data[o+4]=chips[j+2]*.009;data[o+6]=chips[j+3]*.009;
        data[o+12]=chips[j]+chips[j+2]*age;data[o+13]=floor+.025+y;
        data[o+14]=chips[j+1]+chips[j+3]*age;
        data[o+15]=data[o+16]=1;data[o+18]=-1-ease((v-5*age)*1.6);
      }
      node.instanceCount=n;node.visible=n>0;
      if(n)node.instanceVersion++;
    };
    return {update,geometry:g,dispose:()=>S.removeChild(parent,node)};
  };
  // Each runner cuts a blue groove with two raised white edges. Widen
  // the cut across the blade at a stop. One bounded batch for both feet.
  const cuts=parent=>{
    const spray=shavings(parent),g=M.geometry(),limit=384,data=new Float32Array(20*limit),born=new Float64Array(limit);
    const strip=(a,b,color)=>{
      const n=g.verts.length/3;
      g.verts.push(a,0,-.5,a,0,.5,b,0,.5,b,0,-.5);
      M.face(g,[n,n+1,n+2,n+3],BL.math.hexToRgb(color),{emissive:.8});
    };
    strip(-.5,-.25,"#abecff");strip(-.25,.13,"#32779b");strip(.13,.5,"#efffff");
    g.castShadow=false;
    const node=S.createNode({geometry:g,instanceData:data,instanceCount:0,instanceVersion:0,
      fixedInstanceCapacity:true,sightHidden:true,visible:false});
    S.addChild(parent,node);
    let last=-1;
    const mark=(boot,clock)=>{
      const p=boot.position,s=Math.sin(stride.face),c=Math.cos(stride.face);
      const x=stride.x+p.x*c+p.z*s,z=stride.z-p.x*s+p.z*c;
      if(p.y>.006 || z<L.rear || stride.speed<.12){boot.down=false;return;}
      if(boot.down){
        const dx=x-boot.x,dz=z-boot.z,len=Math.hypot(dx,dz);
        if(len<.12)return;
        if(len<.8){
          const i=node.instanceCount++,o=i*20,w=(.046+.19*stride.brake)/len,k=1+.018/len;
          data[o]=dz*w;data[o+2]=-dx*w;data[o+5]=1;
          data[o+8]=dx*k;data[o+10]=dz*k;
          data[o+12]=x-dx*.5;data[o+13]=floor+.009;data[o+14]=z-dz*.5;
          data[o+15]=data[o+16]=1;data[o+18]=-2;born[i]=clock;
        }
      }
      boot.x=x;boot.z=z;boot.down=true;
    };
    const update=(boots,clock,active)=>{
      let n=node.instanceCount,first=0;
      if(clock<last || clock-last>.25){
        n=0;boots[0].down=boots[1].down=false;
      }
      const dt=clock-last;
      last=clock;
      // Leave space for both fresh contacts even on the fastest crossing.
      first=Math.max(0,n+2-limit);
      while(first<n && clock-born[first]>=5)first++;
      if(first){data.copyWithin(0,20*first,20*n);born.copyWithin(0,first,n);}
      node.instanceCount=n-first;
      if(active){mark(boots[0],clock);mark(boots[1],clock);}
      else boots[0].down=boots[1].down=false;
      spray.update(boots,dt,active);
      node.visible=node.instanceCount>0;
      if(!node.visible)return;
      for(let i=0;i<node.instanceCount;i++)data[i*20+18]=-1-.9*ease((5-clock+born[i])/4);
      node.instanceVersion++;
    };
    return {update,geometry:g,spray:spray.geometry,dispose:()=>{spray.dispose();S.removeChild(parent,node);}};
  };
  const ankle=.24;
  const skateCuff=M.cached(()=>M.lathe({segments:16,
    profile:[[.09,-.06],[.151,-.018],[.171,.119],[.171,.141],[.161,.156],[.12,.156]],
    color:t=>t<.4?"#1b2c48":t<.6?brass:rubber,emissive:.28}));
  const skateBoot=M.cached(()=>{
    const leather="#1b2c48",lace="#fff5db",steel="#aed4e6",boot=M.geometry();
    // Fit the heel around the ankle pivot. The toe slopes back under
    // the laces, leaving the cuff free to pivot with the shin.
    const ring=(y,w,back,toe,color)=>{
      const n=boot.verts.length/3,r=w*.63;
      boot.verts.push(w,y,back+.045,w,y,toe-.06,r,y,toe,-r,y,toe,
        -w,y,toe-.06,-w,y,back+.045,-r,y,back,r,y,back);
      if(!n)return;
      const rgb=BL.math.hexToRgb(color);
      for(let i=0;i<8;i++){
        const a=n+i,b=n+(i+1)%8;
        M.face(boot,[a-8,a,b,b-8],rgb,{emissive:.27});
      }
    };
    ring(.107,.134,-.152,.394,rubber);
    ring(.134,.151,-.162,.406,silver);
    ring(.158,.15,-.16,.402,rubber);
    ring(.232,.149,-.151,.383,leather);
    ring(.268,.145,-.147,.313,leather);
    ring(.305,.129,-.131,.169,leather);
    M.face(boot,[0,1,2,3,4,5,6,7],BL.math.hexToRgb(rubber));
    M.face(boot,[47,46,45,44,43,42,41,40],BL.math.hexToRgb(rubber));
    const pieces=[boot,box(0,.021,.102,.025,.042,.514,steel,.45),
      M.beam(0,.021,.35,0,.077,.415,.031,steel,.46),
      M.beam(0,.021,-.15,0,.054,-.187,.031,steel,.46)];
    for(const z of [-.079,.263])pieces.push(box(0,.073,z,.057,.082,.079,silver,.36));
    for(const side of [-1,1]){
      pieces.push(M.beam(side*.149,.188,-.093,side*.146,.259,.154,.021,brass));
      for(let i=0;i<3;i++){
        const y=.273+i*.011,z=.313-i*.043;
        pieces.push(M.beam(.074*side,y,z,-.074*side,y+.01,z-.039,.014,lace,.43));
      }
    }
    return M.merge(...pieces);
  });
  // The two bones run down local -Y. Bend the knee forward in the
  // plane through the ankle and hip, leaving the runner flat on the ice.
  const q=BL.math.quat,roll=q.create(),pitch=q.create();
  const plant=(leg,shin,foot,cuff,height,shift)=>{
    const p=cuff.position,k=BL.clankerBody.K,a=-shin.position.y*k,b=-foot.position.y*k;
    const x=p.x-shift-leg.position.x*k,y=height+leg.position.y*k-p.y,z=p.z-leg.position.z*k;
    const drop=Math.hypot(x,y),reach=Math.hypot(drop,z);
    const knee=Math.acos(Math.min(1,Math.max(-1,(reach*reach-a*a-b*b)/(2*a*b))));
    const thigh=-Math.atan2(z,drop)-Math.atan2(b*Math.sin(knee),a+b*Math.cos(knee));
    q.fromAxisAngle(roll,0,0,1,Math.atan2(x,y));
    q.fromAxisAngle(pitch,1,0,0,thigh);
    q.copy(leg.quaternion,q.multiply(roll,roll,pitch));
    q.fromAxisAngle(shin.quaternion,1,0,0,knee);
    // The boot replaces the shoe and the bottom of the trouser leg.
    // The ordinary pose restores both visibility and scale off the ice.
    shin.scale.x=shin.scale.z=.87;shin.scale.y=.69;
    q.multiply(cuff.quaternion,leg.quaternion,shin.quaternion);
    foot.visible=false;
  };
  const skater=(server,tray,landing)=>{
    const boots=[put(server.root,skateBoot()),put(server.root,skateBoot())],tracks=cuts(landing);
    const cuffs=[put(server.root,skateCuff()),put(server.root,skateCuff())];
    for(const cuff of cuffs){cuff.quaternion=q.create();cuff.visible=false;}
    const sync=server.root.beforeWorld;
    let height=0,shift=0,lean=0,lift=0;
    for(const boot of boots)boot.visible=boot.down=false;
    // Keep the override on this waiter alone. The dresser levels the
    // tray before the bank, so counter-roll it by the same angle.
    if(server.body)server.root.beforeWorld=parent=>{
      server.body.rig.abdomen.poseLean=0;
      sync(parent);
      if(!boots[0].visible)return;
      const r=server.body.rig,k=BL.clankerBody.K;
      r.abdomen.poseLean=lean;
      lift=height-k*(r.root.position.y+r.hips.position.y);
      r.root.position.y=height/k-r.hips.position.y;
      r.root.position.x=shift/k;
      plant(r.legR,r.shinR,r.shinRFoot,cuffs[0],height,shift);
      plant(r.legL,r.shinL,r.shinLFoot,cuffs[1],height,shift);
    };
    const pose=(active,clock,calm)=>{
      const p=server.parts;
      if(!active && !boots[0].visible){tracks.update(boots,clock,false);return;}
      const push=active?stride.push:0,brake=active?stride.brake:0,edge=active?stride.edge:0;
      const moving=active && !calm?Math.min(1,stride.speed/2):0;
      const wave=Math.sin(stride.phase)*push,bank=active?stride.bank:0,spin=active?stride.spin:0;
      const spiral=active?stride.spiral:0,tuck=active?stride.tuck:0,dip=active?stride.dip:0;
      const balance=spin+spiral;
      shift=.08*edge-.05*wave+.1*bank-.09*balance;
      height=.92-.062*moving-.033*Math.abs(wave)-.073*brake+.041*balance-.15*dip-.07*tuck;
      lean=.085*wave-bank-.16*edge;
      // poseLean rolls the whole local transform, including the offset
      // about the tray centre, after the service hand has turned it.
      if(server.body)tray.poseLean=-lean;
      if(active){
        const sway=-.105*wave;
        stride.x+=Math.cos(stride.face)*sway;stride.z-=Math.sin(stride.face)*sway;
        server.root.position.x=stride.x;server.root.position.z=stride.z;
        server.root.position.y+=stride.air;
        server.chest.rotation.x=.14+.17*moving+.055*brake-.23*spin+.43*spiral+.18*dip-.16*tuck;
        p.armL.rotation.z=.38*moving+.21*brake+.89*balance-.61*tuck;
        p.armL.rotation.x=-server.chest.rotation.x+.36*wave-.81*tuck+.41*spiral;
        p.head.rotation.y=-.46*edge+.65*bank+.32*spiral+.95*stride.look;
      }
      for(let i=0;i<2;i++){
        const boot=boots[i],side=i?1:-1,b=boot.position;
        const cuff=cuffs[i];
        boot.visible=cuff.visible=active;
        const extension=Math.max(0,side*wave);
        // Recover the trailing skate in the air. The loaded skate keeps
        // carving while the other passes back underneath the body.
        const recovery=extension*Math.max(0,-side*Math.cos(stride.phase))*2;
        b.x=side*(.27+.18*extension+.065*brake-.105*tuck)+(i?.08:.2)*balance;
        b.z=-.055-.21*extension+.12*side*edge+.12*side*tuck-(i?.36*spin+.59*spiral:0);
        b.y=.135*recovery+(i?.23*spin+.51*spiral+.09*tuck:0);
        cuff.position.x=b.x;cuff.position.y=b.y+ankle;cuff.position.z=b.z;
        boot.rotation.y=side*(.055*(1-brake)+.43*extension)+.14*edge+(i?.38*spin:0);
        // Point the free toe down about the ankle during the spiral.
        const toe=boot.rotation.x=i?.64*spiral:0;
        b.z+=ankle*Math.sin(toe);b.y+=ankle*(1-Math.cos(toe));
        if(!server.body){
          const leg=i?p.legL:p.legR;
          leg.rotation.z=active?side*.28*extension:0;
          leg.rotation.x=active?.32*extension:0;
          leg.position.y=b.y;
        }
      }
      if(active && !server.body)server.hips.position.y=.83;
      tracks.update(boots,clock,active && !calm && !stride.air);
    };
    const liveGeometry=set=>{
      server.liveGeometry(set);set.add(boots[0].geometry);set.add(cuffs[0].geometry);
      set.add(tracks.geometry);set.add(tracks.spray);
    };
    const dispose=()=>{server.root.beforeWorld=sync;tracks.dispose();server.dispose();};
    return {pose,liveGeometry,dispose,get lift(){return boots[0].visible?lift:0;}};
  };
  // Grip height, distance from fist to glass axis, rim height and
  // radius. The wine stem sits between the fingers.
  const grips=[
    [.091,.101,.235,.111],[.086,.105,.214,.108],[.096,.009,.437,.09],[.143,.088,.403,.101]
  ];
  const trayPoint=new Float64Array(3),fore=BL.math.mat4.create();
  // The slot, the waiter's left fist and the guest's right fist own the
  // glass in turn. Run the same poses backwards to collect the empty.
  const pickup=.77,pass=1.48;
  const serviceHands=(server,tray,skating)=>{
    const target=new Float64Array(3),grip=new Float64Array(3);
    const right=server.parts.armR,left=server.parts.armL;
    let carried=null,ox=0,oy=0,oz=0;
    const reset=()=>{
      if(carried)carried.beforeWorld=null;
      carried=null;
      right.scale.y=left.scale.y=1;
      tray.rotation.y=tray.position.x=tray.position.z=0;
    };
    const aim=(side,x,y,z,k)=>{
      const arm=server.parts[side],r=arm.rotation,rx=r.x,rz=r.z;
      target[0]=x;target[1]=y-skating.lift;target[2]=z;
      BL.pokerGames.aim(server,side,target,0);
      if(!server.body){
        // The original block arm has no elbow. Match its length to the grip.
        const p=server.root.position,h=server.root.rotation.y,cp=Math.cos(server.chest.rotation.x);
        const a=arm.position,b=a.y*Math.sin(server.chest.rotation.x)+a.z*cp;
        const u=x-p.x-a.x*Math.cos(h)-b*Math.sin(h),v=y-p.y-server.hips.position.y-a.y*cp+a.z*Math.sin(server.chest.rotation.x);
        const w=z-p.z+a.x*Math.sin(h)-b*Math.cos(h);
        arm.scale.y=Math.hypot(u,v,w)/(-S.boundsOf(arm.geometry).min[1]-.08);
      }
      r.x=turn(rx,r.x,k);r.z=mix(rz,r.z,k);
      arm.scale.y=mix(1,arm.scale.y,k);
    };
    const present=(angle,x,y,z,k)=>{
      tray.rotation.y=angle;
      tray.position.x=-.22*Math.sin(angle);tray.position.z=.22*(1-Math.cos(angle));
      aim("armR",x,y,z,k);
    };
    const carry=(glass,x,y,z,dx,dz,close,held)=>{
      ox=dx;oy=grips[glass.kind][0]+.026;oz=dz;
      aim("armL",x+ox,y+oy,z+oz,close);
      if(held){
        carried=glass;
        glass.beforeWorld=followHand;
      }
    };
    const move=(slot,glass,age)=>{
      const tuck=ease((age+1)/1.1)*ease((serviceTime+.85-age)/.85);
      if(!tuck)return;
      const p=server.root.position,yaw=server.root.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
      // Turn the next glass to the open edge about the centre of the
      // level tray. The other three slots stay out of the wrist's way.
      const a=slot.position;
      if(server.body){
        const angle=Math.atan2(a.z-.22,a.x)*tuck;
        present(angle,p.x-.26*c+.61*s,floor+1.08,p.z+.26*s+.61*c,tuck);
      }
      const close=ease((age-.13)/.58)*ease((2.36-age)/.76);
      if(!close)return;
      BL.math.mat4.transformPoint(trayPoint,tray.world,a.x,a.y,a.z);
      const travel=ease((age-pickup)/(pass-pickup)),pos=glass.position;
      const gap=.086+grips[glass.kind][1];
      const x=mix(trayPoint[0],pos.x,travel),z=mix(trayPoint[2],pos.z,travel);
      const y=mix(trayPoint[1],pos.y,travel)+.13*Math.sin(pi*travel);
      carry(glass,x,y,z,gap*c-.036*s,-gap*s-.036*c,close,age>=pickup && age<pass);
    };
    // Reverse the four placements after the last pour. Between placements
    // the empty hand returns to the same edge as the next slot turns in.
    const atBar=(slots,glasses,age,full,lip)=>{
      const beat=1.15,lift=.39,down=.99,last=slots.length-1;
      const tuck=ease((age+ramp)/ramp),p=server.root.position,h=server.root.rotation.y,c=Math.cos(h),s=Math.sin(h);
      const x=p.x-.38*c+.53*s,z=p.z+.38*s+.53*c;
      let angle=0;
      for(let i=0;i<slots.length;i++){
        const slot=slots[i],a=slot.position,glass=glasses[i],u=age-i*beat;
        slot.visible=u<lift;
        glass.visible=!slot.visible;
        if(slot.visible)BL.pokerTerrace.fillGlass(slot,full?1:0);
        else{
          // A resumed visit can land after the bartender has left the mat.
          if(full && age<5.1)BL.pokerTerrace.fillGlass(glass,1);
          glass.position.x=mat.x+(i-1.5)*mat.spacing;
          glass.position.y=mat.y;glass.position.z=lip;
          glass.rotation.x=glass.rotation.y=0;
        }
        angle=turn(angle,Math.atan2(a.z-.22,a.x),i?ease((u+.48)/.74):tuck);
      }
      if(server.body)present(angle,x,1.12,z,tuck);
      const close=ease(age/lift)*ease((5.1-age)/.64);
      if(!close)return;
      const i=Math.min(last,Math.max(0,Math.floor((age-lift)/beat))),u=age-i*beat;
      const slot=slots[i],a=slot.position,glass=glasses[i];
      const returning=i===last?0:ease((u-down)/(beat+lift-down));
      const travel=ease((u-lift)/(down-lift))-returning;
      // Aim at the presented slot even on the first frame after a clock jump.
      if(server.body){
        const k=BL.clankerBody.K,edge=Math.hypot(a.x,a.z-.22)*k;
        trayPoint[0]=x+edge*c+.22*k*s;trayPoint[1]=1.12+a.y*k;trayPoint[2]=z-edge*s+.22*k*c;
      }else BL.math.mat4.transformPoint(trayPoint,tray.world,a.x,a.y,a.z);
      const across=mix(trayPoint[0],mat.x+(i-1.5)*mat.spacing,travel);
      const arc=Math.sin(pi*travel),height=mix(trayPoint[1],mat.y,travel)+.20*arc;
      const gap=.086+mix(grips[glass.kind][1],grips[glasses[Math.min(last,i+1)].kind][1],returning);
      carry(glass,across,height,mix(trayPoint[2],lip,travel)+.14*arc,
        mix(gap*c-.036*s,-.45*gap,travel),mix(-gap*s-.036*c,.9*gap,travel),close,u>=lift && u<down);
    };
    // The server precedes the glasses under the landing. Follow the
    // drawn knuckles in this frame, including the bend of the elbow.
    const followHand=()=>{
      server.grip("armL",grip);
      const p=carried.position;
      p.x=grip[0]-ox;p.y=grip[1]-oy;p.z=grip[2]-oz;
    };
    return {reset,move,atBar};
  };
  const handoff=(g,slot,glass,t,take,give,round,calm,hands)=>{
    if(!g.root.visible && t>=take && t<give+serviceTime)g.skip=round;
    const served=g.skip!==round;
    const age=served?Math.min(t-take,give+serviceTime-t):-1;
    const held=ease((age-pass-.09)/.92);
    slot.visible=age<pickup;
    glass.visible=!slot.visible;
    const amount=served?1-.5*ease((t-take-5)/1.2)-.5*ease((t-give+5)/1.2):1;
    BL.pokerTerrace.fillGlass(slot,amount);
    if(age<=.13){hands.move(slot,glass,age);return;}
    BL.pokerTerrace.fillGlass(glass,amount);
    const p=g.parts,root=g.root.position,h=g.traits.height,yaw=g.spot.yaw,c=Math.cos(yaw),s=Math.sin(yaw);
    const sip=calm?0:ease(t-take-4)-ease(t-take-6)+ease(t-give+6)-ease(t-give+4);
    const pos=glass.position,grip=grips[glass.kind];
    const rise=grip[0],gap=grip[1],rim=grip[2],radius=grip[3],tilt=-.55*sip;
    const up=Math.cos(tilt),forward=Math.sin(tilt);
    // Meet just forward of the right shoulder. The guest reaches for
    // this point, never for the far edge of the tray behind the arm.
    // Bring the near edge of the tilted rim to the lips. The beard
    // extends two voxels beyond a clean-shaven mouth.
    const lips=(g.traits.cleanShaven?.203:.321)*h;
    const dx=mix(-.69,mix(-.31,-.035,sip),held)*h;
    const dz=mix(.13*h,mix(.404*h,lips+radius*up-rim*forward,sip),held);
    const dy=mix(floor+1.29-root.y,mix(.264*h,.635*h+radius*forward-rim*up,sip),held);
    const reach=ease((age-.68)/.74);
    hold(g,p.armR,p.forearmR,g.hand,dx-gap,dy+rise*up,dz+rise*forward,-1,reach);
    // Turn the thumb toward the rim. Read the solved fist in the
    // guest's frame so even a short arm never leaves the glass behind.
    S.updateLocal(p.armR);S.updateLocal(p.forearmR);
    BL.math.mat4.multiply(fore,p.armR.local,p.forearmR.local);
    const twist=Math.atan2(up*fore[9]+forward*fore[10],-up*fore[1]-forward*fore[2]);
    const wrist=turn(pi/2,twist,reach);
    q.fromAxisAngle(p.fingersR.quaternion,0,1,0,wrist);
    const length=p.fingersR.position.y;
    const x=reach<1?dx:fore[12]+fore[4]*length+gap;
    const y=reach<1?dy:fore[13]+fore[5]*length-rise*up;
    const z=reach<1?dz:fore[14]+fore[6]*length-rise*forward;
    pos.x=root.x+c*x+s*z;pos.z=root.z-s*x+c*z;pos.y=root.y+y;
    glass.rotation.x=tilt;glass.rotation.y=yaw;
    hands.move(slot,glass,age);
    if(!calm)p.head.rotation.y=mix(p.head.rotation.y-.53*reach*(1-held),-.12,sip);
    p.head.rotation.x=mix(p.head.rotation.x+.29*held,-.14,sip);
  };
  // Sweep around the two banks of terrace seats and through the open
  // door in one curve. Stay between the east plinths and the table signs.
  // Separate approaches let the loaded tray turn out past the last stool
  // without the waiter having to reverse in place.
  const barRoutes=lip=>{
    // Pass midway between the new fire lounges on terrace columns two and five.
    const lane=L.inner+3.5*L.tile;
    const aisle=[fork,{x:35,z:-27},{x:lane,z:-19},{x:lane,z:-8},
      {x:35,z:-2.1},{x:28,z:-.8},{x:19.2,z:-1.7},
      {x:18.75,z:-8},{x:19.4,z:-15},{x:18.7,z:-21.5}];
    const stop={x:mat.x+.13,z:lip+1.09};
    return {
      incoming:curve([...aisle,{x:mat.x,z:-26.8},stop]),
      outgoing:curve([...aisle,{x:17.95,z:-26.8},{x:17.95,z:-30.9},stop])
    };
  };
  const leg=(path,start,time,heading,yaw,reverse=false)=>({path,start,time,heading,yaw,reverse});
  // All three alternatives share the same fork on each landing. A
  // reserved lift is already parked when the server starts walking.
  const crossing=(car,returning)=>{
    const x=L.centre(car)-.86;
    const approach=curve([fork,{x,z:-37.7},{x,z:-42.45}],true);
    const ground=curve([fork,{x:L.wellEdge-1.4,z:-32.5},{x:L.wellEdge-1.4,z:-28.5}],true);
    const lower=curve([fork,{x:L.wellEdge+2.6,z:-34.3},{x:L.wellEdge+2.6,z:-28.5}],true);
    const from=returning?aisleYaw+pi:pi,to=returning?0:aisleYaw;
    const enter=returning?glide:leg,exit=returning?leg:glide;
    return {
      enter:enter(approach,0,5,from,pi),exit:exit(approach,11,5,0,to,true),
      launch:enter(returning?lower:ground,0,5,from,pi/2),
      land:exit(returning?ground:lower,11,5,-pi/2,to,true)
    };
  };
  const cross=(paths,car,t,returning,calm)=>{
    const path=paths[car?car.number:0],a=returning?floor:.04,b=returning?.04:floor;
    if(t<5)(returning?onIce:follow)(car?path.enter:path.launch,t,calm);
    else if(t>=11)(returning?follow:onIce)(car?path.exit:path.land,t,calm);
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
    const skating=skater(server,waiter.drinks[0].parent,landing);
    const hands=serviceHands(server,waiter.drinks[0].parent,skating);
    const glasses=waiter.drinks.map((_,i)=>{
      const glass=BL.pokerTerrace.makeCocktail(i,{x:0,y:0,z:0});
      S.addChild(landing,glass);return glass;
    });
    aquarium.glasses=glasses;
    const trips=Array.from({length:F.cycle/2},(_,i)=>route(guests,i));
    const down=[crossing(0,false),crossing(1,false)],back=[crossing(0,true),crossing(1,true)];
    const bar=BL.pokerModels.FURNITURE.find(f=>f.kind==="bar");
    const lip=BL.pokerTerrace.counterZ(bar.z)+mat.offset,arrive=up+transfer+27,leave=trip-27;
    const paths=barRoutes(lip),facing=pi-.33;
    const collect=leg(paths.incoming,up+transfer,27,0,facing),deliver=leg(paths.outgoing,leave,27,facing,pi,true);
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
        q.fromAxisAngle(g.parts.fingersR.quaternion,0,1,0,pi/2);
        poseGuest(g,clock,calm,own,taken,walks,ms);
      }
      aquarium.time=t-arrive;
      const serving=t>=transfer && t<up,loading=t>=arrive && t<leave;
      let y=.04,flight=-1,skates=serving;
      if(serving){
        const legs=run.legs;
        let j=legs.length-1;
        while(j && t<legs[j].start)j--;
        onIce(legs[j],t,calm);y=floor;
      }else if(t<transfer || t>=up && t<up+transfer){
        const returning=t>=up,age=returning?t-up:t;
        const car=lifts.waiterCar(round*schedule.period+(returning?schedule.up:0));
        y=cross(returning?back:down,car,age,returning,calm);
        if(!car && !calm && beam && !beam.still && age>=4.35 && age<11.65)flight=age-4.35;
        skates=(returning?age<5:age>=11) && flight<0 && (!car || stride.z>=L.rear);
      }else if(loading){
        follow(collect,arrive);
      }else follow(t<arrive?collect:deliver,t);
      const code=flight>=0;
      if(code!==(server.form==="code"))server.setForm(code?"code":"ape");
      hands.reset();
      server.poseManaged(dt,stride.x,y,stride.z,stride.face,calm || skates?0:stride.speed,false,true);
      const parts=server.parts;
      server.chest.rotation.x=Math.min(.31,server.chest.rotation.x);
      skating.pose(skates,clock,calm);
      parts.armR.rotation.x=BL.pokerCrowdModels.TRAY_ARM-server.chest.rotation.x;
      if(beam){
        if(code && (flight<1 || flight>6.3))beam.show(3,stride.x,y,stride.z,stride.face,flight<1?flight:flight-6.3,flight>6.3,server.root);
        else beam.hide(3);
      }
      // Draw the tray in on the last step, clear of the decanter.
      const barAge=Math.min(t-arrive,leave-t);
      if(barAge> -ramp){
        hands.atBar(waiter.drinks,glasses,barAge,t-arrive>leave-t,lip);
        return;
      }
      for(let i=0;i<glasses.length;i++){
        const glass=waiter.drinks[i],take=run.take[i],give=run.give[i];
        if(serving){
          const guest=run.patrons[i];
          handoff(guest,glass,glasses[i],t,take,give,round,calm,hands);
        }else{
          glasses[i].visible=false;glass.visible=true;
          BL.pokerTerrace.fillGlass(glass,t<transfer || t>=leave?1:0);
        }
      }
    };
    let transferRoot=null;
    // On a direct gallery visit even a later missed lift can be the first
    // switch to code. Idle weld preparation alone does not dress that form.
    const prepareTransfer=function* (slice){
      if(!server.body)return;
      // The deepest lean is a moving spiral. Fit the whole turn before the first service round.
      yield* BL.clankerDress.leanRangeSteps("waiter",.14+.17+.43,slice);
      if(!beam || beam.still)return;
      yield* BL.clankerModel.prepareSteps("code",slice,true);
      yield* BL.clankerDress.outfitSteps("waiter",slice,"code");
      // The rig, its outlines and the first pose belong to this waiter.
      const form=server.form;
      try{
        server.setForm("code");
        server.body.sync(landing.world);
        transferRoot=server.body.rig.root;
      }finally{
        server.setForm(form);
        server.body.sync(landing.world);
      }
      yield* BL.buildTasks.pause(slice);
    };
    // Only visible meshes upload. Expose the prepared rig just for this walk,
    // without changing the waiter's arrival pose or form across yields.
    const uploadTransfer=function* (slice,renderer){
      if(!transferRoot)return;
      const visible=transferRoot.visible;
      try{
        transferRoot.visible=true;
        yield* renderer.prepareSteps(transferRoot,false,slice);
      }finally{
        transferRoot.visible=visible;
      }
    };
    return {update,server,guests,prepareTransfer,uploadTransfer,liveGeometry:skating.liveGeometry,dispose:skating.dispose};
  };
  BL.pokerSlotGuests={create};
})();
