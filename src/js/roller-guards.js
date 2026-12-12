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
    add(to.x,to.z);return path;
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
    if(!s.catch)for(const a of active)if(a.distance<=(a.up ? 0 : 1.08)){
      capture(s,a.target,a.i,a.g,now,a.up);break;
    }
    for(let i=0;i<active.length;i++){
      const a=active[i],g=a.g,p=a.spot;
      if(a.target.id===s.catch?.id)continue;
      let lead=a,other=null;
      for(let j=0;j<i;j++)if(active[j].target===a.target){
        if(lead===a)lead=active[j];else other=active[j];
      }
      let aim=p;
      if(lead!==a){
        const heading=Math.atan2(lead.z-p.z,lead.x-p.x);
        const turn=(lead.x-p.x)*(a.z-p.z)-(lead.z-p.z)*(a.x-p.x);
        // Keep the assigned flank through the tight turn at the end of a chase.
        g.flank=other?-other.g.flank:g.flank || (turn<0?-1:1);
        aim=intercept(p,heading,g.flank,other?.aim,a.flanking);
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
  function open(x,z){
    if(!outline.allows(x,z,.62))return false;
    for(const b of avoid)if(((x-b[0])/b[2])**2+((z-b[1])/b[3])**2<1)return false;
    return true;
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
  function intercept(p,heading,side,other,out){
    // The two wings approach 120 degrees either side of the lead. At a rail,
    // search the open arc for two distinct escape lanes instead of clamping
    // three bodies against the same corner.
    for(let n=0;n<24;n++){
      const a=heading+side*(2*Math.PI/3+(n%2?1:-1)*Math.ceil(n/2)*Math.PI/12);
      const x=p.x+3.15*Math.cos(a),z=p.z+3.15*Math.sin(a);
      if(open(x,z) && (!other || Math.hypot(x-other.x,z-other.z)>2.1)){out.x=x;out.z=z;return out;}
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
  function moveGuard(a,goal,all,step){
    const g=a.g,d=Math.hypot(goal.x-g.x,goal.z-g.z);
    if(!step)return;
    let destX=goal.x,destZ=goal.z;
    if(g.z<=backAisle+.1 && goal.z<backAisle){
      const next=bayStep(g,goal);destX=next.x;destZ=next.z;
    }else if(d>5.5){
      const path=route(g,goal);
      if(path.length && Math.hypot(path[0][0]-g.x,path[0][1]-g.z)>.08){destX=path[0][0];destZ=path[0][1];}
    }
    const angle=Math.atan2(destZ-g.z,destX-g.x),reach=Math.hypot(destX-g.x,destZ-g.z);
    const length=Math.min(step,reach);
    const startedOpen=open(g.x,g.z);
    let x=g.x,z=g.z,score=Infinity;
    for(let k=0;k<24;k++){
      const theta=angle+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12;
      const arrived=k===0 && length===reach;
      const u=arrived?destX:g.x+Math.cos(theta)*length,v=arrived?destZ:g.z+Math.sin(theta)*length;
      const dx=u-g.x,dz=v-g.z;
      if(startedOpen && !open(u,v))continue;
      let safe=true,cost=Math.hypot(destX-u,destZ-v)+.008*k;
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
