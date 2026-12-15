// Glacier stone shared by the Genesis Vault, its lettering and the Cold Storage cavern.
(() => {
  "use strict";
  const BL = window.BL,
    M = BL.models,
    rgb = BL.math.hexToRgb,
    TAU = Math.PI * 2;
  const palette = ["#254966", "#355e7c", "#487996", "#6596b0", "#86b4c7", "#b2d9e7", "#e1f4f8"];
  const chip = (w, h, d, x, y, z, color, bevel, emissive = 0.28) => M.bevelBox({ w, h, d, color, bevel, emissive, offset: { x, y, z } });
  const bounds = g => {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < g.verts.length; i++) {
      const axis = i % 3,
        value = g.verts[i];
      lo[axis] = Math.min(lo[axis], value);
      hi[axis] = Math.max(hi[axis], value);
    }
    return { lo, hi };
  };
  const glacier = BL.pokerMarble.mineralAtlas(() => BL.pokerIceMap, 640);
  const ice = (g, lite) => {
    g.chrome = 0.15;
    if (!lite && typeof CanvasRenderingContext2D !== "undefined") {
      const { lo, hi } = bounds(g);
      glacier(g, lo, hi);
    }
    return g;
  };
  // The vault's own ice (door, sign, sill and the frost spreading from it) takes the shell's bright frost
  // (gl-renderer's \`frostSkin\`), which spares the metal and gives the recessed lettering a lighter touch.
  const frosted = g => { if (g.imageSurface) g.frostSkin = true; return g; };
  // Use fresh, merged parts so the shared marble column and metal fittings
  // elsewhere keep their own colours. Blue faces select the vault shader.
  const framework = (g, lite) => {
    const core = rgb("#487996"), edge = rgb("#94c9df"), body = rgb("#6596b0");
    for (const f of g.faces) f.color = f.emissive > .7 ? edge : f.emissive < .3 ? core : body;
    return BL.pokerMarble.staticMesh(frosted(ice(g, lite)));
  };
  // Fractured prism with an asymmetric broken tip. Winding also works for hanging icicles.
  const shard = (x, y, z, radius, height, lean, random, short=false) => {
    const g = M.geometry(),
      sides = 5,
      rings = [],
      angle = random() * TAU;
    for (const [level, width] of short ? [[0,1]] : [[0, 0.78], [0.23, 1], [0.71, 0.49]]) {
      const row = [];
      for (let i = 0; i < sides; i++) {
        const a = angle + (TAU * i) / sides;
        row.push(
          M.pushVert(
            g,
            x + lean * level + radius * width * Math.cos(a),
            y + height * (level + 0.055 * Math.sin(a)),
            z + radius * width * Math.sin(a)
          )
        );
      }
      rings.push(row);
    }
    const tip = M.pushVert(g, x + lean + radius * 0.26, y + height, z + radius * 0.19);
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides,
        tone = 2 + Math.floor(random() * 5);
      for (let j = 0; j < rings.length; j++) {
        const f = j === rings.length-1 ? [rings[j][i], tip, rings[j][k]] : [rings[j][i], rings[j + 1][i], rings[j + 1][k], rings[j][k]];
        M.face(g, height > 0 ? f : f.reverse(), rgb(palette[Math.min(short?5:6, tone + (j === 2 ? 1 : 0))]), { emissive: 0.33 });
      }
    }
    return g;
  };
  // Templates are local to the model cache. Move a copy when baking one into a larger piece.
  const motif=build=>{
    const cache=M.scopedMap();
    return (...args)=>{
      const key=JSON.stringify(args);
      if(!cache.has(key))cache.set(key,build(...args));
      return cache.get(key);
    };
  };
  // A single outward-facing ribbon for each stroke on a flat inlay.
  const stroke=(g,x,y,u,v,w,color,z=0)=>{
    const k=w*.5/Math.hypot(u-x,v-y),a=(y-v)*k,b=(u-x)*k;
    M.face(g,[M.pushVert(g,x-a,y-b,z),M.pushVert(g,u-a,v-b,z),M.pushVert(g,u+a,v+b,z),
      M.pushVert(g,x+a,y+b,z)],rgb(color),{emissive:.61});
  };
  const snowflake=motif((r,arms=6,lite=false,color=palette[5])=>{
    const g=M.geometry(),hub=[];
    for(let i=0;i<arms;i++){
      const a=i*TAU/arms,x=Math.cos(a)*r,y=Math.sin(a)*r;
      hub.push(M.pushVert(g,x*.21,y*.21,.002));
      if(lite){stroke(g,0,0,x,y,r*.105,color);continue;}
      M.face(g,[M.pushVert(g,.052*y,-.052*x,0),M.pushVert(g,.79*x+.085*y,.79*y-.085*x,0),
        M.pushVert(g,x,y,.035*r),M.pushVert(g,.79*x-.085*y,.79*y+.085*x,0),
        M.pushVert(g,-.052*y,.052*x,0)],rgb(color),{emissive:.67});
      for(const t of [.38,.64])for(const side of [-1,1])
        stroke(g,t*x,t*y,(t+.13)*x-side*.225*y,(t+.13)*y+side*.225*x,.071*r,color);
    }
    M.face(g,hub,rgb(color),{emissive:.68});
    return g;
  });
  // Two endpoints in the owner's local frame. Small pendants only need the five taper faces.
  const icicles=motif((edge,count,maxLen,seed,lite=false)=>{
    const [a,b]=edge,random=BL.math.mulberry32(seed),parts=[];
    const n=lite?Math.ceil(count/4):count;
    for(let i=0;i<n;i++){
      const t=(i+.25+.5*random())/n,h=maxLen*(.48+.52*Math.sin(t*Math.PI))*(.65+.35*random());
      parts.push(shard(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2]),
        h*.18,-h,(random()-.5)*h*.13,random,true));
    }
    return M.merge(...parts);
  });
  const frostFern=motif((path,width,seed)=>{
    const random=BL.math.mulberry32(seed),parts=[];
    for(let i=1;i<path.length;i++){
      const [x,y,z]=path[i-1],[u,v,w]=path[i],dx=u-x,dy=v-y,k=width/(Math.hypot(dx,dy)||1);
      parts.push(M.beam(x,y,z,u,v,w,width*.12,palette[4],.55));
      for(const side of [-1,1]){
        const reach=k*(.55+.45*random());
        parts.push(M.beam(x,y,z,x+reach*(dx-side*dy),y+reach*(dy+side*dx),z,width*.095,palette[5],.6));
      }
    }
    return M.merge(...parts);
  });
  const hexPrism=motif((r,h)=>M.lathe({segments:6,color:palette[5],emissive:.54,
    profile:[[r,0],[r*.83,h*.73],[0,h]]}));
  const crystalCluster=motif((n,seed,size=1)=>{
    const parts=[],random=BL.math.mulberry32(seed);
    n=Math.min(7,Math.max(3,n));
    for(let i=0;i<n;i++){
      const c=M.merge(hexPrism(size*(.065+.03*random()),size*(i?.23+.21*random():.52)));
      parts.push(M.turnedY(M.turnedZ(c,i?.35+.59*random():0),TAU*i/(n-1)));
    }
    return M.merge(...parts);
  });
  const rimeCrust=motif(path=>{
    const parts=[],random=BL.math.mulberry32(3971);
    rimeSeam(parts,path,.078,random);
    for(const [x,y,z] of path)spray(parts,x,y,z,Math.atan2(x,-y),.115+random()*.087,.044,random);
    return M.merge(...parts);
  });
  const hexLattice=motif((w,h,cell)=>{
    const g=M.geometry(),pitch=Math.sqrt(3)*cell;
    // Every shared rib belongs to one cell. Include the exposed halves at the border.
    const rows=Math.floor((h-2*cell)/(1.5*cell))+1;
    for(let j=0;j<rows;j++){
      const y=(j-(rows-1)/2)*cell*1.5,n=Math.floor(w/pitch)-(j%2);
      for(let i=0;i<n;i++){
        const x=(i-(n-1)/2)*pitch;
        for(let k=0;k<6;k++){
          if(k===1 && i<n-1 || j && (k===2 || k===3) && (j%2 || (k===2?i<n-1:i>0)))continue;
          const a=k*TAU/6,b=(k+1)*TAU/6;
          stroke(g,x+cell*Math.sin(a),y+cell*Math.cos(a),x+cell*Math.sin(b),y+cell*Math.cos(b),.062*cell,palette[4]);
        }
      }
    }
    return g;
  });
  // A glacier sill connects the circular vault footing to the code intake below it.
  // Cross sections run from buried ice to an overhang. The tears deepen in clusters.
  const intakeRime = (lite, half) => {
    const ledge=M.geometry(), parts=[ledge], random=BL.math.mulberry32(4186);
    const section=[
      [-1.08,.18],[-1,.32],[-.90,.23],[-.79,.37],[-.69,.25],[-.59,.11],
      [-.43,.14],[-.31,.075],[-.21,.09],[-.12,.18],[.03,.12],[.18,.065],
      [.30,.10],[.42,.25],[.49,.29],[.60,.17],[.73,.13],[.85,.33],[.96,.26],[1.08,.19]
    ];
    let previous;
    for(const [u,drop] of section){
      const x=u*half, tongue=.045+drop*.44+random()*.045;
      const row=[
        // Tuck the back under the tread plate and let the ice rise at the jambs.
        M.pushVert(ledge,x,.022+Math.max(0,Math.abs(u)-.52)*.21,-.56),
        M.pushVert(ledge,x+.03*random(),.022+drop*.11,.014+.018*random()),
        M.pushVert(ledge,x,-drop*.48,tongue),
        M.pushVert(ledge,x+.035*(random()-.5),-drop,tongue-.06-.035*random()),
        M.pushVert(ledge,x,-drop*.55,-.16)
      ];
      if(previous) for(let j=0;j<4;j++){
        const tone=[3,4,3,1][j], shade=rgb(palette[tone+(random()>.68?1:0)]);
        M.face(ledge,[previous[j],previous[j+1],row[j+1]],shade,{emissive:.33});
        M.face(ledge,[previous[j],row[j+1],row[j]],rgb(palette[tone]),{emissive:.31});
      }
      previous=row;
    }
    parts.push(icicles([[-half,.015,.068],[half,.015,.068]],19,.45,4187,lite));
    const sill=frosted(ice(M.merge(...parts),lite));
    sill.castShadow=false;
    return sill;
  };
  // A continuous frozen lip over the lift. Bury the roots in the lip,
  // with long runs near the jambs and a clear middle over the gate.
  const liftRime=({doorHalf,doorTop,half},lite)=>{
    const lip=M.geometry(),parts=[lip],random=BL.math.mulberry32(323);
    let previous;
    for(const [u,length] of [[-1.06,0],[-.98,.17],[-.91,.46],[-.84,.28],[-.74,.14],[-.62,.32],
      [-.54,.18],[-.42,.09],[-.33,.24],[-.22,.12],[-.08,0],[.04,.13],[.15,.2],[.3,.08],
      [.43,.26],[.52,.15],[.62,0],[.71,.18],[.81,.36],[.88,.21],[.94,.43],[1.06,0]]){
      const x=u*doorHalf,drop=.014+length*.19,reach=Math.abs(u)>1 ? -.014 : .049+drop*.71;
      const row=[[-.016,.055+drop*.39],[reach*.78,.02],[reach,-drop],[-.019,.008]]
        .map(([z,y])=>M.pushVert(lip,x,doorTop+y,half+z));
      if(previous)for(let i=0;i<3;i++){
        M.face(lip,[previous[i],previous[i+1],row[i+1]],rgb(palette[5-i]),{emissive:.4});
        M.face(lip,[previous[i],row[i+1],row[i]],rgb(palette[4-i]),{emissive:.35});
      }
      previous=row;
      if(!length)continue;
      const r=.017+length*.135;
      parts.push(shard(x,doorTop+.016,half+.024,r,-length,(random()-.5)*.032,random,lite));
      if(!lite && length>.22)parts.push(shard(x+.96*r,doorTop+.008,half+.048,
        r*.53,-length*(.36+.29*random()),.006,random,true));
    }
    return M.merge(...parts);
  };
  const GENESIS = Object.freeze({
    hash:"000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f",
    fields:"NONCE 2083236893 · TIME 1231006505 · BITS 1D00FFFF",
    merkle:"4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b"
  });
  // Only the ink faces of the joined letters show on a die. Drop the buried backs and
  // stroke walls before bending them, so even the two 64-digit lines fit the light set.
  const engraving = (words, cell, color, glow) => {
    const g = line(words, cell, color, true).geometry, v = g.verts;
    g.faces = g.faces.filter(f => f.i.every(i => v[i*3+2] > .07));
    for (const f of g.faces) f.emissive = glow;
    for (let i=2; i<v.length; i+=3) v[i]=0;
    return g;
  };
  const door = lite => {
    const n = lite ? 32 : 64, count = lite ? 12 : 20;
    const gold="#d1ab74", brass="#bd8844", steel="#c9d3d8", iron="#3a4750", ink="#19282f";
    const parts=[], frost=[], wheel=[], cam=[];
    const turn=(profile,color,emissive=.34,segments=n)=>M.turnedX(M.lathe({profile,color,segments,emissive}),Math.PI/2);
    const rim=(r,z,w,color)=>turn([[r+w,z],[r,z+.015],[r-w,z]],color,.48);
    const back=g=>M.turnedY(g,Math.PI);
    // Metres from the spindle. The plug spans 55 cm, with a 2.5 mm cut at each shoulder.
    frost.push(turn([[0,-.25],[2.22,-.25],[2.25,-.22],[2.25,.27],[2.22,.30],[2.13,.30],[2.09,.09],[0,.09]],palette[2]));
    for(const [outer,inner,z] of [[2.14,1.96,.30],[1.96,1.75,.258],[1.75,1.65,.216],[1.65,1.59,.174]]){
      parts.push(turn([[outer,z-.05],[outer,z-.0025],[outer-.0025,z],[inner+.0025,z],[inner,z-.0025],[inner,z-.05]],ink));
      parts.push(rim(outer-.012,z,.012,gold));
    }
    parts.push(turn([[0,.132],[1.60,.132],[1.57,.15],[.95,.15],[.92,.132],[0,.132]],"#263d49"));
    for(const r of [.96,1.59])parts.push(rim(r,.15,.02,gold));
    const legend=(words,cell,radius,up,z,headline=false)=>{
      const g=engraving(words,cell,headline?"#f6fcff":gold,headline?.68:.48),v=g.verts;
      for(let i=0;i<v.length;i+=3){
        const a=v[i]/radius,r=radius+up*v[i+1];
        v[i]=r*Math.sin(a);v[i+1]=up*r*Math.cos(a);v[i+2]=z+.012;
      }
      parts.push(g);
    };
    legend(GENESIS.hash,.026,2.05,1,.30);
    if(!lite){
      legend(GENESIS.fields,.026,2.05,-1,.30);
      legend(GENESIS.merkle,.026,1.855,-1,.258);
    }
    legend("GENESIS BLOCK",.07,1.29,1,.15,true);
    legend("THE TIMES 03/JAN/2009 CHANCELLOR ON",.026,1.13,-1,.15,true);
    legend("BRINK OF SECOND BAILOUT FOR BANKS",.034,1.43,-1,.15,true);
    for(const side of [-1,1])parts.push(M.moved(M.prism([[0,-.065],[.11,0],[0,.065],[-.11,0]],.026,gold,.52),side*1.38,0,.17));
    wheel.push(turn([[.72,.32],[.8,.32],[.88,.37],[.84,.43],[.76,.45],[.72,.42],[.72,.32]],steel),
      turn([[0,.12],[.16,.12],[.23,.41],[.19,.49],[0,.49]],brass),rim(.15,.49,.023,gold));
    for(let i=0;i<6;i++){
      const a=TAU*i/6,x=.8*Math.cos(a),y=.8*Math.sin(a);
      wheel.push(M.beam(0,0,.375,x,y,.39,.088,steel,.52),
        M.moved(M.turnedX(M.merge(hexPrism(.084,.18)),Math.PI/2),x,y,.413));
    }

    wheel.push(M.moved(M.merge(snowflake(.14,6,lite)),0,0,.515));
    cam.push(M.moved(back(M.merge(snowflake(.81,6,lite))),0,0,-.401));
    if(!lite){
      const fern=[];
      for(let i=-16;i<=16;i++)fern.push([1.84*Math.sin(i*.094),1.84*Math.cos(i*.094),.27]);
      frost.push(frostFern(fern,.073,376));
    }
    // One sliding assembly per spoke. Its iron link runs under the cam, its steel
    // piston through the edge of the plug. Local +Y points radially outwards.
    const bar=lite?M.box({w:.12,h:1.28,d:.055,offset:{y:-.78,z:-.29},color:iron,emissive:.4})
      :chip(.135,1.28,.065,0,-.78,-.29,iron,.016,.4);
    const bolt=M.merge(bar, M.moved(M.lathe({segments:lite?8:16,color:steel,emissive:.47,
      profile:[[.106,-.19],[.106,.105],[.09,.144],[.055,.167],[0,.175]]}),0,0,-.295),
      M.moved(turn([[0,-.347],[.064,-.347],[.075,-.32]],gold,.47,lite?6:12),0,-.53,0));
    parts.push(back(turn([[1.88,.27],[1.81,.253],[0,.253]],"#172529")));
    for(let i=0;i<count;i++){
      const a=TAU*i/count;
      parts.push(M.turnedZ(chip(.22,.24,.13,0,1.86,-.31,brass,.024),a));
    }
    // A shared patch of frozen steel rides with its piston, even at full retraction.
    const crust=icicles([[-.075,0,0],[.075,0,0]],4,.108,1983,lite);
    frost.push(icicles([[-.54,-2.085,-.28],[.54,-2.085,-.28]],13,.106,984,lite));
    // Inspection frame and the six slotted tracks, cut dark against the brass.
    parts.push(back(turn([[2.02,.25],[2.02,.44],[1.985,.49],[1.93,.49],[1.89,.455],[1.89,.25]],brass)),
      back(rim(1.95,.49,.019,gold)));
    cam.push(back(turn([[.9,.33],[.9,.36],[.85,.394],[0,.394]],brass,.44)),
      back(rim(.82,.394,.016,gold)),back(turn([[.387,.394],[.355,.421],[0,.421]],ink)),
      back(rim(.35,.421,.018,gold)),back(M.moved(BL.factoryModels.smoothBitcoin(.48,.016,gold,.68),0,0,.432)));
    for(let i=0;i<6;i++){
      const a=TAU*i/6;
      cam.push(M.turnedZ(M.moved(M.prism([[-.18,-.058],[.14,-.058],[.19,0],[.14,.058],[-.18,.058],[-.23,0]],.009,ink),
        0,.61,-.399),a),M.turnedZ(M.moved(turn([[0,-.426],[.044,-.426],[.053,-.4]],steel,.5,10),-.1,.61,0),a));
    }
    // The scales stay fixed as the links slide under their guides.
    if(!lite)for(let i=0;i<100;i++){
      const a=TAU*(i+.5)/100;
      parts.push(M.turnedZ(M.box({w:.013,h:i%5===2?.092:.043,d:.012,color:gold,emissive:.55,
        offset:{y:1.748,z:-.277}}),a));
    }
    const dials=lite?2:4, lockX=.4, lockY=1.12, half=dials*.16+.04;
    const plaque=(words,cell,x,y,z)=>M.moved(back(engraving(words,cell,gold,.48)),x,y,z);
    const housing=(w,h,z,depth,color)=>M.moved(M.prism([[-w-.14,0],[-w,-h],[w,-h],[w+.14,0],
      [w,h],[-w,h]],depth,color,.45),lockX,lockY+.08,z);
    parts.push(housing(half,.31,-.375,.08,steel),housing(half-.025,.281,-.421,.025,ink),
      plaque("TIME LOCK · nLockTime",lite?.0085:.015,lockX,lockY+.226,-.442),
      chip(1.97,.26,.075,0,-1.28,-.39,brass,.025),chip(1.89,.202,.018,0,-1.28,-.431,ink,.008),
      plaque("GENESIS VAULT · EST. BLOCK 0",.016,0,-1.28,-.445));
    for(let i=0;i<dials;i++){
      const x=lockX+((dials-1)/2-i)*.32;
      parts.push(M.moved(back(turn([[.165,.434],[.155,.454],[.109,.454]],steel,.54,6)),x,lockY,0),
        M.moved(back(turn([[.13,.454],[.12,.464],[.103,.464],[.096,.434]],gold,.5,lite?12:24)),x,lockY,0));
    }
    for(const side of [-1,1]){
      parts.push(M.moved(turn([[0,-.45],[.037,-.45],[.048,-.431]],steel,.5,8),side*.885,-1.28,0));
      frost.push(M.moved(M.merge(crystalCluster(3,587,.28)),lockX+side*(half-.04),lockY+.34,-.406));
    }
    const glass=lite?null:back(turn([[1.91,.473],[0,.473]],"#93bac3",.24));
    if(glass){glass.glassOpacity=.18;glass.glassGrazing=.6;}

    // The treasury's pins are 34 cm west of the leaf and 1.95 m behind its axis.
    for(const y of [1.06-2.26,3.54-2.26]){
      // The fork sits between the two cheeks of the fixed bearing. Its shoe stops
      // on the top step, clear of the die. A steel key runs the length of the arm.
      parts.push(chip(.59,.205,.42,-1.865,y,.145,iron,.038),
        chip(.52,.154,.072,-1.79,y,.365,brass,.024),
        chip(.39,.059,.021,-1.76,y,.407,steel,.01));
      for(const dy of [-.16,0,.16])parts.push(M.moved(M.lathe({segments:lite?8:16,
        profile:[[.19,-.077],[.231,-.057],[.231,.057],[.19,.077]],color:dy?brass:steel,emissive:.46}),-1.95,y+dy,.34));
      parts.push(M.moved(turn([[.092,.405],[.082,.431],[0,.431]],gold,.5,6),-1.588,y,0));
    }
    if(!lite){
      const path=[];
      for(let i=-6;i<=6;i++){
        const a=i*.107;
        path.push([-2.073*Math.cos(a),2.073*Math.sin(a),-.419]);
      }
      frost.push(rimeCrust(path),frostFern(path,.115,472));
      const border=back(M.merge(hexLattice(TAU*1.96,.09,.043))),v=border.verts;
      for(let i=0;i<v.length;i+=3){
        const a=v[i]/1.96,r=1.96+v[i+1];
        v[i]=r*Math.sin(a);v[i+1]=r*Math.cos(a);v[i+2]=-.51;
      }
      frost.push(border);
    }
    // A painter cannot sort a long bar against the centre of an entire disc.
    // Stack the faces at the spindle, in order of relief, as for the cards.
    const pack=g=>{
      if(lite)for(const f of g.faces){
        const v=g.verts,a=f.i[0]*3,b=f.i[1]*3,c=f.i[f.i.length-1]*3;
        const normal=(v[b]-v[a])*(v[c+1]-v[a+1])-(v[b+1]-v[a+1])*(v[c]-v[a]);
        let z=0;
        for(const i of f.i)z+=v[i*3+2];
        f.layer=Math.round((normal*z<0?-1:1)*Math.abs(z)*1000/f.i.length);
      }
      return BL.pokerMarble.staticMesh(g);
    };
    const finish=g=>{g.castShadow=false;return pack(frosted(ice(g,lite)));};
    bolt.castShadow=false;
    return {body:finish(M.merge(...parts,...frost)),bolt:pack(bolt),crust:finish(M.merge(crust)),cam:finish(M.merge(...cam)),
      wheel:finish(M.merge(...wheel)),glass,count,dials,lockX,lockY};
  };
  // Centre the visible carving, including the date's separator, using ink bounds rather than the font's trailing advance.
  const line = (text, cell, color, lite) => {
    let { geometry } = BL.poolModels.carve(text, { joined:true, cell, color, emissive: 0.69 });
    if (text.includes("·") && !BL.hubModels.SIGN_GLYPHS["·"]) {
      let advance = 0;
      for (const ch of text) {
        if (ch === "·") geometry = M.merge(geometry, chip(cell, cell, 0.08, (advance + 1) * cell, -2 * cell, 0.16, color, 0.015, 0.69));
        advance += ch === " " ? 2.4 : 4;
      }
    }
    const { lo, hi } = bounds(geometry);
    M.moved(geometry, -(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]);
    return { geometry: ice(geometry, lite), width: hi[0] - lo[0], height: hi[1] - lo[1] };
  };
  // A seam has an uneven spine and two exposed fracture planes. Its crystals grow
  // from the spine, leaving the open part of an arch and the sign face clear.
  const rimeSeam=(parts,path,width,random)=>{
    const g=M.geometry();let last;
    for(let i=0;i<path.length;i++){
      const [x,y,z]=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0],dy=b[1]-a[1],radius=width*(.74+.48*random()),scale=radius/(Math.hypot(dx,dy)||1);
      const nx=-dy*scale,ny=dx*scale,offset=(random()-.5)*.46;
      const row=[M.pushVert(g,x+nx,y+ny,z),M.pushVert(g,x+nx*offset,y+ny*offset,z+radius*.84),
        M.pushVert(g,x-nx,y-ny,z)];
      if(last)for(let k=0;k<2;k++){
        const tone=2+k+Math.floor(random()*2);
        M.face(g,[last[k],last[k+1],row[k+1]],rgb(palette[tone]),{emissive:.36});
        M.face(g,[last[k],row[k+1],row[k]],rgb(palette[tone+1]),{emissive:.38});
      }
      last=row;
    }
    parts.push(g);
  };
  const spray=(parts,x,y,z,angle,length,radius,random)=>{
    const prism=shard(0,0,0,radius,length,length*(random()-.5)*.36,random);
    parts.push(M.moved(M.turnedZ(prism,angle),x,y,z));
  };
  // Half-widths along the freeze front, in hall metres. The west sheet climbs high over the bar end
  // before breaking into the waterfront bays. The east sheet drops toward the bottle rail.
  const wallRime = (west, lite) => {
    const G = BL.pokerGlazing, glass = G.barGlass, clamp = BL.math.clamp;
    const random = BL.math.mulberry32(west ? 27791 : 80347), g = M.geometry(), parts = [g];
    const paths = west ? [
      [[-1.8,3.2,.95],[-4.2,4.5,1.35],[-7.5,5.25,1.1],[-11,5.0,.93],[-14.4,5.85,1.12],
       [-17.5,7.25,.70],[-21.2,7.7,.52],[-25.8,7.05,.69],[-30.3,7.7,.35],[G.WEST_X+.35,8.8,.02]],
      [[-2.7,1.0,.66],[-5.4,1.5,.75],[-8.2,2.9,.57],[-10.1,3.2,.38],[-13.2,4.5,.03]],
      [[-4.3,6.9,1.12],[-7.1,7.45,.99],[-10.5,7.24,.54],[-13.4,8.3,.36],[-17.3,8.92,.02]],
      [[-24.9,7.22,.50],[-26.5,6.25,.48],[-27.7,4.2,.28],[-31.4,3.35,.21],[-34.7,2.17,.02]]
    ] : [
      [[1.65,2.1,1.0],[3.7,3.72,1.38],[6.6,4.6,.95],[9.5,4.3,.73],[12.7,3.12,.91],
       [16.2,3.65,.64],[19.1,3.04,.40],[21.7,3.48,.26],[G.SIDE_X-.32,4.8,.02]],
      [[4.2,6.17,1.2],[7.6,6.45,1.15],[10.5,7.35,.87],[14.0,7.65,.7],[17.3,7.14,.52],[21.0,8.42,.29],[23.84,8.78,.02]],
      [[2.3,.9,.65],[5.5,1.55,.61],[7.8,1.22,.34],[10.3,2.14,.02]],
      [[12.3,3.36,.56],[14.1,2.14,.43],[16.8,1.37,.36],[20.9,.81,.02]]
    ];
    // Depth is relative to the end glass. Near the vault it meets the surround and over the bar
    // it follows the second, inset facade; the branches stay behind the bar fittings.
    const front = (x,y) => {
      const facade = clamp(1-Math.max(glass.left-x,x-glass.right,0)/.85,0,1);
      const surround = clamp(1-Math.max(Math.abs(x)-3.9,0)/1.1,0,1);
      const board = clamp(1-Math.max(Math.abs(x)-6.3,Math.abs(y-6.4)-1.55,0)/1.05,0,1);
      return .045 + Math.max(facade*(G.END_Z+glass.z), surround*.46, board*.63);
    };
    const height = (x,y) => clamp(y,.10,G.HEAD-.08);
    // Frost collects under the cornice and fans down the cold panes. Deep pockets meet the main
    // seams at different bays; the thin, ragged sill under each pocket catches the light.
    const extent = west ? -G.WEST_X : G.SIDE_X, outward = west ? -1 : 1;
    const pockets = west ? [[1,5,1.2],[8.2,5.3,1.75],[16.4,3.7,1.28],[24.9,4.8,2.0],[32,2.8,.77]]
      : [[2.9,5.2,1.38],[8.7,4.2,1.85],[14.4,5.1,1.37],[20.8,2.8,1.02]];
    const steps = Math.ceil(extent/(lite?.64:.34));
    let previous;
    for (let i=0;i<=steps;i++) {
      const u=extent*i/steps, x=u*outward, top=G.HEAD-.025;
      let depth=.11+.07*Math.sin(u*1.6);
      for (const [centre,span,drop] of pockets) {
        const t=Math.max(0,1-Math.abs(u-centre)/span);
        depth+=drop*t*t*(3-2*t);
      }
      const y=top-depth*(.88+.21*random());
      const toe=x+outward*Math.min(.43,depth*.22)*Math.sin(u*.83);
      const row=[[x,top,.035],[x,top-depth*.36,.084],[toe,y+.055,.064],[toe,y,.023]]
        .map(([xx,yy,z])=>M.pushVert(g,xx,yy,front(xx,yy)+z));
      if (previous) for (let k=0;k<3;k++) {
        const indices=[previous[k],row[k],row[k+1],previous[k+1]];
        M.face(g,west?indices:indices.reverse(),rgb(palette[k===0?3:k===1?4:6]),{emissive:k===2?.52:.38});
      }
      previous=row;
    }
    const sheet = (path, forks) => {
      const rows = [];
      for (let j=1;j<path.length;j++) {
        const [x,y,w] = path[j-1], [bx,by,bw] = path[j];
        const dx=bx-x, dy=by-y, len=Math.hypot(dx,dy), nx=-dy/len, ny=dx/len;
        const count=Math.ceil(len/(lite?.86:.49));
        for (let i=j===1?0:1;i<=count;i++) {
          const t=i/count, width=w+(bw-w)*t;
          const shift=Math.sin(Math.PI*t)*(random()-.5)*Math.min(.48,width*.48);
          rows.push([x+dx*t+nx*shift,y+dy*t+ny*shift,width]);
        }
      }
      let last;
      for (let i=0;i<rows.length;i++) {
        const [x,y,w]=rows[i], a=rows[Math.max(0,i-1)], b=rows[Math.min(rows.length-1,i+1)];
        const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy), nx=-dy/len, ny=dx/len;
        const lower=w*(.65+.45*random()), upper=w*(.67+.49*random()), ridge=w*(random()-.5)*.38;
        const row = [-lower,ridge,upper].map((offset,k) => {
          const xx=x+nx*offset, yy=height(xx,y+ny*offset);
          return M.pushVert(g,xx,yy,front(xx,yy)+(k===1 ? .038+.095*w : .012+.016*random()));
        });
        if (last) for (let k=0;k<2;k++) {
          const shade=(ny>0 ? k : 1-k)===1 ? 4 : 3;
          M.face(g,[last[k],row[k],row[k+1]],rgb(palette[shade]),{emissive:.32});
          M.face(g,[last[k],row[k+1],last[k+1]],rgb(palette[shade+(random()<.35?1:0)]),{emissive:.34});
        }
        last=row;
        if (!forks || i===0 || i===rows.length-1) continue;
        const distance=Math.hypot(x-a[0],y-a[1]);
        if (w>.2 && random()<distance*.63) {
          const sign=random()<.5?-1:1, reach=(.36+.93*random())*Math.sqrt(w), along=(1.1+1.05*random())*reach;
          const tx=x+along*dx/len, ty=y+along*dy/len;
          sheet([[x,y,w*.36],[tx+nx*sign*reach*.66,ty+ny*sign*reach*.66,w*.20],
            [tx+along*.48*dx/len+nx*sign*reach,ty+along*.48*dy/len+ny*sign*reach,.013]],false);
        }
        if (w>.42 && random()<distance*(lite?.19:.36)) {
          const down=ny>0?-lower:upper, xx=x+nx*down*.86, yy=height(xx,y+ny*down*.86);
          spray(parts,xx,yy,front(xx,yy)+.025,Math.PI+(random()-.5)*.36,.19+w*.58*random(),.045+w*.065,random);
        }
      }
    };
    for (const path of paths) sheet(path,true);
    if(west){
      const x=G.barDoor.x;
      // Runoff from the hanging sheet spreads over the cold glass at the west shoulder.
      // The other bank is steeper, where the bottle racks shelter the foot of the ice.
      sheet([[-30.4,7.71,.28],[x-7.1,7.53,.48],[x-5.26,6.71,.74],[x-5.1,5.23,.48],
        [x-5.51,3.77,.36],[x-6.18,2.29,.12],[x-6.3,1.44,.025]],true);
      sheet([[x-5.25,5.98,.40],[x-6.55,5.17,.30],[x-7.35,4.98,.16],[-30.78,4.12,.025]],true);
      sheet([[-11.1,5.1,.46],[x+6.72,6.85,.42],[x+5.58,7.17,.56],[x+4.99,6.18,.37],[x+4.75,4.53,.13]],true);

    }
    // Clip the sheet outside the jamb. Omit whole pendants within another
    // 20 cm so a cut tip cannot silhouette against the hinge from the side.
    const edge=4.15;
    const clear=parts.filter(p=>p===g || p.verts.every((x,i)=>i%3!==0 || outward*x>edge+.2));
    const mesh=M.merge(...clear),v=mesh.verts;
    const distance=i=>outward*v[i*3]-edge;
    mesh.faces=mesh.faces.filter(f=>{
      if(f.i.every(i=>distance(i)>=0))return true;
      const cut=[];
      let prev=f.i.at(-1),a=distance(prev);
      for(const i of f.i){
        const b=distance(i);
        if(a*b<0){
          const t=a/(a-b),j=prev*3,k=i*3;
          cut.push(M.pushVert(mesh,edge*outward,v[j+1]+(v[k+1]-v[j+1])*t,v[j+2]+(v[k+2]-v[j+2])*t));
        }
        if(b>=0)cut.push(i);
        prev=i;a=b;
      }
      f.i=cut;
      return cut.length>=3;
    });
    // Sink the old surface frost behind the two curved lift returns.
    // Fade its relief back in across the adjoining pane.
    if(west){
      const L=BL.pokerVault.LIFT,edge=L.joint.at(-1)[0];
      for(let i=0;i<v.length;i+=3){
        const t=clamp((Math.abs(v[i]-L.x)-edge-.12)/.68,0,1);
        v[i+2]=-.055+(v[i+2]+.055)*t*t*(3-2*t);
      }
    }
    const frozen=frosted(ice(mesh,lite));
    // Frost scatters light while the basin remains visible through the thin sheets.
    frozen.glassOpacity=.79; frozen.glassGrazing=.12; frozen.castShadow=false;
    return frozen;
  };
  const shelfIce=(cx,bays,rad,z,lite,width)=>{
    const parts=[],random=BL.math.mulberry32(cx<0?21903:51732);
    for(const offset of bays){
      const x=cx+offset,front=z+.29,path=[];
      // From the foot of one jamb, over the elliptical arch, down the other jamb.
      for(let i=0;i<6;i++)path.push([x-rad,.12+i*.557,front]);
      const steps=lite?10:21;
      for(let i=0;i<=steps;i++){
        const a=Math.PI*(1-i/steps);
        path.push([x+rad*Math.cos(a),3.46+.96*Math.sin(a),front]);
      }
      for(let i=5;i>=0;i--)path.push([x+rad,.12+i*.557,front]);
      rimeSeam(parts,path,rad<1?.09:.13,random);
      // The cap curls over the arch. Long pendant teeth hang at its shoulders,
      // with short upright blades between them above the racks of stemware.
      const cap=[],n=Math.ceil(rad*(lite?4:8));
      for(let j=0;j<=n;j++){
        const u=j/n,xx=x+(2*u-1)*(rad+.07),shoulder=Math.abs(2*u-1);
        cap.push([xx,4.55+.04*Math.sin(8*u+offset),z+.06]);
        // Runoff pools at the haunches. Leave the crown thin enough to read the brass arch.
        const runoff=shoulder*shoulder*(.72+.28*Math.cos(u*24+offset));
        const length=.10+random()*(.14+.45*runoff);
        if(cx>0 || runoff>.44 || j%4===1)
          spray(parts,xx,4.55,z+.09,(random()-.5)*.68,length,.07+.12*length,random);
        if(runoff>.35 || j%5===2)spray(parts,xx,4.54,z+.13,Math.PI+(random()-.5)*.23,
          .09+runoff*.75+random()*.1,.055+.065*runoff,random);
      }
      rimeSeam(parts,cap,.11,random);
      for(const side of [-1,1]){
        for(let y=.34+random()*.16;y<3.56;y+=.31+random()*(lite?.50:.28)){
          const length=.18+random()*.47;
          spray(parts,x+side*(rad+.025),y,front,Math.PI+side*(.25+random()*.47),length,.06+length*.10,random);
        }
      }
    }
    if(cx<0 && width>0){
      // Three runs of frost follow the architecture: the jamb feeds the cornice,
      // a thinner branch follows the first arch, and a frozen lip turns the counter.
      const end=cx-width/2,front=z+2.56,back=BL.pokerGlazing.barGlass.z-.14;
      const spring=cx+bays[0]-rad;
      rimeSeam(parts,[[end+.35,5.16,back+.49],[end+.52,4.91,z+.08],
        [spring+.71,4.66,z+.17],[spring+1.04,4.56,z+.21],[cx+bays[0],4.56,z+.19],
        [cx-.65,4.52,z+.20],[cx,4.54,z+.21],[cx+1.01,4.50,z+.19]],.13,random);
      rimeSeam(parts,[[end+.24,3.96,back+.46],[spring+.05,3.67,z+.24],
        [spring+.02,3.41,z+.34],[spring+.04,2.82,z+.31],[spring-.04,2.33,z+.35]],.095,random);

      // Sections along the aisle-facing edge and around its corner. A thin toe hangs
      // below the nosing; the wider upper face lies directly on the marble.
      const lip=M.geometry(), run=[
        [end-.15,back,.78,.42],[end-.15,back+.50,.36,.31],[end-.15,back+.94,.24,.16],
        [end-.15,front-1.43,.28,.19],[end-.15,front-.82,.20,.13],[end-.15,front-.33,.14,.09],
        [end-.15,front+.29,.22,.15],[end+.23,front+.29,.15,.12],
        [end+.65,front+.29,.10,.06],[end+1.02,front+.29,.054,.034],[end+1.35,front+.29,.009,.009]
      ];
      let previous;
      for(let i=0;i<run.length;i++){
        const [x,zz,w,drop]=run[i],a=run[Math.max(0,i-1)],b=run[Math.min(i+1,run.length-1)];
        const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=dz/len,nz=-dx/len;
        const row=[[w,1.025],[w*.26,1.04+w*.14],[-.025,1.017],[-.029,.995-drop*.65],[.012,.995-drop]]
          .map(([v,y])=>M.pushVert(lip,x+nx*v,y,zz+nz*v));
        if(previous)for(let j=0;j<4;j++){
          const tone=[4,5,3,5][j];
          M.face(lip,[previous[j],previous[j+1],row[j+1]],rgb(palette[tone]),{emissive:.34});
          M.face(lip,[previous[j],row[j+1],row[j]],rgb(palette[tone+1]),{emissive:.33});
        }
        previous=row;
      }
      parts.push(lip);
    }
    if(cx>0){
      // On the low rail only the nosing and underside freeze, below the bottles.
      const half=bays[1]-rad,path=[];
      for(let i=0;i<=20;i++){
        const x=cx-half+2*half*i/20;
        path.push([x,.94+.017*Math.sin(i*1.2),z+.36]);
        if(i%3===0)spray(parts,x,.93,z+.34,Math.PI+.15*(random()-.5),.07+random()*.15,.046,random);
      }
      rimeSeam(parts,path,.042,random);
    }
    return ice(M.merge(...parts),lite);
  };
  // Stonecut capitals. The outside and counter contours share a ten-unit cap height.
  const oval=[0,1.6,1.6,0,5.4,0,7,1.6,7,8.4,5.4,10,1.6,10,0,8.4];
  const eye=[1.75,2.27,2.37,1.65,4.63,1.65,5.25,2.27,5.25,7.73,4.63,8.35,2.37,8.35,1.75,7.73];
  const bowl=[1.75,5.58,4.62,5.58,5.25,6.21,5.25,7.75,4.65,8.35,1.75,8.35];
  const capitals={
    A:[[0,0,1.83,0,2.36,2.27,4.64,2.27,5.17,0,7,0,4.38,10,2.62,10],[2.72,3.84,4.28,3.84,3.5,7.26]],
    B:[[0,0,5.5,0,7,1.5,7,4.1,6.06,5,7,5.94,7,8.5,5.5,10,0,10],bowl,
      [1.75,1.65,4.65,1.65,5.25,2.25,5.25,3.48,4.7,4.03,1.75,4.03]],
    C:[[0,1.6,1.6,0,5.4,0,7,1.6,7,3.16,5.25,3.16,5.25,2.27,4.63,1.65,2.37,1.65,1.75,2.27,
      1.75,7.73,2.37,8.35,4.63,8.35,5.25,7.73,5.25,6.84,7,6.84,7,8.4,5.4,10,1.6,10,0,8.4]],
    D:[[0,0,5,0,7,2,7,8,5,10,0,10],[1.75,1.65,4.24,1.65,5.25,2.66,5.25,7.34,4.24,8.35,1.75,8.35]],
    E:[[0,0,6.4,0,6.4,1.65,1.75,1.65,1.75,4.3,5.63,4.3,5.63,5.9,1.75,5.9,1.75,8.35,6.4,8.35,6.4,10,0,10]],
    G:[[0,1.6,1.6,0,5.4,0,7,1.6,7,5.53,3.57,5.53,3.57,4,5.25,4,5.25,2.27,4.63,1.65,2.37,1.65,1.75,2.27,
      1.75,7.73,2.37,8.35,4.63,8.35,5.25,7.73,5.25,6.84,7,6.84,7,8.4,5.4,10,1.6,10,0,8.4]],
    H:[[0,0,1.75,0,1.75,4.28,5.25,4.28,5.25,0,7,0,7,10,5.25,10,5.25,5.93,1.75,5.93,1.75,10,0,10]],
    I:[[0,0,1.75,0,1.75,10,0,10]],
    K:[[0,0,1.75,0,1.75,3.03,2.91,4.52,5.28,0,7.35,0,4.08,6,7.16,10,5,10,1.75,5.68,1.75,10,0,10]],
    L:[[0,0,6.22,0,6.22,1.65,1.75,1.65,1.75,10,0,10]],
    M:[[0,0,1.66,0,1.66,6.15,3.48,2.22,4.62,2.22,6.44,6.15,6.44,0,8.1,0,8.1,10,6.37,10,4.05,4.88,1.73,10,0,10]],
    N:[[0,0,1.7,0,1.7,6.45,5.37,0,7,0,7,10,5.3,10,5.3,3.55,1.63,10,0,10]],
    O:[oval,eye],P:[[0,0,1.75,0,1.75,3.97,5.5,3.97,7,5.47,7,8.5,5.5,10,0,10],bowl],
    R:[[0,0,1.75,0,1.75,3.97,3.25,3.97,5.34,0,7.36,0,5.21,4,5.58,4,7,5.42,7,8.5,5.5,10,0,10],bowl],
    S:[[0,1.48,1.48,0,5.52,0,7,1.48,7,4.13,5.58,5.55,2.26,6.28,1.75,6.79,1.75,7.78,2.32,8.35,4.68,8.35,
      5.25,7.78,5.25,7.22,7,7.22,7,8.52,5.52,10,1.48,10,0,8.52,0,6.1,1.42,4.68,4.72,3.95,5.25,3.42,
      5.25,2.22,4.68,1.65,2.32,1.65,1.75,2.22,1.75,2.85,0,2.85]],
    T:[[0,8.35,2.53,8.35,2.53,0,4.27,0,4.27,8.35,6.8,8.35,6.8,10,0,10]],
    U:[[0,1.6,1.6,0,5.4,0,7,1.6,7,10,5.25,10,5.25,2.27,4.63,1.65,2.37,1.65,1.75,2.27,1.75,10,0,10]],
    V:[[0,10,2.61,0,4.39,0,7,10,5.17,10,3.5,2.96,1.83,10]],
    Y:[[0,10,2.82,4.24,2.82,0,4.58,0,4.58,4.24,7.4,10,5.47,10,3.7,6.1,1.93,10]],
    0:[oval,eye],1:[[0,7,1.58,7.89,1.58,0,3.33,0,3.33,10,2.1,10,0,8.8]]
  };
  // The two hall entrances have broader, hand-cut strokes. Flare the ends
  // where the chisel entered and let the crossbars run a little uphill.
  const roundCut=[[0,3,2.1,.3,5.2,0,7.3,2,7.6,8,5.6,10,2.6,9.8,.3,7.9],
    [2.45,3.1,3.45,2,4.9,2.5,5.2,7.3,4.3,8.1,2.7,7.4]];
  const handCuts={
    A:[[0,.3,2.5,0,3,2.3,5.3,2.5,5.9,0,8.4,.45,6.8,5.4,5.1,10,3,9.5,1.7,5.2],[3.15,4.1,5.05,4.3,4,7.2]],
    C:[[0,3,.2,1.9,2.7,0,5.5,.35,7.5,2.5,6.1,3.8,4.4,2,2.6,2.9,2.4,6.9,4.1,8.1,5.9,6.7,7.6,8.4,5.3,10,2.2,9.4,.4,7.5]],
    E:[[0,.35,2.6,0,6.7,.25,7.2,2.7,4.9,2,2.5,1.9,2.4,4.2,5.7,4.1,6.2,6.2,2.5,5.9,2.7,8,6.9,7.8,6.5,10,0,9.6,.4,6.1]],
    G:[[0,2.7,2.4,.15,4.8,0,7.7,1.7,7.9,5.9,4.1,5.5,4.5,3.9,5.7,4,5.5,2.6,3.6,1.95,2.45,3.4,
      2.7,7.15,4.35,8.2,6.1,6.8,7.8,8.5,5,10,2.4,9.55,.25,7.35]],
    H:[[0,.4,2.8,0,2.45,4.1,5.55,4.4,5.2,.25,8,.55,7.55,5.7,7.9,10,5.1,9.55,5.45,6.25,2.5,5.95,2.85,9.65,0,10,.4,5.4]],
    I:[[0,.45,3.25,0,2.65,2.5,2.55,7.6,3.1,10,.1,9.65,.55,6.4,.45,2]],
    K:[[0,.3,2.7,0,2.4,3.4,3.3,4.4,5.7,.1,8.4,.65,4.6,5.95,8,9.55,5.4,10,2.4,6.1,2.8,9.7,0,10,.4,4.6]],
    L:[[0,.25,4.7,0,6.6,.4,7,2.95,4.8,2.15,2.55,1.95,2.35,6.2,2.85,10,0,9.65,.4,3.1]],
    M:[[0,.4,2.4,0,2.2,6.15,4.3,2.5,5.4,2.8,7.15,6.3,6.8,.1,9.4,.4,9,5.4,9.2,9.85,6.95,9.5,
      4.75,5.35,2.45,10,.2,9.6,.45,5.2]],
    N:[[0,.25,2.45,0,2.2,6.2,5.9,.15,7.85,.5,7.65,5.4,8,10,5.5,9.6,5.8,3.9,2.1,10,0,9.4,.4,5.6]],
    O:roundCut,
    P:[[0,.4,2.8,0,2.5,3.8,5.5,4.1,7.6,6.2,7.3,8.6,5.1,10,0,9.6,.4,5.5],[2.5,5.6,4.7,5.95,5.4,7.35,4.2,8.2,2.4,8]],
    R:[[0,.35,2.8,0,2.45,3.95,3.6,4,5.9,0,8.6,.65,5.35,4.65,7.65,6.35,7.25,8.65,5.05,10,0,9.55,.35,4.45],
      [2.45,5.65,4.6,5.95,5.35,7.25,4.1,8.25,2.4,8]],
    S:[[0,1.6,2.8,0,5.5,.35,7.6,2.35,7.2,4.7,5.6,5.8,2.35,6.95,3.8,8.25,6.2,7,7.35,8.8,4.5,10,1.9,9.5,
      .15,7.45,.65,5.5,2.4,4.65,5.3,3.55,4.2,1.9,1.35,3.4]],
    T:[[0,7.5,2.85,8.05,2.75,2.2,2.3,.35,5.55,0,5.05,4.2,5.15,8.1,7.95,7.7,7.6,10,3.3,9.75,.4,10]],
    U:[[0,9.55,.55,2.15,2.85,0,5.55,.3,7.55,2.8,8,10,5.35,9.65,5.55,6.75,5.3,2.85,3.85,1.9,2.6,3.35,2.45,7.3,2.85,10]],
    V:[[0,9.5,1.9,4.85,3.25,0,5.25,.4,6.55,5.1,8.25,9.75,5.65,10,4.15,3.35,2.8,10]],
    0:roundCut,1:[[0,7.5,1.9,7.9,1.8,2.4,1.3,.35,4.4,0,4,5.1,4.3,10,2.4,9.7,0,8.75]]
  };
  // Fill the strips between successive contour heights. Even/odd crossings
  // leave real holes in the ice and solid counters inside letters like A.
  const fillCut=(g,loops,z,color,glow)=>{
    const edges=[],levels=new Set();
    for(const loop of loops)for(let j=0;j<loop.length;j++){
      const a=loop[j],b=loop[(j+1)%loop.length];
      levels.add(a[1]);
      if(a[1]!==b[1])edges.push([a,b]);
    }
    const ys=[...levels].sort((a,b)=>a-b);
    for(let i=1;i<ys.length;i++){
      const lo=ys[i-1],hi=ys[i],mid=(lo+hi)/2,xs=[];
      if(hi-lo<1e-8)continue;
      for(const [[x,y],[u,v]] of edges)if((y>mid)!==(v>mid)){
        const slope=(u-x)/(v-y);
        xs.push([x+(lo-y)*slope,x+(hi-y)*slope]);
      }
      xs.sort((a,b)=>a[0]+a[1]-b[0]-b[1]);
      for(let j=0;j<xs.length;j+=2){
        const [a,b]=xs[j],[c,d]=xs[j+1],ids=[M.pushVert(g,a,lo,z)];
        if(c-a>1e-8)ids.push(M.pushVert(g,c,lo,z));
        ids.push(M.pushVert(g,d,hi,z));
        if(d-b>1e-8)ids.push(M.pushVert(g,b,hi,z));
        if(ids.length>=3)M.face(g,ids,color,{emissive:glow});
      }
    }
  };
  const inscription=(words,width,span,bottom,top,y,color=palette[2],gold=false,font=capitals)=>{
    const hand=font===handCuts,random=hand && BL.math.mulberry32(words.length);
    const surface=M.geometry(),geometry=M.geometry(),tracking=hand ? .94 : 1.64;
    const widths=[...words].map(ch=>ch===" "?3.34:Math.max(...font[ch][0].filter((_,i)=>!(i%2))));
    const unit=width/(widths.reduce((a,b)=>a+b,0)+tracking*(words.length-1)),depth=unit*(hand ? .82 : .56);
    // The pale bed sits in frostSkin's near-white transition. Keep enough
    // pigment under the grain to read the letters across a dark vein.
    const tones=(gold?["#473516","#997445","#f2d68f","#dfa960"]:["#0b2230","#183642","#344d59","#c0eff9"]).map(rgb);
    let x=-width/2;
    for(let i=0;i<words.length;i++){
      const loops=[],beds=[],w=widths[i]*unit;
      for(const path of font[words[i]]||[]){
        const loop=[],bed=[];
        for(let j=0;j<path.length;j+=2){
          let u=path[j],v=path[j+1];
          // Break up repeated letters without moving the limits of the line.
          if(hand){
            if(u>0 && u<widths[i])u+=(random()-.5)*.22;
            if(v>0 && v<10)v+=(random()-.5)*.22;
          }
          loop.push([x+unit*u,y+unit*(v-5)]);
        }
        if(loops.length)loop.reverse();
        const n=loop.length;
        for(let j=0;j<n;j++){
          const [u,v]=loop[j],[a,b]=loop[(j+n-1)%n],[c,d]=loop[(j+1)%n];
          const l=Math.hypot(u-a,v-b),r=Math.hypot(c-u,d-v);
          const dx=(u-a)/l,dy=(v-b)/l,ex=(c-u)/r,ey=(d-v)/r;
          // Limit the wider bevel's miter at the points of the A and V.
          const bevel=hand ? .49+.12*random() : .31;
          const k=bevel*unit/Math.max(hand ? .42 : .18,1+dx*ex+dy*ey);
          bed.push([u-(dy+ey)*k,v+(dx+ex)*k]);
        }
        for(let j=0;j<n;j++){
          const k=(j+1)%n,dx=loop[k][0]-loop[j][0],dy=loop[k][1]-loop[j][1];
          const a=M.pushVert(geometry,...loop[j],0),b=M.pushVert(geometry,...loop[k],0);
          const c=M.pushVert(geometry,...bed[k],-depth),d=M.pushVert(geometry,...bed[j],-depth);
          if(hand){
            // Two facets per strike. Light catches the lower lip of the recess.
            const light=(dx-.5*dy)/Math.hypot(dx,dy);
            M.face(geometry,[a,b,c],tones[light>.65?2:0],{emissive:.32});
            M.face(geometry,[a,c,d],tones[light>.8?3:light>0?2:1],{emissive:.48});
          }else{
            const side=dx>Math.abs(dy)*.35?2:dx<0?0:1;
            M.face(geometry,[a,b,c,d],tones[side],{emissive:side===2?.48:.26});
          }
        }
        loops.push(loop);beds.push(bed);
      }
      const a=i?x-tracking*unit/2:-span/2,b=i===words.length-1?span/2:x+w+tracking*unit/2;
      fillCut(surface,[[[a,bottom],[b,bottom],[b,top],[a,top]],...loops],0,rgb(color),.34);
      fillCut(geometry,beds,-depth,tones[3],gold?.58:.6);
      x+=w+tracking*unit;
    }
    return {surface,geometry};
  };
  const chiseled=(words,width,span,bottom,top,y,color)=>inscription(words,width,span,bottom,top,y,color,false,handCuts);
  // In the wall's coordinates the mineral veins continue through the recess.
  // The polished bed catches more light. The steep sides stay in shadow.
  const shadeCuts=(letters,wall)=>{
    if(wall.imageSurface){
      letters.imageSurface=wall.imageSurface;
      letters.frostSkin=1.82;
    }
  };
  // The inscription is cut directly into the ice between arch and cornice.
  // Taper the two shoulders back into the existing frost sheets over the end glass.
  const sign=(lite,y)=>{
    const G=BL.pokerGlazing,top=G.HEAD-y,base=5.45-y;
    const title=chiseled("GENESIS VAULT",10.72,11.9,base,top,0,lite?palette[3]:palette[2]);
    const g=title.surface;
    for(const side of [-1,1]){
      let last;
      for(const [x,fall,rise,depth] of [[5.95,0,0,0],[6.6,-.18,0,-.082],[7.83,.12,.16,-.35],
        [8.56,-.49,.34,-.43],[10.22,.68,.91,-.54],[12.3,.98,1.33,-1.08]]){
        const row=[M.pushVert(g,x*side,base+fall,depth),M.pushVert(g,x*side,top-rise,depth)];
        if(last){
          const ids=[last[0],row[0],row[1],last[1]];
          M.face(g,side>0?ids:ids.reverse(),rgb(palette[lite && x<8?3:2]),{emissive:.34});
        }
        last=row;
      }
    }
    frosted(ice(g,lite));
    shadeCuts(title.geometry,g);
    return title;
  };
  // Behind each alcove (`alcoves`, room-local { x, z }, x at the alcove's mouth) the shell is pushed back to `DENT`
  // from the middle, fully within `reach` along the wall and below 2.4 m, easing out over the next half metre and up to
  // 3.1 m, so the alcove sits in the wall's thickness; foot plates and icicles that would stand in it are left out.
  const DENT = 6.7, reach = 1.2;
  const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const dent = (alcoves, x, y, z) => {
    for (const al of alcoves) {
      if (Math.sign(x) !== Math.sign(al.x)) continue;
      const k = ease((reach + 0.5 - Math.abs(z - al.z)) / 0.5) * ease((3.1 - y) / 0.7);
      if (k > 0 && Math.abs(x) < DENT) x += Math.sign(x) * (DENT - Math.abs(x)) * k;
    }
    return x;
  };
  const inAlcove = (alcoves, x, y, z) => alcoves.some(al => Math.sign(x) === Math.sign(al.x) && Math.abs(z - al.z) < reach + 0.5 && y < 3.1);
  const cavern = (r, lite, alcoves = []) => {
    const g = M.geometry(),
      parts = [g],
      random = BL.math.mulberry32(5617);
    const ribs = lite ? 12 : 24,
      cuts = lite ? 13 : 23,
      rows = [], spots = [];
    // Successive unequal cross sections form a continuous inward-facing shell; folded strata run along it.
    for (let j = 0; j <= cuts; j++) {
      const z = (j / cuts - 0.5) * (r.d + 2.6),
        row = [], spot = [];
      for (let i = 0; i <= ribs; i++) {
        const a = (Math.PI * i) / ribs,
          wave = Math.sin(z * 1.17 + 2.3 * a),
          bend = Math.sin(4 * a - z * 0.57);
        const x = -Math.cos(a) * (r.w / 2 - 0.28 + 0.2 * wave + 0.23 * bend);
        const y = -0.16 + Math.sin(a) * (r.h - 0.1 + 0.33 * wave + 0.29 * bend);
        row.push(M.pushVert(g, dent(alcoves, x, y, z), y, z));
        spot.push([x, y, z]);
      }
      rows.push(row);
      spots.push(spot);
    }
    const facet = (ids, t) => M.face(g, ids, rgb(palette[t]), { emissive: 0.32 + t * 0.035 });
    // Canvas 2D sorts whole faces, so under `lite` a shell triangle reaching into a dent is cut `SPLIT` ways a side
    // before denting: no long facet from the dent's back out to the plain wall then sorts over an alcove's arch. Every
    // cut triangle uses the same count and the dent is nil on the edges they share with uncut ones, so nothing cracks.
    const SPLIT = 4;
    const inDent = (p, q, s) => lite && alcoves.some(al => [p, q, s].some(v => Math.sign(v[0]) === Math.sign(al.x)) &&
      Math.min(p[1], q[1], s[1]) < 3.1 && Math.min(p[2], q[2], s[2]) < al.z + reach + 0.5 && Math.max(p[2], q[2], s[2]) > al.z - reach - 0.5);
    const cut = (p, q, s, t) => {
      const ids = [];
      for (let u = 0; u <= SPLIT; u++)
        for (let v = 0; v <= SPLIT - u; v++) {
          const at = k => p[k] + ((q[k] - p[k]) * u + (s[k] - p[k]) * v) / SPLIT, y = at(1), z = at(2);
          ids.push(M.pushVert(g, dent(alcoves, at(0), y, z), y, z));
        }
      const id = (u, v) => ids[u * (SPLIT + 1) - (u * (u - 1)) / 2 + v];
      for (let u = 0; u < SPLIT; u++)
        for (let v = 0; v < SPLIT - u; v++) {
          facet([id(u, v), id(u + 1, v), id(u, v + 1)], t);
          if (u + v < SPLIT - 1) facet([id(u + 1, v), id(u + 1, v + 1), id(u, v + 1)], t);
        }
    };
    for (let j = 0; j < cuts; j++)
      for (let i = 0; i < ribs; i++) {
        const a = rows[j],
          b = rows[j + 1],
          A = spots[j],
          B = spots[j + 1],
          fold = Math.sin(i * 1.12 + 0.75 * Math.sin(j * 0.46) + Math.cos(i * 0.36 - j * 0.21));
        const c = fold > 0.78 ? 4 : fold > 0.1 ? 3 : fold > -0.65 ? 2 : 1, d = random() > 0.82 ? Math.min(5, c + 1) : c;
        if (inDent(A[i], A[i + 1], B[i])) cut(A[i], A[i + 1], B[i], c);
        else facet([a[i], a[i + 1], b[i]], c);
        if (inDent(A[i + 1], B[i + 1], B[i])) cut(A[i + 1], B[i + 1], B[i], d);
        else facet([a[i + 1], b[i + 1], b[i]], d);
      }
    // Broken shelves fold across the ends of the chamber. A deep cleft sits just left of the plinth.
    for (const side of [-1, 1]) {
      const nx = lite ? 13 : 25,
        ny = lite ? 8 : 16,
        grid = [];
      for (let j = 0; j <= ny; j++) {
        const row = [];
        for (let i = 0; i <= nx; i++) {
          const x = (i / nx - 0.5) * (r.w + 1.8),
            v = j / ny;
          const y = -0.24 + (r.h + 1.1) * v + 0.25 * Math.sin(x * 0.66 + v * 2.8) + 0.22 * Math.cos(v * 5 + x * 0.25);
          const fold = Math.sin(j * 1.18 + x * 0.47 + 0.65 * Math.sin(x * 0.65 + j * 0.26));
          const cleft = Math.exp(-((x + 2.15 - 0.38 * y) ** 2) / 0.6 - (y - 2.0) ** 2 / 2.7);
          const z = side * (r.d / 2 + 0.12 + fold * 0.32 + 1.06 * cleft);
          row.push(M.pushVert(g, x, y, z));
        }
        grid.push(row);
      }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const a = grid[j],
            b = grid[j + 1],
            f = [a[i], a[i + 1], b[i]],
            h = [a[i + 1], b[i + 1], b[i]];
          const x = g.verts[a[i] * 3],
            y = g.verts[a[i] * 3 + 1];
          const fold = Math.cos(j * 1.18 + x * 0.47 + 0.65 * Math.sin(x * 0.65 + j * 0.26));
          const c = Math.abs(x + 2.15 - 0.38 * y) < 0.55 && Math.abs(y - 2) < 1.5 ? 0 : fold > 0.77 ? 4 : fold > 0.08 ? 3 : fold > -0.57 ? 2 : 1;
          facet(side < 0 ? f : f.reverse(), c);
          facet(side < 0 ? h : h.reverse(), c);
        }
    }
    // The foot of the ice collects broken plates, particularly around the recessed deposit boxes.
    for (const side of [-1, 1]) {
      for (let j = 0; j < (lite ? 9 : 18); j++) {
        const z = -r.d / 2 + random() * r.d, plate = shard(side * (r.w / 2 - 0.62), -0.16, z, 0.16 + random() * 0.36, 0.34 + random() * 0.87, -side * random() * 0.32, random);
        if (!inAlcove(alcoves, side, 0, z)) parts.push(plate);
      }
      const dx = side * 3.64;
      parts.push(
        chip(3.28, 0.56, 0.95, dx, 0.24, -r.d / 2 + 0.11, palette[3], 0.22),
        chip(3.16, 0.22, 0.72, dx, 2.23, -r.d / 2 + 0.13, palette[4], 0.096)
      );
      for (const end of [-1, 1]) parts.push(chip(0.36, 2.12, 0.86, dx + end * 1.48, 1.11, -r.d / 2 + 0.11, palette[2], 0.15));
    }
    for (let k = 0; k < (lite ? 40 : 100); k++) {
      const a = 0.39 + random() * 2.36,
        z = (random() - 0.5) * (r.d - 0.36);
      const roof = Math.sin(a) * (r.h - 0.1 + 0.33 * Math.sin(z * 1.17 + 2.3 * a) + 0.29 * Math.sin(4 * a - z * 0.57)) - 0.16;
      const x = -Math.cos(a) * (r.w / 2 - 0.28 + 0.2 * Math.sin(z * 1.17 + 2.3 * a) + 0.23 * Math.sin(4 * a - z * 0.57));
      if (Math.abs(x) > 4.1 || roof > 4.12) {
        const icicle = shard(x, roof + 0.12, z, 0.045 + random() * 0.13, -0.2 - random() * 0.55, 0.075 * (random() - 0.5), random);
        if (!inAlcove(alcoves, x, roof, z)) parts.push(icicle);
      }
    }
    // Two frozen pendant crowns grow directly from the cave roof above the side seats.
    for(const side of [-1,1]){
      const x=side*3.35,z=-1.35;
      parts.push(M.moved(M.torus(.58,.089,"#9cd9ec",.58,lite?12:24,5),x,3.62,z));
      parts.push(shard(x,4.46,z,.17,-.88,.03,random));
      for(let j=0;j<(lite?6:12);j++){
        const a=j*TAU/(lite?6:12);
        parts.push(shard(x+.55*Math.cos(a),3.68,z+.55*Math.sin(a),.088,-.29-.31*random(),.08*Math.sin(a),random));
      }
    }
    // Uneven laminae make a natural split stump. Each circumference changes independently.
    const pedestal = [],
      count = lite ? 14 : 28;
    for (const [y, radius] of [[0, 1.61], [0.12, 1.55], [0.27, 1.4], [0.34, 1.49], [0.52, 1.28], [0.68, 1.19], [0.79, 1.08]]) {
      const row = [];
      for (let i = 0; i < count; i++) {
        const a = (TAU * i) / count,
          d = radius + 0.1 * Math.sin(a * 3 + 0.9 * y) + 0.065 * Math.cos(a * 7 - y * 3.8);
        row.push(M.pushVert(g, d * Math.cos(a), y + 0.045 * Math.sin(3 * a + 0.4) + 0.023 * Math.cos(5 * a), d * Math.sin(a)));
      }
      pedestal.push(row);
    }
    for (let j = 1; j < pedestal.length; j++)
      for (let i = 0; i < count; i++) {
        const k = (i + 1) % count,
          a = pedestal[j - 1],
          b = pedestal[j];
        facet([a[i], b[i], b[k], a[k]], [2, 3, 1, 4, 2, 5][j - 1]);
      }
    facet(pedestal[pedestal.length - 1].slice().reverse(), 4);
    // The top of the glacial floor uses the same fracture field. The flat collision floor is immediately beneath.
    // Under `lite` it stops at the alcoves' mouths, a strip on beneath each, so Canvas 2D's sort keeps it under them;
    // each strip is cut short either side of its alcove, or seen from close by its long run sorts over the alcove.
    const edges = lite && alcoves.length ? [-r.w / 2, Math.min(...alcoves.map(al => -Math.abs(al.x))), Math.max(...alcoves.map(al => Math.abs(al.x))), r.w / 2] : [-r.w / 2, r.w / 2];
    for (let k = 1; k < edges.length; k++) {
      const x0 = edges[k - 1], x1 = edges[k], al = lite && alcoves.find(al => Math.sign(al.x) === Math.sign(x0 + x1));
      const zs = al ? [r.d / 2 + 0.9, al.z + reach, al.z - reach, -r.d / 2 - 0.9] : [r.d / 2 + 0.9, -r.d / 2 - 0.9];
      for (let j = 1; j < zs.length; j++) {
        const floor = [[x0, 0.003, zs[j - 1]], [x1, 0.003, zs[j - 1]], [x1, 0.003, zs[j]], [x0, 0.003, zs[j]]];
        M.face(g, floor.map(p => M.pushVert(g, ...p)), rgb("#43586b"), { emissive: 0.28 });
      }
    }
    return ice(M.merge(...parts), lite);
  };
  // The tube's mouth in the Cold Storage floor: a dark well inside a jagged ring of rime about 0.7 m out. Flush with
  // the floor, emissive only and casting nothing; `depthOffset` keeps it over the floor it lies on.
  const tube = lite => {
    const g = M.geometry(), n = lite ? 12 : 28, well = [], lip = [], rime = [];
    for (let i = 0; i < n; i++) {
      const a = -TAU * i / n, c = Math.cos(a), s = Math.sin(a), out = 0.7 + 0.05 * Math.sin(5 * a + 0.7) + 0.03 * Math.cos(11 * a);
      well.push(M.pushVert(g, 0.46 * c, 0.012, 0.46 * s));
      lip.push(M.pushVert(g, 0.53 * c, 0.012, 0.53 * s));
      rime.push(M.pushVert(g, out * c, 0.012, out * s));
    }
    M.face(g, well, rgb("#060c12"), { emissive: 0.12 });
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      M.face(g, [well[i], lip[i], lip[k], well[k]], rgb("#2c5a75"), { emissive: 0.4 });
      M.face(g, [lip[i], rime[i], rime[k], lip[k]], rgb(i % 2 ? "#b6def0" : "#dcf4fb"), { emissive: 0.6 });
    }
    g.castShadow = false; g.depthOffset = true;
    return g;
  };
  const glyph = lite => ice(BL.factoryModels.smoothBitcoin(2.48, (2.48 * 0.32) / 1.9, "#9cd7eb", 0.49), lite);
  // A calved glacier with a snow lip, compressed blue bands and hanging splinters.
  // Keep the industrial deck on a separate mesh so only the ice samples the vault atlas.
  const floe = lite => {
    const g=M.geometry(), parts=[g], random=BL.math.mulberry32(17294), n=lite?28:54;
    const profile=[[.10,-10.9],[.40,-9.7],[.69,-7.3],[.90,-5.65],[.96,-4.2],[1,-3.15],[1,-2.33],[.97,-1.93]];
    const spur=Array.from({length:n},()=>random()-.5);
    let last=[];
    for(let j=0;j<profile.length;j++){
      const [radius,y]=profile[j], row=[];
      for(let i=0;i<n;i++){
        const angle=i*TAU/n, r=radius*(1+.10*spur[i]+.016*Math.sin(i*3+j));
        row.push(M.pushVert(g,19.5*r*Math.cos(angle),y+(j===7?.09:.54)*spur[(i+j)%n],6.2*r*Math.sin(angle)));
      }
      if(j)for(let i=0;i<n;i++){
        const next=(i+1)%n, shade=[0,1,2,3,2,4,4,5][j];
        M.face(g,[last[i],row[i],row[next]],rgb(palette[Math.min(6,shade+(spur[i]>.26?1:0))]),{emissive:.47});
        M.face(g,[last[i],row[next],last[next]],rgb(palette[Math.max(0,shade-(spur[next]<0?1:0))]),{emissive:.43});
      }
      if(j===profile.length-1)M.face(g,row.slice().reverse(),rgb(palette[6]),{emissive:.55});
      if(j===0)M.face(g,row,rgb(palette[1]),{emissive:.37});
      last=row;
    }
    for(let k=0;k<(lite?16:37);k++){
      const a=(k+.5)*TAU/(lite?16:37);
      parts.push(shard(19.1*Math.cos(a),-2.20,6.1*Math.sin(a),.22+.46*random(),-1.4-2.8*random(),.46*Math.cos(a),random));
    }
    return ice(M.merge(...parts),lite);
  };
  // ---- Cold Storage's two alcoves -------------------------------------------------------------------------------
  // The coin's lock: the SHA-256 of the word carved small on the Satoshi plinth's foot (`GENESIS`), as lower-case hex.
  // The padlock shows its first 8; the suite checks the constant against the word.
  const PREIMAGE = "GENESIS", HASH = "901131d838b17aac0f7885b81e03cbdc9f5157a00343d30ab22083685ed1416a";
  const HTLC = Object.freeze({ hash: HASH, shown: HASH.slice(0, 8) + "…" });
  // A flat polygon wound to face `n`, whatever order its corners come in.
  const facet = (g, pts, n, color, emissive) => {
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); }
    const ids = pts.map(p => M.pushVert(g, p[0], p[1], p[2]));
    M.face(g, nx * n[0] + ny * n[1] + nz * n[2] < 0 ? ids.reverse() : ids, color, { emissive });
  };
  const noCast = g => { g.castShadow = false; return g; };
  // Small raised lettering in the signs' alphabet, its front at z 0 and only `depth` deep.
  const small = (text, cell, color, emissive, depth) => {
    const g = line(text, cell, color, true).geometry, v = g.verts;
    for (let i = 2; i < v.length; i += 3) v[i] *= depth / 0.08;
    for (const f of g.faces) f.emissive = emissive;
    return g;
  };
  // The Temple's statue (satoshi-figure.js: OBL's Satoshi figure, inspired by Valentina Picozzi's sculpture in
  // Lugano) baked again in ice from the same shape, coarsely and in the Temple's own manner: upright plates across
  // the figure's width, each row of a plate one slab per run of body, facing -z with its seat on y 0 at life size.
  // About 1,900 faces, about 500 under `lite`; clear pale ice that glows a little and casts nothing.
  const FIGURE = { full: { plates: 16, row: 0.03, dz: 0.02 }, lite: { plates: 9, row: 0.06, dz: 0.04 } };
  const figure = lite => {
    const { inside, near } = BL.satoshiFigure, { plates, row, dz } = lite ? FIGURE.lite : FIGURE.full;
    const g = M.geometry(), W = 0.76, thick = W / plates * 0.62, rows = Math.ceil(0.9 / row), Z0 = -0.66, NZ = Math.ceil(0.96 / dz);
    const tone = (y, lift) => { const t = Math.min(1, y / 0.9), c = [0, 1, 2].map(k => Math.round([116, 178, 206][k] + ([226, 246, 251][k] - [116, 178, 206][k]) * t)); return c.map(v => Math.min(255, Math.round(v * lift))); };
    for (let i = 0; i < plates; i++) {
      const x = -W / 2 + (i + 0.5) * W / plates, xa = x - thick / 2, xb = x + thick / 2, runs = [];
      for (let r = 0; r < rows; r++) {
        const y = (r + 0.5) * row, parts = near(x, y), list = [];
        for (let k = 0; k < NZ;) {
          if (!inside(x, y, Z0 + (k + 0.5) * dz, parts)) { k++; continue; }
          let e = k + 1;
          while (e < NZ && inside(x, y, Z0 + (e + 0.5) * dz, parts)) e++;
          list.push([Z0 + k * dz, Z0 + e * dz]); k = e;
        }
        runs.push(list);
      }
      const covers = (list, za, zb) => list && list.some(([a, b]) => a <= (za + zb) / 2 && b >= (za + zb) / 2);
      for (let r = 0; r < rows; r++) {
        const y0 = r * row, y1 = y0 + row, glow = 0.42 + 0.06 * (i % 3);
        for (const [za, zb] of runs[r]) {
          facet(g, [[xb, y0, za], [xb, y0, zb], [xb, y1, zb], [xb, y1, za]], [1, 0, 0], tone(y1, 1), glow);
          facet(g, [[xa, y0, za], [xa, y0, zb], [xa, y1, zb], [xa, y1, za]], [-1, 0, 0], tone(y1, 0.96), glow);
          facet(g, [[xa, y0, za], [xb, y0, za], [xb, y1, za], [xa, y1, za]], [0, 0, -1], tone(y1, 0.84), glow);
          facet(g, [[xa, y0, zb], [xb, y0, zb], [xb, y1, zb], [xa, y1, zb]], [0, 0, 1], tone(y1, 0.84), glow);
          if (!covers(runs[r + 1], za, zb)) facet(g, [[xa, y1, za], [xb, y1, za], [xb, y1, zb], [xa, y1, zb]], [0, 1, 0], tone(y1, 1.08), glow + 0.08);
          if (!covers(runs[r - 1], za, zb)) facet(g, [[xa, y0, za], [xb, y0, za], [xb, y0, zb], [xa, y0, zb]], [0, -1, 0], tone(y0, 0.7), glow);
        }
      }
    }
    return noCast(g);
  };
  // Canvas 2D sorts whole faces by their middles: cut each upright quad of `g` (two corners level at its foot, two at
  // its head) at every whole `step` of height, so a tall jamb sorts a band at a time against the rime laid over it.
  // The cuts are at the same heights on every piece, so where a jamb and a side wall share a plane the same one wins
  // all the way up.
  const bands = (g, step) => {
    const v = g.verts, out = [], level = (y, at) => Math.abs(y - at) < 1e-6;
    for (const f of g.faces) {
      const ys = f.i.map(i => v[i * 3 + 1]), lo = Math.min(...ys), hi = Math.max(...ys), cuts = [];
      for (let y = (Math.floor(lo / step) + 1) * step; y < hi - 0.05; y += step) if (y > lo + 0.05) cuts.push((y - lo) / (hi - lo));
      const k = ys.findIndex((y, j) => level(y, lo) && level(ys[(j + 1) % ys.length], lo));
      if (f.i.length !== 4 || !cuts.length || k < 0 || !ys.every(y => level(y, lo) || level(y, hi))) { out.push(f); continue; }
      const [a, b, c, d] = [0, 1, 2, 3].map(j => f.i[(k + j) % 4]), at = (p, q, t) => M.pushVert(g, ...[0, 1, 2].map(x => v[p * 3 + x] + (v[q * 3 + x] - v[p * 3 + x]) * t));
      let A = a, B = b;
      for (const t of cuts) { const C = at(b, c, t), D = at(a, d, t); out.push({ ...f, i: [A, B, C, D] }); A = D; B = C; }
      out.push({ ...f, i: [A, B, c, d] });
    }
    g.faces = out;
    return g;
  };
  // An alcove's shell, front at z 0 and open toward +z, `DEPTH` deep: its back, sides, roof and floor, and a rime
  // surround with icicles over the mouth. Cold Storage's walls are dented back behind it (`cavern`).
  // Under `lite` its rime goes into `front` instead (the alcove functions' `front`, below).
  const NICHE = { half: 0.78, depth: 0.9, h: 2.4 };
  const niche = (lite, seed, front) => {
    const { half, depth, h } = NICHE, parts = [], random = BL.math.mulberry32(seed), upright = g => lite ? bands(g, 0.5) : g;
    parts.push(upright(chip(2 * half, h, 0.1, 0, h / 2, -depth - 0.05, palette[0], 0.04, 0.24)), chip(2 * half + 0.24, 0.14, depth + 0.1, 0, h + 0.07, -depth / 2 - 0.05, palette[1], 0.05),
      chip(2 * half, 0.06, depth, 0, 0.03, -depth / 2, palette[2], 0.02, 0.3));
    for (const side of [-1, 1]) parts.push(upright(chip(0.12, h, depth + 0.1, side * (half + 0.06), h / 2, -depth / 2 - 0.05, palette[1], 0.03)), upright(chip(0.24, h + 0.1, 0.2, side * (half + 0.12), (h + 0.1) / 2, -0.1, palette[4], 0.07, 0.34)));
    const path = [];
    for (let i = 0; i < 5; i++) path.push([-half - 0.12, 0.1 + i * 0.52, -0.02]);
    for (let i = 0, n = lite ? 6 : 12; i <= n; i++) { const a = Math.PI * (1 - i / n); path.push([(half + 0.12) * Math.cos(a), h + 0.04 + 0.22 * Math.sin(a), -0.02]); }
    for (let i = 4; i >= 0; i--) path.push([half + 0.12, 0.1 + i * 0.52, -0.02]);
    rimeSeam(lite ? front : parts, path, 0.1, random);
    for (let i = 0, n = lite ? 4 : 9; i < n; i++) {
      const x = (2 * (i + 0.5) / n - 1) * half, length = 0.1 + random() * 0.32;
      spray(parts, x, h + 0.01, -0.06, Math.PI + (random() - 0.5) * 0.3, length, 0.04 + 0.1 * length, random);
    }
    return M.merge(...parts);
  };
  // The Satoshi alcove: the shell, a carved ice plinth whose foot carries the word, and the figure's place on its top.
  // Canvas 2D sorts whole faces by their middles: the foot's front face, centred behind the word, sorted over its far
  // letters from either oblique, and the jambs' tall faces over the rime laid on them. So under `lite` the walls and jambs
  // come in bands (`niche`) and the word and the rime come back apart as `front`, for the scene to sort `FRONT_BIAS` nearer;
  // elsewhere `front` is null.
  const PLINTH = { top: 0.84, z: -0.5 }, FRONT_BIAS = 0.2;
  const satoshiAlcove = lite => {
    const { z } = PLINTH;
    const word = M.moved(small(PREIMAGE, 0.012, "#e8f7fb", 0.62, 0.012), 0, 0.075, z + 0.4), front = [];
    const shell = M.merge(niche(lite, 6203, front), chip(1.12, 0.15, 0.8, 0, 0.075, z, palette[2], 0.04), chip(0.94, 0.63, 0.66, 0, 0.465, z, palette[3], 0.07),
      chip(1.02, 0.07, 0.74, 0, 0.805, z, palette[5], 0.03, 0.36), ...(lite ? [] : [word]));
    return { shell, front: lite ? M.merge(...front, word) : null };
  };
  // The figure on the plinth, about its middle (0.21 m behind its origin): turned to face the room (+z), and `TURN` on
  // toward -x, the Satoshi alcove's way to the room's front, so its plates close into a figure from where most look.
  const TURN = 0.45;
  const satoshiFigure = lite => M.moved(M.turnedY(M.moved(figure(lite), 0, 0, 0.21), Math.PI - TURN), 0, PLINTH.top, PLINTH.z);
  // The coin alcove's shell and pedestal; then, each its own geometry about its own middle for the scene to move: a
  // thick orange coin with a raised ₿ on both faces, the clear ice block round it, a frosted padlock carrying the
  // hash's first 8 hex, and lightning round the block (hidden until the scene lets it crackle).
  const COIN = { y: 1.25, z: -0.48, block: [0.62, 0.6, 0.46] };
  const coinAlcove = lite => {
    const { z } = COIN, n = lite ? 14 : 32, front = [];
    const shell = M.merge(niche(lite, 7351, front), chip(0.8, 0.14, 0.8, 0, 0.07, z, palette[2], 0.04), chip(0.6, 0.74, 0.6, 0, 0.51, z, palette[3], 0.06), chip(0.74, 0.08, 0.74, 0, 0.92, z, palette[5], 0.03, 0.36));
    const disc = M.turnedX(M.lathe({ profile: [[0, -0.036], [0.188, -0.036], [0.2, -0.024], [0.2, 0.024], [0.188, 0.036], [0, 0.036]], color: "#f7931a", segments: n, emissive: 0.5 }), Math.PI / 2);
    const rim = M.turnedX(M.lathe({ profile: [[0.16, 0.034], [0.172, 0.044], [0.184, 0.034]], color: "#ffb347", segments: n, emissive: 0.6 }), Math.PI / 2);
    const mark = () => M.moved(BL.factoryModels.smoothBitcoin(0.2, 0.016, "#ffcf7a", 0.68), 0, 0, 0.036);
    const coin = noCast(M.merge(disc, rim, M.turnedY(M.merge(rim), Math.PI), mark(), M.turnedY(mark(), Math.PI)));
    const [bw, bh, bd] = COIN.block, block = noCast(M.bevelBox({ w: bw, h: bh, d: bd, color: "#c4ecf7", bevel: 0.035, emissive: 0.3 }));
    block.glassOpacity = 0.3; block.glassGrazing = 0.55;
    const arc = [];
    for (let i = 0, k = lite ? 6 : 10; i <= k; i++) { const a = Math.PI * i / k; arc.push(M.beam(0.075 * Math.cos(a), 0.1 + 0.08 * Math.sin(a), 0, 0.075 * Math.cos(a + Math.PI / k), 0.1 + 0.08 * Math.sin(a + Math.PI / k), 0, 0.026, "#d6ebf2", 0.4)); }
    arc.pop();
    const padlock = noCast(M.merge(M.bevelBox({ w: 0.3, h: 0.2, d: 0.06, color: "#e2f3f8", bevel: 0.02, emissive: 0.42 }), ...arc,
      M.moved(small(HTLC.shown.slice(0, 8), 0.0075, "#245572", 0.2, 0.006), 0, -0.045, 0.03), M.box({ w: 0.022, h: 0.04, d: 0.008, color: "#16384c", offset: { x: 0, y: 0.035, z: 0.031 } })));
    // Seven forked bolts from the block's edges out to the alcove's walls and pedestal, in the alcove's frame.
    const random = BL.math.mulberry32(2140), strokes = [];
    for (let b = 0; b < (lite ? 4 : 7); b++) {
      const a = TAU * (b + random() * 0.5) / (lite ? 4 : 7), steps = lite ? 3 : 5;
      let x = 0.33 * Math.cos(a), y = COIN.y + 0.32 * Math.sin(a), q = z + (random() - 0.5) * 0.3;
      const tx = 0.72 * Math.cos(a), ty = COIN.y + 0.95 * Math.sin(a), tq = z - 0.2 + random() * 0.4;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, j = s < steps ? 0.09 : 0, nx = x + (tx - x) / (steps - s + 1) + (random() - 0.5) * j, ny = y + (ty - y) / (steps - s + 1) + (random() - 0.5) * j, nq = q + (tq - q) / (steps - s + 1);
        strokes.push(M.beam(x, y, q, nx, ny, nq, lite ? 0.02 : 0.013 * (1.4 - t * 0.6), "#d4f1ff"));
        if (s === 2 && !lite) strokes.push(M.beam(nx, ny, nq, nx + (random() - 0.5) * 0.3, ny + (random() - 0.5) * 0.3, nq, 0.008, "#d4f1ff"));
        x = nx; y = ny; q = nq;
      }
    }
    const bolts = noCast(M.merge(...strokes));
    for (const f of bolts.faces) f.emissive = 1;
    return { shell, front: lite ? M.merge(...front) : null, coin, coinIce: block, padlock, bolts };
  };
  BL.pokerIce = Object.freeze({ material:ice, frosted, framework, snowflake, icicles, frostFern, hexPrism, crystalCluster, rimeCrust, hexLattice, GENESIS, door, intakeRime, liftRime, sign, inscription, chiseled, shadeCuts, line, wallRime, cavern, tube, glyph, floe, shelfIce, figure, satoshiAlcove, satoshiFigure, coinAlcove, NICHE, COIN, HTLC, FRONT_BIAS });
})();
