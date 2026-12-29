// Time-parametric cabin and recovery poses. Only the room creates trips and encounters.
(() => {
  "use strict";
  const BL=globalThis.BL=globalThis.BL || {};
  // The deck's floor, level with the casino's cornice; a caught Ooga is tossed `toss` metres over the straight line
  // from the deck's ledge to the roof pane, up over the end of the hall's glass roof and down through it.
  const height=9.9,toss=11,board=3000,doors=1000,travel=5500,exit=1300;
  const warningMs=5000;
  const {bounds,lift,rail}=BL.pokerTreasuryLayout;
  // Network poses report the height of the feet, including while the camera is above the ice.
  const overDeck=(x,y,z)=>y>=height-.001 && BL.pokerTreasuryLayout.outline.inside(x,z);
  // Keep an existing visit through a jump on the sill or a walk along the crown outside the slab.
  const atLanding=(x,y,z)=>y>=height-.001 && y<height+2.75 &&
    ((z>=bounds.z1 && z<=lift.z+lift.half && Math.abs(x-lift.x)<=lift.cabinHalfAt(z-lift.z)) || rail.onTop(x,z));
  // A seated pose can place the body origin below its standing height, still atop the 1.5 m slab.
  const withinVisit=(x,y,z)=>overDeck(x,y+.35,z) || atLanding(x,y,z);
  const gateReach=210,gatePull=1250;
  const createTrip=(from,to,start,boarding)=>{
    // close starts the final door interval. On ascent it ends as the guard finishes the pull.
    const close=start+(boarding?(from===0?gateReach+gatePull-doors:board):0);
    const arrive=close+doors+travel+doors;
    return {from,to,start,close,arrive,end:arrive+exit,riders:[]};
  };
  const canBoard=(trip,floor,now)=>trip.from===floor && now<trip.close-(floor===0?0:950);
  const upperDocked=(trip,now)=>trip.to===height && now>=trip.close+doors+travel;
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  // Three guards walk the aisles on the shared clock, a third of a lap apart.
  // Returning from a chase, a guard rejoins the same loop at its saved phase.
  const {crossAisles}=BL.pokerTreasuryLayout.deck;
  const frontAisle=crossAisles[2];
  // The walk keeps off the tables' carpets (`OFF` metres clear of each, `curve`), and its back leg steps round
  // behind the quartet couch, so nobody walks between it and the stage. `aisles` are the open ice down either side,
  // along the back and through the gaps beside that couch; the waiter walks them too (poker-concert.js).
  const OFF=.5;
  const aisles=Object.freeze({west:-34.2,east:21,back:-69.4,gap:4.2,behind:-61.1});
  const {west,east,back,gap,behind}=aisles;
  const WALK=.0011,LOOP=[[west,frontAisle],[east,frontAisle],[east,back],[gap+1.6,back],[gap,-65],
    [gap-1.6,behind],[1.6-gap,behind],[-gap,-65],[-gap-1.6,back],[west,back]];
  // Clearance around the bear, the musicians, the lounges and both banks of tables.
  const {outline,deck:{centerZ,pokerX,blackjackX,rowGap}}=BL.pokerTreasuryLayout,{view}=outline;
  const avoid=[[0,centerZ,2.99,2.99],[0,outline.stageZ,6.47,3.02]];
  for(const w of outline.wings)avoid.push([w.x,w.z,w.w+.8,w.d+.85]);
  for(const b of outline.loungeSolids)avoid.push([b.x,b.z,b.w+.85,b.d+.8]);
  for(const sign of [-1,1]){
    const z=centerZ+sign*rowGap/2;
    for(const x of [-pokerX,pokerX])avoid.push([x,z,3.99,3.12]);
    avoid.push([blackjackX,z,3.17,3.97]);
  }
  // Each table with its chairs drawn out is a box no guard cuts the corner of, round the ellipse that keeps the aisles.
  const boxes=[];
  for(const sign of [-1,1]){
    const z=centerZ+sign*rowGap/2;
    for(const x of [-pokerX,pokerX])boxes.push([x,z,3.8,2.55]);
    boxes.push([blackjackX,z,2.55,3.8]);
  }
  const open=(x,z)=>{
    if(!outline.allows(x,z,.62))return false;
    for(const b of avoid)if(((x-b[0])/b[2])**2+((z-b[1])/b[3])**2<1)return false;
    for(const b of boxes)if(Math.abs(x-b[0])<=b[2] && Math.abs(z-b[1])<=b[3])return false;
    return true;
  };
  const inView=(x,z)=>((x-view.x)/view.w)**2+((z-view.z)/view.d)**2<1;
  // What a walk bends round: the couch's view, the couch itself with room for an easy turn behind it, and the carpets.
  const around=[[view.x,view.z,view.w,view.d],[view.x,-64,3.95,2.9],
    ...outline.carpets.map(c=>[c.x,c.z,c.a+OFF,c.b+OFF])];
  // A walk through `points` with its corners bent into curves: the line is sampled every STRIDE and blurred over about
  // BEND metres, pressed outside `around` as it goes, and a sample that would leave the open floor stays where it is.
  // The ends of an open walk are kept. Built once per route and read with `along`.
  const STRIDE=.5,BEND=3.2;
  const curve=(points,closed=false)=>{
    const xs=[],zs=[],ends=closed?points.length:points.length-1;
    for(let i=0;i<ends;i++){
      const [x,z]=points[i],[nx,nz]=points[(i+1)%points.length],n=Math.ceil(Math.hypot(nx-x,nz-z)/STRIDE);
      for(let k=0;k<n;k++){xs.push(mix(x,nx,k/n));zs.push(mix(z,nz,k/n));}
    }
    if(closed || !xs.length){xs.push(points[0][0]);zs.push(points[0][1]);}
    if(!closed){xs.push(points.at(-1)[0]);zs.push(points.at(-1)[1]);}
    const x=Float64Array.from(xs),z=Float64Array.from(zs),last=x.length-1;
    // A walk that starts on a carpet bends off it over its first few metres.
    const from=around.map(e=>closed?1:Math.min(1,Math.hypot((x[0]-e[0])/e[2],(z[0]-e[1])/e[3])));
    for(let n=Math.round(2*(BEND/STRIDE)**2);n--;){
      let px=closed?x[last-1]:x[0],pz=closed?z[last-1]:z[0];
      for(let i=closed?0:1;i<last;i++){
        const cx=x[i],cz=z[i];
        let u=(px+2*cx+x[i+1])/4,v=(pz+2*cz+z[i+1])/4;
        for(let j=0;j<around.length;j++){
          const e=around[j],dx=(u-e[0])/e[2],dz=(v-e[1])/e[3],q=Math.hypot(dx,dz),edge=mix(from[j],1,Math.min(1,i*STRIDE/3));
          if(q<edge && q>0){u=e[0]+dx/q*edge*e[2];v=e[1]+dz/q*edge*e[3];}
        }
        if(open(u,v)){x[i]=u;z[i]=v;}
        px=cx;pz=cz;
      }
      if(closed){x[last]=x[0];z[last]=z[0];}
    }
    // Distance walked and heading at each sample.
    const at=new Float64Array(last+1),dx=new Float64Array(last+1),dz=new Float64Array(last+1);
    for(let i=0;i<=last;i++){
      if(i)at[i]=at[i-1]+Math.hypot(x[i]-x[i-1],z[i]-z[i-1]);
      const a=i?i-1:closed?last-1:0,b=i<last?i+1:closed?1:last,l=Math.hypot(x[b]-x[a],z[b]-z[a]) || 1;
      dx[i]=(x[b]-x[a])/l;dz[i]=(z[b]-z[a])/l;
    }
    return {x,z,at,dx,dz,length:at[last]};
  };
  // `d` metres along a curve.
  const along=(path,d,out)=>{
    const {x,z,at,dx,dz}=path;
    let a=0,b=at.length-1;
    while(b-a>1){const m=(a+b)>>1;if(at[m]>d)b=m;else a=m;}
    const k=clamp((d-at[a])/(at[b]-at[a] || 1));
    out.x=mix(x[a],x[b],k);out.z=mix(z[a],z[b],k);out.moving=true;out.face=Math.atan2(mix(dx[a],dx[b],k),mix(dz[a],dz[b],k));
    return out;
  };
  const loop=curve(LOOP,true),PERIOD=loop.length/WALK;
  const loopAt=(t,out)=>along(loop,(t%PERIOD+PERIOD)%PERIOD*WALK,out);
  // How far round the loop its nearest point to (x, z) is, and when a guard walks it.
  const loopNear=(x,z)=>{
    let best=Infinity,d=0;
    for(let i=0;i<loop.at.length;i++){
      const g=Math.hypot(loop.x[i]-x,loop.z[i]-z);
      if(g<best){best=g;d=loop.at[i];}
    }
    return d;
  };
  const loopTime=(x,z)=>loopNear(x,z)/WALK;
  // A guard's way back to the loop from where its chase ended: to its aisle, along it and into the loop's stride MERGE
  // metres on from where they meet, or straight there when nothing stands between. `g.ax`, `g.az` is that meeting place.
  // Each guard's is kept until it next comes back.
  const MERGE=4.5,backs=[],JOIN={x:0,z:0};
  const bare=(x,z)=>!around.some(e=>((x-e[0])/e[2])**2+((z-e[1])/e[3])**2<.999);
  const direct=(ax,az,bx,bz)=>{
    const n=Math.ceil(Math.hypot(bx-ax,bz-az)/STRIDE);
    for(let k=1;k<n;k++){const x=mix(ax,bx,k/n),z=mix(az,bz,k/n);if(!open(x,z) || k>4 && !bare(x,z))return false;}
    return true;
  };
  const wayBack=(g,index)=>{
    const kept=backs[index];
    if(kept && kept.gx===g.x && kept.gz===g.z && kept.ax===g.ax && kept.az===g.az)return kept;
    const points=[[g.x,g.z]];
    let join=loopNear(g.x,g.z)+MERGE;
    loopAt(join/WALK,JOIN);
    if(!direct(g.x,g.z,JOIN.x,JOIN.z)){
      join=loopNear(g.ax,g.az)+MERGE;points.push([g.ax,g.z],[g.ax,g.az]);
    }
    // Take in the loop's next stretch, so the bend eases into its heading.
    for(let k=0;k<=8;k++){loopAt((join+k*MERGE/8)/WALK,JOIN);points.push([JOIN.x,JOIN.z]);}
    join+=MERGE;
    const path=curve(points);
    return backs[index]={gx:g.x,gz:g.z,ax:g.ax,az:g.az,path,phase:(path.length-join)/WALK};
  };
  const SPOT={x:0,z:0,moving:false,face:NaN};
  const patrol=(guard,index,now,out=SPOT)=>{
    if(!guard.patrol){out.x=guard.x;out.z=guard.z;out.moving=false;out.face=NaN;return out;}
    if(guard.back){
      const {path}=wayBack(guard,index),d=(now-guard.back)*WALK;
      if(d<path.length)return along(path,Math.max(0,d),out);
    }
    return loopAt(now-(guard.phase ?? -index*PERIOD/3),out);
  };
  // One height for the car, riders and room. Ease the acceleration down
  // at each landing without bouncing through the dock or delaying exit.
  const travelY=(trip,moving,duration=travel)=>{
    const t=clamp(moving/duration);
    return mix(trip.from,trip.to,t*t*t*(10+t*(6*t-15)));
  };
  const cabin=(trip,now,out)=>{
    const moving=now-trip.close-doors;
    out.y=travelY(trip,moving);
    out.open=1-ease((now-trip.close)/doors)+ease((moving-travel)/doors);
    // The casino guard starts on the departure command, including the boarding window for fellow riders.
    const start=trip.start ?? trip.riders?.[0]?.start ?? trip.close;
    const elapsed=now-start,reach=gateReach,pull=Math.min(gatePull,trip.close+doors-start-reach);
    out.gate=trip.from===0?1-ease((elapsed-reach)/pull):out.y===0?out.open:0;
    out.grab=trip.from===0?ease(elapsed/reach)*(1-ease((elapsed-reach-pull)/460)):0;
    // Walk through to the far side of the receiving post after releasing
    // the clasp. On ascent the same path runs west from the east station.
    const departing=trip.from===height,dir=departing?1:-1,reachMs=320,release=360;
    const approach=departing?Math.min(1050,(trip.close+doors-start)*.275):900;
    const ropePull=departing?Math.min(2220,trip.close+doors-start-approach-reachMs):1900;
    const ropeTime=departing?elapsed-approach:moving-travel+reachMs+ropePull;
    const sweep=ease((ropeTime-reachMs)/ropePull),after=ropeTime-reachMs-ropePull;
    out.ropeClosed=departing?sweep:1-sweep;
    out.ropeGrip=ease(ropeTime/reachMs)*(1-ease(after/release));
    // Roll the snap clear of each keeper, leaving the grip level in transit.
    const off=ropeTime-reachMs,settle=clamp(after/1050);
    out.ropeRoll=.48*(ease((off+120)/120)-ease(off/180)-ease((after+180)/180)+ease(after/120));
    out.ropeSway=.085*Math.sin(Math.PI*sweep)+.095*Math.sin(settle*4*Math.PI)*(1-settle)**3;
    out.latchAt=now-after;
    // -1 and 2 are the two watch positions. Face along the rail before
    // picking up the clasp and keep that heading until clear of the post.
    const arrive=1+ropeTime/approach,leave=(after-release)/(departing?1450:1250);
    out.ropeWalk=out.ropeClosed+dir*(ease(leave/.80)+ease((arrive-.40)/.60)-1);
    out.ropeYaw=dir*Math.PI/2*(2-ease(arrive/.45)+ease((leave-.75)/.25));
    out.phase=now<trip.close?"boarding":moving<0?"closing":moving<travel?"travel":moving<travel+doors?"opening":"exiting";
    return out;
  };
  // Keep the fixed span east of the centreline so a straight walk clears the middle post.
  const middlePost=.65;
  const stanchion=Object.freeze({west:-lift.carHalf+.34,middle:middlePost,east:middlePost+lift.flat-.38,
    z:-lift.half-.80,hook:1.05,eye:.13,park:.32});
  const ropeClear=(dx,dz,r,closed)=>{
    const {west,middle,east,z,eye,park}=stanchion,pz=dz-z;
    if(Math.abs(pz)>r+.22 || dx<west-r-.22 || dx>east+r+.22)return true;
    if(Math.hypot(dx-west,pz)<=r+.21 || Math.hypot(dx-middle,pz)<=r+.21 || Math.hypot(dx-east,pz)<=r+.21)return false;
    const end=mix(west+eye+park,middle-eye,closed);
    const gap=dx<middle?Math.max(0,dx-end,west-dx):Math.max(0,dx-east);
    return gap*gap+pz*pz>(r+.052)**2;
  };
  const walking=(trip,p,now)=>now>=p.start+900 && now<trip.end;
  // The handrails and doors bound the walking floor. Keep the operator's corner clear.
  const operator=Object.freeze({x:lift.carHalf-.59,z:0,controlX:lift.carHalf-.83,controlZ:-.74});
  const gateBays=10,gateEdge=lift.doorHalf-.05-gateBays*.06;
  // Sweep the body's width through the fixed ice and the folding gate, in either direction.
  const frontClear=(ax,az,bx,bz,y,h,r,gate)=>{
    const L=BL.pokerTreasuryLayout.lift,front=L.z+L.half,near=front-L.thickness-r,far=front+r;
    if(y>=height || y+h<=0 || Math.max(az,bz)<near || Math.min(az,bz)>far)return true;
    const dz=bz-az,dx=bx-ax;
    const x0=dz?ax+dx*clamp((near-az)/dz):ax,x1=dz?ax+dx*clamp((far-az)/dz):bx;
    const left=Math.min(x0,x1)-L.x-r,right=Math.max(x0,x1)-L.x+r;
    if(left>=L.flat || right<=-L.flat)return true;
    return y>=0 && y+h<=L.doorTop && left>=-L.doorHalf && right<=mix(-L.doorHalf,gateEdge,gate);
  };
  const cabinClear=(x,z,r=.30)=>{
    const lift=BL.pokerTreasuryLayout.lift,dx=x-lift.x,dz=z-lift.z;
    if(Math.abs(dz)>lift.half-lift.thickness-.14-r || Math.abs(dx)>lift.carHalf-.30-r)return false;
    const turn=Math.max(0,Math.abs(dz)-lift.half+lift.bend),side=Math.max(0,Math.abs(dx)-lift.flat);
    return side*side+turn*turn<=(lift.bend-lift.thickness-.14-r)**2 && Math.hypot(dx-operator.x,dz-operator.z)>.49+r &&
      (Math.abs(dx-operator.controlX)>.17+r || Math.abs(dz-operator.controlZ)>.18+r);
  };
  const inShaft=(x,z)=>Math.abs(z-lift.z)<lift.half-.12 && Math.abs(x-lift.x)<lift.cabinHalfAt(z-lift.z)-.12;
  // Arm on a descent inside the shaft, well above a jump at the lower entrance.
  const shaftFall=(armed,previous,x,y,z)=>inShaft(x,z) && y<height-.2 &&
    (armed || previous>2.7 && previous>y+.001);
  const shaftCatch=(id,x,y,z,start)=>({id,x,y,z,start,release:start+3050,end:start+3600});
  const shaftLanding=Object.freeze({x:lift.x,y:0,z:lift.floorExitZ+1});
  const shaftPose=(a,now,out)=>{
    // Enter through the middle of the gate. Turn with the visitor upright, then carry them out
    // between the jambs and lower them before letting go.
    const t=now-a.start,reach=ease((t-300)/500),turn=ease((t-800)/520);
    const walk=ease((t-1200)/(a.release-a.start-1500)),lower=ease((now-a.release+300)/300);
    const center=ease((t-800)/800),opening=lift.z+lift.half+.4;
    out.hug=t>=800 && now<a.release;
    out.guardWeight=ease(t/300);
    out.gh=Math.PI*(1-turn);
    // Leave room to turn even when the fall ends against the side of the shaft.
    const settle=ease(t/400),space=lift.flat-lift.thickness-.8;
    const x=lift.x+Math.max(-space,Math.min(space,a.x-lift.x));
    out.x=mix(mix(a.x,x,settle),lift.x,center);
    out.z=mix(mix(a.z,Math.min(a.z,lift.z+space),settle),shaftLanding.z,walk);
    out.y=Math.max(0,a.y)*(1-settle)+.37*ease((t-800)/250)*(1-lower);
    out.gx=mix(lift.x,out.x-Math.sin(out.gh)*HUG,reach);
    out.gz=mix(opening,out.z-Math.cos(out.gh)*HUG,reach);
    out.gate=Math.min(clamp(t/180),clamp((a.end-now)/280));
    return out;
  };
  const rider=(trip,p,now,out)=>{
    // Keep everyone already aboard in place. A request recorded on the
    // landing (before the last position packet) still needs to board.
    const outside=p.dx!=null && !cabinClear(p.x,p.z,0);
    const walk=outside?ease((now-p.start)/900):0;
    out.x=p.walkX??(outside?mix(p.x,lift.x+p.dx,walk):p.x);
    out.z=p.walkZ??(outside?mix(p.z,lift.z+p.dz,walk):p.z);
    out.y=travelY(trip,now-trip.close-doors);
    out.tilt=0;
  };
  // A catch, as the room times it and every page shows it. A guard grabs an Ooga on the deck by the ankle where it
  // stands (`GRIP`); one hovering over the deck it beams up to (`a.beam`: four `BEAM` legs, out where it stands, in at
  // the Ooga, out again with it held, in on the deck under it). Then it drags the Ooga behind it on three limbs along
  // `a.path` to the ledge (`DRAG` metres a millisecond), swings it over its head (`WINDUP`) and lets go: up over the
  // end of the hall's glass roof, down through the pane at (4.1, paneY, -27), onto the floor, where it lies face down
  // stunned (`DOWN` and `DAZE`) and gets up (`UP`) as the catch ends.
  // `out` carries the guard (gx, gy, gz, gh: its feet and heading; speed; air; throw, its arm's swing 0 to 1), the
  // beam (beam 0 to 1 within a leg, -1 for none; beamIn; carry, the Ooga beamed too), how the Ooga is held (drag, by
  // the ankle behind the guard; hug, in the air from behind, the guard `HUG` back of it facing its way, gy its feet
  // level, which a page moves so their middles match) and, once it is free, where it is (x, y, z, its feet, and tilt),
  // down while it lies face down, daze, 0 to 1, while it lies stunned, and lower, 0 to 1, its arms coming down from
  // over its head once the stun is over (`LOWER`), before it gets up (`UP`, the catch's last part).
  const BEAM=220,GRIP=150,DRAG=.0076,WINDUP=450,DOWN=1200,UP=700,LOWER=350,DAZE=3000,HUG=.3,LAUNCH=Object.freeze({x:0,y:height+2.3,z:-42.2});
  const dragStart=a=>a.start+(a.beam?4*BEAM:GRIP);
  const caught=(a,now,out)=>{
    const t=now-a.start;
    out.beam=-1;out.beamIn=out.carry=out.hug=out.drag=out.air=out.down=false;out.throw=out.speed=out.daze=out.lower=0;
    out.gx=a.gx;out.gy=height;out.gz=a.gz;out.gh=a.gh;
    out.x=a.x;out.y=a.y;out.z=a.z;out.tilt=0;
    if(now<a.release){
      if(a.beam && t<4*BEAM){
        const leg=Math.floor(t/BEAM);
        out.beam=(t-leg*BEAM)/BEAM;out.beamIn=(leg&1)===1;out.carry=leg>=2;
        if(leg===3){out.gx=a.path[0][0];out.gz=a.path[0][1];out.drag=true;}
        else if(leg>0){
          // in at the Ooga and out with it: upright behind it, facing the way it faces, arms round it
          const h=Math.atan2(a.x-a.gx,a.z-a.gz);
          out.gh=h;out.gx=a.x-Math.sin(h)*HUG;out.gy=a.y;out.gz=a.z-Math.cos(h)*HUG;out.hug=out.air=true;
        }
        return out;
      }
      out.drag=true;
      if(now<dragStart(a)){out.gx=a.path[0][0];out.gz=a.path[0][1];if(a.beam)out.gh=a.dh;return out;}
      let remaining=(now-dragStart(a))*DRAG,x=a.path[0][0],z=a.path[0][1],h=a.dh;
      for(let i=1;i<a.path.length;i++){
        const [px,pz]=a.path[i],length=Math.hypot(px-x,pz-z);
        if(length<1e-6)continue;
        h=Math.atan2(px-x,pz-z);
        if(length>remaining){x+=(px-x)*remaining/length;z+=(pz-z)*remaining/length;out.speed=DRAG*1000;remaining=0;break;}
        x=px;z=pz;remaining-=length;
      }
      out.gx=x;out.gz=z;out.gh=h;
      out.throw=ease((now-a.release+WINDUP)/WINDUP);
      return out;
    }
    if(now<a.impact){
      const u=clamp((now-a.release)/(a.impact-a.release));
      out.x=mix(LAUNCH.x,4.1,u);out.z=mix(LAUNCH.z,-27,u);
      out.y=mix(LAUNCH.y,a.paneY,u)+4*toss*u*(1-u);
      out.tilt=-Math.PI*(1+2.5*u);
      return out;
    }
    if(now<a.land){
      const u=clamp((now-a.impact)/(a.land-a.impact));
      out.x=mix(4.1,4.5,u);out.z=mix(-27,-26,u);
      out.y=a.paneY*(1-u*(.35+.65*u));
      out.tilt=-Math.PI*3.5;
      return out;
    }
    const up=ease((now-a.end+UP)/UP);
    out.x=4.5;out.z=-26;out.y=0;
    out.tilt=up<1?Math.PI*.5*(1-up):0;out.down=up<1;
    out.lower=ease((now-a.end+UP+LOWER)/LOWER);out.daze=1-out.lower;
    return out;
  };
  BL.rollerMotion={height,shaftFall,shaftCatch,shaftPose,shaftLanding,inShaft,warningMs,overDeck,withinVisit,toss,board,doors,travel,travelY,exit,createTrip,canBoard,upperDocked,gateBays,gateEdge,stanchion,ropeClear,BEAM,GRIP,DRAG,WINDUP,DOWN,UP,LOWER,DAZE,HUG,LAUNCH,dragStart,patrol,PERIOD,loopTime,wayBack,curve,along,aisles,bare,open,inView,avoid,boxes,WALK,cabin,walking,operator,frontClear,cabinClear,rider,caught};
})();
