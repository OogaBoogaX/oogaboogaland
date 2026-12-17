// Station 21. Pure exhibit arithmetic. No money, background mining or writes to the room.
(() => {
  "use strict";
  const BL=window.BL, {edge,cab,pitch,tailZ,aisle,origin}=BL.pokerRailway;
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
  // FY24 final Treasury results, billions. Growth changes the illustrative tax base.
  // Support is a game score, not an empirical model of voters.
  const budget=([tax,spend,interest,growth])=>{
    const receipts=Math.round((4919+tax)*(1+growth/100)),outlays=6752+spend+interest;
    const gap=outlays-receipts, support=Math.max(0,100-Math.ceil((Math.max(0,tax)+Math.max(0,-spend))*.035));
    return {receipts,outlays,gap,support,balanced:gap<=0 && support>=35};
  };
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
    for(let i=0;i<gates.length;i++){
      const x=gates[i],half=i<2?1.62:2.42;
      if(i===2 && wide || Math.min(a,b)>x+r || Math.max(a,b)<x-r)continue;
      const z=a===b?bz:az+(bz-az)*BL.math.clamp((x-a)/(b-a),0,1);
      if(Math.abs(z-4)>half-r)return false;
    }
    return true;
  };
  BL.pokerDispatch={clear,genesisHash,genesisTarget,subsidy,issued,staff,budget,shift,weather};
})();
