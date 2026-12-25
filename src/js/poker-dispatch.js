// Station 21. Pure exhibit arithmetic. No money, background mining or writes to the room.
(() => {
  "use strict";
  const BL=window.BL, L=BL.pokerLedger, {edge,cab,pitch,tailZ,aisle,origin,diversions}=BL.pokerRailway;
  const subsidy=h=>Math.floor(5e9/2**Math.floor(h/210000));
  // Rebuild Bitcoin's first 80-byte header from the Genesis room fields.
  // One candidate per click. Display the digest in block explorer byte order.
  const genesisHash=nonce=>{
    const header=new Uint8Array(80),fields=new DataView(header.buffer);
    const root="4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b";
    fields.setUint32(0,1,true);
    for(let i=0;i<32;i++)header[67-i]=parseInt(root.slice(i*2,i*2+2),16);
    fields.setUint32(68,1231006505,true);
    fields.setUint32(72,0x1d00ffff,true);
    fields.setUint32(76,nonce,true);
    const hash=BL.lifehash.sha256;
    return Array.from(hash(hash(header)).reverse(),n=>n.toString(16).padStart(2,"0")).join("");
  };
  const genesisTarget="00000000ffff"+"0".repeat(52);
  const issued=h=>{
    let sats=0;
    for(let n=0;n<=h && subsidy(n);n+=210000)sats+=subsidy(n)*Math.min(210000,h-n+1);
    return sats/1e8;
  };
  // Car 1. Fill the chutes in the visitor's order from the year's receipts until the tray is empty.
  const pour=order=>{
    const {receipts,lines}=L.tokens(),given=lines.map(()=>0);
    let left=receipts;
    for(const i of order){
      const n=Math.min(left,lines[i]-given[i]);given[i]+=n;left-=n;
    }
    return {given,left};
  };
  // Car 6. Every rate moved by `points` on all the debt at once. How far prices follow is a drawing, not a forecast.
  const rates=points=>{
    const prices=.62-.12*points;
    return {owed:L.deficit+L.debt*points/100,prices,calm:prices<=.4};
  };
  // Car 7. Three one-year bills to sell. The price falls by $2 until three lenders are in, and all pay the last price.
  const lenders=[["Ada",96],["Fig",94],["Flint",90]];
  const auction=bid=>{
    for(let price=100;;price-=2){
      const buyers=lenders.filter(l=>l[1]>=price).map(l=>l[0]),won=buyers.length<3 && bid>=price;
      if(won)buyers.push("You");
      if(buyers.length===3)return {price,won,buyers};
    }
  };
  // Car 9. Four fixes, each left alone, done a little or done a lot, and what a year of it saves. Nine members each want
  // one and hate another. A game, not a forecast: a member refuses deep cuts to what they hate, and forgives a little of
  // it, or a deep change to something else, once for each step the bill takes toward what they want.
  const spent=id=>L.lines.find(l=>l.id===id).amount,health=spent("medicare")+spent("health");
  const sizes=[[0,.05*L.receipts,.1*L.receipts],[0,.1*spent("military"),.5*spent("military")],
    [0,.1*spent("security"),L.security.share*spent("security")],[0,.1*health,.25*health]];
  const members=[[0,1],[0,1],[0,3],[1,0],[1,2],[1,2],[2,0],[2,0],[2,3]];
  const bill=levels=>{
    const votes=members.map(([want,hate])=>{
      let asks=levels[hate];
      for(let i=0;i<4;i++)if(i!==want && i!==hate && levels[i]===2)asks++;
      return levels[hate]<2 && asks<=levels[want];
    });
    return {votes,yes:votes.filter(v=>v).length,saves:levels.reduce((sum,n,i)=>sum+sizes[i][n],0)};
  };
  // Ada's six stamps, each with the car that tests it.
  const stamps=[["Cut the military",5],["Cut the waste",4],["Tax more",8],["Lower rates",6],["Pay it off",2],["Vote them out",9]];
  // The cord in car 12. What each car's fix hangs on it: the furthest it can be set, its name at a setting, and the few
  // letters that fit its tag. The ticket keeps the setting plus one, so zero is a fix left off.
  const steps=v=>(v>6?"up ":"down ")+Math.abs(v-6)/2,signed=v=>(v>6?"+":v<6?"−":"")+Math.abs(v-6)/2+" PT";
  const clips=[null,
    {max:0,name:()=>"Spend only what comes in",tag:()=>"NO LOAN"},
    {max:0,name:()=>"Pay off the old loans",tag:()=>"PAY"},
    {max:2,name:v=>["Raise the payroll tax","Trim every benefit","Leave Social Security alone"][v],tag:v=>["TAX","TRIM","WAIT"][v]},
    {max:30,name:v=>v?"Cut health by "+v+"%":"Leave health alone",tag:v=>v?"−"+v+"%":"KEEP"},
    {max:10,name:v=>v?"Cut the military by "+v*10+"%":"Leave the military alone",tag:v=>v?"−"+v*10+"%":"KEEP"},
    {max:12,name:v=>v===6?"Leave rates alone":"Move rates "+steps(v)+(Math.abs(v-6)===2?" point":" points"),tag:signed},
    {max:0,name:()=>"Sit out the auction",tag:()=>"SIT OUT"},
    {max:20,name:v=>v?"Raise every tax by "+v+"%":"Leave taxes alone",tag:v=>v?"+"+v+"%":"KEEP"},
    {max:0,name:()=>"Vote them all out",tag:()=>"ALL OUT"},
    {max:10,name:v=>v?"Let prices rise "+v+"% a year":"Hold prices still",tag:v=>v?"+"+v+"%":"STILL"},
    {max:0,name:()=>"Leave the money alone",tag:()=>"HANDS OFF"}];
  // Take a saved cord back only as far as the cars can set it.
  const unclip=saved=>clips.map((c,i)=>c && Array.isArray(saved) && Number.isInteger(saved[i]) && saved[i]>0 && saved[i]<=c.max+1?saved[i]:0);
  // Ten years with the clips held throughout, and car 9's nine members on the taxes and cuts among them. The Fed's rates,
  // a sale, an election and prices are not theirs to vote on. A friend on each footplate brings one more vote. Cars 2, 7,
  // 9, 10 and 11 move nothing: an old loan paid with a new one, a bill someone else buys, the same voters, prices that
  // lift both sides of the books, and a rule Washington does not set.
  const cord=(hung,helpers=0,path=null)=>{
    const at=i=>hung[i]-1,grade=(amount,little)=>amount<=0?0:amount<=little+.01?1:2;
    const raised=at(3)===0?L.security.raise():0,trim=at(3)===1?L.security.trim():0;
    const tax=Math.max(0,at(8))/100+raised/L.receipts,care=health*Math.max(0,at(4))/100,arms=spent("military")*Math.max(0,at(5))/10;
    const levels=[grade(tax*L.receipts,sizes[0][1]),grade(arms,sizes[1][1]),grade(trim,sizes[2][1]),grade(care,sizes[3][1])];
    const sum=L.decade({tax,cut:trim+care+arms,balance:at(1)===0,rates:hung[6]?(at(6)-6)/2:0,late:at(3)===2?L.security.wait():0,path});
    // Nothing borrowed means everybody goes short by whatever the other clips leave.
    if(sum.short)levels[1]=levels[2]=levels[3]=2;
    const vote=bill(levels);
    return {...sum,asks:levels.some(n=>n),yes:Math.min(9,vote.yes+helpers)};
  };
  // "Your fix, answered": the visitor's stamp by itself, at the setting they clipped or the one its car asks about.
  const usual={2:0,4:10,5:10,6:4,8:10,9:0},still={2:"With nothing spare, new loans paid off the old ones.",9:"Nine new members, same voters."};
  const answer=(fix,hung)=>{
    const [name,car]=stamps[fix-1],alone=clips.map(()=>0),on=hung[car]>0,trillions=bn=>"$"+(bn/1000).toFixed(1);
    alone[car]=on?hung[car]:usual[car]+1;
    const plan=L.decade({}).borrowed,ends=cord(alone).borrowed,from=trillions(plan),to=trillions(ends);
    return "You said: "+name.toLowerCase()+". "+(still[car]?still[car]+" Ten years of borrowing stayed at "+from+" trillion.":
      ends===plan?"The setting you clipped changes nothing. Ten years of borrowing stayed at "+from+" trillion.":
      "At "+clips[car].tag(alone[car]-1)+", that alone takes ten years of borrowing from "+from+" to "+to+" trillion.")+(on?"":" You left it off the cord.");
  };
  // The short ride. It always calls at the car that tests the visitor's own fix.
  const express=fix=>[...new Set([1,2,5,6,9,12,...(fix?[stamps[fix-1][1]]:[])])].sort((a,b)=>a-b);
  // The station timetable, one pair of flaps at a time. It ends on the question the whole train answers.
  const flaps=[...L.stops.map(([year,debt])=>[year+" $"+(debt/1000).toFixed(1)+"T",year>L.year?"CBO FORECAST":"DEBT HELD BY THE PUBLIC"]),
    ["CAN YOU STOP","THIS TRAIN?"]];
  const weather=["Cheap hydro","Heat wave","Retarget","Halving","Expensive power"];
  // Five fast shifts. Heat limits productive rigs. Relative difficulty divides the
  // expected share of blocks, and the fee component survives the halving.
  const shift=(round,[power,cooling,rigs,pool,validate],helpers)=>{
    const heat=round===1?2:0,rate=round===4?1.55:1;
    const active=Math.min(rigs,Math.max(0,power-cooling),Math.max(0,cooling*3-heat));
    const difficulty=round>=2?1.25:1,subsidy=round>=3?1.5625:3.125;
    const gross=active*(subsidy+.5)*(pool?.98:1)/difficulty;
    const cost=power*rate*.57+rigs*.16;
    const net=validate===1?gross-cost+helpers*.5:-cost;
    return {active,difficulty,subsidy,net,ok:active>=3 && net>0 && validate===1};
  };
  // Physical footplates. Nearby visitors provide one distinct operator per plate
  // via their ordinary player poses. A visitor cannot operate two at once.
  const staff=(actors,train)=>{
    let mask=0;
    for(const a of actors){
      if(Math.abs(a.y)>.7)continue;
      if(train){
        if(Math.abs(a.x-cab)<1.26 && Math.abs(a.z-pitch)<1.5)mask|=1;
        if(Math.abs(a.x-cab)<1.26 && Math.abs(a.z-8*pitch)<1.5)mask|=2;
      }else{
        const z=a.z-origin,j=Math.round((z-3.4)/6.3);
        if(j>=0 && j<5 && Math.abs(z-3.4-j*6.3)<1.1 && Math.abs(a.x-edge-35.45)<1)mask|=1<<j;
      }
    }
    return mask;
  };
  // The station, bridge and foundry share one floor. Sample every sill crossed,
  // including on diagonals between two different rectangles.
  const gates=[0,2,14,27];
  const clear=(ax,az,bx,bz,r)=>{
    if(ax>cab-5){
      // The vestibule includes the full depth of the cast jamb and sill.
      if(Math.abs(bx-cab)>aisle-r || bz< -2.74+r || bz>tailZ+2.45-r)return false;
      const pad=r+.32,lo=Math.min(az,bz)-pad,hi=Math.max(az,bz)+pad;
      const seam=pitch*(.5+Math.ceil(lo/pitch-.5));
      return seam>hi || Math.max(Math.abs(ax-cab),Math.abs(bx-cab))<=.78-r;
    }
    const a=ax-edge,b=bx-edge;
    az-=origin;bz-=origin;
    if(b>36.2-r || bz>(b<16?42.46:41.86)-r || bz< -6.25+r)return false;
    // The long waiting bays are recessed outside the through lane.
    const wide=Math.min(az,bz)>19.62+r;
    const hall=b>=(wide?2.04:2.74)+r && b<=(wide?13.96:13.26)-r && bz<=42.46-r &&
      (b>=9.7+r || bz>=-4.54+r) && (bz<7.17-r || b>=(wide?2.04:3.92)+r && b<=(wide?13.96:12.08)-r);
    const bridge=b>=2.74+r && bz>=1.58+r && bz<=6.42-r;
    if(!hall && !bridge && !(b>=27.58+r && bz>=.14+r) && !(bz>=2.38+r && bz<=5.62-r))return false;
    // Each thing to try is a round post. A step may slide along it or leave it, never go further in.
    for(let i=0;i<diversions.length;i++){
      const q=diversions[i],dx=b-a,dz=bz-az,u=BL.math.clamp(((q.x-a)*dx+(q.z-az)*dz)/(dx*dx+dz*dz || 1),0,1);
      if(u>0 && Math.hypot(a+dx*u-q.x,az+dz*u-q.z)<q.r+r)return false;
    }
    for(let i=0;i<gates.length;i++){
      const x=gates[i],half=i<2?1.62:2.42;
      if(i===2 && wide || Math.min(a,b)>x+r || Math.max(a,b)<x-r)continue;
      const z=a===b?bz:az+(bz-az)*BL.math.clamp((x-a)/(b-a),0,1);
      if(Math.abs(z-4)>half-r)return false;
    }
    return true;
  };
  BL.pokerDispatch={clear,genesisHash,genesisTarget,subsidy,issued,staff,pour,rates,lenders,auction,members,bill,stamps,clips,unclip,cord,answer,express,flaps,shift,weather};
})();
