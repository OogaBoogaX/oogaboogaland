import { multiplayerRuntime } from "./multiplayer-runtime.js";
import "../../src/js/poker-treasury-layout.js";
import "../../src/js/roller-motion.js";
import "../../src/js/roller-guards.js";
const M=globalThis.BL.rollerMotion,guards=globalThis.BL.rollerGuards;
const {lift}=globalThis.BL.pokerTreasuryLayout;
// The guards give chase only once an Ooga has been over the deck, on it or on a jetpack above it, for CHASE.
const H=M.height,GRACE=15000,CHASE=M.warningMs;
export const HEIGHT=H;
// Public floor presence is the one source for roof grants, rechecks and occupation.
export const floorRoom = env => multiplayerRuntime(env) && env.DESTINATION_ADMISSION === "1" &&
  env.DESTINATION_CASINO === "1" ? "emberden-casino" : "island";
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
    if(stacks.reduce((sum,n)=>sum+n,row.chips)>=100000)return true;
    // Whatever they have left, one whose chair up here is kept since their page went comes back to it (game-host.js `seatKept`).
    const kept=await Promise.all(seats.filter(([name])=>name.includes(":hr-")).map(([name])=>env.GAMES.get(env.GAMES.idFromName(name)).seatKept(name,id)));
    return kept.some(until=>until>0);
  }
  throw new Error("Wallet changed during admission");
}
// The deck's layout the saved state was made in: the lift's floors, the guards' posts and the trips between them. A state
// saved under another (an older deploy) is dropped for a fresh one rather than restored, as its cab, trips and guards
// stand where the deck no longer is. Bump it whenever the deck moves.
export const LAYOUT=8;
export const fresh=()=>({layout:LAYOUT,revision:0,floor:0,trip:null,shaft:null,calls:[],grants:[],...guards.fresh()});
export const over=p=>M.overDeck(p.x,p.y,p.z);
export const withinVisit=p=>M.withinVisit(p.x,p.y,p.z);
export const warningUntil=(s,id)=>{
  const a=s.chase.find(a=>a.id===id);
  return a ? a.since+CHASE : 0;
};
export const deck=p=>M.overDeck(p.x,p.y+.35,p.z) && p.y<H+2.75;
export const near=(p,floor)=>Math.abs(p.y-floor)<.45 && Math.abs(p.x-lift.x)<3.3 && (Math.abs(p.z-(floor?lift.deckExitZ:lift.floorExitZ))<2 || M.cabinClear(p.x,p.z,0));
// The shaft has two guarded thresholds. A person already inside can always move out.
const insideCabin=p=>{
  const dz=p.z-lift.z;
  return Math.abs(dz)<lift.half-lift.thickness && Math.abs(p.x-lift.x)<lift.cabinHalfAt(dz);
};
export function vacantEntry(s,from,to,now){
  if(!insideCabin(to) || insideCabin(from))return false;
  const floor=Math.abs(to.y)<.40?0:Math.abs(to.y-H)<.40?H:null;
  if(floor===null)return false;
  return s.trip?!M.canBoard(s.trip,floor,now) && !(floor===H && M.upperDocked(s.trip,now)):s.floor!==floor;
}
export const guest=(s,id)=>s.grants.find(g=>g.id===id);
export const passenger=(s,id)=>s.trip?.riders.find(r=>r.id===id);
export const controlled=(s,id)=>!!passenger(s,id) || s.catch?.id===id || s.shaft?.id===id;
export const shaftFall=M.shaftFall;
export const atShaftBottom=p=>M.inShaft(p.x,p.z) && p.y>=-.15 && p.y<1.45;
export const shaftCatch=M.shaftCatch;
export function walkPose(s,r,msg,now){
  if(!M.walking(s.trip,r,now) || !M.cabinClear(msg.x,msg.z))return false;
  r.walkX=msg.x;r.walkZ=msg.z;
  M.rider(s.trip,r,now,msg);
  msg.j=0;
  return true;
}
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
  if(s.shaft?.id===id)s.shaft=null;
  if(s.trip)remove(s.trip.riders,id);
  if(s.catch?.id===id && now<s.catch.release)s.catch=null;
  s.calls=s.calls.filter(c=>c.id!==id);
}
function start(s,to,now,empty,calledAt=now){
  s.trip=M.createTrip(s.floor,to,now,!empty);
  if(empty && to===0)s.trip.lowerCallAt=calledAt;
}
// A delayed exit from an earlier ride cannot remove anyone from a later manifest.
export function exitTrip(s,p,close,now){
  const id=p.id,rider=passenger(s,id);
  if(!rider || s.trip.close!==close)return false;
  M.rider(s.trip,rider,now,p);
  remove(s.trip.riders,id);
  if(!withinVisit(p))remove(s.grants,id);
  s.calls=s.calls.filter(call=>call.id!==id);
  return true;
}
export function request(s,p,floor,qualified,now){
  if(!near(p,floor) || controlled(s,p.id) || p.pokerVoice!=null || p.cabinet || p.j>1)return "Use the lift on foot with a free Ooga.";
  if(!qualified && (!floor || s.floor!==floor || s.trip) && !guest(s,p.id))return "High Rollers requires 100,000 chips.";
  if(!s.trip && s.floor!==floor){start(s,floor,now,true);return "Lift called. Step aboard when it arrives.";}
  if(!s.trip)start(s,floor?0:H,now,false);
  const trip=s.trip;
  if(!M.canBoard(trip,floor,now)){
    if(trip.to!==floor && !s.calls.some(c=>c.floor===floor))s.calls.push({floor,id:p.id,at:now});
    if(floor===0 && trip.to===0 && now<trip.arrive-M.doors)trip.lowerCallAt??=now;
    return trip.to===floor?"The lift is on its way.":"The guard will call the lift back after this trip.";
  }
  if(trip.riders.length>=4)return "The cabin is full.";
  let i=0;
  while(trip.riders.some(r=>r.slot===i))i++;
  trip.riders.push({id:p.id,slot:i,start:now,x:p.x,z:p.z,dx:i%2?.45:-.85,dz:(i<2?-.83:.83)*(floor?-1:1)});
  if(!floor)grant(s,p.id,now);
  remove(s.chase,p.id);
  return "";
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
    if(call && call.floor!==s.floor && players.has(call.id))start(s,call.floor,now,true,call.at);
  }
  if(s.shaft && now>=s.shaft.end){
    const p=players.get(s.shaft.id);
    if(p)Object.assign(p,M.shaftLanding,{j:0});
    s.shaft=null;
  }
  guards.advance(s,players,now);
  for(const g of s.grants.slice())if(g.until && g.until<=now && !controlled(s,g.id))leave(s,g.id);
}
export function disconnect(s,id,now){
  if(s.shaft?.id===id)s.shaft=null;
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
  if(s.shaft)due=Math.min(due,s.shaft.end);
  if(s.chase.length)due=Math.min(due,now+125);
  if(s.catch){
    if(!s.guards[s.catch.guard].patrol)due=Math.min(due,s.catch.release);
    due=Math.min(due,s.catch.hit?s.catch.end:s.catch.impact);
  }
  if(s.pane.broken)due=Math.min(due,s.pane.repair);
  for(const g of s.grants)if(g.until && !controlled(s,g.id))due=Math.min(due,g.until);
  return Math.max(1,due-now);
}
