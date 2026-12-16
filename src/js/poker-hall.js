// The Ember Den's Bitcoin showpieces. All motion shares the scene clock and a fixed set of nodes.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const BRASS = "#b8893b", LIGHT = "#e2c88d", BLACK = "#17140f", ORANGE = "#f7931a";
  const MOON_RADIUS = 26;
  const cache = M.scopedMap();
  const box = (x, y, z, w, h, d, color, emissive = 0) => M.box({ w, h, d, color, emissive, offset: { x, y, z } });
  const turn = (profile, color, segments, emissive = 0) => M.lathe({ profile, color, segments, emissive });
  const child = (root, geometry, x = 0, y = 0, z = 0) => {
    const n = S.createNode({ geometry, position: { x, y, z } });
    S.addChild(root, n);
    return n;
  };

  // The low-resolution map keeps the crater chain visible on Canvas and while the full atlas decodes.
  // Both maps use east-positive longitude, north at the top, with the near side centred on local +z.
  const lunarSurface = (sparse, canvas) => {
    const key = "luna-" + sparse + "-" + canvas;
    if (cache.has(key)) return cache.get(key);
    const map = BL.pokerMoonMap, land = M.geometry();
    const cols = sparse ? 64 : 96, rows = cols / 2, radius = MOON_RADIUS;
    const samples = map.fallback;
    const nibble = offset => {
      const digit = samples.charCodeAt(offset);
      return digit <= 57 ? digit - 48 : (digit | 32) - 87;
    };
    const sample = (u, v, channel) => {
      const x = Math.floor(u * map.width) % map.width, y = Math.min(map.height - 1, Math.floor(v * map.height));
      const at = (y * map.width + x) * 4 + channel * 2;
      return nibble(at) * 16 + nibble(at + 1);
    };
    land.normals = [];
    // The overlapping basins interrupt the silhouette as they turn toward the limb.
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, lat = Math.PI * (0.5 - v), cosLat = Math.cos(lat), y = Math.sin(lat);
      for (let i = 0; i < cols; i++) {
        const u = i / cols, lon = (u - 0.5) * Math.PI * 2;
        const r = radius - 1.6 * sample(u, v, 1) / 255;
        const x = Math.sin(lon) * cosLat, z = Math.cos(lon) * cosLat;
        M.pushVert(land, x*r, y*r, z*r);
        land.normals.push(x, y, z);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = (i + 1) % cols, a = j*cols, b = a+cols;
      const face = j === 0 ? [a+i, b+i, b+k] : j === rows-1 ? [a+i, b+i, a+k] : [a+i, b+i, b+k, a+k];
      const u = (i + 0.5) / cols, v = (j + 0.5) / rows;
      const tone = sample(u, v, 0);
      M.face(land, face, [tone, tone, Math.min(255, tone + 3)], { emissive: 0.76 });
    }
    land.castShadow = false; land.fogPierce = 1;
    if (!canvas && typeof Image === "function") {
      const image = new Image();
      image.onload = () => { land.imageSurface = { canvas: image, version: 1, rect: [0,0,1,1], lunar: true, smooth: true }; };
      image.src = map.jpeg;
    }
    BL.pokerMarble.staticMesh(land);
    cache.set(key, land); return land;
  };
  const hangMoon = (rig, sparse, canvas) => {
    const p = rig.parts.planets.find(planet => planet.key === "giant");
    // Replace Jupiter's complete local assembly, including moons and ring bands, in this room's rig.
    for (let i=rig.parts.spins.length-1;i>=0;i--) {
      if (rig.parts.spins[i].node.parent === p.ringNode) rig.parts.spins.splice(i,1);
    }
    for (const m of p.moons) rig.parts.moons.splice(rig.parts.moons.indexOf(m),1);
    for (const n of p.node.children.slice()) S.removeChild(p.node, n);
    const frame = S.createNode(); S.addChild(p.node, frame);
    frame.rotation.y = Math.atan2(-p.dir[0], -p.dir[2]);
    frame.rotation.x = Math.asin(p.dir[1]);
    const globe = child(frame, lunarSurface(sparse, canvas));
    const hole = rig.parts.blackHole = BL.pokerBlackHole.create(rig.parts.still, MOON_RADIUS, canvas);
    const update = rig.update;
    // The original giant turned 0.05 radians per second. Its polar axis stays fixed as the marking rotates out of sight.
    rig.update = (dt, t, opts) => {
      update(dt, t, opts);
      hole.update(dt);
      globe.rotation.y = (globe.rotation.y + dt * 0.05) % (2 * Math.PI);
    };
  };

  // Blocks depart along the north-south diameter of the entrance lake.
  const LANE_SPLIT = 29.88, BIRTH = LANE_SPLIT + .34;
  const {spans,outletBed,bankAt,FORK,BANK,CHANNEL_HALF,OUTLET,TRACK_Y,CODE_BED,PANE_Y} = BL.pokerFloor.gallery;
  const POOL = BL.pokerFloor.MEDALLIONS[1], GLASS_BOTTOM = BL.pokerFloor.TOP;
  const LAVA_Y=CODE_BED+.014, LAUNCH=1.12;

  const fanAt = z => {
    const t = Math.max(0, Math.min(1, (LANE_SPLIT-z)/2.6));
    return t*t*(3-2*t);
  };
  // A four-metre loop wraps from the bed onto either bank. Projecting diagonally
  // across the section gives upright walls and the flat bed the same glyph scale.
  const CODE_LENGTH=4, CODE_WIDTH=9, DIAGONAL=Math.SQRT1_2;
  const codeFace = (g,points,start=0,k=1) => M.face(g,points.map(([x,y,z])=>
    M.pushVert(g,(x+y)*DIAGONAL,z-start,(x-y)*DIAGONAL)),[210,199,183].map(c=>c*k),{emissive:.85*k});
  // The light falls off from the lip to the foot of each wall, in bands from the bed
  // up, and over the edge of the bed. The gallery's ceiling channel shares it.
  const CODE_WALL=Object.freeze([.34,.46,.64,.86]), CODE_FOOT=.7, CODE_EDGE=.12;
  const codeRotation = () => {
    const half=Math.PI/8;
    return new Float32Array([Math.cos(half)*DIAGONAL,Math.sin(half)*DIAGONAL,
      Math.sin(half)*DIAGONAL,Math.cos(half)*DIAGONAL]);
  };
  // Project a vertical return onto the same texture columns as the bed at the crease.
  const foldCode=(g,lite,left,right,bed,lo,hi,shade=null)=>{
    const cols=lite?Math.ceil((right-left)/.48):1, rows=lite?Math.ceil((hi-lo)/.48):shade?CODE_WALL.length:1;
    const vertex=(i,j)=>M.pushVert(g,(left+(right-left)*i/cols+bed)*DIAGONAL,lo+(hi-lo)*j/rows,0);
    for(let j=0;j<rows;j++){
      const k=shade && !lite?shade(lo+(hi-lo)*(j+.5)/rows):1, color=[210,199,183].map(c=>c*k);
      for(let i=0;i<cols;i++)
        M.face(g,[vertex(i,j),vertex(i,j+1),vertex(i+1,j+1),vertex(i+1,j)],color,{emissive:.85*k});
    }
  };
  const channelLining = (lite,sections) => {
    const tiles=new Map(), panels=[];
    let straightMesh;
    const origin=sections===spans?WELL.near:0;
    const tileAt=z=>Math.floor((z-origin)/CODE_LENGTH)*CODE_LENGTH+origin;
    const strip=(a,b,c,d,shade=1)=>{
      const length=Math.max(b[2]-a[2],c[2]-d[2]);
      const cuts=[0,1];
      for(let z=tileAt(a[2])+CODE_LENGTH;z<Math.max(b[2],c[2])-1e-6;z+=CODE_LENGTH)
        cuts.push((z-a[2])/length);
      const steps=lite?Math.ceil(length/.48):1;
      for(let k=1;k<steps;k++)cuts.push(k/steps);
      cuts.sort((x,y)=>x-y);
      const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
      for(let k=1;k<cuts.length;k++){
        const lo=cuts[k-1],hi=cuts[k];if(hi-lo<1e-6)continue;
        const start=tileAt(a[2]+length*(lo+hi)/2);
        let g=tiles.get(start);
        if(!g){g=M.geometry();g.castShadow=false;tiles.set(start,g);}
        const points=[mix(a,b,lo),mix(a,b,hi),mix(d,c,hi),mix(d,c,lo)];
        codeFace(g,points,start,shade);
      }
    };
    const section=(za,zb,innerA,innerB,outerA,outerB,side,bed,innerWall,shaded=!lite)=>{
      const at=(x,y,z)=>[side*x,y,z];
      const face=(a,b,c,d,k)=>side===1?strip(a,b,c,d,k):strip(d,c,b,a,k);
      const across=(t,u,k)=>face(at(innerA+(outerA-innerA)*t,bed,za),at(innerB+(outerB-innerB)*t,bed,zb),
        at(innerB+(outerB-innerB)*u,bed,zb),at(innerA+(outerA-innerA)*u,bed,za),k);
      // Canvas draws the code unshaded, and the vault's well has its own depth.
      const bands=shaded?CODE_WALL:[1],edge=shaded?CODE_EDGE:0;
      if(edge && innerWall)across(0,edge,CODE_FOOT);
      across(innerWall?edge:0,1-edge,1);
      if(edge)across(1-edge,1,CODE_FOOT);
      bands.forEach((k,i)=>{
        const lo=bed+(PANE_Y-bed)*i/bands.length,hi=bed+(PANE_Y-bed)*(i+1)/bands.length;
        face(at(outerA,lo,za),at(outerB,lo,zb),at(outerB,hi,zb),at(outerA,hi,za),k);
        if(innerWall)face(at(innerA,hi,za),at(innerB,hi,zb),at(innerB,lo,zb),at(innerA,lo,za),k);
      });
    };
    const bed=CODE_BED;
    for(const {za,zb,side,ia,ib,oa,ob} of sections){
      if(zb!==OUTLET){section(za,zb,ia,ib,oa,ob,side,bed,ia||ib);continue;}
      const n=BL.pokerFloor.lakeSectors(lite);
      for(let k=0;k<n/16;k++){
        const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n;
        const x=side*POOL.ro*Math.sin(a),u=side*POOL.ro*Math.sin(b);
        const z=POOL.z-POOL.ro*Math.cos(a),v=POOL.z-POOL.ro*Math.cos(b);
        const left=[x,bed,za],right=[u,bed,za],l=[x,outletBed(x),z],r=[u,outletBed(u),v];
        if(side===1)strip(left,l,r,right);else strip(right,r,l,left);
        if(k===n/16-1){
          const top=[u,PANE_Y,za],end=[u,PANE_Y,v];
          const bands=lite?[1]:CODE_WALL,up=(p,q,t)=>[u,p[1]+(q[1]-p[1])*t,p[2]];
          bands.forEach((k,i)=>{
            const t=i/bands.length,w=(i+1)/bands.length;
            const face=[up(right,top,t),up(r,end,t),up(r,end,w),up(right,top,w)];
            strip(...side===1?face:face.reverse(),k);
          });
        }
      }
    }
    if(sections!==spans)return [{start:0,mesh:tiles.get(0)}];
    // The lock and the indoor rollers share one straight bed and two full-height banks.
    for(const side of [-1,1]){
      section(lip,WELL.near,0,0,streamHalf,streamHalf,side,-WELL.depth-.015,false,false);
      section(hatchFar,lip,bedHalf,bedHalf,streamHalf,streamHalf,side,-WELL.depth-.015,false,false);
    }
    for(const [start,g] of tiles){
      // The straight sections on either side of the bull instance one mesh.
      const straight=start>=WELL.near && start+CODE_LENGTH<=-FORK || start>=FORK && start+CODE_LENGTH<=26;
      if(straight && !straightMesh)straightMesh=g;
      panels.push({start,mesh:straight?straightMesh:g});
    }
    // Looking back from the vault, the widening exposes two returns and the step
    // below the incoming channel. Fold the running code down this entire end wall.
    const endWall=M.geometry(), bottom=-WELL.depth-.015;
    endWall.castShadow=false;
    const endPanel=(left,right,top)=>foldCode(endWall,lite,left,right,bottom,0,top-bottom);
    endPanel(-streamHalf,-CHANNEL_HALF,PANE_Y);
    endPanel(-CHANNEL_HALF,CHANNEL_HALF,bed);
    endPanel(CHANNEL_HALF,streamHalf,PANE_Y);
    panels.push({mesh:endWall,start:WELL.near,foldY:bottom});
    // Face the pickup wall back towards the incoming parcels. Reverse only
    // the winding so the same atlas scrolls down from the hatch to the bed.
    const pickupWall=M.geometry();
    pickupWall.castShadow=false;
    foldCode(pickupWall,lite,-streamHalf,streamHalf,bottom,0,PANE_Y-bottom);
    for(const face of pickupWall.faces)face.i.reverse();
    panels.push({mesh:pickupWall,start:hatchFar,foldY:bottom});
    return panels;
  };
  const channelPane = () => {
    const pane=M.geometry();
    pane.glassOpacity=.065; pane.glassGrazing=.38; pane.castShadow=false;
    return pane;
  };
  const glassColor=BL.math.hexToRgb("#bad3d4");
  const channelMesh = (lite,sections=spans,forecourt=false) => {
    const frame=M.geometry(), pane=channelPane();
    const brass=BL.math.hexToRgb(BRASS);
    const glass=sections===spans?glassColor:[255,255,255];
    if(sections!==spans){
      pane.glassOpacity=.012;
      pane.glassGrazing=.06;
    }
    const quad=(g,a,b,c,d,color,emissive,side)=>{
      const ids=[a,b,c,d].map(([x,y,z])=>M.pushVert(g,side*x,y,z));
      M.face(g,side>0?ids:ids.reverse(),color,{emissive});
    };
    const band=(g,za,zb,a,b,c,d,y,color,light,side)=>
      quad(g,[a,y,za],[b,y,zb],[c,y,zb],[d,y,za],color,light,side);
    for(const {za,zb,side,ia,ib,oa,ob} of sections){
      const lakeJoin=zb===OUTLET;
      const end=lakeJoin?POOL.z-POOL.ro*Math.cos(Math.PI/8):zb;
      const edge=(a,b,inner)=>{
        if(inner)band(frame,za,end,a,b,b+.035,a+.035,PANE_Y+.001,brass,.62,side);
        else band(frame,za,end,a-.035,b-.035,b,a,PANE_Y+.001,brass,.62,side);
      };
      // Close the recessed stone joint under the planting with the channel's dark backing.
      if(forecourt){
        // Short faces let Canvas sort the lip behind each candle base.
        const steps=lite?Math.ceil((end-za)/.48):1;
        for(let i=0;i<steps;i++)band(frame,za+(end-za)*i/steps,za+(end-za)*(i+1)/steps,
          oa,ob,ob+.055,oa+.055,PANE_Y,[25,19,17],.85,side);
      }else edge(oa,ob,false);
      if(ia || ib)edge(ia,ib,true);
      if(lakeJoin){
        // Meet the circular pane on its actual rim vertices, including on Canvas.
        const n=BL.pokerFloor.lakeSectors(lite);
        for(let k=0;k<n/16;k++){
          const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n;
          const x=POOL.ro*Math.sin(a),u=POOL.ro*Math.sin(b);
          const z=POOL.z-POOL.ro*Math.cos(a),v=POOL.z-POOL.ro*Math.cos(b);
          quad(pane,[x,PANE_Y,za],[x,PANE_Y,z],[u,PANE_Y,v],[u,PANE_Y,za],glass,.32,side);
        }
      }else{
        band(pane,za,zb,ia,ib,ob,oa,PANE_Y,glass,.32,side);
      }
    }
    frame.castShadow=false;
    return {frame,pane,lining:channelLining(lite,sections)};
  };
  // The lava sits just above the channel bed. The basalt sides of the
  // crater intersect the surface, leaving the hot centre open to the track.
  const entrancePool = lite => {
    const g=M.geometry(), rings=lite?15:48, sectors=BL.pokerFloor.lakeSectors(lite);
    const center=M.pushVert(g,0,LAVA_Y,0), random=BL.math.mulberry32(5407);
    const colors=["#70190b","#bd280b","#fe4609","#ff8a11","#ffda58"].map(BL.math.hexToRgb);
    let inner;
    for(let j=1;j<=rings;j++){
      const outer=[], r=POOL.ro*j/rings;
      for(let i=0;i<sectors;i++){
        const a=2*Math.PI*i/sectors;
        outer.push(M.pushVert(g,r*Math.sin(a),LAVA_Y,r*Math.cos(a)));
      }
      for(let i=0;i<sectors;i++){
        const k=(i+1)%sectors;
        const color=lite?colors[Math.floor(random()*colors.length)]:colors[2];
        M.face(g,inner?[outer[i],outer[k],inner[k],inner[i]]:[outer[i],outer[k],center],color,{emissive:lite?.92:.07});
        g.faces[g.faces.length-1].lake=true;
      }
      inner=outer;
    }
    g.castShadow=false;
    return g;
  };
  // Fixed vents share one molten dome and one spray of little square
  // cinders. The central vent follows the actual carrier's launch phase.
  const eruptions=(root,lite,wave)=>{
    const random=BL.math.mulberry32(4735), nodes=[], vents=[];
    const colors=["#fb4806","#ffb21d","#ff6509","#dc2707","#84170b"];
    const dome=turn([[1,-.54],[1,0],[.96,.2],[.81,.58],[.48,.89],[0,1]],
      t=>colors[Math.round(t*5)],lite?8:14,1);
    // A hot reflection follows one flank as the thin cap inflates.
    const gleam=BL.math.hexToRgb("#ffe17a"),rim=BL.math.hexToRgb("#ff990b");
    for(const f of dome.faces){
      const k=f.i[0]*3,x=dome.verts[k],y=dome.verts[k+1],z=dome.verts[k+2];
      if(y>.5 && z>.2 && x<0)f.color=x<-.3?gleam:rim;
    }
    const spark=M.bevelBox({w:1,h:1,d:1,bevel:.09,color:"#ff830b",emissive:1});
    for(const f of spark.faces)if(f.i.length===4)f.color=gleam;
    dome.castShadow=spark.castShadow=false;
    const spawn=mesh=>{const n=child(root,mesh);nodes.push(n);return n;};
    for(let i=0;i<(lite?8:17);i++){
      const a=i*2.39996,r=.4+.98*random(),x=r*Math.sin(a),z=POOL.z+r*Math.cos(a);
      if(i && Math.abs(x)<.32 && z>POOL.z)continue;
      const cap=spawn(dome),spray=[];
      cap.position.x=i?x:0;cap.position.z=i?z:BIRTH-.13;
      for(let k=0;k<(i?3:11);k++){
        const theta=2*Math.PI*(k+random())/(i?3:11), reach=(i?.13:.26)+random()*(i?.19:.39);
        spray.push({n:spawn(spark),dx:Math.sin(theta)*reach,dz:Math.cos(theta)*reach,
          lift:.15+random()*(i?.24:.46),size:.018+.044*random(),spin:(random()-.5)*13});
      }
      vents.push({cap,spray,radius:i?.06+random()*.132:.29,phase:random(),rate:.34+.37*random()});
    }
    const update=(time,distance,calm)=>{
      for(let i=0;i<vents.length;i++){
        const v=vents[i], cap=v.cap, x=cap.position.x,z=cap.position.z;
        const phase=i?(time*v.rate+v.phase)%1:distance/LAUNCH;
        const burst=i?.49:.135;
        const rise=ease(phase/burst),pop=ease((phase-burst)/.09);
        const radius=v.radius*rise;
        cap.visible=radius>.006 && pop<1;
        if(cap.visible){
          cap.scale.x=cap.scale.z=radius*(1+.46*pop);
          cap.scale.y=radius*(1-pop);
          cap.position.y=LAVA_Y-.018;
        }
        const age=(phase-burst)/(i?.32:.62);
        if(age>=0 && age<1 && !calm)wave(x,z,.54*age,.105*(1-age));
        for(const s of v.spray){
          const n=s.n;
          n.visible=!calm && age>0 && age<1;
          if(!n.visible)continue;
          n.position.x=x+s.dx*age;n.position.z=z+s.dz*age;
          n.position.y=LAVA_Y+4*age*(1-age)*s.lift;
          n.scale.x=n.scale.y=n.scale.z=s.size*(1-.51*age);
          n.rotation.x=s.spin*age;n.rotation.z=age*5;
        }
      }
    };
    return {nodes,update};
  };
  const poolCover = lite => {
    const g=M.geometry(), sectors=BL.pokerFloor.lakeSectors(lite), y=PANE_Y;
    const vertex=(a,r,h)=>M.pushVert(g,r*Math.sin(a),h,r*Math.cos(a));
    const top=BL.math.hexToRgb("#bed3cc"), edge=BL.math.hexToRgb("#7caaac");
    const center=M.pushVert(g,0,y,0);
    for(let i=0;i<sectors;i++){
      const a=i*2*Math.PI/sectors, b=(i+1)*2*Math.PI/sectors;
      const u=vertex(a,POOL.ro,y), v=vertex(b,POOL.ro,y);
      M.face(g,[u,v,center],top,{emissive:.32});
      // The circular cover and channel are one clear surface at their shared arc.
      if(Math.abs((a+b)*.5-Math.PI)>Math.PI/8)
        M.face(g,[v,u,vertex(a,POOL.ro,GLASS_BOTTOM),vertex(b,POOL.ro,GLASS_BOTTOM)],edge,{emissive:.55});
    }
    g.glassOpacity=.07;g.glassGrazing=.26;g.castShadow=false;
    return g;
  };
  // The broad section under the glass holds the loose mempool, then one empty press.
  const LOCK_Z = -30.75;
  const WELL = BL.pokerFloor.LOCK_WELL;
  const {streamHalf,hatchNear,hatchFar,pressZ,pitch,depthY,freezeAt}=BL.pokerGlacier;
  const grid=BL.pokerIceChain.grid,CELLS=27,bedHalf=1.04,lip=pressZ+pitch/2,mouth=WELL.near-.21;
  // The wide well holds one 27-piece package per MvB up to the
  // rainforest's spill point. Only the visualisation has a capacity.
  const {HYDRO}=BL.poolWater;
  const chunks=vsize=>vsize>0?Math.max(1,Math.round(vsize*CELLS/1e6)):0;
  const wellLimit=chunks(HYDRO.OVERFLOW_VB);
  // Drop randomly oriented chunks onto a temporary height field once at build.
  // Each footprint stores the lower and upper face hit by a vertical ray. The
  // resulting order lets us peel off a block's worth without leaving floaters.
  const heapLayout=lite=>{
    const rand=BL.math.mulberry32(603921),Q=BL.math.quat,A=BL.math.mat4;
    const step=lite?.036:.026,nx=Math.floor(streamHalf*2/step),nz=Math.floor((WELL.near-lip)/step);
    const bed=new Float32Array(nx*nz),m=A.create(),unit={x:1,y:1,z:1},zero={x:0,y:0,z:0};
    const shapes=[],slots=[];
    for(let i=0;i<64;i++){
      const size=i===0?.081:i<12?.165+.095*rand():.088+.163*Math.pow(rand(),1.23),r=size/2;
      const tilt=i<12?0:.24+.97*rand(),q=Q.fromEuler(Q.create(),(rand()-.5)*tilt,
        (rand()-.5)*Math.PI,(rand()-.5)*tilt);
      A.fromTQS(m,zero,q,unit);
      const span=k=>r*(Math.abs(m[k])+Math.abs(m[k+4])+Math.abs(m[k+8]));
      const w=Math.ceil(span(0)/step),d=Math.ceil(span(2)/step),h=span(1),hits=[];
      for(let z=-d;z<=d;z++)for(let x=-w;x<=w;x++){
        let lo=-h,hi=h;
        for(let k=0;k<12;k+=4){
          const a=step*(m[k]*x+m[k+2]*z),b=m[k+1];
          if(Math.abs(b)<1e-6){if(Math.abs(a)>r){hi=-Infinity;break;}continue;}
          const mid=-a/b,half=r/Math.abs(b);
          lo=Math.max(lo,mid-half);hi=Math.min(hi,mid+half);
        }
        if(lo<hi)hits.push(x+nx*z,lo,hi);
      }
      shapes.push({w,d,h,size,q,hits});
    }
    // Try several pockets. Prefer support under the centre and leave a low
    // shoulder at the press, with a pair of uneven crests behind it.
    for(let i=0;i<wellLimit*3 && slots.length<wellLimit;i++){
      // Use the smallest loose fragments to close any last pockets.
      const shape=shapes[i>=wellLimit*2?0:Math.floor(rand()*(slots.length<CELLS*3?12:shapes.length))];
      const {w,d,h,size,q,hits}=shape;
      let best=Infinity,at=-1,y=0;
      for(let j=0;j<10;j++){
        const x=w+Math.floor(rand()*(nx-2*w)),z=d+Math.floor(rand()*(nz-2*d)),p=x+z*nx;
        const u=z/nz,v=x/nx*2-1;
        let height=h;
        for(let k=0;k<hits.length;k+=3)height=Math.max(height,bed[p+hits[k]]-hits[k+1]);
        if(height+h>WELL.depth-.068-.18*Math.max(0,1-u*6))continue;
        const edge=v-.21*Math.sin(u*9);
        const score=height+.38*(height-h-bed[p])+.18*edge*edge+.83*u+.10*Math.cos(u*13+v);
        if(score<best){best=score;at=p;y=height;}
      }
      if(at<0)continue;
      for(let k=0;k<hits.length;k+=3)bed[at+hits[k]]=y+hits[k+2];
      slots.push({x:(at%nx+.5)*step-streamHalf,y:y-WELL.depth,z:lip+(Math.floor(at/nx)+.5)*step,
        size,q,rotation:Q.create(),fall:0,delay:0,fromX:0,fromY:0,fromSize:0});
    }
    return slots;
  };
  // Each additional MvB adds a short cross section to the two shoulders
  // of the straight channel. Stop at the fork, leaving the moving lane open.
  const backupRun=-FORK-WELL.near,backupVB=HYDRO.FULL_VB-HYDRO.OVERFLOW_VB;
  const spillBanks=(root,lite)=>{
    const rand=BL.math.mulberry32(6073),Q=BL.math.quat,A=BL.math.mat4;
    // Canvas groups the smaller fragments to limit the face sort.
    const rows=Math.ceil(backupVB/(lite?2e6:1e6));
    const perRow=lite?8:CELLS,lanes=lite?4:6,step=backupRun/rows;
    const width=(CHANNEL_HALF-.45)*2/lanes,heights=new Float32Array(lanes);
    const data=new Float32Array(rows*perRow*20),m=A.create(),q=Q.create();
    const p={x:0,y:0,z:0},s={x:0,y:0,z:0};
    for(let row=0;row<rows;row++){
      heights.fill(CODE_BED);
      for(let i=0;i<perRow;i++){
        const lane=(i+row)%lanes,side=lane%2?1:-1,k=(row*perRow+i)*20;
        p.x=side*(.4+(Math.floor(lane/2)+.5+(rand()-.5)*.06)*width);
        p.z=WELL.near+(row+.5+(rand()-.5)*.06)*step;
        s.x=s.y=s.z=Math.min(step,width)*(.66+.17*rand());
        p.y=heights[lane]+s.y/2;heights[lane]+=s.y;
        Q.fromEuler(q,0,(rand()-.5)*.27,0);
        A.fromTQS(m,p,q,s);data.set(m,k);data[k+16]=.92+.21*rand();
      }
    }
    const node=chunkBatch(root,lite,data,[0,-.4,WELL.near+backupRun/2,backupRun/2+.35]);
    return {node,step,perRow,capacity:rows*perRow};
  };
  // The reserve has its own immutable transforms. Indexing the press
  // only uploads the active pile, even when backed up to the bull.
  const chunkBatch=(root,lite,data,cullSphere)=>{
    const mesh=BL.pokerIceChain.chunk(lite);
    const node=S.createNode({geometry:mesh,instanceData:data,instanceCount:0,instanceVersion:0,
      fixedInstanceCapacity:true,sightHidden:true,cullSphere});
    S.addChild(root,node);
    return node;
  };
  const buildHeap=(root,lite,chain)=>{
    const slots=heapLayout(lite),capacity=slots.length,data=new Float32Array(capacity*20);
    // Enclose the whole approach, including the far row of the press.
    const far=pressZ-pitch/2,half=(WELL.near-far)/2;
    const pile=chunkBatch(root,lite,data,[0,-WELL.depth/2,far+half,Math.hypot(half,streamHalf,WELL.depth/2)]);
    const banks=spillBanks(root,lite);
    const Q=BL.math.quat,A=BL.math.mat4,rotation=Q.create(),spin=Q.create(),upright=Q.create();
    const p0={x:0,y:0,z:0},scale={x:1,y:1,z:1},matrix=A.create();
    const pose=(i,x,y,z,q,w,h,d,glow)=>{
      p0.x=x;p0.y=y;p0.z=z;scale.x=w;scale.y=h;scale.z=d;
      A.fromTQS(matrix,p0,q,scale);
      data.set(matrix,i*20);data[i*20+16]=glow;
      Q.copy(slots[i].rotation,q);
    };
    const rest=i=>{
      const b=slots[i];
      pose(i,b.x,b.y,b.z,b.q,b.size,b.size,b.size,1);
    };
    let cycle=chain.cycle,forming=false,filled=0,settled=0,target=0,drain=0,started=false;
    let overflow=0,bankTarget=0,bankStep=0;
    const source=new Float32Array(capacity*4),angles=Array.from({length:capacity},()=>Q.create());
    const order=new Uint32Array(capacity),distance=new Float32Array(capacity),scratch=BL.math.sortScratch(capacity);
    const vacancies=new Uint32Array(CELLS),gaps=new Array(CELLS),donor=new Int32Array(capacity);
    const take=()=>{
      // Select by actual distance to the press, including arrivals still
      // tumbling in. The layout's insertion order only describes support.
      for(let i=0;i<filled;i++){
        const k=i*4,j=i*20,x=data[j+12],y=data[j+13],z=data[j+14];
        source[k]=x;source[k+1]=y;source[k+2]=z;
        source[k+3]=Math.hypot(data[j],data[j+1],data[j+2]);
        Q.copy(angles[i],slots[i].rotation);
        distance[i]=x*x+(y-depthY)**2+(z-pressZ)**2;
        order[i]=i;
      }
      BL.math.sortByKey(order,0,filled,distance,1,0,scratch);
      // Assign the entire batch left to right before deciding its depth.
      // Sorting each row independently let neighbours trade lanes.
      BL.math.sortByKey(order,0,CELLS,source,4,0,scratch);
      for(let i=0;i<CELLS;i+=9)BL.math.sortByKey(order,i,i+9,source,4,2,scratch);

      // Follow each hole back through its own strip. A gap may stay open
      // for the stream when there is no nearby cube behind or above it.
      BL.math.sortByKey(order,CELLS,filled,source,4,2,scratch);
      donor.fill(-1,0,filled);
      for(let i=0;i<CELLS;i++)vacancies[i]=order[i];
      for(let i=CELLS;i<filled;i++){
        const id=order[i],k=id*4;
        let best=Infinity,at=-1;
        if(id<settled)for(let j=0;j<CELLS;j++){
          const to=vacancies[j];
          if(to>=settled)continue;
          const b=slots[to],dx=Math.abs(b.x-source[k]),drop=source[k+1]-b.y,forward=source[k+2]-b.z;
          if(forward<0 || forward>.74 || drop<-.065 || drop>.42)continue;
          // At most a small cube's width sideways, even on a long roll.
          if(dx>.14 || dx>.035+.38*forward+.18*Math.max(0,drop))continue;
          const cost=dx*dx*7+drop*drop+forward*forward+(b.size-source[k+3])**2*3;
          if(cost<best){best=cost;at=j;}
        }
        if(at<0)donor[id]=id;
        else{donor[vacancies[at]]=id;vacancies[at]=id;}
      }
      // Compact the draw list, not the pile. Reuse the actual vacant
      // pockets for incoming chunks instead of pulling in a distant donor.
      let next=0,empty=0,resting=0;
      for(let i=0;i<filled;i++){
        const b=slots[i],id=donor[i];
        if(id<0){gaps[empty++]=b;continue;}
        const k=id*4,size=source[k+3];
        if(i<settled){
          resting++;
          b.delay=2.35+1.86*(b.z-lip)/(WELL.near-lip)+.13*(b.y+WELL.depth);
          b.fall=id===i?1:0;
        }
        slots[next]=b;donor[next]=id;
        pose(next++,source[k],source[k+1],source[k+2],angles[id],size,size,size,1);
      }
      for(let i=0;i<CELLS;i++)slots[next++]=gaps[i];
      settled=resting;
    };
    const refill=age=>{
      for(let i=0;i<settled;i++){
        const b=slots[i];
        if(age<=b.delay || b.fall===1)continue;
        const id=donor[i],k=id*4;
        const dx=b.x-source[k],dy=b.y-source[k+1],dz=b.z-source[k+2],run=Math.hypot(dx,dz);
        const t=b.fall=Math.min(1,(age-b.delay)/(.45+Math.min(.42,run*.31)));
        if(t===1){rest(i);continue;}
        const g=ease(t),s=source[k+3]+(b.size-source[k+3])*g;
        const lift=Math.min(.095,Math.max(0,-Math.max(b.y,source[k+1])-s*.82));
        const y=source[k+1]+dy*(dy<0?t*t:g)+lift*4*t*(1-t);
        Q.slerpTo(Q.copy(rotation,angles[id]),b.q,g);
        if(run>.01){
          const turn=run>2*source[k+3]?2*Math.PI*g:Math.min(1.25,run/source[k+3])*Math.sin(Math.PI*g);
          Q.fromAxisAngle(spin,dz/run,0,-dx/run,turn);
          Q.multiply(rotation,spin,rotation);
        }
        pose(i,source[k]+dx*g,y,source[k+2]+dz*g,rotation,s,s,s,1);
      }
    };
    const pack=t=>{
      // Far edge first. Each tier lands before the next one above it.
      // Roll about the axis across the path and pitch over the last edge
      // into a gravity-driven drop, then rock briefly on contact.
      const age=t*freezeAt;
      for(let i=0;i<CELLS;i++){
        const id=order[i],k=4*id,col=Math.floor(i/9),row=Math.floor(i%9/3),level=i%3;
        const dx=(col-1)*grid.x-source[k],dz=pressZ+(row-1)*grid.z-source[k+2];
        const reach=-dz,base=depthY+(level-1)*grid.y;
        const hit=1.36+.21*row+.71*level+.068*((col+row)%3);
        const fallTime=Math.sqrt(2*(-.205-base)/9.81),edgeTime=hit-fallTime;
        const run=Math.min(edgeTime,.46+.28*reach);
        const a=Math.min(1,Math.max(0,(age-edgeTime+run)/run));
        const fall=Math.min(1,Math.max(0,1+(age-hit)/fallTime));
        const rebound=Math.min(1,Math.max(0,(age-hit)/.192));
        const bounce=4*rebound*(1-rebound);
        const roll=a*a*(1.62-.62*a),lead=Math.min(.49,.34/reach);
        const along=roll*(1-lead)+lead*fall*(2-fall);
        const turns=Math.max(1,Math.round(reach/1.04)),angle=(turns*2-.5)*Math.PI*roll;
        const rim=ease(a*3.4),size=source[k+3]+(.21-source[k+3])*rim;
        const hop=.21*(Math.abs(Math.cos(angle))+Math.abs(Math.sin(angle))-1)*.42;
        const y=source[k+1]+(-.205-source[k+1])*rim+hop*rim+(base+.205)*fall*fall+.033*bounce;
        Q.slerpTo(Q.copy(rotation,angles[id]),upright,roll);
        Q.fromAxisAngle(spin,-1,0,0,angle+Math.PI*.5*fall-.105*bounce);
        Q.multiply(rotation,spin,rotation);
        const fit=ease((fall-.49)/.51);
        // Converge gently on the die as the cube tips into its lane.
        const align=along*ease(along/.84);
        pose(filled-CELLS+i,source[k]+dx*align,y,source[k+2]+dz*along,rotation,
          size+(grid.w-size)*fit,size+(grid.h-size)*fit,size+(grid.d-size)*fit,1);
      }
    };
    const publish=()=>{
      pile.instanceCount=forming && !chain.onPad?filled-CELLS:filled;
      pile.instanceVersion++;
    };
    const reset=()=>{
      filled=settled=target;overflow=bankTarget;
      banks.node.instanceCount=overflow;
      for(let i=0;i<filled;i++)rest(i);
      publish();
    };
    const arrive=(x,y,size)=>{
      const b=slots[filled++];
      b.fall=0;b.fromX=x;b.fromY=y;b.fromSize=size;
      pose(filled-1,x,y,mouth,upright,size,size,size,1);
    };
    return {
      sample(vsize){
        target=Math.min(capacity,chunks(vsize));
        const extra=Math.max(0,vsize-HYDRO.OVERFLOW_VB);
        bankTarget=Math.ceil(banks.capacity*Math.min(backupVB,extra)/backupVB);
        if(!started && !forming){started=true;reset();}
      },
      accept(p){
        if(!forming && filled<target)arrive(p.n.position.x,p.n.position.y,p.size);
      },
      update(dt,calm){
        let dirty=false;
        if(cycle!==chain.cycle){
          cycle=chain.cycle;forming=chain.onPad;
          if(forming){
            // With fewer than 27 visible chunks, split them as they roll.
            // An empty replay forms at the lip without inventing a backlog.
            for(let i=filled;i<CELLS;i++){
              const j=filled?i%filled*20:0;
              pose(i,filled?data[j+12]:(i%3-1)*grid.x,filled?data[j+13]:depthY,
                filled?data[j+14]:lip,upright,.001,.001,.001,1);
            }
            filled=Math.max(CELLS,filled);
            take();
          }
        }
        if(forming && (calm || chain.deliveryTime>=freezeAt+1.8)){
          refill(Infinity);
          forming=false;filled-=CELLS;settled=filled;dirty=true;
        }
        if(calm){
          if(dirty || filled!==target || settled!==filled || overflow!==bankTarget)reset();
          return;
        }
        if(forming){
          if(chain.onPad)pack(chain.assembly);
          refill(chain.deliveryTime);
          dirty=true;
        }else if(filled!==target){
          // Ordinary arrivals refill small gaps. Catch up to a large change
          // over the lake's easing interval without speeding up the stream.
          const gap=target-filled;
          drain+=dt*Math.max(gap<0?4:0,Math.abs(gap)/HYDRO.EASE);
          const n=Math.min(Math.abs(gap),Math.floor(drain));drain-=n;
          if(gap<0){filled-=n;settled=Math.min(settled,filled);}
          else for(let i=0;i<n;i++)arrive(slots[filled].x*.1,TRACK_Y+.18,.22);
          if(n)dirty=true;
        }else drain=0;
        if(overflow!==bankTarget){
          bankStep+=dt*Math.max(banks.perRow,Math.abs(overflow-bankTarget)/HYDRO.EASE);
          const n=Math.min(Math.floor(bankStep),Math.abs(bankTarget-overflow));bankStep-=n;
          overflow+=Math.sign(bankTarget-overflow)*n;
          banks.node.instanceCount=overflow;
        }else bankStep=0;
        // The stream spills over the lip. Chunks slow across the mound and
        // drop the last few centimetres under gravity with a small rebound.
        const end=forming?filled-CELLS:filled;
        for(let i=settled;i<end;i++){
          const b=slots[i],t=b.fall=Math.min(1,b.fall+dt*.69);
          if(t===1){rest(i);settled=i+1;}
          else{
            const g=ease(t/.87),up=ease(t/.19),fall=Math.max(0,(t-.62)/.38);
            const bounce=fall<.8?1-(fall/.8)**2:.06*Math.sin((fall-.8)*Math.PI*5);
            const size=b.fromSize+(b.size-b.fromSize)*ease(fall/.8);
            const y=b.fromY+(Math.min(-.228,-.87*size-.04)-b.fromY)*up;
            Q.slerpTo(Q.copy(rotation,upright),b.q,g);
            Q.fromAxisAngle(spin,-1,0,0,2*Math.PI*g+.15*bounce*fall);
            Q.multiply(rotation,spin,rotation);
            pose(i,b.fromX+(b.x-b.fromX)*g,b.y+(y-b.y)*bounce,mouth+(b.z-mouth)*g,
              rotation,size,size,size,1);
          }
          dirty=true;
        }
        if(dirty)publish();
      },
      get front(){return WELL.near+Math.ceil(overflow/banks.perRow)*banks.step;},
      get full(){return forming || filled>=target;}
    };
  };
  const meterZ=(WELL.near+lip)/2,meterW=1.76,meterD=.634,meterDrop=.009;
  const queueMeter=root=>{
    // The screen sits just inside the brass rim under the unbroken pane.
    const canvas=document.createElement("canvas");canvas.width=800;canvas.height=288;
    const ink=canvas.getContext("2d"),g=M.panel({w:meterW,h:meterD,tilesX:1,tilesY:1,color:"#ffffff",emissive:.84});
    const face=g.imageSurface={canvas,version:0,smooth:true,rect:[-meterW/2,-meterD/2,meterW,meterD]};
    g.castShadow=false;
    child(root,g,0,PANE_Y-meterDrop,meterZ).rotation.x=-Math.PI/2;
    let last=-2,rate=-1,wasLive=false,waiting=-1;
    return (vsize,fee,count,live)=>{
      const depth=vsize<0?-1:Math.round(vsize/10000)/100;
      if(last===depth && rate===fee && wasLive===live && waiting===count)return;
      last=depth;rate=fee;wasLive=live;waiting=count;
      ink.fillStyle="#0a2033";ink.fillRect(0,0,800,288);
      ink.strokeStyle="#35627b";ink.lineWidth=3;ink.strokeRect(6,6,788,276);
      ink.textAlign="left";ink.fillStyle="#ffd685";ink.font="bold 63px monospace";
      ink.fillText("MEMPOOL",42,103);
      ink.textAlign="right";ink.fillStyle="#edfbff";ink.font="bold 66px monospace";
      ink.fillText(depth<0?"—":depth.toFixed(2)+" MvB",758,103,400);
      ink.fillStyle="#31526b";ink.fillRect(42,137,716,23);
      const load=Math.max(0,Math.min(1,vsize/HYDRO.FULL_VB));
      ink.fillStyle="#87e6ef";ink.fillRect(42,137,716*load,23);
      ink.font="bold 36px monospace";ink.fillStyle="#a5d9ec";
      if(depth>=0)ink.fillText(count.toLocaleString("en-US")+" TXS",758,230,348);
      ink.textAlign="left";ink.fillStyle="#e5f9ff";
      ink.fillText(depth<0?"WAITING FOR DATA":!live?"LAST READING":fee>0?"NEXT ~"+fee+" sat/vB":"BACKLOG",42,230,336);
      face.version++;
    };
  };
  const ease = t => { t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
  const ICE_INK=["#164867","#20668b","#2f89af","#55b9dd","#a5efff"], ICE_BACK="#071825";
  const codeRain = (columns,rows,period,seed,rect,background,tones,gpu=false) => {
    // Paint a repeating strip per column once. Scrolling windows into those strips
    // gives each stream its own pace on both renderers without rebuilding any glyphs.
    const cell=6, glyphs=BL.hubModels.MATRIX_GLYPHS;
    const canvas=document.createElement("canvas"), atlas=document.createElement("canvas");
    canvas.width=atlas.width=columns*cell; canvas.height=rows;
    atlas.height=period+canvas.height;
    const ctx=canvas.getContext("2d"), ink=atlas.getContext("2d"), rand=BL.math.mulberry32(seed);
    const speeds=[], offsets=[];
    ink.fillStyle=background; ink.fillRect(0,0,atlas.width,atlas.height);
    for(let i=0;i<columns;i++){
      speeds.push(7+rand()*13); offsets.push(Math.floor(rand()*period));
      let age=0, length=7;
      for(let y=0;y<period;y+=8){
        if(age>=length){age=0;length=5+Math.floor(rand()*10);}
        const glyph=glyphs[Math.floor(rand()*glyphs.length)];
        ink.fillStyle=tones[Math.min(4,Math.floor(5*(age/Math.max(1,length-1))**2))];
        for(let r=0;r<glyph.length;r++)for(let c=0;c<glyph[r].length;c++)
          if(glyph[r][c]==="1")ink.fillRect(i*cell+1+c,y+1+r,1,1);
        age++;
      }
    }
    ink.drawImage(atlas,0,0,atlas.width,canvas.height,0,period,atlas.width,canvas.height);
    const surface={canvas,version:0,rect,smooth:false};
    const shifts=gpu?new Int32Array(72):null;
    if(gpu){
      surface.rain={shifts,period,rows,revision:0,contacts:new Float32Array(8),frost:0};
      surface.canvas=atlas;
    }
    let painted=-1;
    const scroll=(time,calm)=>{
      const tick=calm?0:Math.floor(time*20);
      if(tick===painted)return false;
      painted=tick;
      for(let i=0;i<columns;i++){
        const y=(period-(Math.floor(tick*speeds[i]/20)+offsets[i])%period)%period;
        if(gpu)shifts[i]=y;
        else ctx.drawImage(atlas,i*cell,y,cell,canvas.height,i*cell,0,cell,canvas.height);
      }
      if(gpu)surface.rain.revision++;
      else surface.version++;
      return true;
    };
    return {surface,scroll,ctx};
  };
  // Brass follows the sides of the glass without crossing the track.
  const vaultInlay = (frame,far,near,cap,lite) => {
    const g=M.geometry(),ink="#142630",steel="#344956",gold="#edc681",glacier="#a9edff";
    const strip=(x,z,w,d,y,color,emissive=.48)=>{
      const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2;
      M.face(g,[M.pushVert(g,a,y,c),M.pushVert(g,a,y,e),M.pushVert(g,b,y,e),M.pushVert(g,b,y,c)],
        BL.math.hexToRgb(color),{emissive});
    };
    const pin=(x,y,z,r)=>frame.push(M.moved(turn([[r,y],[r*.72,y+.005],[0,y+.005]],gold,6,.61),x,0,z));
    for(const side of [-1,1]){
      // The outer gold line stops at the tile edge. The blue inlay follows the glass.
      const edge=streamHalf,centre=(near+far)/2,length=near-far;
      // Inlay the bands edge to edge. No two top faces cover the same area.
      const band=(left,right,z,d,color,light)=>strip(side*(edge+(left+right)/2),z,right-left,d,cap-.006,color,light);
      band(0,.044,centre,length,BRASS);
      band(.236,.28,centre,length,BRASS);
      const count=Math.round(length/1.375),step=length/count;
      for(let i=0;i<count;i++){
        const start=far+i*step,at=start+.5*step;
        band(.044,.236,start+.018,.036,ink);
        for(const dx of [.044,.167])band(dx,dx+.069,at+.018,step-.036,steel);
        let from=start+.036;
        if(!lite)for(const dz of [-.29,.29]){
          const to=at+dz-.125;
          band(.113,.167,(from+to)/2,to-from,steel);
          band(.113,.167,at+dz,.25,glacier,.8);
          from=to+.25;
        }
        band(.113,.167,(from+start+step)/2,start+step-from,steel);
        pin(side*(edge+.14),cap-.006,at,.052);
      }
    }
    frame.push(g);
  };
  const glacierLock = lite => {
    // Build in local coordinates, looking into the lock along -z. Keep the runner itself as the floor.
    const frame = [];
    const pane=M.geometry(), near=WELL.near-LOCK_Z, far=hatchNear-LOCK_Z, cap=WELL.depth+PANE_Y;
    const glass=(x0,z0,x1,z1)=>{
      const ids=[[x0,z0],[x0,z1],[x1,z1],[x1,z0]].map(([x,z])=>M.pushVert(pane,x,cap,z));
      M.face(pane,ids,BL.math.hexToRgb("#a7ced9"),{emissive:.47});
    };
    glass(-streamHalf,far,streamHalf,WELL.far-LOCK_Z);
    glass(-streamHalf,WELL.far-LOCK_Z,streamHalf,near);
    // Stack the bezel, steel housing and brass foot into the existing
    // frame batch. Even the lower lip clears the highest packed pocket.
    const seat=cap-meterDrop,centre=meterZ-LOCK_Z;
    const layer=(drop,w,h,d,bevel,color,emissive)=>frame.push(M.bevelBox({
      w:meterW+w,h,d:meterD+d,bevel,color,emissive,offset:{x:0,y:seat-drop,z:centre}}));
    layer(.011,.052,.016,.052,.006,"#132b3f",.48);
    layer(.023,.102,.019,.102,.008,"#dc9846",.58);
    layer(.043,.092,.031,.092,.009,"#1b344b",.4);
    layer(.062,.072,.014,.072,.006,"#a96934",.46);
    for(const x of [-1,1])for(const z of [-1,1]){
      const u=x*(meterW/2-.043),v=centre+z*(meterD/2+.047);
      frame.push(box(u,seat-.043,v,.057,.029,.006,LIGHT,.55));
    }
    // Opaque bed in the cutout. The moving glyphs stay beside the rollers.
    frame.push(box(0,-.045,(lip+hatchFar)/2-LOCK_Z,bedHalf*2,.06,lip-hatchFar,"#132839",.29));
    vaultInlay(frame,far,near,cap,lite);
    for (const side of [-1,1]) {
      const x=side*(streamHalf-.025);
      frame.push(box(x,cap-.024,(near+far)/2,.05,.045,near-far,LIGHT,.32),
        box(side*(streamHalf-.042),.19,(near+far)/2,.018,.022,near-far,"#8cced7",.75));
    }
    pane.glassOpacity=.065; pane.glassGrazing=.32; pane.castShadow=false;
    return { frame:M.merge(...frame), pane };
  };
  const packetMesh = () => {
    const g=BL.pokerIceChain.crystal(),gold=BL.math.hexToRgb(ORANGE),lit=BL.math.hexToRgb("#ffc263");
    // Leave shadow on the side faces so even a small packet reads as a solid cube.
    for (const f of g.faces) {
      const a = f.i[0]*3, b = f.i[1]*3, c = f.i[2]*3, v = g.verts;
      const ny = (v[b+2]-v[a+2])*(v[c]-v[a]) - (v[b]-v[a])*(v[c+2]-v[a+2]);
      f.color = ny > .5 ? lit : gold;
      f.emissive = ny > .5 ? .52 : .18;
    }
    g.castShadow = false;
    return g;
  };

  // Blend the glyphs across both straights, centred on the bull. The
  // cubes only start freezing at the fork and finish just before the pile.
  const FROST_START = FORK + 3*CODE_LENGTH, FROZEN = -FROST_START;
  const packetFrost = 1/(FORK-(WELL.near+2));
  // A few metres of incandescent crust after surfacing, then a clear
  // stretch of solid gold before the first ice takes hold around the bull.
  const goldZ=FORK+7,cooling=1/(BIRTH-5-goldZ);
  // Canvas paints flat faces. Each facet has a fixed nucleation depth; feather its colour
  // continuously as the packet travels. WebGL resolves the crystal front per fragment.
  const canvasPacket = (warm, coldMesh, turn) => {
    const g = M.geometry(), facets = [], v = warm.verts;
    g.verts = v.slice();
    const add = (ids, f, cold) => {
      let x=0,y=0,z=0;
      for (const i of ids) { x+=g.verts[3*i]; y+=g.verts[3*i+1]; z+=g.verts[3*i+2]; }
      x/=ids.length; y/=ids.length; z/=ids.length;
      const grain = Math.sin(8*x+5*z+turn)*Math.sin(7*y-3*z);
      const depth = .48 + .42*y + .15*x + .12*z + .12*grain;
      const color = f.color.slice();
      M.face(g,ids,color,{emissive:f.emissive});
      const rim=ids.length===4,hot=BL.math.hexToRgb(rim?"#ff781a":grain>.25?"#ff3b09":grain<-.27?"#761407":"#cb1e07");
      const molten=BL.math.hexToRgb(rim?"#fff3ab":grain>.25?"#ffbb32":grain<-.27?"#9e1506":"#ff4709");
      facets.push({color,warm:f,cold,hot,molten,depth:Math.max(.18,Math.min(.82,depth)),face:g.faces.at(-1)});
    };
    for (let j=0;j<warm.faces.length;j++) {
      const f=warm.faces[j],cold=coldMesh.faces[j];
      if (f.i.length===4 && [0,1,2].some(k=>f.i.every(i=>v[3*i+k]===v[3*f.i[0]+k]))) {
        const mid = [0,0,0];
        for (const i of f.i) for (let k=0;k<3;k++) mid[k]+=v[i*3+k]*.25;
        const center=M.pushVert(g,...mid);
        for (let i=0;i<4;i++) add([center,f.i[i],f.i[(i+1)%4]],f,cold);
      } else add(f.i,f,cold);
    }
    g.castShadow=false;
    let last=-1,heat=-1;
    return {geometry:g, update(z) {
      const frost=Math.max(0,Math.min(1,(FORK-z)*packetFrost)),temperature=Math.max(0,(z-goldZ)*cooling);
      const hot=ease(temperature),core=ease((temperature-.57)/.65);
      if (frost===last && heat===temperature) return;
      last=frost;heat=temperature;
      for (const f of facets) {
        const u=hot || ease((frost-f.depth+.18)/.36);
        for(let k=0;k<3;k++){
          const tint=hot?f.hot[k]+core*(f.molten[k]-f.hot[k]):f.cold.color[k];
          f.color[k]=Math.round(f.warm.color[k]+u*(tint-f.warm.color[k]));
        }
        f.face.emissive=f.warm.emissive+u*((hot?.92:f.cold.emissive)-f.warm.emissive);
      }
    }};
  };

  // The price floats over the bull under its BTC / USD heading in glowing letters: green while it stands at or over
  // the UTC day's open, red under it, and pale gold while the open is not known yet.
  const QUOTE_INKS = Object.freeze({ up:[34,214,84], down:[232,46,40], flat:[236,184,92], block:[255,153,0] });
  // Each lit pixel of the 5x7 font is a block `QUOTE_DEPTH` deep (in letter heights): its face lit in the ink, and its
  // sides, where no lit neighbour covers them, in a darker shade of it, so the letters read as solid from any side.
  const QUOTE_DEPTH = .26;
  const quoteGlyphs = M.scopedMap();
  const quoteGlyph = (ink, ch) => {
    const key = ink + ch;
    if (quoteGlyphs.has(key)) return quoteGlyphs.get(key);
    const rows = BL.jumbotronFont.FONT[ch] || BL.jumbotronFont.FONT["?"], g = M.geometry(), cell = 1 / 6, D = QUOTE_DEPTH;
    const face = QUOTE_INKS[ink], side = face.map(c => Math.round(c * .42));
    const lit = (x, y) => x >= 0 && x < 5 && y >= 0 && y < rows.length && !!(rows[y] & (16 >> x));
    const quad = (pts, color, emissive) => {
      const ids = pts.map(([x, y, z]) => M.pushVert(g, x, y, z));
      M.face(g, ids, color, { emissive });
      M.face(g, ids.slice().reverse(), color, { emissive });
    };
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < 5; x++) if (lit(x, y)) {
      const x0 = x * cell - .5, x1 = x0 + cell, y1 = 1 - y * cell, y0 = y1 - cell;
      quad([[x0, y1, 0], [x0, y0, 0], [x1, y0, 0], [x1, y1, 0]], face, .6);
      quad([[x0, y1, -D], [x1, y1, -D], [x1, y0, -D], [x0, y0, -D]], face, .6);
      if (!lit(x - 1, y)) quad([[x0, y1, 0], [x0, y1, -D], [x0, y0, -D], [x0, y0, 0]], side, .3);
      if (!lit(x + 1, y)) quad([[x1, y1, 0], [x1, y0, 0], [x1, y0, -D], [x1, y1, -D]], side, .3);
      if (!lit(x, y - 1)) quad([[x0, y1, 0], [x1, y1, 0], [x1, y1, -D], [x0, y1, -D]], side, .45);
      if (!lit(x, y + 1)) quad([[x0, y0, 0], [x0, y0, -D], [x1, y0, -D], [x1, y0, 0]], side, .25);
    }
    g.castShadow = false;
    quoteGlyphs.set(key, g); return g;
  };
  // Turned with the bull and laid along it, nose to tail (its model faces +x). From the flank where the head is on the
  // left it reads BTC / USD and the dollar price; from the other flank, USD / BTC and what a dollar buys in bitcoin,
  // to eight places. Only the side toward the eye shows.
  const floatingQuote = (root, x, y, z) => {
    const MAX = 14, SIZE = .5, HEAD = SIZE * .5, board = child(root, null, x, y, z);
    const side = (turn, head) => {
      const n = child(board, null), cells = [];
      n.rotation.y = turn;
      for (let i = 0; i < MAX; i++) cells.push(child(n, null));
      for (let j = 0; j < head.length; j++) if (head[j] !== " ") {
        const c = child(n, quoteGlyph("flat", head[j]), (j - (head.length - 1) / 2) * HEAD, SIZE * 1.45, 0);
        c.scale.x = c.scale.y = c.scale.z = HEAD;
      }
      return { node: n, cells };
    };
    const dollars = side(Math.PI, "BTC / USD"), sats = side(0, "USD / BTC");
    const write = (cells, str, ink, size) => {
      for (let j = 0; j < MAX; j++) {
        const n = cells[j];
        n.visible = j < str.length && str[j] !== " ";
        if (!n.visible) continue;
        n.geometry = quoteGlyph(ink, str[j]);
        n.scale.x = n.scale.y = n.scale.z = size;
        n.position.x = (j - (str.length - 1) / 2) * size;
      }
    };
    const usd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const day = 86400000;
    let shown, shownInk;
    return (snap, now, camera, yaw) => {
      board.rotation.y = yaw;
      const headLeft = !camera || (camera.position.x - board.position.x) * Math.sin(yaw) + (camera.position.z - board.position.z) * Math.cos(yaw) < 0;
      dollars.node.visible = headLeft; sats.node.visible = !headLeft;
      const price = snap.priceAt > 0 && now - snap.priceAt < 90000 && Number.isFinite(snap.priceUsd) && snap.priceUsd > 0
        ? Math.round(snap.priceUsd * 100) : 0;
      const open = snap.priceDayOpenAt === Math.floor(now / day) * day && snap.priceDayOpenUsd > 0 ? snap.priceDayOpenUsd : 0;
      const ink = !price || !open ? "flat" : price / 100 >= open ? "up" : "down";
      if (price === shown && ink === shownInk) return;
      shown = price; shownInk = ink;
      const size = price ? SIZE : SIZE * .6;
      write(dollars.cells, price ? usd.format(price / 100) : "AWAITING PRICE", ink, size);
      write(sats.cells, price ? (100 / price).toFixed(8) : "AWAITING PRICE", ink, size);
    };
  };

  // Compass points in two tones, cut into the crown of the black marble.
  // The dial rides the plinth, clear of the two glass lanes.
  const dial = lite => {
    const g=M.geometry(), gold=BL.math.hexToRgb("#ffc260"), pale=BL.math.hexToRgb("#ffecb4");
    const point=(a,r)=>M.pushVert(g,Math.sin(a)*r,.566,Math.cos(a)*r);
    const n=lite?16:48, step=Math.PI*2/n;
    for(let i=0;i<n;i++){
      const a=i*step,b=a+step;
      M.face(g,[point(a,1.64),point(a,1.716),point(b,1.716),point(b,1.64)],gold,{emissive:.78});
      if(!lite)M.face(g,[point(a,1.49),point(a,1.59),point(a+.018,1.59),point(a+.018,1.49)],pale,{emissive:.82});
    }
    for(let k=0;k<16;k++){
      const a=k*Math.PI/8,tip=point(a,k%2?1.06:k%4?1.24:1.47),foot=point(a,.35);
      M.face(g,[foot,tip,point(a+.17,.67)],pale,{emissive:.77});
      M.face(g,[foot,point(a-.17,.67),tip],gold,{emissive:.58});
    }
    g.castShadow=false;
    return g;
  };
  const gallery = lite => {
    const key = lite ? "gallery-lite" : "gallery";
    if (cache.has(key)) return cache.get(key);
    const n = lite ? 16 : 32;
    const plinth = turn([[0, 0], [2.3, 0], [2.3, 0.14], [1.98, 0.24], [1.86, 0.49], [1.78, 0.56], [0, 0.56]], BLACK, n);
    const cast = BL.pokerBull.build(lite);
    BL.pokerBull.survey(cast);
    const bronze = BL.pokerMarble.staticMesh(cast);
    const base = M.merge(plinth,
      turn([[2.304,.052],[2.308,.073],[2.308,.104],[2.304,.116]],"#fcb85a",n,.79),
      turn([[1.91,.405],[1.946,.43],[1.938,.478],[1.86,.495]],BRASS,n,.44),
      turn([[1.87,.49],[1.826,.53]],"#ffe291",n,.86));
    base.tintedMetal=.37;
    const compass=dial(lite);
    const block = packetMesh();
    const g = { base, bronze, compass, block, safe:BL.pokerIce.door(lite),
      channel:channelMesh(lite), pool:entrancePool(lite), cover:poolCover(lite), lock:glacierLock(lite) };
    cache.set(key, g); return g;
  };
  const amberRain=(columns,rows,rect,lite)=>codeRain(columns,rows,rows,1749,rect,
    "#191311",["#653318","#8e4619","#b95d1d","#e48430","#ffb656"],!lite);
  // Use the hall's straight cross-section and live atlas, including for a short end tile.
  const bridgeChannel = (lite,surface,length,width,threshold=0,forecourt=false,za=0) => {
    const sections=[-1,1].map(side=>({za,zb:length,side,ia:0,ib:0,oa:width,ob:width}));
    const {frame,pane,lining}=channelMesh(lite,sections,forecourt);
    if(threshold){
      // Close the glass between the two brass strips without doubling their corner faces.
      const x=width-.035,y=PANE_Y+.001;
      const end=threshold>0?length:.035;
      const ids=[[-x,end-.035],[-x,end],[x,end],[x,end-.035]].map(([a,z])=>M.pushVert(frame,a,y,z));
      M.face(frame,ids,BL.math.hexToRgb(BRASS),{emissive:.62});
    }
    return {frame,pane,lining:{...lining[0].mesh,imageSurface:surface,filterRows:true},rotation:codeRotation()};
  };
  // Fold up at the casino and down at the island. Split at a loop boundary so the
  // texture never clamps to a single row, even on the short return at the landing.
  const bridgeEnd=(parent,lite,surface,x,y,z,row,side,bias,left,right,filterRows=true)=>{
    const height=PANE_Y-CODE_BED;
    for(let h=0;h<height-1e-6;){
      const start=side>0?row%CODE_LENGTH:row%CODE_LENGTH||CODE_LENGTH;
      const span=Math.min(height-h,side>0?CODE_LENGTH-start:start);
      const end=start+side*span,g=M.geometry();
      foldCode(g,lite,left,right,CODE_BED,Math.min(start,end),Math.max(start,end),
        v=>CODE_WALL[Math.floor((h+Math.abs(v-start))/height*CODE_WALL.length)]);
      g.castShadow=false;g.imageSurface=surface;g.filterRows=filterRows;
      const n=child(parent,g,x-CODE_BED,y+CODE_BED+h-side*start,z);
      n.sightHidden=true;n.scale.x=1/DIAGONAL;n.depthBias=bias;n.glow=1;
      if(side<0)n.rotation.x=Math.PI;
      h+=span;row=0;
    }
  };
  const lineChannel = (root,panels,lite) => {
    const rect=[-CODE_WIDTH*DIAGONAL/2,0,CODE_WIDTH*DIAGONAL,CODE_LENGTH];
    // The two palettes have identical glyphs and scroll phases, so only their ink changes.
    const warm=typeof CanvasRenderingContext2D==="undefined"?null:amberRain(72,192,rect,lite);
    const cold=warm && codeRain(72,192,192,1749,rect,ICE_BACK,ICE_INK,!lite);
    const skins=new Map(), blends=[], lining=[];
    if(warm && !lite){
      const period=warm.surface.rain.period, atlas=document.createElement("canvas");
      atlas.width=warm.surface.canvas.width;atlas.height=2*period;
      const ink=atlas.getContext("2d");
      ink.drawImage(warm.surface.canvas,0,0,atlas.width,period,0,0,atlas.width,period);
      ink.drawImage(cold.surface.canvas,0,0,atlas.width,period,0,period,atlas.width,period);
      warm.surface.canvas=atlas;
      warm.surface.rain.frost=1/(FROST_START-FROZEN);
      warm.surface.rain.start=FROST_START;
    }
    for(const {mesh,start,foldY} of panels){
      const endWall=foldY!==undefined;
      let skin=mesh;
      if(warm && (!lite || start>=FROST_START)){
        if(!skins.has(mesh))skins.set(mesh,{...mesh,imageSurface:warm.surface});
        skin=skins.get(mesh);
        if(!lite && !warm.surface.owner)warm.surface.owner=skin;
      }else if(cold){
        let surface=cold.surface;
        if(start+CODE_LENGTH>FROZEN){
          const canvas=document.createElement("canvas");
          canvas.width=surface.canvas.width;canvas.height=surface.canvas.height;
          const ctx=canvas.getContext("2d");
          // Row zero is the pool end of this panel. Anchor the ramp in world space
          // so every floor and wall row agrees, including across shared tile edges.
          const row=z=>(start+CODE_LENGTH-z)*canvas.height/CODE_LENGTH;
          if(endWall){
            // Every row of this face is at the same distance from the vault.
            const frost=(FROST_START-start)/(FROST_START-FROZEN);
            ctx.fillStyle="rgba(0,0,0,"+frost+")";
          }else{
            const mask=ctx.createLinearGradient(0,row(FROST_START),0,row(FROZEN));
            mask.addColorStop(0,"transparent");mask.addColorStop(1,"black");
            ctx.fillStyle=mask;
          }
          surface={...surface,canvas,version:0};
          blends.push({ctx,surface});
        }
        skin={...mesh,imageSurface:surface};
      }
      const n=child(root,skin,endWall?-foldY:0,endWall?foldY:0,start);
      if(!endWall)lining.push({start,skin});
      if(endWall)n.scale.x=1/DIAGONAL;
      else n.quaternion=codeRotation();
    }
    const paint=(time,calm)=>{
      if(!warm || !warm.scroll(time,calm) || !lite)return;
      cold.scroll(time,calm);
      for(const {ctx,surface} of blends){
        ctx.globalCompositeOperation="copy";
        ctx.drawImage(warm.surface.canvas,0,0);
        ctx.globalCompositeOperation="destination-out";
        ctx.fillRect(0,0,surface.canvas.width,surface.canvas.height);
        ctx.globalCompositeOperation="destination-over";
        ctx.drawImage(cold.surface.canvas,0,0);
        surface.version++;
      }
    };
    return {paint,surface:warm?.surface,lining};
  };
  // The bull's resting yaw, and its carousel turn: one revolution a minute.
  const BULL_YAW = -0.72, BULL_PERIOD = 60000;
  const build = lite => {
    const steps = buildSteps(lite, null);
    let step;
    do { step = steps.next(); } while (!step.done);
    return step.value;
  };
  const buildSteps = function* (lite, slice) {
    const g = gallery(lite), root = S.createNode(), packets = [];
    if (slice) yield* BL.buildTasks.pause(slice);
    // Resting chunks live in the heap. Keep the hall's circulating pool.
    const count=lite?16:40;
    const pedestal=child(root,g.base), compass=child(pedestal,g.compass);
    child(root,g.channel.frame); child(root,g.channel.pane);
    const waves={data:new Float32Array(BL.poolWater.WAVE_CAP*4),count:0,
      surface:new Float32Array([POOL.x,POOL.z,POOL.ro-.4,0]),suction:new Float32Array(4),
      basin:new Float32Array([.3,.16,.32])};
    const channel={...lineChannel(root,g.channel.lining,lite),block:g.block,packets,travel:0,
      frame:g.channel.frame,pane:g.channel.pane,pool:g.pool,cover:g.cover,waves,clear:[LANE_SPLIT-.22,1.03,.22]};
    child(root,{...g.pool,lakeWaves:waves},POOL.x,0,POOL.z);
    child(root,g.cover,POOL.x,0,POOL.z);
    const wave=(x,z,r,amplitude)=>{
      if(waves.count===BL.poolWater.WAVE_CAP)return;
      const i=waves.count++*4;
      waves.data[i]=x;waves.data[i+1]=z;waves.data[i+2]=r;waves.data[i+3]=amplitude;
    };
    const volcano=eruptions(root,lite,wave);
    const lock = child(root,null,0,-WELL.depth,LOCK_Z);
    child(lock,g.lock.frame); child(lock,g.lock.pane);
    const iceChain = BL.pokerIceChain.build(root,lite);
    const halving = BL.pokerHalving.build(root,lite);
    const clock = BL.pokerHourglass.build(lite, quoteGlyph);
    S.addChild(root, clock.root);
    // Fixed lengths of amber inlay run from the hourglass, past the bull's west flank, to the vault.
    const ribbon=child(root,null), ribbonParts=[], amber=box(0,0,0,.27,.018,1,"#ffc364",1);
    amber.castShadow=false;ribbon.visible=false;
    const pathX=t=>BL.pokerHourglass.X*(1-t)-3.65*t-2.15*Math.sin(Math.PI*t);
    for(let i=0;i<32;i++){
      const a=i/32,b=(i+1)/32, x=pathX(a),dx=pathX(b)-x, dz=(-31.05-BL.pokerHourglass.Z)/32;
      const n=child(ribbon,amber,x+dx/2,.038,BL.pokerHourglass.Z+(i+.5)*dz);
      n.rotation.y=Math.atan2(dx,dz);n.scale.z=Math.hypot(dx,dz)*.985;ribbonParts.push(n);
    }
    const blockRibbon=(phase,calm)=>{
      ribbon.visible=phase>=0 && phase<1;
      if(!ribbon.visible)return;
      const fade=calm ? Math.min(1,phase/.18,(1-phase)/.27) : 1;
      for(let i=0;i<ribbonParts.length;i++){
        const n=ribbonParts[i],trail=phase*1.42-i/(ribbonParts.length-1);
        n.visible=calm || trail>=0 && trail<.42;
        n.smokeOpacity=fade*fade*(3-2*fade);
        if(n.visible)n.glow=calm?.85:1.7*(1-trail/.42);
      }
    };
    const bronze = child(pedestal, g.bronze, 0, 0.56, 0);
    bronze.scale.x = bronze.scale.z = 1.04;
    bronze.scale.y = 1.10;
    pedestal.rotation.y = BULL_YAW;
    Object.assign(BL.pokerBull.pose, { yaw: BULL_YAW, y: 0.56, sx: 1.04, sy: 1.10 });
    let bullTurn = 0;
    const quote=floatingQuote(root,0,4.6,0);
    // Swung a quarter turn out on the west jamb's barrel hinges (-3.34, -35.34): its own hinge collars on their pins,
    // the leaf out into the hall, its face to the west.
    const vaultDoor = child(root,g.safe.body,-3,2.26,-33.39);
    vaultDoor.rotation.y=-Math.PI/2;
    const mechanism=BL.pokerVaultDoor.create(vaultDoor,g.safe,lite,iceChain);
    if (slice) yield* BL.buildTasks.pause(slice);
    const aquarium = BL.pokerAquarium.build(lite);
    if (slice) yield* BL.buildTasks.pause(slice);
    const random = BL.math.mulberry32(210000);
    const heap=buildHeap(root,lite,iceChain),meter=queueMeter(root);
    // Only the gallery freezes. The bridge keeps the warm source mesh.
    const stream=lite?BL.pokerIceChain.crystal():BL.pokerIceChain.finish({...g.block},false);
    if(!lite)stream.frostZ=[FORK,packetFrost,goldZ,cooling];
    for(let i=0;i<count;i++){
      const lane=(i&1?1:-1)*(.27+random()*.26), size=.19+random()*.12;
      const turn=(i%4)*Math.PI/2, ice=lite?canvasPacket(g.block,stream,turn):null;
      const n=child(root,ice?ice.geometry:stream);
      const p={n,lane,turn,ice,size,nextSize:size,diving:false,drift:(random()-.5)*.96,phase:random()*2*Math.PI,
        looseZ:mouth+(BIRTH-mouth)*(i+.5)/count};
      n.scale.x=n.scale.y=n.scale.z=size;
      n.rotation.y=turn;
      packets.push(p);
    }
    const seen=new Set(), ids=new Array(64), streaks=[];
    const streak=box(0,0,0,.042,.23,.042,"#ffe6ad",.82);streak.castShadow=false;
    for(let i=0;i<(lite?6:14);i++){const n=child(root,streak);n.visible=false;streaks.push(n);}
    let cursor=0,nextStar=0;
    const observe=rows=>{
      for(let i=Math.min(rows.length,10)-1;i>=0;i--){
        const tx=rows[i];
        if(!tx || typeof tx.txid!=="string" || !/^[0-9a-f]{64}$/i.test(tx.txid) || seen.has(tx.txid) ||
           !Number.isSafeInteger(tx.value) || tx.value<=0 || tx.value>21e14)continue;
        seen.delete(ids[cursor]);ids[cursor]=tx.txid;seen.add(tx.txid);cursor=(cursor+1)%ids.length;
        const seed=parseInt(tx.txid.slice(-8),16), s=streaks[nextStar];
        nextStar=(nextStar+1)%streaks.length;
        s.position.x=(seed%57)-28;s.position.z=(Math.floor(seed/57)%75)-37;
        s.position.y=21+(seed%11);s.rotation.z=-.32;s.visible=true;
        const p=packets[seed%count], size=.12+Math.min(.32,.037*Math.log1p(tx.value/1e5));
        // Queue the newest sample for this slot's next trip. The visible
        // packet keeps the size it had when it broke the surface.
        p.nextSize=size;
        aquarium.visit(tx.value);
      }
    };
    let sampleAt=0,stamp=-1,backlog=-1,waiting=0;
    // The lake and the well read the same virtual bytes. Hold a stale or
    // restored reading and distinguish a measured zero from no data.
    const readQueue=(chain,now)=>{
      stamp=chain.backlogAt;
      if(stamp>0 || chain.vsize>0){backlog=chain.vsize;waiting=chain.count;}
      const live=stamp>0 && now-stamp<HYDRO.FRESH_MS;
      const feed=BL.mempool.state,fee=feed.connected && now-feed.lastAt<90000?feed.projected?.[0]?.medianFee:0;
      if(backlog>=0)heap.sample(backlog);
      meter(backlog,Number.isFinite(fee)?Math.round(fee):0,waiting,live);
      sampleAt=now+5000;
    };
    const update = (dt, time, calm=false, floorVisible=true, camera=null) => {
      aquarium.update(dt,time,calm,camera);
      for(const s of streaks)if(s.visible){
        s.position.x-=dt*.52;s.position.y-=dt*1.72;
        if(s.position.y<16.8 || calm)s.visible=false;
      }
      const chain = BL.chain.snapshot;
      const now = Date.now();
      const fresh = chain.socketAt > 0 && now - chain.socketAt < 90000;
      if(now>=sampleAt || stamp!==chain.backlogAt)readQueue(chain,now);
      heap.update(dt,calm);
      const step=dt*(fresh?1+chain.gale*2:.65);
      if(!calm)channel.travel+=step;
      // The plinth, inlay and bronze turn together, a turn a minute on the room's clock, so every live player sees it
      // (and anyone riding it) at the same angle; reduced motion holds it where it stands.
      if(!calm)bullTurn=(BL.net.serverNow()%BULL_PERIOD)/BULL_PERIOD*2*Math.PI;
      pedestal.rotation.y=BL.pokerBull.pose.yaw=BULL_YAW+bullTurn;
      if(floorVisible)quote(chain,now,camera,pedestal.rotation.y);
      waves.count=0;
      if(!calm)waves.surface[3]=time*.75;
      waves.basin[1]=calm?0:.16;
      let launch=LAUNCH;
      const front=heap.front;
      for (let i=0;i<packets.length;i++) {
        const p=packets[i];
        p.looseZ-=step;
        const gap=p.looseZ-mouth;
        if(gap<=0){
          if(!p.diving)heap.accept(p);
          p.diving=false;
          p.size=p.nextSize;
          p.n.scale.x=p.n.scale.y=p.n.scale.z=p.size;
          p.looseZ=BIRTH+gap;
        }
        const z=p.looseZ,distance=BIRTH-z,side=Math.sign(p.lane),fan=fanAt(z);
        const spread=ease((-FORK-z)/3);
        // Funnel the loose flow between the banks without moving the
        // centreline of either tributary through the bull's plinth.
        const squeeze=front>WELL.near?1-.74*ease((front+1.2-z)/1.1):1;
        p.n.position.x=side*bankAt(z)+squeeze*(p.lane*fan*(1-spread)
          +(p.drift+.09*Math.sin(z*.81+p.phase))*spread);
        p.n.position.z=z;
        if(p.ice)p.ice.update(z);
        const size=p.size;
        p.n.position.y=TRACK_Y+.05+size*.5;
        // A full well takes the cube beneath the mound. Commit to the
        // descent even if another pocket opens while the cube is falling.
        if(z-mouth<.82 && heap.full)p.diving=true;
        if(p.diving){
          const drop=ease(1-(z-mouth)/.82);
          p.n.position.x+=p.drift*drop;
          p.n.position.z-=.92*drop;
          p.n.position.y-=(p.n.position.y+WELL.depth+size*.5+.04)*drop*drop;
        }
        // Emerge from below the molten surface, clear the lid, then
        // land on the existing lane without changing the packet's size.
        p.n.rotation.x=p.n.rotation.z=0;
        if(distance<LAUNCH){
          launch=distance;
          const t=distance/LAUNCH,peak=-.065-.76*size;
          const h=t<.6?LAVA_Y-size*.57:p.n.position.y;
          const q=(t-.6)/(t<.6?.6:.4);
          p.n.position.y=peak+(h-peak)*q*q;
          p.n.rotation.x=.51*Math.sin(t*Math.PI);
          p.n.rotation.z=side*.33*Math.sin(t*Math.PI);
        }
        const u = Math.max(0,1-z*z/(FORK*FORK));
        const f = Math.max(0,Math.min(1,(LANE_SPLIT-z)/2.6));
        const dx = -6*side*BANK*z*u*u/(FORK*FORK) - p.lane*6*f*(1-f)/2.6;
        p.n.rotation.y = p.turn+Math.atan(dx);
      }
      volcano.update(waves.surface[3],launch,calm);
      if(!floorVisible)return;
      channel.paint(time,calm);
    };
    update(0, 0);
    const dispose = () => { mechanism.dispose(); while (root.children.length) S.removeChild(root, root.children[root.children.length - 1]); };
    return { root, channel, clock, pedestal, compass, vaultDoor, mechanism, iceChain, halving, aquarium, observe, blockRibbon, update, dispose };
  };
  BL.pokerHall = Object.freeze({ CODE_LENGTH, CODE_WALL, CODE_FOOT, CODE_EDGE, codeRotation, bridgeChannel, bridgeEnd, build, buildSteps, floatingQuote, hangMoon, lunarSurface });
})();
