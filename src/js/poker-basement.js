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
  const SLAB=upper-.60, RAIL=upper+1, HEAD=2.2, EDGE=.07;
  const soffit=(x,z,r=0)=>{
    const d=Math.hypot(x-cx,z)-r;
    const machinery=d<5?BL.pokerQuantum.clearance(d):0;
    const ice=z<front+r && z>rear-r && Math.abs(x-cx)<12+r;
    return top-Math.max(machinery,ice?2.63:0);
  };
  const clampQuantumView=(p,x,y,z)=>{
    const dx=p.x-x,dy=p.y-y,dz=p.z-z;
    const hit=BL.pokerQuantum.cameraHit(x-cx,y-top,z,dx,dy,dz);
    if(hit>=1)return;
    const near=Math.max(0,hit-.06/Math.max(.06,Math.hypot(dx,dy,dz)));
    p.x=x+dx*near;p.y=y+dy*near;p.z=z+dz*near;
  };
  // Use the same placement for the furnishings and their walk blocks on either level.
  const furniture=[];
  const furnish=(kind,x,y,z,yaw,hx,hz)=>{
    const solid=rect(x-hx,x+hx,z-hz,z+hz,y);
    furniture.push({kind,x,y,z,yaw,solid});solids.push(solid);
  };
  // Keep the whole pressure window walkable. Conversation groups face each other
  // across the window bays, clear of the central vista and the glass itself.
  const lounges=[cx-19,cx+19],seatZ=38.5,span=(east-west)/10,windowSpan=(east-west)/9;
  // Seven bays between the lift jambs keep the ice block on the centreline.
  const rearPier=j=>cx+(j-4.5)*(8*span-1.72)/7;
  for(const y of [upper,lower])for(let j=1;j<9;j++){
    const x=rearPier(j),u=west+j*windowSpan;
    solids.push(rect(x-.31,x+.31,rear,rear+.57,y));
    solids.push(rect(u-.31,u+.31,front-.59,front,y));
  }
  for(const y of [upper,lower])for(const x of lounges){
    for(const side of [-1,1]){
      furnish("sofa",x+side*3,y,seatZ,side<0?Math.PI:0,.60,2);
      // Aim the window chairs at the vent. Enclose their rotated backs and arms.
      const chair=x+side*1.3,turn=Math.atan2(cx-chair,82-(seatZ-3));
      furnish("armchair",chair,y,seatZ-3,Math.PI/2+turn,.55,.50);
    }
    furnish("lowTable",x,y,seatZ,0,.5,.9);
  }
  for(const q of suites){
    const x=q.x+q.sign*5.8;
    furnish("armchair",x,q.y,9.2,q.sign<0?Math.PI:0,.45,.48);
    furnish("lowTable",x,q.y,7.5,0,.5,.9);
  }
  // Mounting and headroom use the same footprint. Both ends of the upper
  // centreline stay open for the transaction channel.
  const fixtures=[];
  const fixture=(x,y,z,scale)=>fixtures.push({x,y,z,scale,radius:5.08*scale,bottom:y+clearance-2.23*scale});
  for(const y of [upper,lower])for(const x of lounges)fixture(x,y,seatZ,1);
  for(const z of [-22,24])fixture(cx,lower,z,.88);
  for(const q of suites)fixture(q.x,q.y,0,.93);
  const lightCeiling=(x,z,y,r)=>{
    for(const f of fixtures){
      if(y===f.y && (x-f.x)**2+(z-f.z)**2<(r+f.radius)**2)return f.bottom;
    }
    return Infinity;
  };
  // The central fixture lights both storeys. Each private floor uses the two table lamps
  // on its own side of the slab, so lights from the other floor never shine through it.
  const floorLamps=[upper,lower].map(y=>new Float32Array([
    cx,y+6,0,21,1.48,2.04,2.36,0,
    (west-18)/2,y+3.3,0,12,2.4,1.72,1.1,0,
    (east+6)/2,y+3.3,0,12,2.4,1.72,1.1,0,
    cx,y+4.3,-22,16,1.14,1.9,2.35,0,
    cx,y+.65,17,12,3.17,.69,.13,0,
    cx-2.34,y+.46,29,13,4.38,.89,.13,0,
    cx+2.34,y+.46,29,13,4.38,.89,.13,0,
    cx,y+2.4,45.6,24,4.8,1.02,.16,0,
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
  // Include a short running approach on the upper deck.
  const atRail=(x,z,feet)=>Math.abs(feet-upper)<.05 && floorAt(x,z,feet)===upper && rimDepth(x,z)>=-5;
  // The architectural ceiling is measured independently of the fitted lights.
  const ceilingAt=(x,z,feet)=>{
    const floor=floorAt(x,z,feet);
    if(floor===-Infinity)return Infinity;
    return floor===lower && !inside(x,z)?SLAB:soffit(x,z);
  };
  const overheadAt=(x,z,feet,r)=>Math.min(ceilingAt(x,z,feet),lightCeiling(x,z,floorAt(x,z,feet),r));
  // The ceiling over a body of radius r and height h: lower under a doorway's head, the slab's edge and the hanging machine.
  const headroomAt=(x,z,feet,r,h)=>{
    let ceiling=overheadAt(x,z,feet,r);
    if(ceiling===Infinity)return ceiling;
    const floor=floorAt(x,z,feet);
    for(const f of lintels)if(f.y===floor && feet<f.top && Math.abs(x-f.x)<f.hx+r && Math.abs(z-f.z)<f.hz+r)ceiling=Math.min(ceiling,f.top);
    if(floor===lower){
      // Only for a head coming up under the edge: one dropping past it from the balcony is never pulled down.
      if(feet+h<SLAB+.3 && ceiling>SLAB && rimDepth(x,z)<r+EDGE)ceiling=SLAB;
    }
    return Math.min(ceiling,soffit(x,z,r));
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
    if(feet+head>y+clearance-2.23 && feet+head>lightCeiling(bx,bz,y,r))return false;
    if(feet+head>top-22.04){
      const to=soffit(bx,bz,r);
      if(feet+head>to && to<soffit(ax,az,r))return false;
    }
    for(const f of solids)if(f!==occupied && Math.abs(f.y-y)<.4 && BL.pokerModels.crosses(ax,az,bx,bz,r,f))return false;
    return true;
  };
  // The Hangar's wrapping field. Ash, sparks and ice share the same breeze.
  // Each spark carries its own soft halo in the same draw as its hot core.
  const fleck=(ice,lite,ash)=>{
    if(lite){
      // Canvas sorts the faces of each instance, but paints picture transforms later.
      const g=M.geometry(),ink=BL.math.hexToRgb(ash?"#675b5c":ice?"#9be8ff":"#ffc457");
      for(let j=0;j<(ice?3:1);j++){
        const a=j*tau/3,c=Math.cos(a),s=Math.sin(a);
        const point=(x,y)=>M.pushVert(g,x*c-y*s,x*s+y*c,0);
        M.face(g,[point(-.12,-.10),point(.12,-.10),point(0,ice?.34:.26)],ink,{emissive:1});
      }
      g.castShadow=false;
      return g;
    }
    const map=document.createElement("canvas"),c=map.getContext("2d");
    map.width=map.height=128;
    c.translate(64,64);
    if(ash){
      // Soot darkens the ice, but the torn rim still catches the firelight.
      const g=M.panel({w:1,h:1,tilesX:1,tilesY:1,color:"#ffffff",emissive:1});
      c.fillStyle="#1a161dda";c.beginPath();c.moveTo(-13,-3);c.lineTo(9,-15);
      c.lineTo(6,-4);c.lineTo(16,2);c.lineTo(-5,12);c.fill();
      c.fillStyle="#dc9572c4";c.beginPath();c.moveTo(-5,12);c.lineTo(16,2);c.lineTo(1,6);c.fill();
      c.fillStyle="#75656b9e";c.fillRect(-23,5,4,6);c.fillRect(9,16,3,4);
      g.castShadow=false;
      g.imageSurface={rect:[-.5,-.5,1,1],fallback:()=>map,soft:true,cutout:true,blend:"alpha",bright:0};
      return g;
    }
    const glow=c.createRadialGradient(0,0,0,0,0,63);
    glow.addColorStop(0,ice?"#faffff":"#fff7a7");
    glow.addColorStop(.09,ice?"#83efffe6":"#ff9d2bef");
    glow.addColorStop(.22,ice?"#50bff946":"#ff500253");
    glow.addColorStop(.55,ice?"#378eff14":"#f432021b");
    glow.addColorStop(1,ice?"#086cff00":"#d20e0000");
    c.fillStyle=glow;c.fillRect(-64,-64,128,128);
    if(ice){
      for(let j=0;j<6;j++){
        c.rotate(tau/6);
        c.fillStyle=["#ffffff","#96f4ff","#42c6ff"][j%3];
        c.beginPath();c.moveTo(0,0);c.lineTo(0,-12);c.lineTo(10.4,-6);c.fill();
        c.fillStyle="#e2fcffbb";
        c.beginPath();c.moveTo(-2,-8);c.lineTo(0,j%3===0?-42:-23);c.lineTo(2,-8);c.fill();
      }
    }else{
      c.fillStyle="#fff4a7";c.beginPath();c.moveTo(-5,1);c.lineTo(1,-17);
      c.lineTo(5,2);c.lineTo(-1,9);c.fill();
    }
    const g=M.panel({w:1,h:1,tilesX:1,tilesY:1,color:"#ffffff",emissive:1});
    g.castShadow=false;
    g.imageSurface={rect:[-.5,-.5,1,1],fallback:()=>map,soft:true,cutout:true,blend:"add",bright:.68};
    return g;
  };
  const airCurrent=(root,ice,lite,ash=false)=>{
    const rand=BL.math.mulberry32(ash?3047:ice?911:2121),count=ash?(lite?44:320):lite?120:740,span=38;
    const seed=new Float32Array(count*5),data=new Float32Array((count+2)*20);
    for(let i=0;i<seed.length;i++)seed[i]=rand();
    const node=S.createNode({geometry:fleck(ice,lite,ash),instanceData:data,instanceCount:count+2,
      drawInstanceCount:0,instanceVersion:0,fixedInstanceCapacity:true,sightHidden:true});
    S.addChild(root,node);
    const wrap=(x,c)=>x-span*Math.floor((x-c)/span+.5);
    const view=new Float32Array(16),up={x:0,y:1,z:0};
    let used=0;
    const put=(x,y,z,size,angle,alpha)=>{
      const o=20*used++,a=size*Math.cos(angle),b=size*Math.sin(angle);
      for(let j=0;j<3;j++){
        const r=view[4*j],u=view[4*j+1];
        data[o+j]=a*r+b*u;data[o+j+4]=a*u-b*r;data[o+j+8]=view[4*j+2];
      }
      data[o+12]=x;data[o+13]=y;data[o+14]=z;data[o+15]=data[o+16]=1;
      data[o+18]=-1-alpha;
    };
    // Keep the lights on the same paths as the two brightest drifting flecks.
    // They cast onto the stone without a lamp for every particle.
    const update=(camera,t,lights,offset,floor)=>{
      const eye=camera.position;
      node.visible=ice?eye.z<42:eye.z> -42;
      if(!node.visible)return offset;
      BL.math.mat4.lookAt(view,eye,camera.target,camera.up || up);
      used=0;
      const breeze=.28*t;
      for(let i=0;i<count;i++){
        const k=5*i,p=tau*seed[k],a=p+t*(.52+seed[k+1]*.72);
        const u=seed[k+3]+t*(ash?-.036:ice?-.027:.043)*(.61+seed[k+1]);
        const age=u-Math.floor(u),lift=ice || ash?1-age:age;
        const z=wrap(seed[k+2]*span+1.22*Math.cos(.73*a)+(ice?breeze:ash?-breeze:0),eye.z);
        if(z<=rear+.6 || z>=front-.55)continue;
        const x=wrap(seed[k+4]*span+.87*Math.sin(a)+.68*Math.sin(.38*z+.61*t),eye.x);
        if(x<=west+.4 || x>=east-.4 || Math.abs(z)<12.3 && Math.abs(x-cx)>11.8)continue;
        // Eddies push ash into the glacier and frost out beyond the falls.
        // Fade at each particle's position so turning never switches sides.
        const frontZ=z+3.6*Math.sin((x-cx)*.37+breeze+age*4);
        const mix=Math.max(0,Math.min(1,.5+(ice?-frontZ:frontZ)/38));
        if(!mix)continue;
        const weight=mix*(2-mix);
        const y=floor+.25+(ash?6.1:10.95)*age+.16*Math.sin(a*1.31);
        const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z,d2=dx*dx+dy*dy+dz*dz;
        const fade=Math.min(1,(d2-.8)*.38,(360-d2)*.008,lift*11,(1-lift)*6);
        if(fade<=0)continue;
        const flash=.5+.5*Math.cos(2.38*a+p),size=((ice?.22:.15)+.36*seed[k+1]**3)*(.84+.35*flash);
        if(ash)put(x,y,z,.12+.23*seed[k+1],a*1.15,weight*fade*(.53+.31*flash));
        else put(x,y,z,size,ice?a*.52:.56*Math.sin(a)+.31*Math.cos(2*a),weight*fade*(.49+.51*flash));
      }
      for(let j=0;!ash && j<2;j++){
        const a=t*.65+j*3.8;
        const x=cx+(j?2.8:ice?-8.3:8.3)+1.07*Math.cos(a);
        const z=j?(ice?-26:35)+2*Math.sin(a*.7):(ice?-4:4)+6*Math.sin(a*.44);
        const y=floor+1.27+.72*Math.sin(a*1.4);
        const glow=.79+.19*Math.sin(2.3*a);
        const d2=(eye.x-x)**2+(eye.y-y)**2+(eye.z-z)**2;
        if(d2>=400)continue;
        const fade=Math.min(1,(400-d2)*.008);
        if(d2>1)put(x,y,z,.73,a,glow*fade*Math.min(1,d2-1));
        lights[offset]=x;lights[offset+1]=y;lights[offset+2]=z;lights[offset+3]=4.5;
        lights[offset+4]=glow*fade*(ice?.43:4.9);
        lights[offset+5]=glow*fade*(ice?2.17:1.22);
        lights[offset+6]=glow*fade*(ice?3.1:.15);
        offset+=8;
      }
      node.drawInstanceCount=used;node.instanceVersion++;
      return offset;
    };
    return update;
  };
  const buildSteps=function* (renderer){
    const slice={budget:BL.buildTasks.SLICE_MS,until:0,work:0};
    const g=yield* BL.pokerModels.geometrySteps(slice),root=S.createNode();
    const addTo=parent=>(geo,x=0,y=0,z=0,ry=0,sx=1,sz=1)=>{
      const n=S.createNode({geometry:geo,position:{x,y,z},rotation:{x:0,y:ry,z:0}});
      n.scale.x=sx;n.scale.z=sz;S.addChild(parent,n);return n;
    };
    const add=addTo(root);
    const lite=renderer.kind==="canvas2d";
    // Seat transforms, the channel binding and the synchronized rotor belong to the visit.
    // Keep these available even when neither of the two scenery builders has run.
    // Like the hall couches, three separate cushions share a single pick target.
    // Keep the decks separate since their seats coincide in plan.
    root.balconySeats=[];root.loungeSeats=[];
    root.seatsAt=y=>y<(upper+lower)/2?root.loungeSeats:root.balconySeats;
    const pillows=BL.pokerGalleryArt.upholstery(),drinks=BL.pokerGalleryArt.tray();
    for(const f of furniture){
      if(f.z>32 && f.kind!=="armchair")add(f.kind==="sofa"?pillows:drinks,f.x,f.y,f.z,f.yaw);
      const node=add(g[f.kind],f.x,f.y,f.z,f.yaw);
      if(f.z<28 || f.kind==="lowTable")continue;
      const sofa=f.kind==="sofa",yaw=f.yaw-Math.PI/2;
      for(const dz of sofa?[-1.17,0,1.17]:[0]){
        root.seatsAt(f.y).push({node,label:sofa?"Whale gallery sofa":"Ocean chair",floor:f.y,top:.4,
          x:f.x+.065*Math.sin(yaw),z:f.z+dz+.065*Math.cos(yaw),yaw,solid:f.solid});
      }
    }
    // Keep the glacier off the window arches and their columns.
    root.ceiling=yield* BL.pokerCeiling.buildSteps(add,lite,slice,cx,top,rear+.68,front-.68);
    root.lattice=yield* BL.pokerGalleryArt.latticeSteps(add,lite,slice);
    for(const f of fixtures)root.lattice.mount(f.x,f.y+clearance,f.z,f.scale);
    root.quantum=yield* BL.pokerQuantum.buildSteps(add,lite,slice,cx,top,lower,root.lattice.light);
    root.exterior=S.createNode();
    root.ocean=BL.pokerOcean.create();
    // Separate the vault's sight line from the lift route. Each iterator belongs
    // to this visit and advances only on approach. The normal draw uploads any
    // remaining meshes on a direct arrival or a skipped ride.
    const queue=(node,pending)=>{
      if(lite)return;
      const meshes=new Set();
      const collect=n=>{
        if(n.geometry)meshes.add(n.geometry);
        for(const child of n.children)collect(child);
      };
      collect(node);
      for(const geometry of meshes)pending.push(geometry);
    };
    const uploads=function* (pending){
      const slice={budget:2,until:performance.now()+2,work:0};
      while(pending.length){
        yield* renderer.prepareGeometrySteps(pending.pop(),slice);
        yield* BL.buildTasks.pause(slice);
      }
    };
    let water=waterSteps(root,addTo(root.exterior),lite),rooms=roomSteps(root,add,lite,g);
    let seaUpload=null,roomUpload=null;
    const seaMeshes=[];
    root.pendingUploads=[];
    queue(root,root.pendingUploads);
    const advance=steps=>steps.next().done;
    root.prepare=(lowerView,vaultView,nearLift,nearVault)=>{
      if(!water && !rooms && !seaUpload && !roomUpload)return;
      if(lowerView){
        while(water && !M.withScope("poker",advance,water)){}
        while(rooms && !M.withScope("poker",advance,rooms)){}
        water=rooms=seaUpload=roomUpload=root.pendingUploads=null;
        seaMeshes.length=0;
        return;
      }
      if(vaultView && (water || seaUpload)){
        while(water && !M.withScope("poker",advance,water)){}
        water=seaUpload=null;
        seaMeshes.length=0;
      }
      if(!nearLift && !nearVault)return;
      // Finish the room itself before spending spare time on uploads. A rider can
      // skip the trip, while the renderer can already draw an unprepared mesh.
      if(water){
        if(M.withScope("poker",advance,water)){
          water=null;
          queue(root.exterior,seaMeshes);
          seaUpload=uploads(seaMeshes);
        }
      }else if(nearLift && rooms){
        if(M.withScope("poker",advance,rooms)){
          rooms=null;
          root.pendingUploads.length=0;
          queue(root,root.pendingUploads);
          roomUpload=uploads(root.pendingUploads);
        }
      }else if(seaUpload){
        if(M.withScope("poker",advance,seaUpload))seaUpload=null;
      }else if(nearLift && roomUpload && M.withScope("poker",advance,roomUpload)){
        roomUpload=root.pendingUploads=null;
      }
    };
    return root;
  };
  const waterSteps=function* (root,outside,lite){
    const slice={budget:1,until:performance.now()+1,work:0};
    root.reef=yield* BL.pokerReef.buildSteps(outside,lite,slice,{west,east,rear,front});
    yield* BL.pokerOcean.buildSteps(outside,root.exterior,lite,slice,root.ocean);
  };
  const roomSteps=function* (root,add,lite,g){
    const slice={budget:1,until:performance.now()+1,work:0},parts=[],windows=[];
    const box=(x0,x1,y0,y1,z0,z1,color,list=parts)=>list.push(M.box({w:x1-x0,h:y1-y0,d:z1-z0,color,emissive:.29,offset:{x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2}}));
    const mesh=BL.pokerMarble.staticMesh;
    const face=(geo,points,color,e=.29)=>M.face(geo,points.map(p=>M.pushVert(geo,...p)),BL.math.hexToRgb(color),{emissive:e});
    const beam=(a,b,w,c,e=.34)=>M.beam(...a,...b,w,c,e);
    // Give each ceiling one continuous projection of the vault photograph.
    // The four wings share their grain with the underside of the oval lip.
    const glacier="#6596b0",wings=[],lip=M.geometry();
    const framework=g=>BL.pokerIce.framework(g,lite);
    const freeze=g=>add(mesh(BL.pokerIce.frosted(BL.pokerIce.material(g,lite))));
    // A long backing face can paint over nearby tiles on Canvas. Give the
    // underside short faces there and leave the finished floor as the only top.
    const ceiling=(x0,x1,z0,z1,y)=>{
      const frozen=y===SLAB && z0!==14;
      const g=M.geometry();
      for(let x=x0;x<x1;x+=4)for(let z=z0;z<z1;z+=4){
        const X=Math.min(x+4,x1),Z=Math.min(z+4,z1);
        const a=[x,y,z],b=[X,y,z],c=[X,y,Z],d=[x,y,Z];
        if(frozen){
          const tint=Math.sin(x*.47+z*.23)+Math.cos(z*.51-x*.12);
          face(g,[a,b,c],tint>0?"#86b4c7":glacier);
          face(g,[a,c,d],tint>.6?"#b2d9e7":tint<-.6?"#487996":glacier);
        }else face(g,[a,b,c,d],marble);
      }
      if(frozen)wings.push(g);
      else parts.push(g);
    };
    // The relief sits above a continuous backing on each deck.
    const slab=(x0,x1,z0,z1)=>{
      for(const y of [lower,upper]){
        if(lite)ceiling(x0,x1,z0,z1,y-.6);
        else if(y===upper && z0!==14)box(x0,x1,SLAB,y-.24,z0,z1,glacier,wings);
        else box(x0,x1,y-.6,y-.24,z0,z1,z0===14?"#261b21":marble);
      }
    };
    slab(west,east,rear,-14);
    yield* BL.buildTasks.pause(slice);
    slab(west,east,14,front);
    yield* BL.buildTasks.pause(slice);
    slab(west,cx-10,-14,14);slab(cx+10,east,-14,14);
    yield* BL.buildTasks.pause(slice);
    // A pressure window fills the entire lower atrium. Collision stays flat.
    box(cx-10,cx+10,lower-.08,lower-.014,-14,14,"#207799",windows);
    // The slab opens for the transaction channel and the lake at its head. A thin
    // lid over both beds keeps the sun out of the cut.
    const soffitIce=BL.pokerCeiling.underside(west-cx,east-cx,rear,front,lite);
    const roofIce=add(mesh(BL.pokerIce.frosted(BL.pokerIce.material(lite?soffitIce:M.merge(soffitIce,
      M.box({w:east-west,h:.012,d:front-rear,color:glacier,emissive:.29,
        offset:{x:0,y:BL.pokerCeiling.LID,z:(rear+front)/2}})),lite))),cx,top);
    // Keep the backing behind the projected channel and glacier at grazing angles.
    if(lite)roofIce.depthBias=3;
    yield* BL.buildTasks.pause(slice);
    // The soffit and fascia return around the oval. Two ice lips frame a
    // luminous band of cut glass, visible from the lower approach in both directions.
    const deck=M.geometry(),rail=[];
    for(let i=0;i<rim.length;i++){
      const p=rim[i],q=rim[(i+1)%rim.length];
      const at=(p,h)=>[p.x,upper+h,p.z],out=(p,h)=>[p.outerX,upper+h,p.outerZ];
      face(lip,[at(q,-.6),at(p,-.6),out(p,-.6),out(q,-.6)],glacier);
      for(const [h,k,c,e] of [[-.60,-.49,glacier,.4],[-.49,-.43,honey,.92],[-.43,-.16,i%2?"#166875":"#389498",.56],
        [-.16,-.10,honey,.92],[-.10,0,glacier,.42]])face(c===glacier?lip:deck,[at(p,h),at(q,h),at(q,k),at(p,k)],c,e);
      const mid=h=>[(p.x+q.x)/2,upper+h,(p.z+q.z)/2];
      rail.push(beam(at(p,0),at(p,1.02),.058,gold),beam(at(p,1.04),at(q,1.04),.083,gold),
        beam(at(p,.15),at(q,.15),.065,bronze),beam(at(p,.93),at(q,.93),.027,honey,.86));
      if(!lite)for(const end of [p,q])rail.push(beam(at(end,.54),mid(.16),.032,gold),beam(at(end,.54),mid(.94),.032,gold));
      if(i%4===2)rail.push(M.moved(M.lathe({segments:8,profile:[[.09,0],[.12,.08],[.08,.18],[0,.22]],color:honey,emissive:.95}),p.x,upper+1.06,p.z));
    }
    freeze(M.merge(...wings,lip));
    add(mesh(deck));
    add(framework(M.merge(...rail)));
    yield* BL.buildTasks.pause(slice);
    yield* BL.pokerEmberGlacier.floorSteps(add,lite,slice,cx,lower,upper,rim,east-cx,rear,front,clearance);
    yield* BL.buildTasks.pause(slice);
    // The two south inlays follow the same centres as the north runners.
    // A single molten surface under each pane. Canvas splits it into dark
    // crust and an irregular incandescent seam down the middle.
    const cracks=M.geometry(),pane=M.geometry(),falls=M.geometry(),noise=BL.math.mulberry32(20091),count=lite?48:216;
    // The lower channels meet the edge of the pressure window at z=14.
    // A flat lip curls over into a narrower stream outside the shaft rings.
    const spill=(x,r,side)=>{
      const steps=lite?28:64,slices=lite?6:12;
      let last;
      for(let i=0;i<=steps;i++){
        const t=i/steps,h=68*t*t,turn=1-Math.exp(-t*36),phase=side*2.8+t*44;
        const z=14-.41*turn-.69*t,drift=.078*turn*Math.sin(phase*.51);
        const width=r*(1-turn*(.24+.08*Math.sin(phase)+.05*Math.sin(phase*2.7)));
        const row=[];
        for(let k=0;k<slices;k++){
          const a=tau*k/slices,u=Math.cos(a),v=Math.sin(a);
          const ripple=.023*turn*Math.sin(phase*1.7+u*8);
          row.push(M.pushVert(falls,x+drift+width*u,.012-h,z-.108*turn*v+ripple));
        }
        if(last)for(let k=0;k<slices;k++){
          const j=(k+1)%slices;
          const c=lite && (i+k)%4===0?"#ffde69":"#ff5b0b";
          M.face(falls,[last[k],row[k],row[j],last[j]],BL.math.hexToRgb(c),{emissive:1});
          if(!lite)falls.faces[falls.faces.length-1].water="magma";
        }
        last=row;
      }
    };
    for(const side of [-1,1]){
      let last,lip;
      for(let i=0;i<=count;i++){
        const t=i/count,z=14+31.84*t,x=side*(2.14+.79*t*t),r=.435+.24*t*t;
        if(!i)spill(x,r,side);
        // The crust buckles against the current and sinks into the ash.
        // Ease out the lateral breaks at the fall so the lips still meet.
        const rough=Math.min(1,t*22),bend=rough*(.051*Math.sin(1.9*z+side)+.04*Math.sin(z*4.1));
        const left=bend-r+rough*.19*(noise()-.46),right=bend+r+rough*.19*(noise()-.54);
        const cuts=[left-.37-.39*noise(),left-.08-.2*noise(),left];
        if(lite){
          const vein=.13*Math.sin(z*1.89+side)+.058*Math.sin(4*z)+.1*(noise()-.5);
          const width=(.024+.11*t)*(.31+noise());
          cuts.push(vein-width,vein,vein+width);
        }
        cuts.push(right,right+.08+.2*noise(),right+.37+.39*noise());
        const row=cuts.map((u,k)=>{
          const band=Math.min(k,cuts.length-1-k);
          const h=band===0?-.06:band===1?.014+rough*.15*noise():.012;
          return M.pushVert(cracks,x+u,h,z);
        });
        if(last)for(let k=0;k<row.length-1;k++){
          const band=Math.min(k,row.length-2-k),hot=band===3,melt=!lite && band===2;
          const c=band===0?(noise()<.5?"#100d12":"#2a1e20"):
            band===1?(noise()<.17?"#c33b0c":"#49170d"):hot?(noise()<.37?"#ffe273":"#ff570c"):"#331614";
          M.face(cracks,[last[k],row[k],row[k+1],last[k+1]],BL.math.hexToRgb(c),{emissive:hot || melt?1:.45});
          if(melt)cracks.faces[cracks.faces.length-1].water="magma";
        }
        if(!lite){
          const edge=[[x+left,.016,z],[x+right,.016,z]];
          if(lip)face(pane,[lip[0],edge[0],edge[1],lip[1]],"#e4955a",.2);
          lip=edge;
        }
        last=row;
      }
    }
    falls.castShadow=false;
    add(mesh(falls),cx,lower);
    const veins=mesh(cracks);
    for(const y of [lower,upper]){
      const node=add(veins,cx,y);
      // Canvas sorts by face centre. Clear the diagonal half-span of a floor tile.
      if(lite)node.depthBias=-1.9;
      else windows.push(M.moved(M.merge(pane),cx,y,0));
    }
    yield* BL.buildTasks.pause(slice);
    // Keep the ring of measurement lamps around clear glass.
    const surround=M.geometry(),polar=(a,r)=>[r*Math.cos(a),0,r*Math.sin(a)];
    // Sixteen radial braces pick up the corners of the pressure frame.
    const edge=a=>{
      const c=Math.cos(a),s=Math.sin(a),k=Math.max(Math.abs(c),Math.abs(s));
      return [10*c/k,0,14*s/k];
    };
    for(let i=0;i<96;i++){
      const a=tau*i/96,b=tau*(i+1)/96;
      if(i%6===0)parts.push(beam(polar(a,5.62).map((v,k)=>k===0?v+cx:k===1?lower-.09:v),
        edge(a).map((v,k)=>k===0?v+cx:k===1?lower-.09:v),.18,bronze,.57));
      for(const [r,s,c] of [[3.97,4.07,gold],[4.07,4.4,i%4?marble:pearl],
        [4.4,4.5,bronze],[4.5,5.18,i%2?"#23626c":"#33818a"],[5.18,5.3,honey],[5.3,5.6,marble],[5.6,5.67,gold]]){
        face(surround,[polar(b,r),polar(b,s),polar(a,s),polar(a,r)],c,c===honey?.86:.4);
      }
    }
    add(mesh(surround),cx,lower+.012);
    const header=.18,frames=[];
    const post=(x0,x1,y0,y1,z0,z1)=>{
      if(z0>=14)box(x0,x1,y0,y1,z0,z1,bronze);
      else box(x0,x1,y0,y1,z0,z1,glacier,frames);
    };
    // Keep the up and down arrows on either side of the gallery return label.
    const arrows=mesh(M.merge(...[-1,1].flatMap(k=>[
      beam([k*1.34,-.17,.18],[k*1.34,.17,.18],.05,honey,.9),
      beam([k*1.20,k*.03,.18],[k*1.34,k*.17,.18],.05,honey,.9),
      beam([k*1.48,k*.03,.18],[k*1.34,k*.17,.18],.05,honey,.9)])));
    for(const y of [upper,lower]){
      yield* BL.buildTasks.pause(slice);
      const lid=y+clearance;
      // Continuous glazing on the four elevations. The lift lobbies open into
      // the two end bays at the back, between the existing solid jambs.
      for(const x of [west+.09,east-.09]){
        box(x-.025,x+.025,y+.19,lid-.14,rear,front,"#77dadd",windows);
        for(const h of [y,lid-.14])post(x-.09,x+.09,h,h+.14,rear,front);
        post(x-.09,x+.09,y+.14,y+.20,rear,front);
        for(let i=0;i<=12;i++){
          const z=rear+i*(front-rear)/12;
          post(x-.086,x+.086,y,lid,z-.058,z+.058);
        }
      }
      for(const [a,b] of [[west,west+.4],[west+6.4,west+6.7],[east-6.7,east-6.4],[east-.4,east]])post(a,b,y,lid,rear,rear+.18);
      for(const z of [rear+header/2,front-header/2]){
        const inset=z<0?6.7:0,a=west+inset,b=east-inset;
        box(a,b,y+.19,lid-.14,z-.024,z+.024,"#77dadd",windows);
        for(const h of [y,lid-.14])post(a,b,h,h+.14,z-header/2,z+header/2);
        post(a,b,y+.14,y+.20,z-.09,z+.09);
      }
      for(const x of [west+.4,east-6.4])box(x,x+6,y+3.2,lid,rear,rear+.18,walnut);
      for(const x of [west+3.4,east-3.4]){
        const liftSign=BL.pokerTerrace.entranceSign("LIFTS");
        liftSign.position.x=x;liftSign.position.y=y+3.7;liftSign.position.z=rear+.30;
        BL.pokerTerrace.signRelief(liftSign,arrows);S.addChild(root,liftSign);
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
      // Keep the two floor inlays leading to the lounge clear of the ice above.
      for(const side of [-1,1])for(const t of [0,.23]){
        const u=cx+side*(10+t);
        box(u-.052,u+.052,y+.001,y+.009,14,front,gold);
      }
    }
    // End each corbel at the roof, short of the glass channel and its sightline.
    const vault=[],inlay=M.geometry(),stepsPerArch=lite?8:20;
    for(const side of [-1,1]){
      const at=(t,z,trim=0)=>{
        const a=t*Math.PI/2;
        return [side*(10.36+(1.95-trim)*Math.cos(a)),4.66+(8.05-trim)*Math.sin(a),z];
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
    const arcade=framework(M.merge(inlay,...vault));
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
    add(framework(M.merge(shells,...cheeks)),cx,lower);
    yield* BL.buildTasks.pause(slice);
    // Scalloped arcades. The front bays have open spandrels to the water.
    // On the blind walls a fan of leaded glass catches the light behind each rib.

    const glassFan=M.geometry(),emberFan=M.geometry();
    const arch=(blind,warm=false)=>{
      const frame=[],half=span/2;
      const arc=(a,r=1,d=0)=>[half*r*Math.cos(a),10.03+2.19*r*Math.sin(a),d];
      const count=lite?10:20;
      for(let i=0;i<count;i++){
        const a=i*Math.PI/count,b=(i+1)*Math.PI/count;
        frame.push(beam(arc(a),arc(b),.18,bronze),beam(arc(a,.944,.035),arc(b,.944,.035),.061,honey,.91));
        if(blind){
          const mid=(a+b)/2;
          const fan=warm?emberFan:glassFan;
          const dark=warm?"#341510":"#267b89",light=warm?"#823718":"#7ec7ba";
          const shade=warm?"#170f0d":"#164361",gleam=warm?"#4a1d13":"#317987";
          face(fan,[[0,10.03,0],arc(a),arc(mid,.76)],i%2?light:dark,.65);
          face(fan,[[0,10.03,0],arc(mid,.76),arc(b)],i%2?gleam:shade,.65);
          face(fan,[arc(a),arc(b),arc(mid,.76)],i%2?"#ffc46b":"#e28e52",.86);
          frame.push(beam([0,10.03,.02],arc(a,1,.02),.035,gold));
        }
      }
      if(blind){
        frame.push(beam([-half,10.03,.04],[half,10.03,.04],.09,gold));
      }
      frame.push(M.moved(M.bevelBox({w:.34,d:.23,h:.61,bevel:.05,color:gold,emissive:.51}),0,12.24,0));
      const g=M.merge(...frame);
      if(!warm)return framework(g);
      g.tintedMetal=.48;
      return mesh(g);
    };
    const fan=arch(true),open=arch(false),warm=arch(false,true),panels=mesh(glassFan);
    yield* BL.buildTasks.pause(slice);
    const emberArch=arch(true,true),emberPanels=mesh(emberFan);
    const pier=framework(M.shaded([BL.pokerMarble.column({h:clearance,r:.235})]));
    const copper=M.shaded([BL.pokerMarble.column({h:clearance,r:.235})]);
    copper.tintedMetal=.49;
    const hotPier=mesh(copper);
    for(const y of [upper,lower]){
      for(let j=0;j<9;j++){
        add(warm,west+(j+.5)*windowSpan,y,front-.19,Math.PI,windowSpan/span);
        if(j>0 && j<8)add(open,(rearPier(j)+rearPier(j+1))/2,y,rear+.21,0,(rearPier(j+1)-rearPier(j))/span);
      }
      for(let j=1;j<9;j++){
        const x=rearPier(j);
        add(pier,x,y,rear+.26);
        add(hotPier,west+j*windowSpan,y,front-.28);
      }
      for(const side of [-1,1]){
        const x=side<0?west+.23:east-.23;
        const pitch=(front-rear)/12;
        for(let j=0;j<12;j++)add(j>=7?warm:open,x,y,rear+(j+.5)*pitch,-side*Math.PI/2,pitch/span);
        const mid=cx+side*20.9;
        for(const dir of [-1,1]){
          for(let j=-1;j<=1;j++){
            const x=mid+j*5.8,turn=dir<0?Math.PI:0;
            add(dir>0?emberArch:fan,x,y,dir*12.24,turn,.97,1);
            add(dir>0?emberPanels:panels,x,y,dir*12.24,turn,.97,1);
          }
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
    for(const y of [upper,lower])for(const x of lounges)add(rug,x,y,seatZ,0,4.65,4.5);
    const art=yield* BL.pokerGalleryArt.buildSteps(add,lite,slice,cx,[upper,lower],clearance);
    root.mobiles=art.rays;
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
        for(const h of [.26,1.2,5.65,6.1,12.18])post(face-.13,face+.13,y+h,y+h+.055,a,b);
        for(let z=a+.9;z<b-.3;z+=1.6)post(face-.12,face+.12,y+1.22,y+12.18,z,z+.04);
        // The vault springs directly from a stepped ice cornice.
        for(const [h,d,w] of [[5.78,.27,.24],[5.99,.31,.083],[6.08,.21,.15]])
          post(face-d,face+d,y+h,y+h+w,a,b);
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
      add(g.base,x,y);add(g.stone,x,y,0,0,BL.pokerModels.TOP_A,BL.pokerModels.TOP_B);
      add(g.rim,x,y,0,0,4.5*BL.pokerModels.TABLE_K,2.92*BL.pokerModels.TABLE_K);
      add(g.felt,x,y,0,0,BL.pokerModels.FELT_A,BL.pokerModels.FELT_B);
    }
    yield* BL.buildTasks.pause(slice);
    add(framework(M.merge(...frames)));
    yield* BL.buildTasks.pause(slice);
    add(BL.pokerMarble.staticMesh(M.merge(...parts)));
    const glass=M.merge(...windows);glass.glassOpacity=.038;glass.glassGrazing=.09;glass.castShadow=false;add(BL.pokerMarble.staticMesh(glass));
    yield* BL.buildTasks.pause(slice);
    const embers=airCurrent(root,false,lite),iceDust=airCurrent(root,true,lite);
    const ash=airCurrent(root,false,lite,true);
    root.air=(camera,elapsed,calm,lights,offset)=>{
      const t=calm?0:elapsed,level=camera.position.y<upper?lower:upper;
      ash(camera,t,lights,offset,level);
      return iceDust(camera,t,lights,embers(camera,t,lights,offset,level),level);
    };
  };
  BL.pokerBasement=Object.freeze({suites,wireY,worldY,floorAt,atRail,ceilingAt,overheadAt,headroomAt,areaAt,clear,clampQuantumView,lighting,buildSteps});
})();
