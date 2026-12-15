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
  const HEADROOM = .028, WATER_Y = GLASS_BOTTOM-HEADROOM, EDGE = .12;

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
  // up, and over the edge of the bed.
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
    for(const side of [-1,1])section(WELL.far,WELL.near,0,0,WELL.half-.025,WELL.half-.025,side,-WELL.depth-.015,false,false);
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
    endPanel(-WELL.half,-CHANNEL_HALF,PANE_Y);
    endPanel(-CHANNEL_HALF,CHANNEL_HALF,bed);
    endPanel(CHANNEL_HALF,WELL.half,PANE_Y);
    panels.push({mesh:endWall,start:WELL.near,foldY:bottom});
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
  // The brass fixes the shoreline. A fine surface above the orange bed carries the
  // same world-space wave packets and sloping normals as the Mempool island’s lake.
  const entrancePool = lite => {
    const g=M.geometry(), rings=lite?14:56, sectors=BL.pokerFloor.lakeSectors(lite);
    const center=M.pushVert(g,0,WATER_Y,0), amber=BL.math.hexToRgb("#ab6028");
    let inner;
    for(let j=1;j<=rings;j++){
      const outer=[], r=POOL.ro*j/rings, y=GLASS_BOTTOM-HEADROOM*ease((POOL.ro-r)/EDGE);
      for(let i=0;i<sectors;i++){
        const a=2*Math.PI*i/sectors;
        outer.push(M.pushVert(g,r*Math.sin(a),y,r*Math.cos(a)));
      }
      for(let i=0;i<sectors;i++){
        const k=(i+1)%sectors;
        M.face(g,inner?[outer[i],outer[k],inner[k],inner[i]]:[outer[i],outer[k],center],amber,{emissive:.18});
      }
      inner=outer;
    }
    for(const f of g.faces)f.lake=true;
    g.castShadow=false;g.glass=.54;
    return g;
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
  // The transaction backlog fills in three layers of nine, just under the glass.
  const LOCK_Z = -30.75;
  const WELL = BL.pokerFloor.LOCK_WELL;
  const GRID_FRONT=WELL.near+.09, GRID_BED=CODE_BED;
  const CELL=.225, PITCH=.238, GROUP_STEP=.88, CELLS=27, CAPACITY=CELLS*2;
  const slotZ=i=>GRID_FRONT+CELL/2+Math.floor(i/CELLS)*GROUP_STEP+Math.floor(i/3)%3*PITCH;
  const GRID_CENTER_Y=GRID_BED+CELL/2+PITCH, FRONT_CENTER_Z=GRID_FRONT+CELL/2+PITCH;
  const BACK_FACE=slotZ(CAPACITY-1)+CELL/2;
  const dock=(p,i)=>{
    p.x=(i%3-1)*PITCH;
    p.y=GRID_BED+CELL/2+Math.floor(i%CELLS/9)*PITCH;
    p.z=slotZ(i);
  };
  const ease = t => { t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
  // The chained blocks pass through this curtain at the vault threshold.
  const INTAKE_Z = WELL.far + .36;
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
  const intakeWall = (root, lite) => {
    const width=WELL.half*2, height=WELL.depth+PANE_Y, g=M.geometry();
    const cols=lite?10:1, rows=lite?4:1;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const x=width*i/cols-WELL.half, y=height*j/rows, dx=width/cols, dy=height/rows;
      M.face(g,[[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]].map(([u,v])=>M.pushVert(g,u,v,0)),
        [242,252,255],{emissive:1});
    }
    g.castShadow=false;
    child(root,g,0,0,INTAKE_Z-LOCK_Z);
    if(typeof CanvasRenderingContext2D==="undefined")return ()=>{};
    const rain=codeRain(48,Math.round(288*height/width),384,9137,[-WELL.half,0,width,height],
      ICE_BACK,ICE_INK,!lite);
    const {ctx,surface}=rain, canvas=ctx.canvas;
    g.imageSurface=surface;
    const glow=document.createElement("canvas");glow.width=glow.height=48;
    const brush=glow.getContext("2d"), light=brush.createRadialGradient(24,24,0,24,24,24);
    light.addColorStop(0,"rgba(121,232,255,.78)");light.addColorStop(.45,"rgba(33,166,240,.36)");
    light.addColorStop(1,"rgba(17,113,205,0)");brush.fillStyle=light;brush.fillRect(0,0,48,48);
    return (time,calm,links)=>{
      if(!rain.scroll(time,calm))return;
      const contacts=surface.rain?.contacts;
      if(contacts)contacts.fill(0);
      if(!calm)for(const {node:n} of links){
        if(!n.visible)continue;
        const p=n.position, size=n.scale.x*.73, reach=n.scale.z*.36+.16;
        const contact=1-Math.abs(p.z-INTAKE_Z)/reach;
        if(contact<=0)continue;
        const x=(p.x+WELL.half)*canvas.width/width, y=(PANE_Y-p.y)*canvas.height/height;
        const radius=(size*.5+.10)*canvas.width/width;
        if(contacts){
          if(ease(contact)>contacts[3]){
            contacts[0]=x;contacts[1]=y;contacts[2]=radius;contacts[3]=ease(contact);
          }
          continue;
        }
        ctx.globalAlpha=ease(contact);
        ctx.drawImage(glow,x-radius,y-radius,radius*2,radius*2);
      }
      ctx.globalAlpha=1;
    };
  };
  // The brass of the door continues across the threshold and down the
  // two sides of the block display. All the inlay rides the fixed frame.
  const vaultInlay = (frame,far,near,cap,lite) => {
    const g=M.geometry(),ink="#142630",steel="#344956",gold="#edc681",glacier="#a9edff";
    const strip=(x,z,w,d,y,color,emissive=.48)=>{
      const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2;
      M.face(g,[M.pushVert(g,a,y,c),M.pushVert(g,a,y,e),M.pushVert(g,b,y,e),M.pushVert(g,b,y,c)],
        BL.math.hexToRgb(color),{emissive});
    };
    const pin=(x,y,z,r)=>frame.push(M.moved(turn([[r,y],[r*.72,y+.005],[0,y+.005]],gold,6,.61),x,0,z));
    const y=cap+.034,z=far-.72,n=lite?24:48;
    // The outer rings sit in the tread plate. Alternate the cuts on the
    // rim like the knurling of a coin, with the mark facing the hall.
    const rim=(a,b,h,color)=>frame.push(M.moved(turn([[a,y+h],[b,y+h]],color,n,.65),0,0,z));
    rim(.47,.438,.001,BRASS);
    rim(.438,.355,.001,ink);
    rim(.355,.328,.002,gold);
    rim(.328,0,.001,"#213946");
    frame.push(M.moved(M.turnedX(BL.factoryModels.smoothBitcoin(.41,.006,gold,.83),-Math.PI/2),0,y+.004,z));
    const polar=(t,d)=>M.pushVert(g,Math.sin(t)*d,y+.003,z+Math.cos(t)*d);
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n,major=i%(n/8)===0,r=major ? .36 : .389;
      M.face(g,[polar(a-.025,r),polar(a-.025,.427),polar(a+.025,.427),polar(a+.025,r)],
        BL.math.hexToRgb(major?glacier:BRASS),{emissive:.74});
    }
    for(const side of [-1,1]){
      strip(0,z+side*.57,2.22,.05,y,gold);
      strip(0,z+side*.51,2.22,.018,y,BRASS);
      strip(side*1.04,z,.038,1,y,BRASS);
      for(const dz of [-.41,.41])pin(side*.935,y,z+dz,.044);
      for(let j=-3;j<=3;j++){
        const start=Math.sqrt(.54*.54-(j*.12)**2),end=Math.abs(j)===3 ? .82 : .96;
        strip(side*(start+end)/2,z+j*.12,end-start,.064,y,steel);
        strip(side*(start+end)/2,z+j*.12-.038,end-start,.012,y,BRASS);
      }
      // Keep the trim on the marble outside the glass, below its gloss plane.
      const edge=WELL.half,centre=(near+far)/2,length=near-far;
      strip(side*(edge+.14),centre,.28,length,cap-.011,ink);
      for(const dx of [.025,.254])strip(side*(edge+dx),centre,.038,length,cap-.008,BRASS);
      for(let i=0;i<8;i++){
        const at=far+(i+.5)*length/8;
        strip(side*(edge+.14),at,.184,length/8-.036,cap-.008,steel);
        pin(side*(edge+.14),cap-.007,at,.052);
        if(!lite)for(const dz of [-.29,.29])strip(side*(edge+.14),at+dz,.038,.25,cap-.004,glacier,.8);
      }
    }
    frame.push(g);
  };
  const glacierLock = lite => {
    // Build in local coordinates, looking into the lock along -z. Keep the runner itself as the floor.
    const iron = "#304552", frame = [];
    const pane=M.geometry(), near=WELL.near-LOCK_Z, far=WELL.far-LOCK_Z, cap=WELL.depth+PANE_Y;
    const railY=WELL.depth+TRACK_Y;
    const glass=(x0,z0,x1,z1)=>{
      const ids=[[x0,z0],[x0,z1],[x1,z1],[x1,z0]].map(([x,z])=>M.pushVert(pane,x,cap,z));
      M.face(pane,ids,BL.math.hexToRgb("#a7ced9"),{emissive:.47});
    };
    glass(-WELL.half,far,WELL.half,near);
    const end=far-1.4, length=far-end, center=(far+end)/2;
    frame.push(box(0,railY-.09,center,WELL.half*2,.08,length,iron),
      box(0,cap/2,end,WELL.half*2,cap,.08,iron),
      box(0,cap,center,WELL.half*2,.06,length,iron));
    vaultInlay(frame,far,near,cap,lite);
    for (const side of [-1,1]) {
      const x=side*(WELL.half-.025);
      frame.push(box(x,cap/2,center,.05,cap,length,iron));
      frame.push(box(x,cap-.024,(near+far)/2,.05,.045,near-far,LIGHT,.32),
        box(side*1.958,.19,(near+far)/2,.018,.022,near-far,"#8cced7",.75));
    }
    pane.glassOpacity=.065; pane.glassGrazing=.32; pane.castShadow=false;
    return { frame:M.merge(...frame), pane };
  };
  const packetMesh = () => {
    const g = M.bevelBox({ w:1, h:1, d:1, bevel:.075, color:ORANGE });
    // Leave shadow on the side faces so even a small packet reads as a solid cube.
    for (const f of g.faces) {
      const a = f.i[0]*3, b = f.i[1]*3, c = f.i[2]*3, v = g.verts;
      const ny = (v[b+2]-v[a+2])*(v[c]-v[a]) - (v[b]-v[a])*(v[c+2]-v[a+2]);
      if (ny > .5) f.color = BL.math.hexToRgb("#ffc263");
      f.emissive = ny > .5 ? .52 : .18;
    }
    g.castShadow = false;
    return g;
  };

  // The code and its blocks turn from amber to ice over the whole split: round the
  // bull here, and round the refrigerator on the gallery's ceiling below.
  const FROST_START = FORK, FROZEN = -FORK;
  // Canvas paints flat faces. Each facet has a fixed nucleation depth; feather its colour
  // continuously as the packet travels. WebGL resolves the crystal front per fragment.
  const canvasPacket = (warm, turn) => {
    const g = M.geometry(), facets = [], v = warm.verts;
    g.verts = v.slice();
    const add = (ids, f) => {
      let x=0,y=0,z=0;
      for (const i of ids) { x+=g.verts[3*i]; y+=g.verts[3*i+1]; z+=g.verts[3*i+2]; }
      x/=ids.length; y/=ids.length; z/=ids.length;
      const grain = Math.sin(8*x+5*z+turn)*Math.sin(7*y-3*z);
      const depth = .48 + .42*y + .15*x + .12*z + .12*grain;
      const cold = BL.math.hexToRgb(y>.42 ? "#c7e8ef" : "#83b8cd");
      if(Math.abs(y)<.18 && Math.abs(x+.51*z)<.42){
        cold[0]=Math.min(255,cold[0]+39); cold[2]-=23;
      }
      const color = f.color.slice();
      M.face(g,ids,color,{emissive:f.emissive});
      facets.push({ color, warm:f.color, cold, depth });
    };
    for (const f of warm.faces) {
      if (f.i.length===4 && [0,1,2].some(k=>f.i.every(i=>v[3*i+k]===v[3*f.i[0]+k]))) {
        const mid = [0,0,0];
        for (const i of f.i) for (let k=0;k<3;k++) mid[k]+=v[i*3+k]*.25;
        const center=M.pushVert(g,...mid);
        for (let i=0;i<4;i++) add([center,f.i[i],f.i[(i+1)%4]],f);
      } else add(f.i,f);
    }
    g.castShadow=false;
    let last=-1;
    return {geometry:g, update(frost) {
      if (frost===last) return;
      last=frost;
      for (const f of facets) {
        const t=Math.max(0,Math.min(1,(frost-f.depth+.18)/.36)), u=t*t*(3-2*t);
        for (let k=0;k<3;k++) f.color[k]=Math.round(f.warm[k]+u*(f.cold[k]-f.warm[k]));
      }
    }};
  };

  // The price floats over the bull under its BTC / USD heading in glowing letters: green while it stands at or over
  // the UTC day's open, red under it, and pale gold while the open is not known yet.
  const QUOTE_INKS = Object.freeze({ up:[34,214,84], down:[232,46,40], flat:[236,184,92], block:[255,153,0] });
  // Each lit pixel of the 5x7 font is a block `QUOTE_DEPTH` deep (in letter heights): its face lit in the ink, and its
  // sides, where no lit neighbour covers them, in a darker shade of it, so the letters read as solid from any side.
  const QUOTE_DEPTH = .26;
  const quoteGlyphs = new Map();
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
    block.frostZ = [FROST_START, 1/(FROST_START-FROZEN)];
    const g = { base, bronze, compass, block, safe:BL.pokerIce.door(lite),
      channel:channelMesh(lite), pool:entrancePool(lite), cover:poolCover(lite), lock:glacierLock(lite), sill:BL.pokerIce.intakeRime(lite,WELL.half) };
    cache.set(key, g); return g;
  };
  // Stationary amber over the scrolling glyphs. Its winding shallows lose depth in
  // streaks as the water drains out of the lake, across both banks and the bed.
  const WASH_START=22, WASH_END=WASH_START+2*CODE_LENGTH;
  const outletWash = (width,rows) => {
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=rows;
    const ctx=canvas.getContext("2d"), image=ctx.createImageData(width,rows);
    for(let y=0;y<rows;y++){
      const z=WASH_END-(y+.5)*(WASH_END-WASH_START)/rows;
      const distance=POOL.z-POOL.ro-z;
      for(let x=0;x<width;x++){
        const across=((x+.5)/width-.5)*CODE_WIDTH;
        const currents=Math.sin(7*across+.85*distance)+.46*Math.sin(13*across-1.3*distance);
        const wet=ease(1.13-distance/3.05+.17*currents);
        const glint=.5+.5*Math.sin(11*across+.9*distance+.75*currents);
        const at=4*(y*width+x);
        image.data[at]=79+wet*(62+8*glint);
        image.data[at+1]=37+wet*(43+6*glint);
        image.data[at+2]=17+wet*(15+3*glint);
        image.data[at+3]=Math.round(255*wet);
      }
    }
    ctx.putImageData(image,0,0);return canvas;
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
    const stream=(back,ink)=>codeRain(72,192,192,1749,rect,back,ink,!lite);
    const warm=typeof CanvasRenderingContext2D==="undefined"?null:
      amberRain(72,192,rect,lite);
    const cold=warm && stream(ICE_BACK,ICE_INK);
    const skins=new Map(), blends=[], outflows=[], lining=[];
    const wash=warm && outletWash(warm.surface.canvas.width,2*warm.ctx.canvas.height);
    if(warm && !lite){
      // Stack matching warm and cold pigment bands; the shader reads the same scrolling texel from both.
      const period=warm.surface.rain.period, atlas=document.createElement("canvas");
      atlas.width=wash.width;atlas.height=2*period+wash.height;
      const ink=atlas.getContext("2d");
      ink.drawImage(warm.surface.canvas,0,0,atlas.width,period,0,0,atlas.width,period);
      ink.drawImage(cold.surface.canvas,0,0,atlas.width,period,0,period,atlas.width,period);
      ink.drawImage(wash,0,2*period);
      warm.surface.canvas=atlas;
      warm.surface.rain.washStart=WASH_START;
      warm.surface.rain.washScale=1/(WASH_END-WASH_START);
      warm.surface.rain.frost=1/(FROST_START-FROZEN);
      warm.surface.rain.start=FROST_START;
    }
    for(const {mesh,start,foldY} of panels){
      const endWall=foldY!==undefined;
      let skin=mesh;
      if(lite && warm && start>=WASH_START){
        const canvas=document.createElement("canvas"), source=warm.surface.canvas;
        canvas.width=source.width;canvas.height=source.height;
        const surface={...warm.surface,canvas,version:0};
        outflows.push({ctx:canvas.getContext("2d"),surface,row:(WASH_END-start-CODE_LENGTH)*canvas.height/CODE_LENGTH});
        skin={...mesh,imageSurface:surface};
      }else if(warm && (!lite || start>=FROST_START)){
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
      for(const {ctx,surface,row} of outflows){
        const {width,height}=surface.canvas;
        ctx.drawImage(warm.surface.canvas,0,0);
        ctx.drawImage(wash,0,row,width,height,0,0,width,height);
        surface.version++;
      }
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
    const g = gallery(lite), root = S.createNode(), packets = [], backlog=[];
    const count=CAPACITY+(lite?16:40);
    const pedestal=child(root,g.base), compass=child(pedestal,g.compass);
    child(root,g.channel.frame); child(root,g.channel.pane);
        const waves={data:new Float32Array(BL.poolWater.WAVE_CAP*4),count:0,
      surface:new Float32Array([POOL.x,POOL.z,POOL.ro-EDGE,0]),suction:new Float32Array(4),
      basin:new Float32Array([.20,.075,HEADROOM])};
    const channel={...lineChannel(root,g.channel.lining,lite),block:g.block,packets,travel:0,
      frame:g.channel.frame,pane:g.channel.pane,pool:g.pool,cover:g.cover,waves,clear:[LANE_SPLIT-.22,1.03,.22]};
    child(root,{...g.pool,lakeWaves:waves,lakeClear:new Float32Array([0,...channel.clear])},POOL.x,0,POOL.z);
    child(root,g.cover,POOL.x,0,POOL.z);
    const wave=(x,z,r,amplitude)=>{
      if(waves.count===BL.poolWater.WAVE_CAP)return;
      const i=waves.count++*4;
      waves.data[i]=x;waves.data[i+1]=z;waves.data[i+2]=r;waves.data[i+3]=amplitude;
    };
    const lock = child(root,null,0,-WELL.depth,LOCK_Z);
    child(lock,g.lock.frame); child(lock,g.lock.pane);
    const paintIntake=intakeWall(lock,lite);
    child(root,g.sill,0,PANE_Y,INTAKE_Z);
    const iceChain = BL.pokerIceChain.build(root,lite,INTAKE_Z);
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
    const aquarium = BL.pokerAquarium.build(lite);
    const random = BL.math.mulberry32(210000);
    const seeded=CELLS+6;
    for(let i=0;i<count;i++){
      const lane=(i&1?1:-1)*(.27+random()*.26), size=.19+random()*.12;
      const turn=(i%4)*Math.PI/2, ice=lite?canvasPacket(g.block,turn):null;
      const n=child(root,ice?ice.geometry:g.block);
      const p={n,lane,turn,ice,size,drift:(random()-.5)*.96,phase:random()*2*Math.PI,
        looseZ:BIRTH,x:0,y:0,z:0,packed:i<seeded,fusing:false,fromX:0,fromY:0,fromZ:0};
      if(p.packed){
        dock(p,i);backlog.push(p);
        n.position.x=p.x;n.position.y=p.y;n.position.z=p.z;
        n.scale.x=n.scale.y=n.scale.z=CELL;
      }else{
        const start=slotZ(seeded)+1.5;
        p.looseZ=start+(BIRTH-start)*(i-seeded)/(count-seeded);
        n.scale.x=n.scale.y=n.scale.z=size;
      }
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
        p.size=size;
        aquarium.visit(tx.value);
      }
    };
    let cycle=iceChain.cycle;
    const releaseBatch=()=>{
      const taken=Math.min(CELLS,backlog.length);
      for(let i=0;i<taken;i++){
        const p=backlog[i], pos=p.n.position;
        p.fusing=true;p.packed=false;p.fromX=pos.x;p.fromY=pos.y;p.fromZ=pos.z;
        p.looseZ=BIRTH+i*.55;
      }
      backlog.copyWithin(0,taken);backlog.length-=taken;
      for(let i=0;i<backlog.length;i++)dock(backlog[i],i);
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
      if(cycle!==iceChain.cycle){cycle=iceChain.cycle;releaseBatch();}
      const step=dt*(fresh?1+chain.gale*2:.65), assembly=iceChain.assembly;
      if(!calm)channel.travel+=step;
      const settle=1-Math.exp(-dt*5);
      // The plinth, inlay and bronze turn together, a turn a minute on the room's clock, so every live player sees it
      // (and anyone riding it) at the same angle; reduced motion holds it where it stands.
      if(!calm)bullTurn=(BL.net.serverNow()%BULL_PERIOD)/BULL_PERIOD*2*Math.PI;
      pedestal.rotation.y=BL.pokerBull.pose.yaw=BULL_YAW+bullTurn;
      if(floorVisible)quote(chain,now,camera,pedestal.rotation.y);
      waves.count=0;
      waves.surface[3]=time*.75;
      waves.basin[1]=calm?0:.075;
      for (const p of packets) {
        if(p.fusing && assembly>=1)p.fusing=false;
        if(p.fusing){
          // Keep all three axes of the grid intact until the labelled block encloses it.
          const t=ease(assembly/.80), seal=ease((assembly-.72)/.28);
          const size=CELL*(1-seal);
          p.n.visible=size>.001;p.n.scale.x=p.n.scale.y=p.n.scale.z=size;
          p.n.position.x=p.fromX+(p.x-p.fromX)*t;
          p.n.position.y=p.fromY+(-.68+p.y-GRID_CENTER_Y-p.fromY)*t;
          p.n.position.z=p.fromZ+(iceChain.socket.position.z+p.z-FRONT_CENTER_Z-p.fromZ)*t;
          continue;
        }
        if(!p.packed){
          p.looseZ-=step;
          // Keep a circulating pool even after both visible cubes fill. Additional
          // arrivals merge into the upstream face, never crossing the vault threshold.
          const full=backlog.length===CAPACITY;
          const mouth=full?BACK_FACE:slotZ(backlog.length);
          if(!full && p.looseZ<=mouth+.82){
            dock(p,backlog.length);backlog.push(p);p.packed=true;
          }else if(full && p.looseZ<mouth){
            p.looseZ=BIRTH-(mouth-p.looseZ);
          }
        }
        p.n.visible=p.packed || p.looseZ<=BIRTH;
        if(!p.n.visible)continue;
        if(p.packed){
          const n=p.n, pos=n.position;
          pos.x+=(p.x-pos.x)*settle;pos.z+=(p.z-pos.z)*settle;
          pos.y+=(p.y-pos.y)*settle;
          n.rotation.y+=(p.turn-n.rotation.y)*settle;
          n.scale.x=n.scale.y=n.scale.z=n.scale.x+(CELL-n.scale.x)*settle;
          if(p.ice)p.ice.update(Math.max(0,Math.min(1,(FROST_START-pos.z)/(FROST_START-FROZEN))));
          continue;
        }
        p.n.scale.x=p.n.scale.y=p.n.scale.z=p.size;
        const z=p.looseZ, distance=BIRTH-z, side=Math.sign(p.lane), fan=fanAt(z);
        // Once past the bull the two tributaries spill across the whole channel.
        const spread=ease((-FORK-z)/3);
        p.n.position.x=side*bankAt(z)+p.lane*fan*(1-spread)
          +(p.drift+.09*Math.sin(z*.81+p.phase))*spread;
        p.n.rotation.z=0;
        p.n.position.z = z;
        if (p.ice) p.ice.update(Math.max(0,Math.min(1,(FROST_START-z)/(FROST_START-FROZEN))));
        const size=p.n.scale.y;
        p.n.position.y=TRACK_Y+.05+size*.5;
        if(backlog.length===CAPACITY){
          const gap=z-BACK_FACE;
          if(gap<1){
            const align=ease(1-gap);
            p.n.position.x+=(0-p.n.position.x)*align;
            p.n.position.y+=(GRID_CENTER_Y-p.n.position.y)*align;
            p.n.scale.x=p.n.scale.y=p.n.scale.z=size*ease(gap/.32);
          }
        }
        // Release the submerged block’s mound into a travelling crest and a smaller trailing wave.
        if(!calm && distance<.44+3.66/.70){
          const sourceZ=BIRTH-Math.min(distance,.44), amplitude=.11+size*.42;
          const age=distance-.44, r=Math.max(0,age)*.70;
          const strength=ease(distance/.43)*(1-ease((r-2.82)/.84))/(1+.64*r);
          wave(0,sourceZ,r,amplitude*strength);
          if(age>.32){
            const tail=(age-.32)*.66;
            wave(0,sourceZ,tail,.34*amplitude*ease((age-.32)/.24)*(1-ease((tail-2.72)/.53))/(1+.8*tail));
          }
        }
        const u = Math.max(0,1-z*z/(FORK*FORK));
        const f = Math.max(0,Math.min(1,(LANE_SPLIT-z)/2.6));
        const dx = -6*side*BANK*z*u*u/(FORK*FORK) - p.lane*6*f*(1-f)/2.6;
        p.n.rotation.y = p.turn+Math.atan(dx);
      }
      if(!floorVisible)return;
      channel.paint(time,calm);
      paintIntake(time,calm,iceChain.links);
    };
    update(0, 0);
    const dispose = () => { mechanism.dispose(); while (root.children.length) S.removeChild(root, root.children[root.children.length - 1]); };
    return { root, channel, clock, pedestal, compass, vaultDoor, mechanism, iceChain, halving, aquarium, observe, blockRibbon, update, dispose };
  };
  BL.pokerHall = Object.freeze({ CODE_LENGTH, codeRotation, bridgeChannel, bridgeEnd, build, floatingQuote, hangMoon, lunarSurface });
})();
