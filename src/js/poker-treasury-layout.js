// The public treasury in hall metres. The room and both renderers use the same exhibit reach.
(() => {
  "use strict";
  const BL=globalThis.BL=globalThis.BL || {};
  // The ice follows both side elevations of the casino, including its blackjack wing.
  const sideX=24.42,westExtension=12;
  const doorFrame=Object.freeze({front:-35.56,back:-37.012});
  const bounds=Object.freeze({x0:-sideX-westExtension,x1:sideX,z0:-72.5,z1:-37,ceiling:8.4,deck:9.9});
  const width=bounds.x1-bounds.x0,centerX=(bounds.x0+bounds.x1)/2,centerZ=(bounds.z0+bounds.z1)/2;
  const pokerX=11,rowGap=15,blackjackX=bounds.x0+8.5;
  const lanes=Object.freeze([bounds.x0+3.4,(blackjackX-pokerX)/2,centerX,pokerX/2,(pokerX+bounds.x1)/2]);
  const crossAisles=Object.freeze([bounds.z0+4.5,centerZ,bounds.z1-3]);
  const deck=Object.freeze({width,centerX,centerZ,pokerX,rowGap,blackjackX,lanes,crossAisles});
  const endZ=36.97,half=3.1,flat=2.5,liftZ=-endZ+half;
  // The cabin mirrors the front corners at the deck entrance. The outer
  // ice turns the other way there to meet the vault wall tangentially.
  const doorHalf=2.15,thickness=.26,bend=1.4,returnRadius=1,corner=[],joint=[],cabinEdge=[];
  const carHalf=flat+bend-thickness,depth=half-thickness;
  for(let i=0;i<=16;i++){
    const a=Math.PI*i/32,s=Math.sin(a),c=Math.cos(a);
    corner.push([flat+bend*s,half-bend*(1-c),s,c]);
    joint.push([flat+bend+returnRadius*(1-c),bounds.z1-liftZ+returnRadius*(1-s),c,s]);
    cabinEdge.push([flat+(bend-thickness)*s,half-bend+(bend-thickness)*c]);
  }
  for(let i=corner.length-1;i>=0;i--)cabinEdge.push([cabinEdge[i][0],-cabinEdge[i][1]]);
  // Interpolate the same facets used by the glass, travelling floor and carpet.
  const cabinHalfAt=dz=>{
    const z=Math.abs(dz);
    if(z<=half-bend)return carHalf;
    if(z>=depth)return flat;
    let a=0,b=corner.length-1;
    while(b-a>1){
      const m=(a+b)>>1;
      if(cabinEdge[m][1]>z)a=m;else b=m;
    }
    const p=cabinEdge[a],q=cabinEdge[b];
    return p[0]+(q[0]-p[0])*(z-p[1])/(q[1]-p[1]);
  };
  const lift=Object.freeze({x:bounds.x0+westExtension/2,z:liftZ,half,flat,carHalf,bend,corner,joint,cabinEdge,cabinHalfAt,thickness,doorHalf,buttonX:doorHalf+.39,
    doorTop:3.05,sillZ:liftZ-depth-.01,floorExitZ:liftZ+half+1.1,deckExitZ:-38.5});
  // The front edge and table grid stay registered to the casino. Only the
  // seaward perimeter bows out. Sample each joint once, in hall metres.
  const stageZ=-74.31,wall=bounds.deck-bounds.ceiling,outer=[];
  // Extend only the west half of the music bay for the couch beside
  // Minuet. The stage stays on the bear's centreline at x = 0.
  const lanternSpacing=5.05,extension=4.75+lanternSpacing,cornerX=7;
  const westTurn=bounds.x0-2+cornerX,eastTurn=bounds.x1+2-cornerX;
  const part=(n,f)=>{for(let i=0;i<n;i++)outer.push(f(i/n));};
  const quarterTurn=Math.PI/2,swell=t=>1-Math.cos(Math.PI*t);
  // The side booths share the slab, mitred wall and lantern rail with the
  // stage. Join each circular bay to the existing swell with tangent arcs.
  const reach=4.25,span=5.55,radius=4,shoulder=(span*span+reach*reach)/(2*reach)-radius;
  const sweep=2*Math.atan2(reach,span),sideAt=z=>swell((bounds.z1-z)/25.5);
  const lounges=[-1,1].map(sign=>({x:centerX+sign*(width/2+sideAt(centerZ)),z:centerZ,yaw:-sign*quarterTurn}));
  const side=sign=>{
    const line=[],point=(z,d=0)=>{
      // Ease out the original slope at the crown, so the booth faces the aisle squarely.
      const u=Math.min(1,Math.abs(z-centerZ)/span),k=u*u*(3-2*u);
      const base=sideAt(centerZ)*(1-k)+sideAt(z)*k;
      line.push([centerX+sign*(width/2+base+d),z]);
    };
    for(let i=0;i<10;i++)point(bounds.z1+(centerZ+span-bounds.z1)*i/10);
    for(let i=0;i<8;i++){
      const a=sweep*i/8;
      point(centerZ+span-shoulder*Math.sin(a),shoulder*(1-Math.cos(a)));
    }
    for(let i=0;i<24;i++){
      const a=sweep*(1-i/12);
      point(centerZ+radius*Math.sin(a),reach-radius*(1-Math.cos(a)));
    }
    for(let i=8;i>=0;i--){
      const a=sweep*i/8;
      point(centerZ-span+shoulder*Math.sin(a),shoulder*(1-Math.cos(a)));
    }
    point((centerZ-span-62.5)/2);
    if(sign>0){line.push([bounds.x1+2,-62.5]);line.reverse();}
    outer.push(...line);
  };
  side(-1);
  part(16,t=>[westTurn-cornerX*Math.cos(t*quarterTurn),-62.5-10*Math.sin(t*quarterTurn)]);
  // Offset the ellipse along its normal. The 1.90 m returns are
  // tangent both to this offset and to the straight back of the card room.
  const margin=2.08,a=17-margin,b=2.71,blend=1.9;
  const flank=(t,d)=>{
    const c=Math.cos(t),s=Math.sin(t),k=d/Math.hypot(c/a,s/b);
    return [c*(a+k/a),stageZ-s*(b+k/b)];
  };
  let lo=0,hi=quarterTurn;
  for(let i=0;i<40;i++){
    const t=(lo+hi)/2;
    if(flank(t,margin+blend)[1]>bounds.z0-blend)lo=t;else hi=t;
  }
  const [cx,cz]=flank(lo,margin+blend),[tx,tz]=flank(lo,margin);
  const angle=Math.atan2(tz-cz,cx-tx);
  outer.push([westTurn,bounds.z0]);
  part(10,t=>[-cx-extension+blend*Math.cos(quarterTurn+(angle-quarterTurn)*t),cz+blend*Math.sin(quarterTurn+(angle-quarterTurn)*t)]);
  part(48,t=>{
    const [x,z]=flank(Math.PI-lo-(Math.PI-2*lo)*t,margin);
    // Slide the entire outer bend west. Blend only the section behind
    // the bar, so both couches have the same curve behind them.
    const u=Math.min(1,Math.max(0,2-4*t));
    return [x-extension*u*u*(3-2*u),z];
  });
  part(10,t=>[cx-blend*Math.cos(angle+(quarterTurn-angle)*t),cz+blend*Math.sin(angle+(quarterTurn-angle)*t)]);
  outer.push([cx,bounds.z0]);
  part(16,t=>[eastTurn+cornerX*Math.sin(t*quarterTurn),-62.5-10*Math.cos(t*quarterTurn)]);
  side(1);
  const back=stageZ-b-margin,xs=outer.map(p=>p[0]);
  const extents={x0:Math.min(...xs),x1:Math.max(...xs),z0:back,z1:bounds.z1};
  const edges=points=>points.map(([x,z],i)=>{
    const [u,v]=points[(i+1)%points.length],dx=u-x,dz=v-z,l=Math.hypot(dx,dz);
    return {x,z,dx,dz,len2:l*l,nx:-dz/l,nz:dx/l};
  });
  const rim=edges(outer);
  // Intersect offset lines at each mitre. All courses share the same cuts.
  const inset=d=>rim.map((q,i)=>{
    const p=rim[(i+rim.length-1)%rim.length],k=d/(1+p.nx*q.nx+p.nz*q.nz);
    return [q.x+k*(p.nx+q.nx),q.z+k*(p.nz+q.nz)];
  });
  const inner=inset(wall);
  const distance2=(p,x,z)=>{
    const u=x-p.x,v=z-p.z,t=Math.max(0,Math.min(1,(u*p.dx+v*p.dz)/p.len2));
    return (u-t*p.dx)**2+(v-t*p.dz)**2;
  };
  // Positive in the room. The long straight core keeps ordinary table and
  // aisle movement out of the segment loop.
  const clearance=(x,z,ring=rim)=>{
    let d=Infinity,inside=false;
    for(let i=0;i<ring.length;i++){
      const p=ring[i];
      if((p.z>z)!==(p.z+p.dz>z) && x<p.x+(z-p.z)*p.dx/p.dz)inside=!inside;
      d=Math.min(d,distance2(p,x,z));
    }
    return (inside?1:-1)*Math.sqrt(d);
  };
  const inside=(x,z)=>z<=bounds.z1 && z>=back && x>=extents.x0 && x<=extents.x1 &&
    (x>=westTurn && x<=eastTurn && z>=bounds.z0 || clearance(x,z)>=0);
  const allows=(x,z,r)=>x>=westTurn+r && x<=eastTurn-r && z>=bounds.z0+r && z<=bounds.z1-r || clearance(x,z)>=r;
  const innerRim=edges(inner),roomClearance=(x,z)=>clearance(x,z,innerRim);
  // The angled backrests end 2.76 m and 2.17 m from their centres.
  // Register the outer corners against the same rail profile, then split
  // the gap from the west couch's inner end to the brass stage rim.
  const sofaX=-pokerX-extension-(2.76-2.17),barX=(sofaX+2.17-6.15)/2;
  const inward=Math.PI/18;
  const booth={x:pokerX,z:stageZ,w:2.95,d:1.86,yaw:-inward,tableZ:1.18,tableW:1.18,tableD:.62};
  const wings=[{x:barX,z:stageZ,w:2.72,d:1.77},booth];
  // Keep the front table south of the patrol aisle with the same walkable
  // gap between table and cushions as in the three perimeter lounges.
  const sofa={x:sofaX,z:stageZ-.37,w:2.41,d:1.78};
  const coffee={w:1.35,d:.46,z:.84,frontScale:1.24},loungeSolids=[];
  const couches=[...lounges,{x:sofa.x,z:sofa.z+1.06,yaw:inward},
    {x:0,z:crossAisles[0]+coffee.z+coffee.d+1,yaw:Math.PI,front:true}];
  // Guards route around axis-aligned bounds. Keep the local dimensions of the
  // angled furniture too so visitors can walk the full gap in front of the seats.
  const footprint=(bay,z,w,d,oval)=>{
    const sin=Math.sin(bay.yaw),cos=Math.cos(bay.yaw);
    if(Math.abs(bay.yaw)===inward){
      const s=Math.abs(sin);
      return {x:bay.x+sin*z,z:bay.z+cos*z,w:w*cos+d*s,d:d*cos+w*s,oval,turn:{sin,cos,w,d}};
    }
    const sx=Math.round(sin),sz=Math.round(cos);
    return {x:bay.x+sx*z,z:bay.z+sz*z,w:sx?d:w,d:sx?w:d,oval};
  };
  booth.table=footprint(booth,booth.tableZ,booth.tableW,booth.tableD,true);
  for(const bay of couches){
    const piece=(z,w,d,oval)=>loungeSolids.push(footprint(bay,z,w,d,oval));
    if(bay.front)piece(-1.83,2.93,.89,false);
    else piece(-2.06,2.24,.76,false);
    piece(coffee.z,coffee.w*(bay.front?coffee.frontScale:1),coffee.d,true);
  }
  // The quartet couch's view of the stage, from its coffee table to the brass rim, an ellipse in hall metres, and the
  // cross row behind its backrest that guards and waiters take round it instead.
  const facing=couches.at(-1),brim=stageZ+3.02,table=facing.z-coffee.z-coffee.d;
  const view=Object.freeze({x:facing.x,z:(brim+table)/2-.2,w:4.6,d:(table-brim)/2+2.4});
  const behind=facing.z+1.83+.89+.8+.6;
  // Each table's rug, an oval of semi-axes `a` across the table and `b` along it, and where the six lie in hall metres.
  const rug=Object.freeze({poker:Object.freeze({a:4.56*1.5,b:3.51*1.5}),blackjack:Object.freeze({a:4.56*1.25,b:3.51*1.25})});
  const carpets=[];
  for(const sign of [-1,1]){
    const z=centerZ+sign*rowGap/2;
    for(const x of [-pokerX,pokerX])carpets.push({x,z,a:rug.poker.a,b:rug.poker.b});
    carpets.push({x:blackjackX,z,a:rug.blackjack.b,b:rug.blackjack.a});
  }
  const outline=Object.freeze({rug,carpets,wings,sofa,lounges,couches,coffee,loungeSolids,view,behind,outer,inner,inset,inside,allows,clearance,roomClearance,back,stageZ,extents,westTurn,eastTurn});
  // The renderer, foot support and room admission share the full crown, including the lift returns.
  const top=1.115,topHalf=.178,topY=bounds.deck+top;
  // Offset the concave returns into the deck to meet its inset rail tangentially.
  const nearZ=bounds.z1-.15,left=lift.x-joint.at(-1)[0],right=lift.x+joint.at(-1)[0];
  const perimeter=inset(.15),path=[[left,nearZ],[(left+perimeter[0][0])/2,nearZ],...perimeter,[right,nearZ]];
  const liftTurn=path.length-1;
  // Seat the two lamp piers entirely on the straight rails, clear of the bends.
  const liftPier=[flat+bend,half-bend-.32];
  const liftSide=[...corner,liftPier,...joint.slice(0,-1).map(([x,z,,v])=>[x,z-.15*v])];
  for(let i=liftSide.length-1;i>=0;i--)path.push([lift.x+liftSide[i][0],lift.z+liftSide[i][1]]);
  // Divide the run between the side piers into three equal lengths along the rail.
  const frontPier=(flat+bend*Math.PI/2+.32)/3;
  const south=path.length;
  path.push([lift.x+frontPier,lift.z+half],[lift.x-frontPier,lift.z+half]);
  for(const [x,z] of liftSide)path.push([lift.x-x,lift.z+z]);
  const pierOffset=liftSide.length-corner.length;
  const spans=edges(path);
  const onTop=(x,z)=>{
    for(let i=0;i<spans.length;i++)if(distance2(spans[i],x,z)<=topHalf*topHalf)return true;
    return false;
  };
  const rail=Object.freeze({path,liftTurn,pierOffset,south,top,topHalf,topY,onTop,lanternSpacing});
  // Pages opened before the vault rebuild can still send treasury actions.
  // The Worker validates their indices, reach and expiry against this layout.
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
  BL.pokerTreasuryLayout=Object.freeze({bounds,outline,doorFrame,westExtension,endZ,deck,lift,rail,stations,near,duration:2000});
})();
