// Private poker floors share an open, two-storey public aquarium lounge. All extents are hall metres.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const west=-35.8,east=23.8,rear=-34,front=46,top=-1.8;
  const {upper,lower}=BL.pokerGalleryLifts,clearance=top-upper;
  // The room's suite admission contract uses the original two floor elevations.
  // Keep the existing wire mapping below -3.2 m for compatibility with the room.
  const inShaft=(x,z)=>x>=-45 && x<=33 && z>=-40 && z<=front ||
    BL.pokerGalleryLifts.inBank(x,z);
  const wireY=(x,y,z)=>y>=-3.2 || !inShaft(x,z)?y:
    y>=upper?-3.2+(y+3.2)*4.6/11.2:-7.8+(y-upper)*.5;
  const worldY=(x,y,z)=>y>=-3.2 || !inShaft(x,z)?y:
    y>=-7.8?-3.2+(y+3.2)*11.2/4.6:upper+(y+7.8)*2;
  const suites=[],solids=[],lintels=[],rim=[],cx=-6,rx=7.5,rz=13.5,tau=2*Math.PI;
  const green="#112e39",walnut="#49262b",gold="#d6a458",red="#823444",marble="#122837";
  const pearl="#e8d7b8",bronze="#935c32",honey="#ffdc93";
  // The railing, the edge of the stone, the floor query and the camera sweep all
  // use the same facets. Each eighth ends on a corner or the middle of a side.
  for(let i=0;i<64;i++){
    const a=i*tau/64,c=Math.cos(a),s=Math.sin(a),k=Math.max(Math.abs(c),Math.abs(s));
    rim.push({x:cx+rx*c,z:rz*s,outerX:cx+10*c/k,outerZ:14*s/k});
  }
  for(let i=0;i<rim.length;i++){
    const p=rim[i],q=rim[(i+1)%rim.length],dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz);
    p.nx=dz/len;p.nz=-dx/len;
  }
  const inside=(x,z)=>{
    if(Math.abs(x-cx)>=rx || Math.abs(z)>=rz)return false;
    for(let i=0;i<rim.length;i++){
      const p=rim[i];
      if((x-p.x)*p.nx+(z-p.z)*p.nz>=0)return false;
    }
    return true;
  };
  // How far a point stands in from the atrium's edge, negative out on the deck.
  const rimDepth=(x,z)=>{
    let depth=Infinity;
    for(let i=0;i<rim.length;i++){const p=rim[i];depth=Math.min(depth,(p.x-x)*p.nx+(p.z-z)*p.nz);}
    return depth;
  };
  const crossesRim=(ax,az,bx,bz,r)=>{
    if(Math.min(ax,bx)>cx+rx+r || Math.max(ax,bx)<cx-rx-r ||
      Math.min(az,bz)>rz+r || Math.max(az,bz)<-rz-r)return false;
    let start=0,end=1;
    for(let i=0;i<rim.length;i++){
      const p=rim[i],a=(ax-p.x)*p.nx+(az-p.z)*p.nz-r,b=(bx-p.x)*p.nx+(bz-p.z)*p.nz-r;
      if(a>=0 && b>=0)return false;
      if(a>=0)start=Math.max(start,a/(a-b));
      if(b>=0)end=Math.min(end,a/(a-b));
      if(start>=end)return false;
    }
    return true;
  };
  const rect=(x0,x1,z0,z1,y)=>({x:(x0+x1)/2,z:(z0+z1)/2,hx:(x1-x0)/2,hz:(z1-z0)/2,y});
  for(const y of [upper,lower])for(const left of [true,false]){
    const x0=left?west:6,x1=left?-18:east,door=left?x1:x0,sign=left?-1:1,x=(x0+x1)/2;
    suites.push({x0,x1,door,sign,x,y,name:BL.pokerSuiteArt.rooms[suites.length].title,label:"Poker Suite P"+(suites.length+1)});
    const face=door+sign*.4;
    for(const z of [-12,12]) solids.push(rect(x0,x1,z-.15,z+.15,y));
    for(const [a,b] of [[-12,-1.2],[1.2,12]])solids.push(rect(face-.18,face+.18,a,b,y));
    lintels.push({...rect(face-.18,face+.18,-1.2,1.2,y),top:y+3.25});
    solids.push(rect(x-BL.pokerModels.TABLE_HX,x+BL.pokerModels.TABLE_HX,-BL.pokerModels.TABLE_HZ,BL.pokerModels.TABLE_HZ,y));
    for(const s of BL.pokerModels.SEATS)solids.push(rect(x+s.tuckX-.30,x+s.tuckX+.30,s.tuckZ-.30,s.tuckZ+.30,y));
  }
  for(const y of [upper,lower])for(const x of [west+.4,east-6.4])lintels.push({...rect(x,x+6,rear,rear+.18,y),top:y+3.2});
  // What a jumper or flyer keeps clear of in the atrium: the slab's edge and its rail, and the quantum computer hanging in
  // the middle (poker-quantum.js), with room to pass down every side of it.
  const SLAB=upper-.60, RAIL=upper+1, HEAD=2.2, EDGE=.07, works={r:5.4,bottom:lower+3.6};
  const worksDistance=(x,z)=>Math.hypot(x-cx,z);
  // Use the same placement for the furnishings and their walk blocks on either level.
  const furniture=[];
  const furnish=(kind,x,y,z,yaw,hx,hz)=>{
    const solid=rect(x-hx,x+hx,z-hz,z+hz,y);
    furniture.push({kind,x,y,z,yaw,solid});solids.push(solid);
  };
  // Keep the whole compass walkable. Conversation groups face each other
  // across the window bays, clear of the central vista and the glass itself.
  // The console faces the approach. Leave the centre aisle and each
  // cushion's stand-up space clear, including the visitor's body radius.
  const organs=[{x:cx-11.2,y:upper,z:38.5},{x:cx+11.2,y:lower,z:38.5}];
  for(const {x,y,z} of organs)solids.push(rect(x-1.65,x+1.65,z-.64,z+.64,y));
  const lounges=[cx-19,cx+19],seatZ=38.5,span=(east-west)/10,windowSpan=(east-west)/9;
  const rearPier=j=>west+j*span+(j===1?.86:j===9?-.86:0);
  for(const y of [upper,lower])for(let j=1;j<10;j++){
    const x=rearPier(j),u=west+j*windowSpan;
    solids.push(rect(x-.31,x+.31,rear,rear+.57,y));
    if(j<9)solids.push(rect(u-.31,u+.31,front-.59,front,y));
  }
  for(const y of [upper,lower])for(const x of lounges){
    for(const side of [-1,1]){
      furnish("sofa",x+side*3,y,seatZ,side<0?Math.PI:0,.60,2);
      furnish("armchair",x+side*1.3,y,seatZ-3,Math.PI/2,.48,.45);
    }
    furnish("lowTable",x,y,seatZ,0,.5,.9);
  }
  for(const q of suites){
    const x=q.x+q.sign*5.8;
    furnish("armchair",x,q.y,9.2,q.sign<0?Math.PI:0,.45,.48);
    furnish("lowTable",x,q.y,7.5,0,.5,.9);
  }
  // The central fixture lights both storeys. Each private floor uses the two table lamps
  // on its own side of the slab, so lights from the other floor never shine through it.
  const floorLamps=[upper,lower].map(y=>new Float32Array([
    cx,y+6,0,21,2.9,2.06,1.32,0,
    (west-18)/2,y+3.3,0,12,2.4,1.72,1.1,0,
    (east+6)/2,y+3.3,0,12,2.4,1.72,1.1,0,
    cx,y+4.3,-22,16,2.4,1.64,.96,0,
    cx,y+4.3,24,17,2.4,1.64,.96,0,
    lounges[0],y+4,seatZ,13,1.94,1.28,.76,0,
    lounges[1],y+4,seatZ,13,1.94,1.28,.76,0,
    cx,y+4,42,15,.46,1.36,1.76,0,
    west+7,y+4,-24,14,1.2,1.44,1.56,0,
    east-7,y+4,-24,14,1.2,1.44,1.56,0
  ]));
  // Between the floors a flyer's lamps ease from one set to the other.
  const airLamps=new Float32Array(floorLamps[0].length);
  const lighting=feet=>{
    const t=(feet-lower-5)/(upper-lower-7);
    if(t<=0 || t>=1)return floorLamps[t<=0?1:0];
    for(let i=0;i<airLamps.length;i++)airLamps[i]=floorLamps[1][i]+(floorLamps[0][i]-floorLamps[1][i])*t;
    return airLamps;
  };
  // Select the supporting slab throughout the air above it. The center opens to the lower lounge.
  const levelAt=y=>y<lower-.40 || y>=top ? -Infinity : y<upper-.40 ? lower : upper;
  const floorAt=(x,z,y)=>{
    if(x<west || x>east || z<rear || z>front)return -Infinity;
    const level=levelAt(y);
    return level===upper && inside(x,z) ? lower : level;
  };
  const ceilingAt=(x,z,feet)=>{
    const floor=floorAt(x,z,feet);
    if(floor===-Infinity)return Infinity;
    return floor===lower && !inside(x,z)?upper-.60:top;
  };
  // The ceiling over a body of radius r and height h: lower under a doorway's head, the slab's edge and the hanging machine.
  const headroomAt=(x,z,feet,r,h)=>{
    let ceiling=ceilingAt(x,z,feet);
    if(ceiling===Infinity)return ceiling;
    const floor=floorAt(x,z,feet);
    for(const f of lintels)if(f.y===floor && feet<f.top && Math.abs(x-f.x)<f.hx+r && Math.abs(z-f.z)<f.hz+r)ceiling=Math.min(ceiling,f.top);
    if(floor===lower){
      // Only for a head coming up under the edge: one dropping past it from the balcony is never pulled down.
      if(feet+h<SLAB+.3 && ceiling>SLAB && rimDepth(x,z)<r+EDGE)ceiling=SLAB;
      if(feet<works.bottom && worksDistance(x,z)<works.r+r)ceiling=Math.min(ceiling,works.bottom);
    }
    return ceiling;
  };
  // Called on a supported private floor, with the walker's feet in hall coordinates.
  const areaAt=(x,z,y)=>{
    y=floorAt(x,z,y);
    if(z>=28)return "Whale Gallery";
    for(const suite of suites){
      if(Math.abs(suite.y-y)<.4 && Math.abs(z)<12 && x>=suite.x0 && x<=suite.x1 &&
        (x-suite.door)*suite.sign>.4)return suite.label;
    }
    if(Math.abs(y-lower)<.4 && inside(x,z))return "Aquarium Lounge";
    return Math.abs(y-upper)<.4?"Upper Poker Gallery":"Lower Poker Gallery";
  };
  const doorway=(x,r)=>x>west+.4+r && x<west+6.4-r || x>east-6.4+r && x<east-.4-r;
  // `head` is the body's height above its feet (a camera's is its margin). Feet above the atrium's rail pass over it.
  const clear=(ax,az,bx,bz,y,r,occupied=null,head=r)=>{
    const feet=y;
    y=floorAt(ax,az,y)===lower?lower:levelAt(y);
    if(y===-Infinity)return false;
    const enters=(az<rear)!==(bz<rear);
    if(enters && !doorway(ax+(bx-ax)*(rear-az)/(bz-az),r))return false;
    if(Math.min(az,bz)<rear && (!doorway(az<rear?ax:bx,r) || Math.min(az,bz)<rear-6+r))return false;
    const wall=Math.abs(bz)>12 ? .33 : .18;
    if(bx<west+wall+r || bx>east-wall-r || bz>front-.34-r || bz<rear+r+.32 && !doorway(bx,r))return false;
    for(const f of lintels)if(f.y===y && feet+head>f.top && BL.pokerModels.crosses(ax,az,bx,bz,r,f))return false;
    if(bz<rear && feet+head>y+3.2)return false;
    if(y>lower+1){
      // Anyone who came down against the rail can still step away from it.
      if(feet<RAIL && crossesRim(ax,az,bx,bz,r+EDGE)){
        const from=rimDepth(ax,az);
        if(from<=-r-EDGE || rimDepth(bx,bz)>=from || crossesRim(ax,az,bx,bz,0))return false;
      }
    } else if(feet+HEAD>SLAB && feet<RAIL && inside(ax,az)){
      const to=rimDepth(bx,bz);
      if(to<r+EDGE && to<rimDepth(ax,az))return false;
    }
    if(feet+head>works.bottom){
      const to=worksDistance(bx,bz);
      if(to<works.r+r && to<worksDistance(ax,az))return false;
    }
    for(const f of solids)if(f!==occupied && Math.abs(f.y-y)<.4 && BL.pokerModels.crosses(ax,az,bx,bz,r,f))return false;
    return true;
  };
  const buildSteps=function* (renderer){
    const slice={budget:BL.buildTasks.SLICE_MS,until:0,work:0};
    const g=yield* BL.pokerModels.geometrySteps(slice),root=S.createNode(),parts=[],windows=[];
    const add=(geo,x=0,y=0,z=0,ry=0,sx=1,sz=1)=>{
      const n=S.createNode({geometry:geo,position:{x,y,z},rotation:{x:0,y:ry,z:0}});
      n.scale.x=sx;n.scale.z=sz;S.addChild(root,n);return n;
    };
    const box=(x0,x1,y0,y1,z0,z1,color,list=parts)=>list.push(M.box({w:x1-x0,h:y1-y0,d:z1-z0,color,emissive:.29,offset:{x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2}}));
    const mesh=BL.pokerMarble.staticMesh,lite=renderer.kind==="canvas2d";
    const face=(geo,points,color,e=.29)=>M.face(geo,points.map(p=>M.pushVert(geo,...p)),BL.math.hexToRgb(color),{emissive:e});
    const beam=(a,b,w,c,e=.34)=>M.beam(...a,...b,w,c,e);
    // A long backing face can paint over nearby tiles on Canvas. Give the
    // underside short faces there and leave the finished floor as the only top.
    const ceiling=(x0,x1,z0,z1,y)=>{
      const g=M.geometry();
      for(let x=x0;x<x1;x+=4)for(let z=z0;z<z1;z+=4){
        const X=Math.min(x+4,x1),Z=Math.min(z+4,z1);
        face(g,[[x,y,z],[X,y,z],[X,y,Z],[x,y,Z]],marble);
      }
      parts.push(g);
    };
    // Cut the corners off each flag and set a contrasting lozenge in the joint.
    // Reuse the two wings and end fields across floors, including the ceiling below.
    const field=(w,d,cols,rows)=>{
      const floor=M.geometry(),u=w/cols,v=d/rows,t=.24;
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
        const x=i*u,z=j*v,X=x+u,Z=z+v;
        const color=(i+j)%2?"#25404e":"#324e5a";
        if(lite){
          face(floor,[[x,0,z],[x,0,Z],[X,0,Z],[X,0,z]],color);
          continue;
        }
        face(floor,[[x+t,0,z],[x,0,z+t],[x,0,Z-t],[x+t,0,Z],[X-t,0,Z],[X,0,Z-t],[X,0,z+t],[X-t,0,z]],color);
        for(const [a,b] of [[x,z],[X,Z],[x,Z],[X,z]]){
          const left=a===x?t:-t,down=b===z?t:-t;
          const p=[[a,0,b],[a,0,b+down],[a+left,0,b]];
          if(left*down<0)p.reverse();
          face(floor,p,(i+j)%2?bronze:gold,.48);
        }
      }
      floor.polishedStone=true;
      return mesh(floor);
    };
    const slab=(x0,x1,z0,z1,cols,rows)=>{
      const tiles=field(x1-x0,z1-z0,cols,rows);
      for(const y of [lower,upper]){
        if(lite)ceiling(x0,x1,z0,z1,y-.6);
        else box(x0,x1,y-.6,y-.012,z0,z1,marble);
        add(tiles,x0,y,z0);
      }
    };
    slab(west,east,rear,-14,24,8);slab(west,east,14,front,24,13);
    slab(west,cx-10,-14,14,8,12);slab(cx+10,east,-14,14,8,12);
    // A pressure window fills the entire lower atrium. Collision stays flat.
    box(cx-10,cx+10,lower-.08,lower-.014,-14,14,"#207799",windows);
    if(lite)ceiling(west,east,rear,front,top);
    else box(west,east,top,top+.32,rear,front,marble);
    yield* BL.buildTasks.pause(slice);
    // The soffit and fascia return around the oval. The two brass lips frame a
    // luminous band of cut glass, visible from the lower approach in both directions.
    const deck=M.geometry(),rail=[];
    for(let i=0;i<rim.length;i++){
      const p=rim[i],q=rim[(i+1)%rim.length];
      const at=(p,h)=>[p.x,upper+h,p.z],out=(p,h)=>[p.outerX,upper+h,p.outerZ];
      face(deck,[at(p,0),at(q,0),out(q,0),out(p,0)],i%2?"#456669":"#3a565f");
      face(deck,[at(q,-.6),at(p,-.6),out(p,-.6),out(q,-.6)],marble);
      for(const [h,k,c,e] of [[-.60,-.49,bronze,.4],[-.49,-.43,honey,.92],[-.43,-.16,i%2?"#166875":"#389498",.56],
        [-.16,-.10,honey,.92],[-.10,0,gold,.42]])face(deck,[at(p,h),at(q,h),at(q,k),at(p,k)],c,e);
      const mid=h=>[(p.x+q.x)/2,upper+h,(p.z+q.z)/2];
      rail.push(beam(at(p,0),at(p,1.02),.058,gold),beam(at(p,1.04),at(q,1.04),.083,gold),
        beam(at(p,.15),at(q,.15),.065,bronze),beam(at(p,.93),at(q,.93),.027,honey,.86));
      if(!lite)for(const end of [p,q])rail.push(beam(at(end,.54),mid(.16),.032,gold),beam(at(end,.54),mid(.94),.032,gold));
      if(i%4===2)rail.push(M.moved(M.lathe({segments:8,profile:[[.09,0],[.12,.08],[.08,.18],[0,.22]],color:honey,emissive:.95}),p.x,upper+1.06,p.z));
    }
    add(mesh(deck));
    const brass=M.merge(...rail);brass.tintedMetal=.38;add(mesh(brass));
    yield* BL.buildTasks.pause(slice);
    // Inlaid brass runners tie the rose to the lift and whale galleries.
    // Each tip ends in a split lozenge, leaving the threshold itself flat.
    if(!lite){
      const runner=M.geometry();
      for(const side of [-1,1]){
        const x=side*2.14;
        for(const [a,b,c] of [[-.32,.32,marble],[-.26,-.20,gold],[.20,.26,gold]]){
          const h=c===gold?.011:.006;
          face(runner,[[x+a,h,-4],[x+a,h,4],[x+b,h,4],[x+b,h,-4]],c,.43);
        }
        for(let j=-3;j<=3;j++){
          const z=j*1.1;
          face(runner,[[x,.012,z-.32],[x-.135,.012,z],[x,.012,z+.32],[x+.135,.012,z]],j%2?gold:pearl,.46);
        }
      }
      const strip=mesh(runner);
      for(const y of [lower,upper])for(const z of [-26,-18,18,26,34,42])add(strip,cx,y,z);
    }
    // A compass rose in book-matched stone. The mirrored rose overhead is
    // recessed between turned rings, like the dial of a marine chronometer.
    const rose=M.geometry(),polar=(a,r)=>[r*Math.cos(a),0,r*Math.sin(a)];
    // Sixteen radial braces pick up the corners of the pressure frame.
    const edge=a=>{
      const c=Math.cos(a),s=Math.sin(a),k=Math.max(Math.abs(c),Math.abs(s));
      return [10*c/k,0,14*s/k];
    };
    for(let i=0;i<96;i++){
      const a=tau*i/96,b=tau*(i+1)/96;
      if(i%6===0)parts.push(beam(polar(a,5.62).map((v,k)=>k===0?v+cx:k===1?lower-.09:v),
        edge(a).map((v,k)=>k===0?v+cx:k===1?lower-.09:v),.18,bronze,.57));
      for(const [r,s,c] of [[0,3.97,"#0d2835"],[3.97,4.07,gold],[4.07,4.4,i%4?marble:pearl],
        [4.4,4.5,bronze],[4.5,5.18,i%2?"#23626c":"#33818a"],[5.18,5.3,honey],[5.3,5.6,marble],[5.6,5.67,gold]]){
        if(!r)continue;
        const pts=[polar(b,r),polar(b,s),polar(a,s)];
        if(r)pts.push(polar(a,r));
        face(rose,pts,c,c===honey?.86:.4);
      }
    }

    for(let i=0;i<16;i++){
      const a=i*tau/16,r=i%2?2.61:i%4?3.36:3.92;
      for(const side of [-1,1]){
        const points=[polar(a,.54),polar(a,r),polar(a+side*Math.PI/16,1.29)];
        if(side>0)points.reverse();
        if(!lite)for(const p of points)p[1]=.006;
        face(rose,points,side>0?bronze:honey,.56);
      }
    }
    const dial=mesh(rose);
    add(dial,cx,lower+.012);
    const overhead=add(dial,cx,top-.03,0,0,1.22,1.22);
    overhead.rotation.x=Math.PI;if(lite)overhead.depthBias=-1.5;
    const crown=M.lathe({segments:64,profile:[[6.98,0],[6.98,-.14],[6.86,-.23],[6.77,-.24],[6.74,-.36],
      [6.61,-.36],[6.54,-.23],[6.45,-.18],[6.43,0]].reverse(),color:t=>t<.48?bronze:honey,emissive:.59});
    add(mesh(crown),cx,top);
    // Gilt ribs run out from the crown to the rail's outline above the suites.
    for(let i=0;i<rim.length;i+=2){
      const p=rim[i],q=rim[(i+2)%rim.length],a=i*tau/rim.length;
      const pt=[p.x,top-.19,p.z];
      parts.push(beam([cx+6.94*Math.cos(a),top-.15,6.94*Math.sin(a)],pt,.105,gold),
        beam(pt,[q.x,top-.19,q.z],.14,honey,.78));
    }
    const liftSign=mesh(M.merge(...[-1,1].flatMap(k=>[
      beam([k*.25,-.27,0],[k*.25,.27,0],.05,honey,.9),
      beam([k*.08,k*.09,0],[k*.25,k*.27,0],.05,honey,.9),
      beam([k*.42,k*.09,0],[k*.25,k*.27,0],.05,honey,.9)])));
    for(const y of [upper,lower]){
      yield* BL.buildTasks.pause(slice);
      const lid=y+clearance;
      // Continuous glazing on the four elevations. The lift lobbies open into
      // the two end bays at the back, between the existing solid jambs.
      for(const x of [west+.09,east-.09]){
        box(x-.025,x+.025,y+.19,lid-.14,rear,front,"#77dadd",windows);
        for(const h of [y,lid-.14])box(x-.09,x+.09,h,h+.14,rear,front,green);
        box(x-.09,x+.09,y+.14,y+.20,rear,front,gold);
        for(let i=0;i<=12;i++){
          const z=rear+i*(front-rear)/12;
          box(x-.086,x+.086,y,lid,z-.058,z+.058,gold);
        }
      }
      for(const [a,b] of [[west,west+.4],[west+6.4,west+6.7],[east-6.7,east-6.4],[east-.4,east]])box(a,b,y,lid,rear,rear+.18,green);
      for(const z of [rear+.09,front-.09]){
        const inset=z<0?6.7:0,a=west+inset,b=east-inset;
        box(a,b,y+.19,lid-.14,z-.024,z+.024,"#77dadd",windows);
        for(const h of [y,lid-.14])box(a,b,h,h+.14,z-.09,z+.09,green);
        box(a,b,y+.14,y+.20,z-.09,z+.09,gold);
      }
      for(const x of [west+.4,east-6.4])box(x,x+6,y+3.2,lid,rear,rear+.18,walnut);
      for(const x of [west+3.4,east-3.4]){
        add(liftSign,x,y+3.7,rear+.23);
        for(const side of [-1,1]){
          const u=x+side*3.09;
          box(u-.08,u+.08,y+4.18,lid,rear+.18,rear+.29,gold);
          parts.push(beam([u,y+8.25,rear+.22],[x,y+11.8,rear+.22],.08,honey,.76),
            beam([u,y+8.25,rear+.22],[x,y+5.8,rear+.22],.08,honey,.76));
        }
        for(const side of [-1,1]){
          const u=x+side*3.09;
          box(u-.08,u+.08,y,y+4.19,rear+.18,rear+.29,gold);
          for(let j=0;j<3;j++){
            const v=x+side*(.31+j*.19);
            box(v-.084,v+.084,y+4.2,y+5.5-j*.28,rear+.18,rear+.24,gold);
          }
        }
        box(x-3.17,x+3.17,y+4.12,y+4.22,rear+.18,rear+.31,gold);
      }
      for(const z of [-22,24,seatZ]){
        // Shallow gold-edged coffers leave the full height above the walking lines.
        for(const side of [-1,1]){
          const zz=z+side*4.6;
          box(west,east,lid-.23,lid,zz-.16,zz+.16,walnut);
          box(west,east,lid-.25,lid-.22,zz-.11,zz+.11,gold);
        }
      }
      for(const side of [-1,1]){
        const x=cx+side*10;
        for(const [a,b] of [[rear,-14],[14,front]]){
          box(x-.17,x+.17,lid-.27,lid,a,b,green);
          box(x-.1,x+.1,lid-.29,lid-.27,a,b,gold);
          if(a>0)for(const t of [0,.23]){
            const u=x+side*t;
            box(u-.052,u+.052,y+.001,y+.009,a,b,gold);
          }
        }
      }
    }
    // Opposed ribs grow from the suite walls into a ribbed canopy at
    // each end of the atrium. Clear the head of the arch even in third person.
    const vault=[],inlay=M.geometry(),stepsPerArch=lite?8:20;
    for(const side of [-1,1]){
      const at=(t,z,trim=0)=>{
        const a=t*Math.PI/2;
        return [side*(12.31-trim)*Math.cos(a),4.66+(7.57-trim)*Math.sin(a),z];
      };
      for(let j=0;j<stepsPerArch;j++){
        const t=j/stepsPerArch,u=(j+1)/stepsPerArch;
        for(const depth of [-1,1]){
          const a=at(t,depth*.28),b=at(u,depth*.28);
          vault.push(beam(a,b,.18,bronze),beam(at(t,depth*.28,.12),at(u,depth*.28,.12),.043,honey,.89));
          const bow=v=>at(v,depth*(.28+2.7*Math.sin(Math.PI*v)),.04);
          vault.push(beam(bow(t),bow(u),.07,gold,.64));
          if(j%2===1)vault.push(beam(a,bow(t),.031,gold,.5));
        }
        face(inlay,[at(t,-.26,.033),at(t,.26,.033),at(u,.26,.033),at(u,-.26,.033)],j%2?"#18556a":"#15787d",.62);
        if(j%2===0)vault.push(beam(at(t,-.32,.06),at(t,.32,.06),.068,gold,.75));
      }
      // A turned drop where each branch leaves its bracket.
      vault.push(M.moved(M.lathe({segments:10,profile:[[0,3.65],[.145,3.93],[.104,4.4],[.27,4.51],[.28,4.84],[0,4.96]],
        color:t=>t<.56?honey:bronze,emissive:.73}),side*12.21,0,0));
    }
    const arcade=mesh(M.merge(inlay,...vault));
    for(const z of [-10.3,10.3])add(arcade,cx,upper,z);
    // Fluted, fan-shaped vaults spread along the outer cheeks of the aperture.
    const cheeks=[],shells=M.geometry();
    for(const side of [-1,1])for(let j=0;j<rim.length/2;j++){
      const a=(j-rim.length/4)*tau/rim.length,b=a+tau/rim.length;
      const at=(t,h,inset)=>[side*(rx+inset)*Math.cos(t),h,rz*Math.sin(t)];
      const mount=t=>[side*12.32,5.83,Math.sin(t)*10.7];
      const fold=(a,t,d)=>{
        const p=mount(a),q=at(a,12.63,d),u=1-Math.cos(t*Math.PI/2);
        return [p[0]*(1-u)+q[0]*u,p[1]+(q[1]-p[1])*Math.sin(t*Math.PI/2),p[2]*(1-u)+q[2]*u];
      };
      const n=lite?4:10;
      for(let k=0;k<n;k++){
        const t=k/n,u=(k+1)/n;
        const p=fold(a,t,.16),q=fold(a,u,.16);
        if(j%2===0)cheeks.push(beam(p,q,.078,gold,.6));
        if(j%4===0)cheeks.push(beam(fold(a,t,.3),fold(a,u,.3),.027,honey,.86));
        if(k===n-1)face(shells,[p,q,fold(b,u,.16),fold(b,t,.16)],j%2?"#186676":"#113f53",.65);
      }
    }
    add(mesh(M.merge(shells,...cheeks)),cx,lower);
    yield* BL.buildTasks.pause(slice);
    // Scalloped arcades. The front bays have open spandrels to the water.
    // On the blind walls a fan of leaded glass catches the light behind each rib.

    const arch=(blind)=>{
      const frame=[],glass=M.geometry(),half=span/2;
      const arc=(a,r=1,d=0)=>[half*r*Math.cos(a),10.03+2.19*r*Math.sin(a),d];
      const count=lite?10:20;
      for(let i=0;i<count;i++){
        const a=i*Math.PI/count,b=(i+1)*Math.PI/count;
        frame.push(beam(arc(a),arc(b),.18,bronze),beam(arc(a,.944,.035),arc(b,.944,.035),.061,honey,.91));
        if(blind){
          const mid=(a+b)/2;
          face(glass,[[0,10.03,0],arc(a),arc(mid,.76)],i%2?"#7ec7ba":"#267b89",.65);
          face(glass,[[0,10.03,0],arc(mid,.76),arc(b)],i%2?"#317987":"#164361",.65);
          face(glass,[arc(a),arc(b),arc(mid,.76)],i%2?"#ffc46b":"#e28e52",.86);
          frame.push(beam([0,10.03,.02],arc(a,1,.02),.035,gold));
        }
      }
      if(blind){
        frame.push(beam([-half,10.03,.04],[half,10.03,.04],.09,gold));
      }
      frame.push(M.moved(M.bevelBox({w:.34,d:.23,h:.61,bevel:.05,color:gold,emissive:.51}),0,12.24,0));
      return mesh(M.merge(glass,...frame));
    };
    const fan=arch(true),open=arch(false),pier=BL.pokerMarble.column({h:clearance,r:.235});
    for(const y of [upper,lower]){
      for(let j=0;j<10;j++){
        if(j<9)add(open,west+(j+.5)*windowSpan,y,front-.19,Math.PI,windowSpan/span);
        if(j>0 && j<9)add(open,(rearPier(j)+rearPier(j+1))/2,y,rear+.21,0,(rearPier(j+1)-rearPier(j))/span);
      }
      for(let j=1;j<10;j++){
        const x=rearPier(j);
        add(pier,x,y,rear+.26);
        if(j<9)add(pier,west+j*windowSpan,y,front-.28);
      }
      for(const side of [-1,1]){
        const x=side<0?west+.23:east-.23;
        const pitch=(front-rear)/12;
        for(let j=0;j<12;j++)add(open,x,y,rear+(j+.5)*pitch,-side*Math.PI/2,pitch/span);
        const mid=cx+side*20.9;
        for(const dir of [-1,1]){
          for(let j=-1;j<=1;j++)add(fan,mid+j*5.8,y,dir*12.24,dir<0?Math.PI:0,.97,1);
        }
      }
      yield* BL.buildTasks.pause(slice);
    }
    // The two lock silhouettes share the door controller's existing availability states.
    const locks=[false,true].map(shut=>{
      const c=shut?"#ff9765":"#83efe2",u=shut?0:.24;
      const loop=[M.bevelBox({w:.43,h:.28,d:.09,bevel:.04,color:c,emissive:.84,offset:{y:-.105}}),
        beam([0,-.16,.055],[0,-.055,.055],.05,marble)];
      const tip=i=>[.133*Math.cos(i*Math.PI/12)+u,.15+.143*Math.sin(i*Math.PI/12),0];
      for(let i=0;i<12;i++)loop.push(beam(tip(i),tip(i+1),.05,c,.84));
      for(const i of [0,12])loop.push(beam(tip(i),[tip(i)[0],0,0],.05,c,.84));
      return mesh(M.merge(...loop));
    });
    const shell=M.geometry();
    for(let i=0;i<18;i++){
      const tip=a=>[2.26*Math.cos(a),1.28*Math.sin(a),0];
      face(shell,[[0,0,.14],tip(i*Math.PI/18),tip((i+1)*Math.PI/18)],i%2?bronze:honey,.57);
    }
    const crest=mesh(shell);
    for(const q of suites){
      const x=q.door+q.sign*.4;
      add(crest,x-q.sign*.18,q.y+4.28,0,-q.sign*Math.PI/2);
      for(const side of [-1,1]){
        const z=side*1.35;
        box(x-.18,x+.18,q.y,q.y+4.24,z-.085,z+.085,gold);
      }
      box(x-.21,x+.21,q.y+4.14,q.y+4.26,-2.4,2.4,gold);
    }
    // The woven field beneath the public window seats.
    // The flat motifs sit a few millimetres apart to keep both renderers free of z-fighting.
    const cloth=M.geometry();
    const weave=(points,y,color)=>{
      const ids=points.map(([x,z])=>M.pushVert(cloth,x,y,z));
      M.face(cloth,ids,BL.math.hexToRgb(color),{emissive:.30});
    };
    const band=(x0,x1,z0,z1,y,c)=>weave([[x0,z0],[x0,z1],[x1,z1],[x1,z0]],y,c);
    const diamond=(x,z,w,d,y,c)=>weave([[x-w,z],[x,z+d],[x+w,z],[x,z-d]],y,c);
    band(-1,1,-1,1,.014,red);band(-.98,.98,-.98,.98,.017,gold);
    band(-.96,.96,-.96,.96,.020,"#5b2732");band(-.86,.86,-.86,.86,.023,"#8b4352");
    for(let i=-4;i<=4;i++)for(const sign of [-1,1]){
      diamond(i*.195,sign*.91,.068,.032,.026,gold);
      diamond(sign*.91,i*.195,.032,.068,.026,gold);
    }
    for(const size of [.66,.51,.34])diamond(0,0,size,size,.028+(.66-size)*.02,size===.51?"#632f39":"#bf955e");
    for(const x of [-.62,.62])for(const z of [-.62,.62]){
      diamond(x,z,.19,.19,.032,"#542435");
      diamond(x,z,.14,.14,.035,gold);
      diamond(x,z,.09,.09,.038,red);
    }
    const rug=BL.pokerMarble.staticMesh(cloth);
    const lightTop=S.boundsOf(g.chandelier).max[1];
    const chandelier=(x,z,ceiling,scale)=>{
      const y=ceiling-lightTop*scale;
      for(const mesh of [g.chandelier,...g.amber]){
        const n=add(mesh,x,y,z,0,scale,scale);n.scale.y=scale;
      }
    };
    root.quantum=yield* BL.pokerQuantum.buildSteps(add,lite,slice,cx,top,lower,upper,rx,rz);
    root.reef=yield* BL.pokerReef.buildSteps(add,lite,slice,{west,east,rear,front});
    root.ocean=yield* BL.pokerOcean.buildSteps(add,root,lite,slice);
    for(const y of [upper,lower]){
      for(const z of [-22,24])chandelier(cx,z,y+clearance-.17,.78);
      for(const x of lounges){
        add(rug,x,y,seatZ,0,4.65,4.5);
        chandelier(x,seatZ,y+clearance-.17,.78);
      }
    }
    const art=yield* BL.pokerGalleryArt.buildSteps(add,lite,slice,cx,[upper,lower],clearance,lounges,seatZ);
    root.mobiles=art.rays;
    root.organ=yield* BL.pokerTideOrgan.buildSteps(add,lite,slice,organs,furniture,root.ocean);
    root.suiteDoors=[];
    for(const q of suites){
      yield* BL.buildTasks.pause(slice);
      const {x,y,x0,x1,door,sign}=q,v=y+clearance,face=door+sign*.4;
      // The hinge sits on the room side. At ninety degrees both leaves clear the gallery.
      const leaves=[],signs=[];
      for(const side of [-1,1]){
        const leaf=M.merge(M.box({w:.10,h:3.14,d:1.18,color:walnut,offset:{x:0,y:1.57,z:-side*.59}}),
          M.box({w:.12,h:2.74,d:.94,color:gold,offset:{x:0,y:1.57,z:-side*.59}}),
          M.box({w:.14,h:2.62,d:.82,color:green,offset:{x:0,y:1.57,z:-side*.59}}));
        const doorLeaf=add(leaf,face,y,side*1.2,-side*sign*Math.PI/2);
        S.addChild(doorLeaf,S.createNode({geometry:art.leaf,position:{x:-sign*.081,y:1.57,z:-side*.59},
          rotation:{x:0,y:-sign*Math.PI/2,z:0}}));
        leaves.push(doorLeaf);
      }
      for(const lock of locks){
        const n=add(lock,face-sign*.39,y+3.7,0,-sign*Math.PI/2);n.visible=!signs.length;signs.push(n);
      }
      root.suiteDoors.push({leaves,signs});
      for(const z of [-12,12])box(x0,x1,y,v,z-.15,z+.15,green);
      for(const [a,b] of [[-12,-1.2],[1.2,12]]){
        box(face-.10,face+.10,y,v,a,b,green);
        for(const h of [.26,1.2,5.65,6.1,12.18])box(face-.13,face+.13,y+h,y+h+.055,a,b,gold);
        for(let z=a+.9;z<b-.3;z+=1.6)box(face-.12,face+.12,y+1.22,y+12.18,z,z+.04,gold);
        // The vault springs directly from a stepped walnut cornice.
        for(const [h,d,w,c] of [[5.78,.27,.24,walnut],[5.99,.31,.083,gold],[6.08,.21,.15,bronze]])
          box(face-d,face+d,y+h,y+h+w,a,b,c);
      }
      box(face-.12,face+.12,y+3.25,v,-1.2,1.2,green);
      for(const side of [-1,1]){
        for(let j=0;j<8;j++){const z=side*(1.25+.10*j),edge=face+sign*(.18+.08*(j%2));
          box(edge-.07,edge+.07,y+.14,y+3.35,z-.075,z+.075,j%2?red:"#592f37");}
        // Sconces flank the recessed astronomical dials on the gallery side.
        const z=side*6.4,sideOf=(offset,width,y0,y1,z0,z1,color)=>{
          const cx=face-sign*offset;box(cx-width/2,cx+width/2,y0,y1,z0,z1,color);
        };
        sideOf(.14,.08,y+1.45,y+4.72,z-1.12,z+1.12,gold);
        sideOf(.20,.035,y+1.55,y+4.62,z-1.02,z+1.02,"#536f72");
        for(const end of [-1,1]){
          const x=face-sign*.23,zz=z+end*1.40;
          parts.push(M.beam(x,y+2.4,zz,x-sign*.08,y+2.76,zz,.09,gold,.33));
          parts.push(M.bevelBox({w:.17,h:.34,d:.17,bevel:.04,color:"#f4c57c",emissive:.87,offset:{x:x-sign*.08,y:y+2.91,z:zz}}));
        }
      }
      const id=suites.indexOf(q);
      floorLamps[y===upper?0:1].set(BL.pokerSuiteArt.rooms[id].lamp,sign<0?12:20);
      yield* BL.pokerSuiteArt.buildSteps(add,lite,slice,q,id);
      chandelier(x,0,v,.81);
      add(g.base,x,y);add(g.stone,x,y,0,0,BL.pokerModels.TOP_A,BL.pokerModels.TOP_B);
      add(g.rim,x,y,0,0,4.5*BL.pokerModels.TABLE_K,2.92*BL.pokerModels.TABLE_K);
      add(g.felt,x,y,0,0,BL.pokerModels.FELT_A,BL.pokerModels.FELT_B);
    }
    // Like the hall couches, three separate cushions share a single pick target.
    // Keep the decks separate since their seats coincide in plan.
    root.balconySeats=[];root.loungeSeats=[];
    root.seatsAt=y=>y<(upper+lower)/2?root.loungeSeats:root.balconySeats;
    for(const f of furniture){
      const node=add(g[f.kind],f.x,f.y,f.z,f.yaw);
      if(f.z<28 || f.kind==="lowTable")continue;
      const sofa=f.kind==="sofa",yaw=f.yaw-Math.PI/2;
      for(const dz of sofa?[-1.17,0,1.17]:[0]){
        root.seatsAt(f.y).push({node,label:sofa?"Whale gallery sofa":"Ocean chair",floor:f.y,top:.4,
          x:f.x+.065*Math.sin(yaw),z:f.z+dz+.065*Math.cos(yaw),yaw,solid:f.solid});
      }
    }
    add(BL.pokerMarble.staticMesh(M.merge(...parts)));
    const glass=M.merge(...windows);glass.glassOpacity=.038;glass.glassGrazing=.09;glass.castShadow=false;add(BL.pokerMarble.staticMesh(glass));
    // Upload each distinct mesh during the scene transition, including the hidden suites.
    const meshes=new Set();
    const collect=n=>{
      if(n.geometry)meshes.add(n.geometry);
      for(const child of n.children)collect(child);
    };
    collect(root);
    for(const geometry of meshes){
      renderer.prepareGeometry(geometry);
      yield* BL.buildTasks.pause(slice);
    }
    return root;
  };
  BL.pokerBasement=Object.freeze({suites,wireY,worldY,floorAt,ceilingAt,headroomAt,areaAt,clear,lighting,buildSteps});
})();
