// The public treasury in hall metres. The room and both renderers use the same exhibit reach.
(() => {
  "use strict";
  const BL=globalThis.BL=globalThis.BL || {};
  // The ice follows both side elevations of the casino, including its blackjack wing.
  const sideX=24.42,westExtension=12;
  const bounds=Object.freeze({x0:-sideX-westExtension,x1:sideX,z0:-72.5,z1:-37,ceiling:8.4,deck:9.9});
  const width=bounds.x1-bounds.x0,centerX=(bounds.x0+bounds.x1)/2,centerZ=(bounds.z0+bounds.z1)/2;
  const pokerX=11,rowGap=15,blackjackX=bounds.x0+8.5;
  const lanes=Object.freeze([bounds.x0+3.4,(blackjackX-pokerX)/2,centerX,pokerX/2,(pokerX+bounds.x1)/2]);
  const crossAisles=Object.freeze([bounds.z0+4.5,centerZ,bounds.z1-3]);
  const deck=Object.freeze({width,centerX,centerZ,pokerX,rowGap,blackjackX,lanes,crossAisles});
  const endZ=36.97,half=2.5,liftZ=-endZ+half;
  const lift=Object.freeze({x:bounds.x0+westExtension/2,z:liftZ,half,thickness:.26,doorHalf:1.65,doorTop:3.05,sillZ:liftZ-2.25,floorExitZ:liftZ+3.6,deckExitZ:-38.5});
  // The renderer, foot support and room admission share the full crown, including the lift returns.
  const top=1.115,topHalf=.178,topY=bounds.deck+top;
  const west=bounds.x0+.15,east=bounds.x1-.15,nearZ=bounds.z1-.15,far=bounds.z0+.15;
  const left=lift.x-lift.half,right=lift.x+lift.half,front=lift.z+lift.half;
  const path=[[left,front],[left,nearZ],[west,nearZ],[west,far],[east,far],[east,nearZ],[right,nearZ],[right,front]];
  const spans=path.map(([x,z],i)=>{
    const [xx,zz]=path[(i+1)%path.length];
    return [Math.min(x,xx)-topHalf,Math.min(z,zz)-topHalf,Math.max(x,xx)+topHalf,Math.max(z,zz)+topHalf];
  });
  const onTop=(x,z)=>{
    for(let i=0;i<spans.length;i++){
      const s=spans[i];if(x>=s[0] && z>=s[1] && x<=s[2] && z<=s[3])return true;
    }
    return false;
  };
  const rail=Object.freeze({path,top,topHalf,topY,onTop});
  const stations=[
    ["Counting machine",-15.5,-49,3.2,2,1.6,"The rollers count a demonstration batch of 21 chips."],
    ["Sorting bench",-8.2,-49,3.4,2,1.2,"The sorter separates chips into three denominations."],
    ["Mechanical ledger",-15.5,-55.2,3.2,1.8,1.5,"Account balance"],
    ["Stamp press",-8.2,-55.2,3.4,2,1.5,"The press stamps a treasury receipt for this demonstration."],
    ["Display safe",15.2,-49,3.4,2,2.5,"Gold bars and coloured chips fill the display safe."],
    ["Inspection desk",7.9,-49,3.4,2,1.2,"A bitcoin divides into 100,000,000 satoshis."],
    ["Genesis exhibit",15.2,-55.2,3.4,2,2.2,"Bitcoin block 0 dates to 3 January 2009. Its coinbase records that day's Times headline."],
    ["Lock demonstration",7.9,-55.2,3.4,2,1.8,"The wheel drives the model's radial locking bolts."]
  ];
  const near=(x,z)=>{
    for(let i=0;i<stations.length;i++){
      const s=stations[i],dx=Math.max(0,Math.abs(x-s[1])-s[3]/2),dz=Math.max(0,Math.abs(z-s[2])-s[4]/2);
      if(dx*dx+dz*dz<1.6*1.6)return i;
    }
    return -1;
  };
  BL.pokerTreasuryLayout=Object.freeze({bounds,westExtension,endZ,deck,lift,rail,stations,near,duration:2000});
})();
