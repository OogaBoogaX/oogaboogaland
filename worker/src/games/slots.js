// The Aquarium socket shares anonymous reels. Only a player's own page
// hears their off-table poker balance. GameHost saves each bank instruction
// before executing it, using one unique sitting id per pull for safe retries.
import "../../../src/js/poker-slot-rules.js";
import { run } from "./poker-bank.js";

const R=globalThis.BL.pokerSlotRules;
const parse=m=>{
  if(!m || typeof m.t!=="string")return false;
  if(m.t==="read")return {t:"read"};
  const game=R.byId.get(m.id),path=m.path===undefined?0:m.path;
  if(m.t==="spin" && game?.bets.includes(m.bet) && Number.isSafeInteger(m.serial) && m.serial>=0 &&
      Number.isInteger(path) && path>=0 && path<game.paths.length)
    return {t:"spin",id:m.id,bet:m.bet,serial:m.serial,path};
  return null;
};
const create=(at,env,venue)=>{
  const rounds={},people=new Map(),pending=new Map(),writes=new Map(),queue=[];
  const issue=job=>{pending.set(job.id,job);queue.push(job);};
  const read=q=>{
    if(pending.has(q.id) || q.reading)return;
    q.reading={t:"read",id:q.id,venue};
    queue.push(q.reading);
  };
  return {
    join(p,now,kept){
      if(p.watcher)return;
      const q={id:p.id,chips:null,until:kept?.until??0,mine:null,reading:null};
      people.set(q.id,q);
      read(q);
    },
    leave(p){people.delete(p.id);},
    forget(id){
      people.delete(id);writes.delete(id);
      return pending.delete(id);
    },
    message(p,m,now){
      const q=people.get(p.id);
      if(!q || p.watcher || pending.has(q.id))return false;
      if(m.t==="read"){read(q);return false;}
      const last=rounds[m.id];
      // A waking socket may already have a balance read in flight. GameHost
      // runs the stake after that read. The bank checks funds at debit time.
      if(now<q.until || m.serial!==(last?.serial??0) || last && now<last.at+R.length(last))return false;
      for(const j of pending.values())if(j.cabinet===m.id && j.t==="stake")return false;
      issue({t:"stake",id:q.id,venue,cabinet:m.id,path:m.path,sid:crypto.randomUUID(),op:1,hold:0,want:m.bet});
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
      const {id,sid,cabinet}=job,game=R.byId.get(cabinet),last=rounds[cabinet];
      const round=R.spin(game,last?.pool??game.seed,job.want,(last?.serial??0)+1,now,undefined,job.path);
      rounds[cabinet]=round;
      const until=now+R.length(round);
      if(q){q.until=until;q.mine=cabinet;}
      writes.set(id,{until});
      issue({t:"cash",id,venue,sid,op:1,stack:round.win});
      return true;
    },
    accountWrites(){const changes=[...writes];writes.clear();return changes;},
    stateFor(p){
      const q=people.get(p.id);
      return {rounds,chips:q?.chips,until:q?.until,mine:q?.mine,pending:pending.get(p.id)?.t};
    },
    save:()=>({rounds:{...rounds},pending:[...pending.values()]}),
    restore(data){
      Object.assign(rounds,data.rounds);
      for(const job of data.pending)issue(job);
    },
    wakeAt:now=>pending.size?now+5000:0,
    step:()=>false,running:()=>false
  };
};
export const slots={id:"slots",version:1,code:7,venues:["aquarium"],create,parse,
  watchers:true,accounts:true,durable:true,keepMs:Infinity,run:(env,job)=>run(env.DB,job),
  limits:{sockets:64,watchers:32,chars:120},buckets:{pull:{rate:2,burst:4}},bucketOf:()=>"pull"};
