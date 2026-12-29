import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../src/high-rollers.js";
const M=globalThis.BL.rollerMotion;
const {bounds,outline,lift,deck:{lanes,crossAisles,centerZ,pokerX,rowGap,blackjackX}}=globalThis.BL.pokerTreasuryLayout;
const player=(id,x=lift.x,y=0,z=lift.floorExitZ)=>({id,x,y,z,body:"Ooga",zone:"emberden"});
test("100k includes live stacks once, excludes pots and retries a racing cash-out",async()=>{
  const row={chips:99999,play:"{}",revision:1};
  const env={DB:{prepare:()=>({bind:()=>({first:async()=>({...row})})})},GAMES:{
    idFromName:name=>name,get:name=>({ownedStack:async(key,id,sid)=>{
      assert.equal(key,name);assert.equal(id,7);assert.equal(sid,"abc");
      return name==="poker:table-2:v1"?1500:500;
    }})
  }};
  assert.equal(await R.qualifies(env,7),false);
  row.chips=100000;assert.equal(await R.qualifies(env,7),true);
  row.play=JSON.stringify({"poker:table-2:v1":{sid:"abc",chips:8000},"blackjack:blackjack-1:v1":{sid:"abc",chips:6000}});
  row.chips=97999;assert.equal(await R.qualifies(env,7),false);
  row.chips++;assert.equal(await R.qualifies(env,7),true);
  env.GAMES.get=()=>({ownedStack:async()=>{row.revision++;row.play="{}";row.chips=99999;return 10000;}});
  assert.equal(await R.qualifies(env,7),false);
  // One whose chair upstairs is kept since their page went comes back to it with what they have left; a hall chair is no pass.
  let until=9e12;
  Object.assign(row,{chips:10,play:JSON.stringify({"poker:hr-p2:v1":{sid:"abc"}})});
  env.GAMES.get=name=>({ownedStack:async()=>500,seatKept:async(key,id)=>key===name && id===7?until:0});
  assert.equal(await R.qualifies(env,7),true);
  until=0;assert.equal(await R.qualifies(env,7),false);
  until=9e12;row.play=JSON.stringify({"poker:table-2:v1":{sid:"abc"}});
  assert.equal(await R.qualifies(env,7),false);
});
test("lift calls coalesce, seats are exclusive and a visit survives losing chips until return",()=>{
  const s=R.fresh(),players=new Map();
  const p=player(1),start=1000;
  assert.match(R.request(s,p,0,false,start),/100,000/);
  assert.equal(s.trip,null);
  assert.equal(R.near(player(1,-10),0),false);
  for(let i=1;i<=4;i++){
    const r=player(i);
    players.set(i,r);
    assert.equal(R.request(s,r,0,true,start+i),"");
    assert.ok(R.guest(s,i));
    assert.ok(R.controlled(s,i));
    assert.ok(R.request(s,r,0,true,start+i));
  }
  assert.equal(new Set(s.trip.riders.map(r=>r.dx+"/"+r.dz)).size,4);
  assert.match(R.request(s,player(5),0,true,start+6),/full/);
  const restored=structuredClone(s),trip=restored.trip;
  const pose={},mid=trip.close+3750;
  M.cabin(trip,mid,pose);assert.equal(pose.y,M.height/2);assert.equal(pose.open,0);
  for(const rider of trip.riders){
    M.rider(trip,rider,mid,pose);assert.equal(pose.y,M.height/2);
    assert.equal(pose.x,lift.x+rider.dx);
  }
  const first=trip.riders[0];first.walkX=lift.x-.4;first.walkZ=lift.z+.6;
  R.disconnect(restored,2,mid);
  R.advance(restored,players,trip.end);
  assert.equal(restored.floor,9.9);
  const guest=players.get(1);
  assert.equal(guest.x,first.walkX);assert.equal(guest.z,first.walkZ);assert.ok(R.guest(restored,1));
  guest.z=lift.deckExitZ;
  assert.equal(R.request(restored,guest,9.9,false,trip.end),"");
  const returning=restored.trip.riders[0];
  R.advance(restored,players,restored.trip.end);
  assert.equal(guest.y,0);assert.equal(guest.z,lift.z+returning.dz);assert.equal(R.guest(restored,1),undefined);
  assert.match(R.request(restored,guest,0,false,trip.end+14000),/100,000/);
  R.advance(restored,players,mid+30000);
  assert.equal(R.guest(restored,2),undefined);
  assert.equal(R.delay(restored,mid+30000),Infinity);
});
test("four riders keep their boarding coordinates through roster changes and share the cabin height",()=>{
  const s=R.fresh(),pose={},car={},players=new Map();
  for(let i=0;i<4;i++){
    const p=player(i+1,lift.x+(i%2?1.25:-1.55),0,lift.z+(i<2?-1.34:1.32));
    players.set(p.id,p);
    assert.ok(M.cabinClear(p.x,p.z));
    assert.equal(R.request(s,p,0,true,1000+70*i),"");
  }
  let last=0;
  for(let t=1280;t<s.trip.end;t+=33){
    if(t===1280+33*60){
      R.disconnect(s,2,t);
      assert.ok(R.passenger(s,2) && R.guest(s,2).until>t);
      assert.ok(R.exitTrip(s,players.get(3),s.trip.close,t));
    }
    const trip=structuredClone(s.trip);
    M.cabin(trip,t,car);
    assert.ok(car.y>=last && car.y<=M.height);
    last=car.y;
    for(const r of trip.riders){
      M.rider(trip,r,t,pose);
      const p=players.get(r.id);
      assert.deepEqual([pose.x,pose.y,pose.z],[p.x,car.y,p.z]);
    }
  }
  assert.equal(s.trip.riders.length,3);
  R.advance(s,players,s.trip.end);
  assert.equal(s.floor,M.height);
});
test("the lower guard grips and shuts the gate on the shared clock before the car moves",()=>{
  const s=R.fresh(),t=1000,pose={};
  R.request(s,player(1),0,true,t);
  const trip=s.trip;
  M.cabin(trip,t+100,pose);assert.ok(pose.grab>0);assert.equal(pose.gate,1);
  M.cabin(trip,t+500,pose);assert.equal(pose.grab,1);assert.ok(pose.gate<1 && pose.gate>0);assert.equal(pose.y,0);
  const checkDeparture=trip=>{
    const departure=trip.close+M.doors;
    M.cabin(trip,departure-1,pose);assert.ok(pose.gate>0);assert.equal(pose.y,0);
    M.cabin(trip,departure,pose);assert.equal(pose.gate,0);assert.equal(pose.y,0);
    M.cabin(trip,departure+1,pose);assert.equal(pose.gate,0);assert.ok(pose.y>0);
    return pose.y;
  };
  const rising=checkDeparture(trip);
  M.rider(trip,trip.riders[0],trip.close+M.doors+1,pose);assert.equal(pose.y,rising);
  assert.match(R.request(s,player(3),0,true,trip.close+M.doors),/call the lift back/);
  const call=R.fresh();R.request(call,player(2,lift.x,M.height,lift.deckExitZ),M.height,true,t);
  M.cabin(call.trip,t+500,pose);assert.equal(pose.grab,1);assert.ok(pose.gate<1 && pose.gate>0);
  checkDeparture(call.trip);
});
test("the landing guard presses once for a lower call, including a queued return",()=>{
  const s=R.fresh(),caller=player(9),rider=player(1),players=new Map([[1,rider],[9,caller]]);
  s.floor=M.height;
  R.request(s,caller,0,false,400);assert.equal(s.trip,null);
  R.request(s,caller,0,true,500);assert.equal(s.trip.lowerCallAt,500);
  R.request(s,caller,0,true,700);assert.equal(s.trip.lowerCallAt,500);
  R.advance(s,players,s.trip.end);
  R.request(s,rider,0,true,20000);const queuedAt=s.trip.close+1500;
  R.request(s,caller,0,true,queuedAt);R.request(s,caller,0,true,queuedAt+250);
  assert.equal(s.calls.length,1);assert.equal(s.calls[0].at,queuedAt);
  R.advance(s,players,s.trip.end);
  assert.equal(s.trip.to,0);assert.equal(s.trip.lowerCallAt,queuedAt);
});
test("the fixed lift front admits a body only through the open cutout below the lintel",()=>{
  const face=lift.z+lift.half,r=.32,h=1.75;
  for(const dir of [-1,1]){
    const cross=(dx,y,gate=1)=>M.frontClear(lift.x+dx,face-dir,lift.x+dx,face+dir,y,h,r,gate);
    assert.ok(cross(0,0));assert.ok(cross(-.8,0,.55));
    assert.equal(cross(0,0,0),false);assert.equal(cross(0,0,.55),false);
    for(const dx of [-1.6,1.1])assert.ok(cross(dx,0));
    for(const dx of [-lift.doorHalf+r-.01,M.gateEdge-r+.01,1.3,2])assert.equal(cross(dx,0),false);
    for(const y of [lift.doorTop-h+.01,4.5,M.height-.01])assert.equal(cross(0,y),false);
    assert.ok(cross(0,M.height));assert.ok(cross(3,5));
  }
  assert.equal(M.frontClear(lift.x-4,face-.1,lift.x+4,face-.1,6,h,r,0),false);
  assert.equal(M.frontClear(lift.x-4,face-2,lift.x+4,face+2,6,h,r,0),false);
});
test("both vacant landings guard the full curved cabin but allow a step back out",()=>{
  for(const floor of [0,M.height]){
    const away={floor:M.height-floor},outside=player(1,lift.x,floor,floor?lift.deckExitZ:lift.floorExitZ);
    const dz=floor?-2.6:2.6,edge=lift.cabinHalfAt(dz);
    for(const [x,z] of [[0,dz],[3,0],[-3,0],[edge-.01,dz],[-edge+.01,dz]]){
      const inside=player(1,lift.x+x,floor,lift.z+z);
      assert.equal(R.vacantEntry(away,outside,inside,1000),true);
      assert.equal(R.vacantEntry(away,inside,outside,1000),false);
      assert.equal(R.vacantEntry({floor},outside,inside,1000),false);
    }
    for(const x of [edge+.01,-edge-.01])
      assert.equal(R.vacantEntry(away,outside,player(1,lift.x+x,floor,lift.z+dz),1000),false);
  }
});
test("the upper exit opens at docking and the rope closes before descent",()=>{
  const {z,west,middle,east}=M.stanchion,pose={},start=1000;
  for(const boarding of [0,M.board]){
    const trip={from:0,to:M.height,start,close:start+boarding},dock=trip.close+M.doors+M.travel;
    M.cabin(trip,dock-900,pose);assert.ok(pose.y<M.height && pose.ropeClosed>0 && pose.ropeClosed<1);assert.equal(pose.ropeGrip,1);
    const outside=player(1,lift.x,M.height,lift.deckExitZ),inside=player(1,lift.x,M.height,lift.z);
    assert.equal(R.vacantEntry({trip},outside,inside,dock-1),true);
    assert.equal(R.vacantEntry({trip},outside,inside,dock),false);
    M.cabin(trip,dock,pose);assert.equal(pose.y,M.height);assert.equal(pose.ropeClosed,0);assert.equal(pose.ropeWalk,0);
    assert.equal(M.ropeClear(0,z,.3,pose.ropeClosed),true);
    for(const x of [west,middle,(middle+east)/2,east])assert.equal(M.ropeClear(x,z,.3,pose.ropeClosed),false);
    trip.from=M.height;trip.to=0;
    M.cabin(trip,start+80,pose);assert.ok(pose.ropeYaw>Math.PI/2);assert.equal(pose.ropeClosed,0);
    M.cabin(trip,start+(boarding?2400:750),pose);
    assert.equal(pose.ropeGrip,1);assert.equal(pose.y,M.height);assert.equal(pose.ropeYaw,Math.PI/2);
    assert.ok(pose.ropeClosed>0 && pose.ropeClosed<1);
    const latch=pose.latchAt;
    M.cabin(trip,latch,pose);assert.equal(pose.ropeClosed,1);assert.ok(pose.ropeRoll<0);
    M.cabin(trip,latch+140,pose);assert.ok(pose.ropeSway>0);assert.equal(pose.ropeWalk,1);
    M.cabin(trip,trip.close+M.doors,pose);assert.equal(pose.ropeClosed,1);assert.equal(pose.y,M.height);
    assert.equal(M.ropeClear(0,z,.3,pose.ropeClosed),false);
    M.cabin(trip,dock,pose);assert.equal(pose.ropeClosed,1);assert.equal(pose.ropeWalk,2);assert.equal(pose.ropeGrip,0);
    assert.equal(pose.ropeYaw,Math.PI);assert.ok(Math.abs(pose.ropeSway)<1e-9);
  }
});
test("all three guards walk without pauses through every corner of a full patrol",()=>{
  const {guards}=R.fresh(),lap=M.PERIOD,turn=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  assert.equal(guards.length,3);
  for(const [index,g] of guards.entries()){
    const start=M.patrol(g,index,0,{}),p={},step=250;
    let last=start;
    for(let t=step;t<=lap+step;t+=step){
      M.patrol(g,index,t,p);
      const distance=Math.hypot(p.x-last.x,p.z-last.z);
      assert.ok(p.moving && distance>=M.WALK*step*.98 && distance<=M.WALK*step+1e-8);
      // Corners are bends: never more than a few degrees a quarter second, on the open floor and off the tables' carpets
      // and out of the couch's view.
      assert.ok(turn(p.face,last.face)<.25,`turns ${turn(p.face,last.face)} at ${p.x},${p.z}`);
      assert.ok(M.open(p.x,p.z) && !M.inView(p.x,p.z));
      for(const c of outline.carpets)assert.ok(((p.x-c.x)/(c.a+.3))**2+((p.z-c.z)/(c.b+.3))**2>=1,`on a table's carpet at ${p.x},${p.z}`);
      last={...p};
    }
    M.patrol(g,index,lap,p);
    assert.ok(Math.hypot(p.x-start.x,p.z-start.z)<1e-8);
  }
});
test("low intruders can evade, three guards reserve only one target, recovery survives a wake and clears the pane",()=>{
  const s=R.fresh(),p=player(7,0,22,-30),players=new Map([[7,p]]);
  R.visit(s,p,false,1000);assert.equal(s.chase.length,0);
  p.y=9.9;p.z=-54;
  R.visit(s,p,false,1000);R.advance(s,players,1100);
  assert.equal(s.catch,null);
  p.z=outline.back-2;R.leave(s,p.id);R.advance(s,players,1200);
  assert.equal(s.catch,null);assert.equal(R.delay(s,1200),Infinity);
  s.guards[1].phase=0;
  const deadline=2000+M.warningMs;
  ({x:p.x,z:p.z}=M.patrol(s.guards[0],0,deadline));
  R.visit(s,p,false,2000);
  R.advance(s,players,2000);R.advance(s,players,deadline-1);
  assert.equal(s.catch,null);assert.equal(s.guards[0].target,0);
  R.advance(s,players,deadline);
  const held=s.catch;assert.equal(held.id,7);
  const pose={},late={};
  R.advance(s,players,held.release);assert.ok(s.guards.every(g=>g.patrol));
  M.caught(held,held.release,pose);
  assert.deepEqual([pose.x,pose.z],[0,-42.2]);
  R.disconnect(s,p.id,held.release+1);
  const restored=structuredClone(s);
  M.caught(restored.catch,held.impact,late);M.caught(held,held.impact,pose);
  assert.deepEqual(late,pose);assert.equal(late.y,held.paneY);
  R.advance(restored,players,held.impact);assert.ok(restored.pane.broken);
  const event=restored.pane.event;
  R.advance(restored,players,held.land);
  assert.equal(restored.pane.event,event);
  M.caught(held,held.land+500,pose);assert.equal(pose.tilt,Math.PI/2);assert.ok(pose.down);assert.equal(pose.daze,1);
  M.caught(held,held.end-M.UP-1,pose);assert.equal(pose.tilt,Math.PI/2);
  R.advance(restored,players,held.end);
  assert.deepEqual([p.x,p.y,p.z,p.tilt],[4.5,0,-26,0]);
  assert.equal(restored.catch,null);
  const bystander=player(8,4.1,15.7,-27);players.set(8,bystander);
  R.advance(restored,players,restored.pane.repair);assert.ok(restored.pane.broken);
  bystander.z=-20;R.advance(restored,players,restored.pane.repair);
  assert.equal(restored.pane.broken,false);
  assert.equal(R.delay(restored,held.end+30000),Infinity);
});

test("an intruder hovering over the deck is chased after five seconds, beamed up to from under it, and dragged to the launch spot",()=>{
  // Hover over open floor between the bear and the starboard aisle.
  const s=R.fresh(),p=player(9,lanes[3]-1.8,15,-55),players=new Map([[9,p]]);
  R.visit(s,p,false,1000);assert.equal(s.chase.length,1);
  assert.equal(R.warningUntil(s,9),6000);
  R.advance(s,players,1000);R.advance(s,players,5999);assert.equal(s.catch,null);
  assert.ok(s.guards.every(g=>!g.target));
  R.advance(s,players,6000);assert.equal(s.catch,null);assert.equal(s.guards[0].target||s.guards[1].target,9);
  for(let t=6250;t<22000 && !s.catch;t+=250)R.advance(s,players,t);
  const a=s.catch;assert.equal(a.id,9);assert.ok(a.beam);assert.deepEqual([a.gx,a.gz],[lanes[3],-55]);
  const pose={};
  M.caught(a,a.start+M.BEAM*1.5,pose);assert.ok(pose.hug && pose.air);assert.equal(pose.gy,15);
  assert.ok(Math.abs(Math.hypot(pose.gx-p.x,pose.gz+55)-M.HUG)<1e-9);assert.ok(Math.abs(pose.gh-Math.atan2(p.x-pose.gx,-55-pose.gz))<1e-9);
  M.caught(a,a.start+M.BEAM*3.5,pose);assert.ok(pose.drag && pose.carry && pose.beamIn);
  assert.deepEqual([pose.gx,pose.gz],[lanes[3],-55]);
  M.caught(a,a.release-1,pose);assert.deepEqual([pose.gx,pose.gz,pose.gh],[0,-42.6,0]);assert.ok(pose.throw>.99);
});

test("the nearest of three perimeter guards beams directly to raised visitors after the warning, returning to a clear aisle",()=>{
  const row=centerZ+rowGap/2;
  for(const [x,h,z] of [[1.7,5.1,-55],[0,.54,centerZ+2],[pokerX,.78,row],[-pokerX,4.84,row],
    [blackjackX,.79,row],[blackjackX,4.84,centerZ-rowGap/2],
    ...outline.loungeSolids.map(b=>[b.x,.54,b.z])]){
    for(const side of [0,1,2]){
      const s=R.fresh(),p=player(9,x,M.height+h,z),players=new Map([[9,p]]);
      const start=1000,now=start+M.warningMs;
      const phase=now-M.loopTime(lanes[0],crossAisles[2]);
      s.guards[side].phase=phase;
      s.guards[(side+1)%3].phase=now-M.loopTime(lanes[4],crossAisles[0]);
      s.guards[(side+2)%3].phase=now-M.loopTime(lanes[4],crossAisles[2]);
      R.visit(s,p,false,start);R.advance(s,players,now-1);assert.equal(s.catch,null);
      const expected=s.guards.map((g,i)=>({...M.patrol(g,i,now)}));
      const dist=at=>Math.hypot(at.x-x,at.z-z),index=expected.reduce((best,at,i)=>dist(at)<dist(expected[best])?i:best,0);
      R.advance(s,players,now);
      const a=s.catch,pose={};
      assert.ok(a?.beam);assert.equal(a.guard,index);assert.equal(a.id,p.id);
      assert.deepEqual([a.gx,a.gz],[expected[index].x,expected[index].z]);
      assert.ok(s.guards.every((g,i)=>i===index || g.patrol));
      M.caught(a,now+M.BEAM*2.5,pose);
      assert.ok(pose.hug && pose.carry);assert.deepEqual([pose.x,pose.y,pose.z],[x,p.y,z]);
      M.caught(a,now+M.BEAM*3.5,pose);
      assert.ok(pose.drag && pose.beamIn);assert.equal(pose.gy,M.height);
      assert.ok(pose.gz>row+4);
      M.caught(a,a.release,pose);assert.deepEqual([pose.x,pose.z],[0,-42.2]);
      R.advance(s,players,a.impact);assert.ok(s.pane.broken);
    }
  }
});

test("a cancelled boarding frees only its own place and an abandoned hold releases control",()=>{
  const s=R.fresh(),a=player(1),b=player(2),c=player(3);
  for(const p of [a,b])assert.equal(R.request(s,p,0,true,1000),"");
  R.disconnect(s,a.id,1200);
  assert.equal(R.guest(s,a.id),undefined);
  assert.equal(R.request(s,c,0,true,1300),"");
  assert.notEqual(R.passenger(s,b.id).slot,R.passenger(s,c.id).slot);
  R.advance(s,new Map([[2,b],[3,c]]),s.trip.end);
  const deadline=15000+M.warningMs, intruder=player(4,0,9.9,0);
  ({x:intruder.x,z:intruder.z}=M.patrol(s.guards[0],0,deadline));
  R.visit(s,intruder,false,15000);
  R.advance(s,new Map([[4,intruder]]),15000);R.advance(s,new Map([[4,intruder]]),deadline);
  assert.ok(s.catch);
  R.disconnect(s,4,deadline+500);
  assert.equal(s.catch,null);assert.equal(R.delay(s,deadline+500),Infinity);
  assert.equal(s.pane.broken,false);
});

test("guards reach the outside aisles without crossing a table, including after a room restart",()=>{
  const centers=[blackjackX,-pokerX,pokerX],rows=[centerZ-rowGap/2,centerZ+rowGap/2];
  for(const x of [lanes[0],lanes[1],lanes[3],lanes[4]])for(const z of rows){
    let state=R.fresh();
    const p=player(1,x,9.9,z),players=new Map([[1,p]]);
    R.visit(state,p,false,0);
    for(let t=125;t<15000 && !state.catch;t+=125){
      if(t===1250)state=structuredClone(state);
      R.advance(state,players,t);
      for(const g of state.guards)for(const row of rows)for(const center of centers){
        assert.ok(Math.abs(g.z-row)>(center===blackjackX?3.8:2.55) || Math.abs(g.x-center)>(center===blackjackX?2.55:3.8));
      }
    }
    assert.equal(state.catch?.id,1);
    const pose={},a=state.catch;
    for(let t=a.start;t<a.release;t+=100){
      M.caught(a,t,pose);
      for(const row of rows)for(const center of centers){
        assert.ok(Math.abs(pose.z-row)>(center===blackjackX?3.8:2.55) || Math.abs(pose.x-center)>(center===blackjackX?2.55:3.8));
      }
    }
  }
});
test("the lead and flanking guards stay clear of the side lounges when chasing along the cross aisle",()=>{
  assert.equal(outline.loungeSolids.filter(b=>!b.oval).length,4);
  assert.equal(outline.loungeSolids.filter(b=>b.oval).length,4);
  for(const [lane,x] of [[lanes[0],-39.2],[lanes[4],27.2]]){
    const s=R.fresh(),p=player(1,x,M.height,-51.8),players=new Map([[p.id,p]]);
    R.visit(s,p,false,0);
    // One guard level with the visitor and two approaching the end of the table.
    s.guards=[p.z,centerZ,centerZ-2.95].map(z=>({x:lane,z,patrol:false}));
    for(let t=M.warningMs;t<M.warningMs+4000 && !s.catch;t+=125){
      R.advance(s,players,t);
      for(const g of s.guards)for(const b of outline.loungeSolids){
        assert.ok(Math.abs(g.x-b.x)>=b.w || Math.abs(g.z-b.z)>=b.d);
      }
    }
    assert.equal(s.catch?.id,p.id);assert.equal(s.catch.beam,false);
  }
});
test("deck admission reaches the glass on both wings",()=>{
  for(const [x,direction,z] of [[bounds.x0-2,-1,-62.5],[bounds.x1+2,1,-62.5],
    [outline.extents.x0,-1,centerZ],[outline.extents.x1,1,centerZ]]){
    const p=player(1,x-direction*.02,M.height,z),s=R.fresh();
    assert.ok(R.deck(p));R.visit(s,p,true,0);assert.ok(R.guest(s,p.id));
    p.x=x+direction*.02;assert.equal(R.over(p),false);
  }
});
test("the bay, both curved wings and the vault share one mitred wall line",()=>{
  assert.ok(Math.abs(outline.back+79.1)<1e-8);
  const {wings:[bar,booth],sofa,couches}=outline;
  const front=couches.find(c=>c.front);
  assert.equal(front.x,0);
  assert.ok(front.z>crossAisles[0] && front.z<centerZ);
  assert.equal(front.yaw,Math.PI);
  const table=outline.loungeSolids.find(b=>b.oval && b.x===front.x);
  assert.ok(table.z-table.d>crossAisles[0]+.8 && table.z+table.d<front.z);
  assert.equal(booth.x,pokerX);
  assert.equal(bar.z,outline.stageZ);
  assert.equal(booth.z,outline.stageZ);
  assert.equal(sofa.z,outline.stageZ-.37);
  assert.ok(sofa.x<bar.x && bar.x<0);
  const sofaGap=bar.x-bar.w-(sofa.x+2.17),stageGap=-6.15-(bar.x+bar.w);
  assert.ok(sofaGap>0 && Math.abs(sofaGap-stageGap)<1e-8);
  const west=outline.clearance(sofa.x-2.17,sofa.z-1.15);
  const east=outline.clearance(booth.x+2.76,booth.z-1.52);
  assert.ok(Math.abs(west-east)<.01);
  for(const w of [...outline.wings,sofa,...outline.loungeSolids]){
    for(const x of [w.x-w.w,w.x+w.w])for(const z of [w.z-w.d,w.z+w.d])assert.ok(outline.inside(x,z));
  }
  for(const edge of [-26.8,17]){
    assert.ok(outline.inside(edge-Math.sign(edge)*.02,outline.stageZ));
    assert.ok(!outline.inside(edge+Math.sign(edge)*.02,outline.stageZ));
  }
  assert.ok(M.overDeck(0,M.height,outline.back+.02));
  assert.ok(!M.overDeck(0,M.height,outline.back-.02));
  assert.ok(!M.overDeck(bounds.x0,M.height,bounds.z0));
  for(let i=1;i<outline.outer.length;i++){
    const [x,z]=outline.outer[i-1],[u,v]=outline.outer[i],dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
    const [a,b]=outline.inner[i];
    assert.ok(Math.abs(((b-z)*dx-(a-x)*dz)/len-1.5)<1e-8);
    const k=.01/len,m=(x+u)/2,n=(z+v)/2;
    assert.ok(M.overDeck(m-k*dz,M.height,n+k*dx));
    assert.ok(!M.overDeck(m+k*dz,M.height,n-k*dx));
  }
});
test("a saved state carries the deck's layout, so an older deploy's is dropped",()=>{
  assert.equal(R.fresh().layout,R.LAYOUT);
  assert.ok(Number.isSafeInteger(R.LAYOUT) && R.LAYOUT>1);
});

test("the pursuit covers both flanks of a moving Ooga and only one guard grabs",()=>{
  const p=player(19,-7,M.height,centerZ),players=new Map([[p.id,p]]),s=R.fresh();
  R.visit(s,p,false,0);
  s.guards=[[-14,centerZ],[-1,centerZ-3.85],[-2,centerZ+3.95]].map(([x,z])=>({x,z,patrol:false}));
  let surrounded=false;
  for(let t=M.warningMs;t<12000 && !s.catch;t+=125){
    p.x=-7+.002*Math.min(1600,t-M.warningMs);
    R.advance(s,players,t);
    if(s.catch)break;
    const angles=s.guards.map(g=>Math.atan2(g.z-p.z,g.x-p.x)).sort((a,b)=>a-b);
    if(Math.max(angles[1]-angles[0],angles[2]-angles[1],2*Math.PI+angles[0]-angles[2])<Math.PI)surrounded=true;
    for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){
      const a=s.guards[i],b=s.guards[j];
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=1.72-1e-8);
    }
  }
  assert.ok(surrounded);assert.equal(s.catch?.id,p.id);
  assert.equal(s.chase.length,0);assert.equal(s.guards.filter(g=>!g.patrol).length,1);
});

test("guards sharing a patrol phase start the next pursuit in distinct clear positions",()=>{
  const p=player(19,pokerX,M.height,outline.stageZ+4.5),s=R.fresh();
  const players=new Map([[p.id,p]]);
  R.visit(s,p,false,1000);
  // Two guards returning to the same aisle after the previous catch can be in phase.
  for(const g of s.guards)g.phase=1000;
  for(let now=1000+M.warningMs;now<1000+M.warningMs+1500;now+=125){
    R.advance(s,players,now);
    assert.ok(s.guards.every(g=>!g.patrol && g.target===p.id));
    for(let i=1;i<s.guards.length;i++)for(let j=0;j<i;j++){
      const a=s.guards[i],b=s.guards[j];
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=1.72-1e-8);
    }
  }
});

test("a stationary visitor on either side of the quartet or behind it is caught",()=>{
  for(const [x,z,rise] of [[0,-78,0],[9,-76,0],[6,-70,0],[-8,-70,0],[8,-73,0],[4,-77.5,0],[0,-70,3],[4,-77.5,3]]){
    const p=player(19,x,M.height+rise,z),s=R.fresh(),players=new Map([[p.id,p]]);
    R.visit(s,p,false,0);
    for(let t=M.warningMs;t<=M.warningMs+20000 && !s.catch;t+=125)R.advance(s,players,t);
    assert.equal(s.catch?.id,p.id,`visitor at ${x}, ${z} (+${rise})`);
    assert.equal(s.catch.beam,Boolean(rise));
    if(rise)assert.deepEqual([s.catch.gx,s.catch.gz],[x,z]);
    // The ankle drag also takes a clear aisle back past the musicians.
    const path=s.catch.path;
    for(let i=1;i<path.length;i++){
      const [ax,az]=path[i-1],[bx,bz]=path[i];
      for(let k=0;k<=10;k++){
        const u=ax+(bx-ax)*k/10,v=az+(bz-az)*k/10;
        assert.ok((u/6.47)**2+((v-outline.stageZ)/3.02)**2>=1);
      }
    }
  }
});
