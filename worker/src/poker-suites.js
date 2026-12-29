// Session authority for the six private poker suites. Only the room and the table's host object call these methods.
// The caller supplies its authenticated account id and the server clock in milliseconds.
// A suite stands unlocked: anyone signed in may walk in. The table decides who hosts and whether the game is private
// (`govern`). A private game locks the door to all but its guest list, which starts as everyone in the room.
// One object keeps a suite's session at a time. While it is unlocked that is the aquarium Room, in the suite's view
// (`openDoor`, `governOpen`), so nobody walking in or out wakes another object. A private game's lock hands the session
// to its table's GameHost, which keeps it until the room unlocks and then hands it back (`suiteView`'s `occupants`).
export {mayHost} from "./poker-hosting.js";
export const SUITE_COUNT=6, HOST_GRACE=60000, DOOR_HOLD=1800;
const LIMIT=32;
const member=(s,id)=>s.occupants.find(p=>p.id===id);
const granted=(s,id)=>!s.locked || s.host===id || s.whitelist.includes(id) || s.invites.some(i=>i.account===id);
const cross=(s,now)=>{s.opened=now;s.revision++;};
export const emptySuite=()=>({generation:0,revision:0,host:0,locked:false,opened:0,played:false,occupants:[],whitelist:[],invites:[]});
export const createSuites=()=>Array.from({length:SUITE_COUNT},emptySuite);
export const summary=(s,index)=>({index,generation:s.generation,revision:s.revision,locked:!!s.locked,opened:s.opened});
// Who a private game's door opens to.
export const guests=s=>s.locked?[...new Set([s.host,...s.whitelist,...s.invites.map(i=>i.account)])].filter(id=>id>0):[];
export const insideSuite=(s,id)=>!!member(s,id)?.present;
export const suiteAdmin=(s,id)=>!!s.locked && id===s.host && insideSuite(s,id);

// The first person into an empty suite begins its next session.
export function enter(s,id,now) {
  if(!granted(s,id))return false;
  const p=member(s,id);
  if(!s.host && !s.occupants.length){s.generation++;s.played=false;}
  if(p?.present){if(now-s.opened>=1200)cross(s,now);return true;}
  if(!p && s.occupants.length>=LIMIT)return false;
  if(p){p.present=true;p.until=0;}
  else s.occupants.push({id,since:now,present:true,until:0});
  cross(s,now);return true;
}

// A disconnect keeps the seat's existing game deadlines. A voluntary crossing opens the door
// and releases occupancy immediately. Settlement belongs to the table host.
export function depart(s,id,now,disconnected=false) {
  const p=member(s,id);
  if(!p?.present)return false;
  if(disconnected){p.present=false;p.until=now+HOST_GRACE;s.revision++;}
  else {s.occupants.splice(s.occupants.indexOf(p),1);cross(s,now);}
  return true;
}

export function whitelist(s,actor,id,generation) {
  if(!suiteAdmin(s,actor) || generation!==s.generation || !Number.isSafeInteger(id) || id<=0)return false;
  if(s.whitelist.includes(id))return true;
  if(s.whitelist.length>=LIMIT)return false;
  s.whitelist.push(id);s.revision++;return true;
}

// The table's host and its public or private choice, as the table has them now (0 with nobody hosting).
export function govern(s,host,locked) {
  if(s.host===host && !!s.locked===locked)return false;
  if(locked && !s.locked)s.whitelist=s.occupants.map(p=>p.id);
  else if(!locked){s.whitelist=[];s.invites=[];}
  // (`played`: its table has had a game, or the makings of one, this session)
  if(host)s.played=true;
  s.host=host;s.locked=locked;s.revision++;
  return true;
}

// A suite as the Room keeps it. `open`: with its occupants, for the object the session is handed to.
export const viewOf=(s,index,open)=>({...summary(s,index),host:s.host,played:!!s.played,guests:guests(s),
  members:s.occupants.filter(p=>p.present).map(p=>p.id),...(open?{occupants:s.occupants}:{})});
const sessionOf=view=>({...emptySuite(),...(view?{generation:view.generation,revision:view.revision,host:view.host,locked:!!view.locked,
  opened:view.opened,played:!!view.played || !!view.host,
  // (a view from before the Room kept these sessions names only who is inside)
  occupants:(view.occupants || view.members.map(id=>({id,since:view.opened,present:true,until:0,table:!!view.host}))).map(p=>({...p})),
  whitelist:view.locked?view.guests.slice():[]}:{})});
// One crossing of an unlocked door, over the Room's view of it: `{ ok, view, table }`, `table` whether whoever left
// has been at the table, which then has to hear of it. Another view is made, never this one changed.
export function openDoor(view,index,id,generation,op,now) {
  const s=sessionOf(view),table=!!member(s,id)?.table;
  reconcile(s,now,false);
  const ok=(op==="enter" || op==="leave" || op==="disconnect") && apply(s,id,generation,op,null,now);
  return {ok,view:viewOf(s,index,true),table:ok && op!=="enter" && table};
}
// Occupants whose connection has been gone past HOST_GRACE leave an unlocked suite's view.
export function expireOpen(view,index,now) {
  const s=sessionOf(view);
  if(!reconcile(s,now,false))return null;
  s.revision++;
  return viewOf(s,index,true);
}
export const openDeadline=view=>view && !view.locked && view.occupants?Math.min(...view.occupants.map(p=>p.present?Infinity:p.until)):Infinity;
// What the table says of its suite, over the Room's view: the view, and the session itself for a table whose game has
// just locked the door. Null for a session the Room has already handed over whole.
export function governOpen(view,index,host,locked,now) {
  if(view?.locked && !view.occupants)return null;
  const s=sessionOf(view);
  if(!s.locked)reconcile(s,now,false);
  govern(s,host,locked);
  return {view:viewOf(s,index,true),session:s};
}

// The room gives the host the unguessable link once. Only its SHA-256 digest is kept here.
export function issueInvite(s,actor,generation,digest) {
  if(!suiteAdmin(s,actor) || generation!==s.generation || s.invites.length>=LIMIT || !/^[0-9a-f]{64}$/.test(digest))return false;
  s.invites.push({digest,account:0});return true;
}
export function redeem(s,id,generation,digest) {
  if(!s.locked || s.generation!==generation)return false;
  const invite=s.invites.find(i=>i.digest===digest);
  if(!invite || invite.account && invite.account!==id)return false;
  if(!invite.account){invite.account=id;s.revision++;}
  return true;
}

export function revoke(s,actor,generation,id,digest,now) {
  if(!suiteAdmin(s,actor) || generation!==s.generation)return false;
  if(digest){
    const invite=s.invites.find(i=>i.digest===digest);
    if(!invite)return false;
    s.invites.splice(s.invites.indexOf(invite),1);id=invite.account;
  }else{
    if(!Number.isSafeInteger(id) || id<=0 || id===s.host)return false;
    s.whitelist=s.whitelist.filter(a=>a!==id);s.invites=s.invites.filter(i=>i.account!==id);
  }
  s.revision++;
  if(id && !granted(s,id)) {
    const p=member(s,id);
    if(p){s.occupants.splice(s.occupants.indexOf(p),1);cross(s,now);}
  }
  return true;
}

// Reclaim only after the table confirms all accepted hands and chip returns settled.
// A restarted room retains the original deadlines.
export function reconcile(s,now,settled) {
  const before=s.occupants.length;
  s.occupants=s.occupants.filter(p=>p.present || p.until>now);
  if(s.occupants.length || !settled || !s.host && !s.locked)return before!==s.occupants.length;
  const generation=s.generation, revision=s.revision+1;
  Object.assign(s,emptySuite(),{generation,revision});return true;
}


// Account deletion bypasses the reconnect lease. A closing session stays
// locked until the table has finished returning chips.
export function forget(s,id,now,settled) {
  const before=s.occupants.length+s.whitelist.length+s.invites.length;
  s.occupants=s.occupants.filter(p=>p.id!==id);
  s.whitelist=s.whitelist.filter(account=>account!==id);
  s.invites=s.invites.filter(invite=>invite.account!==id);
  if(s.host!==id && before===s.occupants.length+s.whitelist.length+s.invites.length)return;
  if(s.host===id)s.host=-1;
  s.revision++;
  reconcile(s,now,settled);
}

export const privateVenues=Object.freeze(Array.from({length:SUITE_COUNT},(_,i)=>"suite-p"+(i+1)));
export const suiteIndex=name=>typeof name==="string" && name.startsWith("poker:")?privateVenues.indexOf(name.split(":")[1]):-1;

export function nextDeadline(s,now,poll=5000) {
  let next=Infinity;
  for(const p of s.occupants)if(!p.present)next=Math.min(next,p.until);
  // A final chip return may be retrying in the table host.
  if(s.host && !s.occupants.length)next=Math.min(next,now+poll);
  return next;
}

export function apply(s,actor,generation,op,arg,now) {
  // The page's view may predate the session it walks into. Grants are the session's own.
  if(op==="enter")return enter(s,actor,now);
  if(s.generation!==generation)return false;
  switch(op) {
    case "leave":return depart(s,actor,now);
    case "disconnect":return depart(s,actor,now,true);
    case "invite":return issueInvite(s,actor,generation,arg,now);
    case "redeem":return redeem(s,actor,generation,arg);
    case "allow":return whitelist(s,actor,arg,generation);
    case "revoke":return revoke(s,actor,generation,typeof arg==="number"?arg:0,typeof arg==="string"?arg:"",now);
    default:return false;
  }
}

const validLink=value=>typeof value==="string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export function parse(msg) {
  const {op,index,generation,arg}=msg;
  if(!Number.isInteger(index) || index<0 || index>=SUITE_COUNT || !Number.isSafeInteger(generation) || generation<0)return null;
  switch(op) {
    case "enter":case "leave":case "invite":return {t:"suite",op,index,generation};
    case "allow":case "revoke":
      if(Number.isSafeInteger(arg) && arg>0 || op==="revoke" && validLink(arg))return {t:"suite",op,index,generation,arg};
      return null;
    case "redeem":return validLink(arg)?{t:"suite",op,index,generation,arg}:null;
    default:return null;
  }
}

// West and east share each doorway style. Once inside, only the
// authenticated door grant can distinguish the three overlapping rooms.
const doors=privateVenues.map((_,i)=>{
  const east=i%2,dz=i<2?1:i<4?0:-1;
  return {x:dz?(east?14.9:-26.9):(east?6:-18),z:-12*dz,dx:dz?0:east?1:-1,dz};
});
export function atDoor(p,index) {
  const {x,z,dx,dz}=doors[index];
  return Math.abs(p.y+7.8)<.6 && Math.abs((p.x-x)*dx+(p.z-z)*dz)<2.35 &&
    Math.abs((p.x-x)*dz-(p.z-z)*dx)<2.8;
}
export function outside(p,index) {
  const {x,z,dx,dz}=doors[index];
  p.x=x-1.5*dx;p.y=-7.8;p.z=z-1.5*dz;
}
export function atSuite(p,grant) {
  if(p.y< -7.9 || p.y>=-1.8 || Math.abs(p.z)>=12 || p.x< -35.8 || p.x>23.8 || p.x>=-18 && p.x<=6)return -1;
  const side=p.x>6?1:0;
  return grant && grant.index%2===side?grant.index:side;
}
export const together=(a,b)=>a.suite?.index===b.suite?.index && a.suite?.generation===b.suite?.generation;

// The aquarium owns the socket. Only an accepted crossing changes the
// public location, never a pending invitation or a client zone message.
const zones=Array.from({length:SUITE_COUNT},(_,i)=>"emberden-p"+(i+1));
export const zoneOf=p=>p.suite?zones[p.suite.index]:p.zone;
