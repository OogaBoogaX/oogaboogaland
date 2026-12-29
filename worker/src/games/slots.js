// The Aquarium socket shares anonymous reels. Only a player's own page
// hears their off-table poker balance. GameHost saves each bank instruction
// before executing it, using one unique sitting id per pull for safe retries.
import "../../../src/js/poker-service.js";
import "../../../src/js/poker-slot-floor.js";
import "../../../src/js/poker-slot-features.js";
import "../../../src/js/poker-slot-rules.js";
import { run } from "./poker-bank.js";

const R=globalThis.BL.pokerSlotRules,F=globalThis.BL.pokerSlotFloor;
// A page already open at deploy time measures every result by its reel
// array, even while watching. Keep its last known reels until it reloads.
const oldGlass=R.machines.map(g=>Array.from({length:g.line.length*3},(_,i)=>i%8));
const parse=m=>{
  if(!m || typeof m.t!=="string")return false;
  if(m.t==="read")return {t:"read"};
  const game=R.byId.get(m.id),path=m.path===undefined?0:m.path;
  if(m.t==="advance" && game && Number.isSafeInteger(m.serial) && m.serial>0)
    return {t:m.t,id:m.id,serial:m.serial};
  const bets=m.pick===undefined && game?.legacyBets || game?.bets;
  if(m.t==="spin" && bets?.includes(m.bet) && Number.isSafeInteger(m.serial) && m.serial>=0 &&
      Number.isInteger(path) && path>=0 && path<game.paths.length &&
      (m.pick===undefined || R.valid(game.board,m.pick)))
    return {t:"spin",id:m.id,bet:m.bet,serial:m.serial,path,pick:m.pick};
  return null;
};
const create=(at,env,venue)=>{
  const rounds={},people=new Map(),pending=new Map(),writes=new Map(),queue=[];
  // Meter changes leave the last human result, serial and receipt
  // untouched. The next paid start folds them into its opening pool.
  const meters={};
  let lastBeat=-1,connected=0;
  const issue=job=>{pending.set(job.id,job);queue.push(job);};
  const read=q=>{
    if(pending.has(q.id) || q.reading)return;
    q.reading={t:"read",id:q.id,venue};
    queue.push(q.reading);
  };
  // A free continuation keeps the same receipt. Either the owner or
  // the timer advances it once, without taking a second stake.
  const offers=new Map();
  const finish=(job,round)=>{
    const {id,sid,cabinet}=job,q=people.get(id),until=round.at+R.length(round);
    if(!round.cells)round.cells=rounds[cabinet]?.cells??oldGlass[R.byId.get(cabinet).index];
    rounds[cabinet]=round;
    if(q){q.until=until;q.mine=cabinet;}
    writes.set(id,{until,cabinet});
    if(round.offer)offers.set(id,{id,sid,cabinet});
    else{
      offers.delete(id);
      issue({t:"cash",id,venue,sid,op:1,stack:round.win});
    }
  };
  return {
    guestPull(beat,now){
      if(!Number.isSafeInteger(beat) || beat<=lastBeat || beat*F.beatMs>now || now-beat*F.beatMs>=F.beatMs)return false;
      const game=R.machines[F.pull(beat)];
      if(!game)return false;
      const id=game.id,last=rounds[id];
      if(R.reserved(last,beat*F.beatMs))return false;
      for(const job of pending.values())if(job.cabinet===id)return false;
      meters[id]=(meters[id]??last?.pool??game.seed)+R.contribution(game);
      lastBeat=beat;
      return true;
    },
    join(p,now,kept){
      connected++;
      if(p.watcher)return;
      const until=kept?.until??0;
      const mine=offers.get(p.id)?.cabinet??(now<until?kept.cabinet:null);
      const q={id:p.id,chips:null,until,mine,reading:null};
      people.set(q.id,q);
      read(q);
    },
    leave(p){connected--;people.delete(p.id);},
    forget(id){
      people.delete(id);writes.delete(id);
      const held=offers.get(id);
      if(held){
        rounds[held.cabinet]={...rounds[held.cabinet],offer:0};
        offers.delete(id);
        return true;
      }
      return pending.delete(id);
    },
    message(p,m,now){
      const q=people.get(p.id);
      if(!q || p.watcher || pending.has(q.id))return false;
      if(m.t==="read"){read(q);return false;}
      const last=rounds[m.id];
      const held=offers.get(q.id);
      if(held){
        if(held.cabinet!==m.id || m.serial!==last.serial || m.t!=="advance")return false;
        if(now<last.at+R.length(last) || now>=last.offer)return false;
        finish(held,R.advance(R.byId.get(m.id),last,now));
        return true;
      }
      if(m.t!=="spin" || last?.offer)return false;
      // A waking socket may already have a balance read in flight. GameHost
      // runs the stake after that read. The bank checks funds at debit time.
      if(now<q.until || m.serial!==(last?.serial??0) || last && now<last.at+R.length(last))return false;
      for(const j of pending.values())if(j.cabinet===m.id && j.t==="stake")return false;
      issue({t:"stake",id:q.id,venue,cabinet:m.id,path:m.path,pick:m.pick,sid:crypto.randomUUID(),op:1,hold:0,want:m.bet});
      return true;
    },
    jobs:()=>queue.splice(0),
    ran(job,result,now){
      const q=people.get(job.id);
      if(job.t==="read"){
        if(!q || q.reading!==job)return false;
        q.reading=null;q.chips=result?.chips??0;
        return true;
      }
      if(pending.get(job.id)!==job)return false;
      pending.delete(job.id);
      if(q)q.chips=result?.chips??0;
      if(job.t==="cash" || !result?.got)return true;
      // Pay only after the bank has reserved the entire wager. Persist the
      // meter, outcome, cooldown and cash instruction in one host checkpoint.
      const game=R.byId.get(job.cabinet),last=rounds[job.cabinet];
      const pool=meters[job.cabinet]??last?.pool??game.seed,serial=(last?.serial??0)+1;
      delete meters[job.cabinet];
      finish(job,job.pick===undefined?R.spin(game,pool,job.want,serial,now,undefined,job.path):
        R.play(game,pool,job.want,serial,now,job.pick));
      return true;
    },
    accountWrites(){const changes=[...writes];writes.clear();return changes;},
    stateFor(p){
      const q=people.get(p.id);
      return {rounds,meters,boards:true,chips:q?.chips,until:q?.until,mine:q?.mine,choice:offers.get(p.id)?.cabinet,pending:pending.get(p.id)?.t};
    },
    save:()=>({rounds:{...rounds},meters:{...meters},lastBeat,pending:[...pending.values()],offers:[...offers.values()]}),
    restore(data){
      Object.assign(rounds,data.rounds);
      Object.assign(meters,data.meters);
      lastBeat=data.lastBeat??-1;
      for(const job of data.offers??[])offers.set(job.id,job);
      for(const job of data.pending)issue(job);
    },
    // With nobody watching, GameHost switches from ticks to a durable
    // alarm. The earliest held round must survive a restart on its own.
    wakeAt(now){
      let next=pending.size?now+5000:Infinity;
      for(const job of offers.values())next=Math.min(next,rounds[job.cabinet].offer);
      return next===Infinity?0:next;
    },
    running:()=>connected>0 && offers.size>0,
    motion:()=>false,
    step(now){
      let changed=false;
      for(const job of offers.values()){
        const round=rounds[job.cabinet];
        if(now<round.offer)continue;
        finish(job,R.advance(R.byId.get(job.cabinet),round,now));
        changed=true;
      }
      return changed;
    }
  };
};
export const slots={id:"slots",version:1,code:7,venues:["aquarium"],create,parse,
  tickMs:500,stateEvery:30,watchers:true,accounts:true,durable:true,keepMs:Infinity,run:(env,job)=>run(env.DB,job),
  limits:{sockets:64,watchers:32,chars:120},buckets:{pull:{rate:2,burst:4}},bucketOf:()=>"pull"};
