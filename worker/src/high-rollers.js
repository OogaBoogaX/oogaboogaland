import "../../src/js/roller-motion.js";
const M=globalThis.BL.rollerMotion;
// The guards give chase only once an Ooga has been over the deck, on it or on a jetpack above it, for CHASE; then they
// run it down at RUN metres a millisecond, or beam up to it if it hovers.
const H=M.height,GRACE=15000,CHASE=3000,RUN=.0076;
export const HEIGHT=H;
// Admission counts free chips and each sitting's spendable stack once. A pot, wager
// or expected payout is never a stack. Read only the hosts identified by this wallet.
// If a concurrent cash-out changed the wallet, discard the mixed view and read again.
export async function qualifies(env,id){
  const read=()=>env.DB.prepare("SELECT chips, play, revision FROM poker_chips WHERE player_id = ?1").bind(id).first();
  for(let attempt=0;attempt<3;attempt++){
    const row=await read();
    if(!row)return false;
    if(row.chips>=100000)return true;
    const seats=Object.entries(JSON.parse(row.play));
    if(!seats.length)return false;
    const stacks=await Promise.all(seats.map(([name,at])=>{
      const host=env.GAMES.get(env.GAMES.idFromName(name));
      return host.ownedStack(name,id,at.sid);
    }));
    if((await read())?.revision!==row.revision)continue;
    if(stacks.some(n=>!Number.isSafeInteger(n) || n<0))throw new Error("Unsettled sitting");
    return stacks.reduce((sum,n)=>sum+n,row.chips)>=100000;
  }
  throw new Error("Wallet changed during admission");
}
// The deck's layout the saved state was made in: the lift's floors, the guards' posts and the trips between them. A state
// saved under another (an older deploy) is dropped for a fresh one rather than restored, as its cab, trips and guards
// stand where the deck no longer is. Bump it whenever the deck moves.
export const LAYOUT=2;
export const fresh=()=>({layout:LAYOUT,revision:0,floor:0,trip:null,calls:[],grants:[],chase:[],guardAt:0,
  guards:[{x:0,z:-48.5,patrol:true},{x:0,z:-61.5,patrol:true}],catch:null,pane:{broken:false,event:0,repair:0}});
export const over=p=>p.x>=-20 && p.x<=20 && p.z>=-69.5 && p.z<=-37 && p.y>=H-.35;
export const deck=p=>over(p) && p.y<H+2.75;
const hovering=p=>p.y>H+1.25;
export const near=(p,floor)=>Math.abs(p.y-floor)<.45 && Math.abs(p.x+10)<3.3 && Math.abs(p.z-(floor?-35.8:-28.4))<2;
export const guest=(s,id)=>s.grants.find(g=>g.id===id);
export const passenger=(s,id)=>s.trip?.riders.find(r=>r.id===id);
export const controlled=(s,id)=>!!passenger(s,id) || s.catch?.id===id;
const remove=(list,id)=>{const i=list.findIndex(p=>p.id===id);if(i>=0)list.splice(i,1);};
const grant=(s,id,now)=>{
  if(!guest(s,id))s.grants.push({id,start:now,visit:s.revision+1});
  remove(s.chase,id);
};
export function visit(s,p,qualified,now){
  if(!over(p) || controlled(s,p.id) || guest(s,p.id))return;
  if(qualified)grant(s,p.id,now);
  else if(!s.chase.some(a=>a.id===p.id))s.chase.push({id:p.id,since:now});
}
export function leave(s,id,now=Date.now()){
  remove(s.grants,id);remove(s.chase,id);
  if(s.trip)remove(s.trip.riders,id);
  if(s.catch?.id===id && now<s.catch.release)s.catch=null;
  s.calls=s.calls.filter(c=>c.id!==id);
}
function start(s,to,now,empty){
  const close=now+(empty?0:M.board),arrive=close+2*M.doors+M.travel;
  s.trip={from:s.floor,to,close,arrive,end:arrive+M.exit,riders:[]};
}
export function request(s,p,floor,qualified,now){
  if(!near(p,floor) || controlled(s,p.id) || p.pokerVoice!=null || p.cabinet || p.j>1)return "Use the lift on foot with a free Ooga.";
  if(!floor && !qualified)return "High Rollers requires 100,000 chips.";
  if(!s.trip && s.floor!==floor){start(s,floor,now,true);return "Lift called. Board when the doors open.";}
  if(!s.trip)start(s,floor?0:H,now,false);
  const trip=s.trip;
  if(trip.from!==floor || now>trip.close-950){
    if(trip.to!==floor && !s.calls.some(c=>c.floor===floor))s.calls.push({floor,id:p.id});
    return "Wait for the lift to empty, then board.";
  }
  if(trip.riders.length>=4)return "The cabin is full.";
  let i=0;
  while(trip.riders.some(r=>r.slot===i))i++;
  trip.riders.push({id:p.id,slot:i,start:now,x:p.x,z:p.z,dx:i%2?.45:-.85,dz:(i<2?-.83:.83)*(floor?-1:1)});
  if(!floor)grant(s,p.id,now);
  remove(s.chase,p.id);
  return "";
}
// Walk the longitudinal aisles between chair banks, changing lanes only in a cross aisle.
// A player beside a chair can be reached from the nearest aisle without crossing the felt.
const lanes=[-17.85,-9.8,0,9.8,17.85],rows=[-65,-53.5,-40];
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
  g.ax=nearest(lanes,g.x);g.az=Math.abs(g.z+40)<Math.abs(g.z+65)?-40:-65;g.back=now;g.patrol=true;g.target=0;
  g.phase=now+(Math.abs(g.ax-g.x)+Math.abs(g.az-g.z))/M.WALK-M.loopTime(g.ax,g.az);
}
// From where the drag starts, along the aisles to the launch spot in the middle aisle between the front tables, set
// back from the ledge, the last leg facing the hall.
function carryPath(p){
  const path=[[p.x,p.z],...route(p,{x:0,z:-44})];
  path.push([0,-42.6]);
  return path;
}
// The deck under a hovering Ooga where a guard can stand: right under it in an aisle, else the nearest aisle beside it.
function under(p){
  const x=Math.max(-17.85,Math.min(17.85,p.x)),lane=nearest(lanes,x);
  return {x:Math.abs(x-lane)<1.2?x:lane,z:Math.max(-67,Math.min(-41,p.z))};
}
// A guard grabs the Ooga by the ankle where they stand, or, standing under one hovering, beams up to it and down again.
function capture(s,p,index,g,now,beam){
  const at=beam?g:M.patrol(g,index,now),gx=at.x,gz=at.z;
  const path=carryPath({x:gx,z:gz});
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
  remove(s.chase,p.id);
}
function pursue(s,players,now){
  const step=Math.min(1.2,Math.max(0,now-s.guardAt)*RUN);
  s.guardAt=now;
  for(const [index,g] of s.guards.entries()){
    if(s.catch?.guard===index)continue;
    let target=null,distance=Infinity;
    for(const a of s.chase){
      const p=players.get(a.id);
      if(!p || p.held || !over(p) || p.cabinet || p.pokerVoice!=null || controlled(s,p.id) || now-a.since<CHASE)continue;
      const at=M.patrol(g,index,now),d=Math.hypot(at.x-p.x,at.z-p.z);
      if(d<distance){distance=d;target=p;}
    }
    if(target && g.patrol){const at=M.patrol(g,index,now);g.x=at.x;g.z=at.z;g.patrol=false;g.back=0;}
    g.target=target?.id || 0;
    if(!target)continue;
    // a hovering Ooga: run to the deck under it first, then beam up
    const up=hovering(target),spot=up?under(target):target;
    if(up && Math.hypot(g.x-spot.x,g.z-spot.z)<.3){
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
export function advance(s,players,now){
  const trip=s.trip;
  if(trip && now>=trip.end){
    s.floor=trip.to;s.trip=null;
    for(const r of trip.riders){
      const p=players.get(r.id);
      if(p)M.rider(trip,r,now,p);
      if(!s.floor || !p)leave(s,r.id);
    }
    const call=s.calls.shift();
    if(call && call.floor!==s.floor && players.has(call.id))start(s,call.floor,now,true);
  }
  for(let i=s.chase.length-1;i>=0;i--){
    const a=s.chase[i],p=players.get(a.id);
    if(!p || p.held || !p.body || p.zone!=="emberden" || !over(p)){s.chase.splice(i,1);continue;}
  }
  if(s.chase.length)pursue(s,players,now);
  else for(const g of s.guards)g.target=0;
  const a=s.catch;
  if(a && now>=a.release){
    const guard=s.guards[a.guard],[x,z]=a.path.at(-1);
    guard.x=x;guard.z=z;guard.patrol=false;guard.target=0;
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
  if(!s.chase.length)for(const [index,g] of s.guards.entries())if(!g.patrol && s.catch?.guard!==index)resume(g,now);
  if(s.pane.broken && now>=s.pane.repair){
    const occupied=Array.from(players.values()).some(p=>p.zone==="emberden" && Math.abs(p.x-4.1)<1.8 && Math.abs(p.z+27)<1.8 && p.y>13 && p.y<18);
    if(occupied)s.pane.repair=now+1000;
    else s.pane.broken=false;
  }
  for(const g of s.grants.slice())if(g.until && g.until<=now && !controlled(s,g.id))leave(s,g.id);
}
export function disconnect(s,id,now){
  if(passenger(s,id) && now<s.trip.close){leave(s,id,now);return;}
  if(s.catch?.id===id && now<s.catch.release)s.catch=null;
  s.calls=s.calls.filter(c=>c.id!==id);
  const g=guest(s,id);
  if(g)g.until=now+GRACE;
  remove(s.chase,id);
}
export function delay(s,now){
  let due=Infinity;
  if(s.trip)due=Math.min(due,s.trip.end);
  if(s.chase.length)due=Math.min(due,now+125);
  if(s.catch)due=Math.min(due,s.catch.hit?s.catch.end:s.catch.impact);
  if(s.pane.broken)due=Math.min(due,s.pane.repair);
  for(const g of s.grants)if(g.until && !controlled(s,g.id))due=Math.min(due,g.until);
  return Math.max(1,due-now);
}
