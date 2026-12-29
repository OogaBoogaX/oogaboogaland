// Casino drinks service, shared by the solo lifts and the aquarium Room.
// Only an idle car can be sent for or boarded. The server chooses the car
// and its departure time from the clock, never from a visitor's request.
(()=>{
  "use strict";
  const scope=typeof window==="undefined"?globalThis:window,BL=scope.BL=scope.BL||{};
  const period=210000,up=124000,board=5000,lead=15000;
  // A negative time is the earlier call for an empty car. A positive
  // time leaves five seconds to walk from the fork onto its deck.
  const windowAt=now=>{
    const base=Math.floor((now+2000)/period)*period;
    const at=now<base+up-2000?base:base+up;
    if(now<=at+400)return at;
    const next=at===base?base+up:base+period;
    return now>=next-lead && now<next-lead+2000?-next:0;
  };
  const choose=(slot,free,first,second)=>{
    const floor=Math.abs(slot)%period===up?2:0;
    const here=(first===floor?1:0)|(second===floor?2:0);
    if(slot<0 && (free&here))return null;
    const available=slot<0?free:free&here;
    if(!available)return null;
    const start=slot<0?-slot-lead:slot+board;
    return {car:available&2?1:0,to:slot<0?floor:2-floor,start};
  };
  BL.pokerService=Object.freeze({period,up,board,windowAt,choose});
})();
