// The same clocked chase, ankle drag and throw run in the room and in a solo visit.
(() => {
  "use strict";
  const BL=globalThis.BL,M=BL.rollerMotion;
  const {bounds,outline,deck:{centerX,centerZ,pokerX,blackjackX,rowGap,lanes,crossAisles:rows}}=BL.pokerTreasuryLayout;
  const over=p=>M.overDeck(p.x,p.y,p.z);
  const fresh=()=>({chase:[],guardAt:0,guards:[{x:centerX,z:centerZ+4.75,patrol:true},{x:centerX,z:centerZ-8.25,patrol:true},{x:lanes[4],z:centerZ,patrol:true}],catch:null,pane:{broken:false,event:0,repair:0}});
  // Walk the longitudinal aisles between chair banks, changing lanes only in a cross aisle.
  // A player beside a chair can be reached from the nearest aisle without crossing the felt.
  const [backAisle,,frontAisle]=rows;
  function nearest(values,x){
    let best=values[0];
    for(const value of values)if(Math.abs(x-value)<Math.abs(x-best))best=value;
    return best;
  }
  function route(from,to){
    const start=nearest(lanes,from.x),end=nearest(lanes,to.x),path=[];
    const add=(x,z)=>{
      const last=path.at(-1);
      if(last?last[0]!==x || last[1]!==z:from.x!==x || from.z!==z)path.push([x,z]);
    };
    // Once level with a lounge beyond the last lane, keep walking out to it.
    // Rejoining that lane on every long step would undo the previous step.
    const outside=from.x<=lanes[0] && to.x<=lanes[0] || from.x>=lanes[4] && to.x>=lanes[4];
    if(Math.abs(from.z-to.z)<1 && (outside || Math.abs(from.z-nearest(rows,from.z))<1.5)){
      add(to.x,to.z);return path;
    }
    // Rejoin the clear cross aisle before changing lanes around the stage.
    if(from.z<backAisle && to.z>=backAisle){
      add(from.x,backAisle);add(end,backAisle);add(end,to.z);
    }else if(to.z<backAisle && from.z>=backAisle){
      add(start,from.z);add(start,backAisle);add(to.x,backAisle);
    }else if(start===end){
      add(start,from.z);add(end,to.z);
    }else{
      const row=Math.min(from.z,to.z)<backAisle?backAisle:nearest(rows,(from.z+to.z)/2);
      if(Math.abs(from.z-row)>1.6)add(start,from.z);
      add(Math.abs(from.z-row)>1.6?start:from.x,row);
      if(Math.abs(to.z-row)>1.6){add(end,row);add(end,to.z);}
      else add(to.x,row);
    }
    add(to.x,to.z);return behindCouch(from,path);
  }
  // Swing any leg that crosses the quartet couch's view round behind it, in the lanes either side.
  const {view,behind}=outline;
  const inView=(x,z)=>((x-view.x)/view.w)**2+((z-view.z)/view.d)**2<1;
  function crosses(ax,az,bx,bz){
    const x=(ax-view.x)/view.w,z=(az-view.z)/view.d,u=(bx-ax)/view.w,v=(bz-az)/view.d;
    const t=Math.max(0,Math.min(1,-(x*u+z*v)/(u*u+v*v || 1)));
    return (x+t*u)**2+(z+t*v)**2<1;
  }
  function behindCouch(from,path){
    let ax=from.x,az=from.z;
    for(let i=0;i<path.length;i++){
      const [bx,bz]=path[i];
      if(!inView(ax,az) && !inView(bx,bz) && crosses(ax,az,bx,bz)){
        const west=bx<ax,near=west?lanes[3]:lanes[2],far=west?lanes[2]:lanes[3];
        path.splice(i,0,[near,az],[near,behind],[far,behind],[far,bz]);i+=4;
      }
      ax=bx;az=bz;
    }
    return path;
  }
  // A guard with nobody left to chase walks back to its patrol: along its aisle to the nearer of the deck's outer cross
  // aisles and on round the loop from there, all on the clock (`M.patrol`), so nothing is stepped or sent meanwhile.
  function resume(g,now){
    g.ax=nearest(lanes,g.x);g.az=Math.abs(g.z-frontAisle)<Math.abs(g.z-backAisle)?frontAisle:backAisle;g.back=now;g.patrol=true;g.target=0;g.flank=0;g.hold=false;
    g.phase=now+(Math.abs(g.ax-g.x)+Math.abs(g.az-g.z))/M.WALK-M.loopTime(g.ax,g.az);
  }
  // From where the drag starts, along the aisles to the launch spot beyond the front tables, set
  // back from the ledge, the last leg facing the hall.
  function carryPath(p){
    const path=[[p.x,p.z]];
    let at=p;
    if(p.z<backAisle){
      const exit={x:nearest(lanes,p.x),z:backAisle};
      for(let i=0;i<=count;i++){
        const next=bayStep(at,exit);
        path.push([next.x,next.z]);at=next;
        if(at===exit)break;
      }
    }
    path.push(...route(at,{x:0,z:-43.25}));
    path.push([0,-42.6]);
    return path;
  }
  // The deck under a hovering Ooga where a guard can stand: right under it in an aisle, else the nearest aisle beside it.
  function under(p,out){
    if(p.z<backAisle){
      out.x=p.x;out.z=p.z;
      if(open(p.x,p.z))return out;
      // A hovering visitor can hug a rail more closely than the guard can.
      for(let r=.4;r<=4;r+=.4)for(let k=0;k<12;k++){
        const a=k*Math.PI/6,x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a);
        if(open(x,z)){out.x=x;out.z=z;return out;}
      }
    }
    const x=Math.max(lanes[0],Math.min(lanes[4],p.x)),lane=nearest(lanes,x);
    out.x=Math.abs(x-lane)<1.2?x:lane;out.z=Math.max(backAisle,Math.min(frontAisle-1,p.z));return out;
  }
  // Raised furniture can be lower than a jump, and a rider on the bear keeps moving.
  // Use the shared layout so the room and a solo visit agree without loading the meshes.
  function perched(p){
    if(p.y<M.height+.40)return false;
    for(const w of outline.wings)if(Math.abs(p.x-w.x)<w.w && Math.abs(p.z-w.z)<w.d)return true;
    for(const b of outline.loungeSolids){
      const x=Math.abs(p.x-b.x),z=Math.abs(p.z-b.z);
      if(b.oval?(x/b.w)**2+(z/b.d)**2<1:x<b.w && z<b.d)return true;
    }
    if((p.x/6.15)**2+((p.z-outline.stageZ)/2.71)**2<1)return true;
    const dz=Math.abs(p.z-centerZ);
    if(p.x*p.x+dz*dz<=3.2*3.2)return true;
    const row=Math.abs(dz-rowGap/2);
    return (Math.abs(Math.abs(p.x)-pokerX)<=3.1 && row<=2.1) ||
      (Math.abs(p.x-blackjackX)<=2.2 && row<=3.2);
  }
  function capture(s,p,index,g,now,beam,landing=g){
    const gx=g.x,gz=g.z,path=carryPath(landing);
    let length=0;
    for(let i=1;i<path.length;i++)length+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
    let dh=0;
    for(let i=1;i<path.length;i++)if(Math.hypot(path[i][0]-path[0][0],path[i][1]-path[0][1])>1e-6){dh=Math.atan2(path[i][0]-path[0][0],path[i][1]-path[0][1]);break;}
    const start=now,a={id:p.id,event:s.revision+1,guard:index,start,beam,x:p.x,y:p.y,z:p.z,gx,gz,gh:Math.atan2(p.x-gx,p.z-gz),dh,path};
    // (the swing starts in its last strides, so the throw follows the drag with no pause)
    a.release=M.dragStart(a)+Math.ceil(length/M.DRAG)+M.WINDUP-200;
    // Faceted surface at x=4.1, between the ridge and the first full-detail join.
    const radius=(23.9**2+6.1**2)/12.2,paneY=16-4.1*Math.tan(Math.asin(11/radius)/4);
    a.impact=a.release+Math.round(1000*Math.sqrt(2*(M.LAUNCH.y+M.toss-paneY)/9.81)+1000*Math.sqrt(2*M.toss/9.81));
    a.land=a.impact+Math.round(1000*Math.sqrt(2*paneY/9.81));
    a.paneY=paneY;a.end=a.land+M.DOWN+M.UP+M.DAZE;
    s.catch=a;
    s.chase.splice(s.chase.findIndex(a=>a.id===p.id),1);
  }
  const available=(s,p,now,since)=>p && !p.held && over(p) && !p.cabinet && p.pokerVoice==null &&
    s.catch?.id!==p.id && !s.trip?.riders.some(r=>r.id===p.id) && now-since>=M.warningMs;
  // How near a guard grabs, from the middle of its body to the player's: a stride and an arm.
  const GRAB=1.75,GRAB_UP=1.4,LEAD=.7;
  // Each chased player's velocity, eased over the steps, for the lead to run at where they are going and the flanks to
  // close off ahead of them. Kept per state, so rooms sharing an isolate never mix.
  const tracks=new WeakMap();
  function track(s,p,now){
    let m=tracks.get(s);
    if(!m)tracks.set(s,m=new Map());
    let t=m.get(p.id);
    if(!t || now-t.t>1000){m.set(p.id,t={x:p.x,z:p.z,t:now,vx:0,vz:0});return t;}
    const dt=(now-t.t)/1000;
    if(dt>.02){
      const k=Math.min(1,dt*4);
      t.vx+=((p.x-t.x)/dt-t.vx)*k;t.vz+=((p.z-t.z)/dt-t.vz)*k;t.x=p.x;t.z=p.z;t.t=now;
    }
    return t;
  }
  const AHEAD={x:0,z:0};
  const active=[],entries=Array.from({length:3},()=>({below:{},flanking:{}}));
  const byDistance=(a,b)=>a.distance-b.distance || a.i-b.i;
  function pursue(s,players,now){
    const step=Math.min(1.2,Math.max(0,now-s.guardAt)*.0076);
    s.guardAt=now;
    // Beam from the nearest guard's current patrol position, then materialise
    // together in the clear front aisle for the drag. Never wait under a moving perch.
    if(!s.catch)for(const a of s.chase){
      const p=players.get(a.id);
      if(!available(s,p,now,a.since) || !perched(p))continue;
      let index=0,best=Infinity;
      for(let i=0;i<s.guards.length;i++){
        const at=M.patrol(s.guards[i],i,now),distance=Math.hypot(at.x-p.x,at.z-p.z);
        if(distance<best){index=i;best=distance;}
      }
      const g=s.guards[index],at=M.patrol(g,index,now);
      g.x=at.x;g.z=at.z;g.patrol=false;g.back=0;g.target=p.id;
      capture(s,p,index,g,now,true,{x:nearest(lanes,p.x),z:frontAisle-1});
      break;
    }
    // Freeze one set of starts before assigning a lead and two interception lanes.
    active.length=0;
    for(let i=0;i<s.guards.length;i++){
      if(s.catch?.guard===i)continue;
      const g=s.guards[i],at=M.patrol(g,i,now);
      let target=null,distance=Infinity;
      for(const a of s.chase){
        const p=players.get(a.id);
        if(!available(s,p,now,a.since) || perched(p))continue;
        const d=Math.hypot(at.x-p.x,at.z-p.z);
        if(d<distance){distance=d;target=p;}
      }
      if(!target){g.target=0;continue;}
      spacePursuitStart(at,active);
      g.x=at.x;g.z=at.z;g.patrol=false;g.back=0;
      if(g.target!==target.id)g.flank=0;
      g.target=target.id;
      const a=entries[i];a.g=g;a.i=i;a.target=target;a.up=target.y>M.height+1.25;
      a.spot=a.up?under(target,a.below):target;a.x=g.x;a.z=g.z;
      a.distance=Math.hypot(g.x-a.spot.x,g.z-a.spot.z);active.push(a);
    }
    active.sort(byDistance);
    // A guard right under a hovering Ooga beams up to it; one low over the deck, a jump's height, is grabbed from beside.
    if(!s.catch)for(const a of active)if(a.up ? a.distance<=0 || a.target.y<M.height+2.4 && a.distance<=GRAB_UP : a.distance<=GRAB){
      capture(s,a.target,a.i,a.g,now,a.up);break;
    }
    for(let i=0;i<active.length;i++){
      const a=active[i],g=a.g,p=a.spot;
      if(a.target.id===s.catch?.id)continue;
      let lead=a,other=null;
      for(let j=0;j<i;j++)if(active[j].target===a.target){
        if(lead===a)lead=active[j];else other=active[j];
      }
      // Run at where the player will be by the time the guard gets there, a little way at most, on open floor.
      const v=track(s,a.target,now),lookahead=Math.min(LEAD,lead.distance/7.6);
      AHEAD.x=p.x+v.vx*lookahead;AHEAD.z=p.z+v.vz*lookahead;
      const goal=a.up || !open(AHEAD.x,AHEAD.z)?p:AHEAD;
      let aim=goal;
      if(lead!==a){
        // The flanks come in from either side of the player's way out, the lead's side pinching in as it closes.
        const speed=Math.hypot(v.vx,v.vz),heading=speed>1.2?Math.atan2(-v.vz,-v.vx):Math.atan2(lead.z-p.z,lead.x-p.x);
        const turn=(lead.x-p.x)*(a.z-p.z)-(lead.z-p.z)*(a.x-p.x);
        // Keep the assigned flank through the tight turn at the end of a chase.
        g.flank=other?-other.g.flank:g.flank || (turn<0?-1:1);
        const radius=Math.max(1.5,Math.min(3.15,lead.distance*.6));
        aim=intercept(goal,heading,g.flank,other?.aim,a.flanking,radius);
      }else g.flank=0;
      a.aim=aim;
      const beforeX=g.x,beforeZ=g.z;
      moveGuard(a,aim,active,step);
      g.hold=Math.hypot(g.x-beforeX,g.z-beforeZ)<.002;
      g.face=Math.atan2(p.x-g.x,p.z-g.z);
    }
  }
  // Clearance around the bear, the musicians, the lounges and both banks of tables.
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
  function open(x,z){
    if(!outline.allows(x,z,.62))return false;
    for(const b of avoid)if(((x-b[0])/b[2])**2+((z-b[1])/b[3])**2<1)return false;
    for(const b of boxes)if(Math.abs(x-b[0])<=b[2] && Math.abs(z-b[1])<=b[3])return false;
    return true;
  }
  // Whether a straight walk from a to b stays out of every table's box.
  function boxed(a,b){
    for(const e of boxes){
      let t0=0,t1=1;
      for(const [p,d,c,h] of [[a.x,b.x-a.x,e[0],e[2]],[a.z,b.z-a.z,e[1],e[3]]]){
        if(Math.abs(d)<1e-12){if(Math.abs(p-c)>h){t0=1;t1=0;}continue;}
        let u=(c-h-p)/d,v=(c+h-p)/d;
        if(u>v)[u,v]=[v,u];
        t0=Math.max(t0,u);t1=Math.min(t1,v);
      }
      if(t0<=t1)return true;
    }
    return false;
  }
  // Sight lines between the stage, bar and booth. Precompute the shortest clear
  // routes once. A guard already in the bay never snaps back to a table lane.
  const gates=[];
  for(const side of [-1,1]){
    for(const x of [7,15])for(const dz of [3.7,0,-3.1]){
      const p={x:side*x,z:outline.stageZ+dz};
      if(open(p.x,p.z))gates.push(p);
    }
  }
  gates.push({x:0,z:outline.stageZ-3.6});
  function visible(a,b){
    // Scenery footprints are ellipses. In unit-circle space, test the nearest
    // point on the segment. The curved rail still bounds each actual step.
    for(const e of avoid){
      const x=(a.x-e[0])/e[2],z=(a.z-e[1])/e[3],u=(b.x-a.x)/e[2],v=(b.z-a.z)/e[3];
      const t=Math.max(0,Math.min(1,-(x*u+z*v)/(u*u+v*v || 1)));
      if((x+t*u)**2+(z+t*v)**2<1)return false;
    }
    return true;
  }
  const count=gates.length,costs=new Float64Array(count*count),tails=new Float64Array(count);
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  for(let i=0;i<count;i++)for(let j=0;j<count;j++)
    costs[i*count+j]=visible(gates[i],gates[j])?distance(gates[i],gates[j]):Infinity;
  for(let k=0;k<count;k++)for(let i=0;i<count;i++)for(let j=0;j<count;j++)
    costs[i*count+j]=Math.min(costs[i*count+j],costs[i*count+k]+costs[k*count+j]);
  function bayStep(from,to){
    if(visible(from,to))return to;
    for(let i=0;i<count;i++)tails[i]=visible(gates[i],to)?distance(gates[i],to):Infinity;
    let best=Infinity,next=to;
    for(let i=0;i<count;i++){
      const gate=gates[i],leg=distance(from,gate);
      if(leg<.09 || !visible(from,gate))continue;
      for(let j=0;j<count;j++){
        const d=leg+costs[i*count+j]+tails[j];
        if(d<best){best=d;next=gate;}
      }
    }
    return next;
  }
  function intercept(p,heading,side,other,out,radius=3.15){
    // The two wings approach 120 degrees either side of the lead. At a rail,
    // search the open arc for two distinct escape lanes instead of clamping
    // three bodies against the same corner.
    for(let n=0;n<24;n++){
      const a=heading+side*(2*Math.PI/3+(n%2?1:-1)*Math.ceil(n/2)*Math.PI/12);
      const x=p.x+radius*Math.cos(a),z=p.z+radius*Math.sin(a);
      if(open(x,z) && !inView(x,z) && (!other || Math.hypot(x-other.x,z-other.z)>Math.min(2.1,radius*.9))){out.x=x;out.z=z;return out;}
    }
    return under(p,out);
  }
  const spacing=1.72;
  // Two return paths can rejoin the patrol at the same beat. Reserve a clear
  // start for each body when the patrol hands it to the chase's swept movement.
  function spacePursuitStart(at,active){
    for(const other of active){
      if(Math.hypot(at.x-other.x,at.z-other.z)>=spacing)continue;
      const heading=Math.atan2(at.z-other.z,at.x-other.x);
      for(let ring=1;ring<=2;ring++){
        const radius=ring*(spacing+.01);
        for(let i=0;i<24;i++){
          const angle=heading+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/12;
          const x=other.x+radius*Math.cos(angle),z=other.z+radius*Math.sin(angle);
          if(!open(x,z))continue;
          let clear=true;
          for(const p of active)if(Math.hypot(x-p.x,z-p.z)<spacing){clear=false;break;}
          if(!clear)continue;
          at.x=x;at.z=z;return;
        }
      }
    }
  }
  // The chase walks a visibility graph round every footprint: corners a little outside each ellipse, the stage bay's
  // gates, and the quartet couch's view as a footprint of its own unless the chase leads into it. Built on the first
  // chase, then each step is one search from where the guard stands, so it heads for the furthest corner it can see.
  const nodes=[],links=[],soft=[],near=[],ring=10;
  let graph=false;
  const viewAvoid=[view.x,view.z,view.w,view.d];
  function clear(a,b,keepView){
    if(!visible(a,b) || boxed(a,b))return false;
    if(keepView && crosses(a.x,a.z,b.x,b.z) && !inView(a.x,a.z) && !inView(b.x,b.z))return false;
    const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.5);
    for(let k=1;k<n;k++)if(!outline.allows(a.x+(b.x-a.x)*k/n,a.z+(b.z-a.z)*k/n,.62))return false;
    return true;
  }
  function build(){
    graph=true;
    for(const e of [...avoid,viewAvoid])for(let k=0;k<ring;k++){
      const t=2*Math.PI*k/ring,x=e[0]+(e[2]+.45)*Math.cos(t),z=e[1]+(e[3]+.45)*Math.sin(t);
      if(open(x,z))nodes.push({x,z,view:inView(x,z)});
    }
    for(const e of boxes)for(const sx of [-1,1])for(const sz of [-1,1]){
      const x=e[0]+sx*(e[2]+.35),z=e[1]+sz*(e[3]+.35);
      if(open(x,z))nodes.push({x,z,view:inView(x,z)});
    }
    for(const p of gates)nodes.push({x:p.x,z:p.z,view:inView(p.x,p.z)});
    for(let i=0;i<nodes.length;i++){links.push([]);soft.push([]);}
    for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
      if(!clear(nodes[i],nodes[j],false))continue;
      const d=distance(nodes[i],nodes[j]);
      links[i].push(j,d);links[j].push(i,d);
      if(!nodes[i].view && !nodes[j].view && clear(nodes[i],nodes[j],true)){soft[i].push(j,d);soft[j].push(i,d);}
    }
  }
  const dist=new Float64Array(512),prev=new Int16Array(512),done=new Uint8Array(512),tail=new Float64Array(512),NEXT={x:0,z:0};
  function waypoint(g,goal,keepView){
    if(!graph)build();
    if(clear(g,goal,keepView)){NEXT.x=goal.x;NEXT.z=goal.z;return NEXT;}
    const n=nodes.length,edges=keepView?soft:links;
    for(let i=0;i<n;i++){
      const node=nodes[i],skip=keepView && node.view;
      dist[i]=!skip && distance(g,node)>.09 && clear(g,node,keepView)?distance(g,node):Infinity;
      tail[i]=!skip && clear(node,goal,keepView)?distance(node,goal):Infinity;
      prev[i]=-1;done[i]=0;
    }
    let best=Infinity,end=-1;
    for(;;){
      let u=-1;
      for(let i=0;i<n;i++)if(!done[i] && dist[i]<Infinity && (u<0 || dist[i]<dist[u]))u=i;
      if(u<0 || dist[u]>=best)break;
      done[u]=1;
      if(dist[u]+tail[u]<best){best=dist[u]+tail[u];end=u;}
      const list=edges[u];
      for(let k=0;k<list.length;k+=2){
        const v=list[k],d=dist[u]+list[k+1];
        if(d<dist[v]){dist[v]=d;prev[v]=u;}
      }
    }
    if(end<0){NEXT.x=goal.x;NEXT.z=goal.z;return NEXT;}
    while(prev[end]>=0)end=prev[end];
    NEXT.x=nodes[end].x;NEXT.z=nodes[end].z;return NEXT;
  }
  // Where a guard can stand nearest a goal it cannot (a player squeezed in by a chair).
  function standing(p,out){
    out.x=p.x;out.z=p.z;
    if(open(p.x,p.z))return out;
    for(let r=.3;r<=4;r+=.3)for(let k=0;k<16;k++){
      const a=k*Math.PI/8,x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a);
      if(open(x,z)){out.x=x;out.z=z;return out;}
    }
    return out;
  }
  const STAND={x:0,z:0},STEP={x:0,z:0};
  function moveGuard(a,goal,all,step){
    const g=a.g;
    if(!step)return;
    const keepView=!inView(goal.x,goal.z),to=standing(goal,STAND),next=waypoint(g,to,keepView);
    const destX=next.x,destZ=next.z;
    const angle=Math.atan2(destZ-g.z,destX-g.x),reach=Math.hypot(destX-g.x,destZ-g.z);
    const length=Math.min(step,reach);
    const startedOpen=open(g.x,g.z);
    let x=g.x,z=g.z,score=Infinity;
    for(let k=0;k<24;k++){
      const theta=angle+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12;
      const arrived=k===0 && length===reach;
      const u=arrived?destX:g.x+Math.cos(theta)*length,v=arrived?destZ:g.z+Math.sin(theta)*length;
      const dx=u-g.x,dz=v-g.z;
      STEP.x=u;STEP.z=v;
      if(startedOpen && (!open(u,v) || boxed(g,STEP)))continue;
      let safe=true,cost=Math.hypot(destX-u,destZ-v)+.008*k+(keepView && inView(u,v) && !inView(g.x,g.z)?3:0);
      for(const b of all){
        if(a===b)continue;
        // Test the entire simultaneous motion, including two guards trading sides.
        const vx=dx-(b.g.x-b.x),vz=dz-(b.g.z-b.z),sx=a.x-b.x,sz=a.z-b.z;
        const t=Math.min(1,Math.max(0,-(sx*vx+sz*vz)/(vx*vx+vz*vz || 1)));
        const gap=Math.hypot(u-b.g.x,v-b.g.z),initial=Math.hypot(sx,sz);
        if(initial<spacing?gap<=initial:Math.hypot(sx+t*vx,sz+t*vz)<spacing){safe=false;break;}
        cost+=Math.max(0,2.55-gap)*.59;
      }
      if(safe && cost<score){score=cost;x=u;z=v;if(!k && cost<=.001)break;}
    }
    g.x=x;g.z=z;
  }
  function advance(s,players,now){
    // Preserve a running lift trip and any live catch when resuming an older two-guard snapshot.
    if(s.guards.length===2)s.guards.push({x:lanes[4],z:centerZ,patrol:true});
    for(let i=s.chase.length-1;i>=0;i--){
      const a=s.chase[i],p=players.get(a.id);
      if(!p || p.held || !p.body || p.zone!=="emberden" || !over(p)){s.chase.splice(i,1);continue;}
    }
    if(s.chase.length)pursue(s,players,now);
    else for(const g of s.guards)g.target=0;
    const a=s.catch;
    if(a && now>=a.release && !s.guards[a.guard].patrol){
      const guard=s.guards[a.guard],[x,z]=a.path.at(-1);
      guard.x=x;guard.z=z;resume(guard,a.release);
    }
    if(a && now>=a.impact && !a.hit){
      if(!s.pane.broken)s.pane.event=a.event;
      s.pane.broken=true;s.pane.repair=a.impact+12000;a.hit=true;
    }
    if(a && now>=a.end){
      const p=players.get(a.id);
      if(p)M.caught(a,now,p);
      s.catch=null;
    }
    for(const [index,g] of s.guards.entries())if(!g.patrol && s.catch?.guard!==index && (!s.chase.length || !g.target))resume(g,now);
    if(s.pane.broken && now>=s.pane.repair){
      const occupied=Array.from(players.values()).some(p=>p.zone==="emberden" && Math.abs(p.x-4.1)<1.8 && Math.abs(p.z+27)<1.8 && p.y>13 && p.y<18);
      if(occupied)s.pane.repair=now+1000;
      else s.pane.broken=false;
    }
  }
  BL.rollerGuards={fresh,advance};
})();
