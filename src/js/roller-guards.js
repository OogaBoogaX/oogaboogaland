// The same clocked chase, ankle drag and throw run in the room and in a solo visit.
(() => {
  "use strict";
  const BL=globalThis.BL,M=BL.rollerMotion;
  const {bounds,deck:{centerX,centerZ,pokerX,blackjackX,rowGap,lanes,crossAisles:rows}}=BL.pokerTreasuryLayout;
  const over=p=>M.overDeck(p.x,p.y,p.z);
  const fresh=()=>({chase:[],guardAt:0,guards:[{x:centerX,z:centerZ+4.75,patrol:true},{x:centerX,z:centerZ-8.25,patrol:true}],catch:null,pane:{broken:false,event:0,repair:0}});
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
    if(Math.abs(from.z-to.z)<1 && Math.abs(from.z-nearest(rows,from.z))<1.5){
      add(to.x,to.z);return path;
    }
    if(start===end){
      add(start,from.z);add(end,to.z);
    }else{
      const row=nearest(rows,(from.z+to.z)/2);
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
    g.ax=nearest(lanes,g.x);g.az=Math.abs(g.z-frontAisle)<Math.abs(g.z-backAisle)?frontAisle:backAisle;g.back=now;g.patrol=true;g.target=0;
    g.phase=now+(Math.abs(g.ax-g.x)+Math.abs(g.az-g.z))/M.WALK-M.loopTime(g.ax,g.az);
  }
  // From where the drag starts, along the aisles to the launch spot beyond the front tables, set
  // back from the ledge, the last leg facing the hall.
  function carryPath(p){
    const path=[[p.x,p.z],...route(p,{x:0,z:-43.25})];
    path.push([0,-42.6]);
    return path;
  }
  // The deck under a hovering Ooga where a guard can stand: right under it in an aisle, else the nearest aisle beside it.
  function under(p){
    const x=Math.max(lanes[0],Math.min(lanes[4],p.x)),lane=nearest(lanes,x);
    return {x:Math.abs(x-lane)<1.2?x:lane,z:Math.max(bounds.z0+2.5,Math.min(frontAisle-1,p.z))};
  }
  // Raised furniture can be lower than a jump, and a rider on the bear keeps moving.
  // Use the shared layout so the room and a solo visit agree without loading the meshes.
  function perched(p){
    if(p.y<M.height+.40)return false;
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
    for(const [index,g] of s.guards.entries()){
      if(s.catch?.guard===index)continue;
      let target=null,distance=Infinity;
      for(const a of s.chase){
        const p=players.get(a.id);
        if(!available(s,p,now,a.since) || perched(p))continue;
        const at=M.patrol(g,index,now),d=Math.hypot(at.x-p.x,at.z-p.z);
        if(d<distance){distance=d;target=p;}
      }
      if(target && g.patrol){const at=M.patrol(g,index,now);g.x=at.x;g.z=at.z;g.patrol=false;g.back=0;}
      g.target=target?.id || 0;
      if(!target)continue;
      // a hovering Ooga: run to the deck under it first, then beam up
      const up=target.y>M.height+1.25,spot=up?under(target):target;
      if(up && g.x===spot.x && g.z===spot.z){
        if(!s.catch)capture(s,target,index,g,now,true);
        continue;
      }
      if(distance<=1.08 && !up && !s.catch){
        capture(s,target,index,g,now,false);continue;
      }
      let remaining=step;
      if(distance<1.08 && !up)continue;
      const steps=route(g,spot);
      if(up){const last=steps.at(-1);if(!last || last[0]!==spot.x || last[1]!==spot.z)steps.push([spot.x,spot.z]);}
      for(const [x,z] of steps){
        const length=Math.hypot(x-g.x,z-g.z);
        if(length>remaining){
          g.x+=(x-g.x)*remaining/length;g.z+=(z-g.z)*remaining/length;break;
        }
        g.x=x;g.z=z;remaining-=length;
      }
    }
  }
  function advance(s,players,now){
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
