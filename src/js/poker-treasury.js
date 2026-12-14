// Public Genesis treasury. Geometry, furniture and walk bounds share hall coordinates.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const {bounds,outline,stations,near}=BL.pokerTreasuryLayout;
  // The ice floor meets the terrace slab. Only the walls and lid take the full thickness.
  const thickness=bounds.deck-bounds.ceiling,baseY=BL.pokerGalleryLifts.soffit;
  const brass="#ad8147",gold="#e3bd75",walnut="#4d3024",green="#234337",red="#773641";
  const cabinets=[bounds.x0+1.72,bounds.x1-1.72],loungeZ=bounds.z0+2.6;
  const pillars=[[-34,-42.5],[22,-42.5],[-36,-53],[24,-53],[-33,-68],[21,-68]];
  const solids=[],rect=(x,z,w,d)=>solids.push({x,z,hx:w/2,hz:d/2});
  for(const [,x,z,w,d] of stations)rect(x,z,w,d);
  for(const [x,z] of pillars)rect(x,z,1.65,1.65);
  for(const x of [-11.2,11.2])rect(x,-44,7,1.16);
  for(const x of cabinets)for(const [a,b] of [[-51.9,-45.1],[-57.8,-54.3]])rect(x,(a+b)/2,1.25,b-a+.5);
  for(const x of [-8.4,8.4]){
    for(const dx of [-2.04,2.04])rect(x+dx,loungeZ+.9,3.9,1.18);
    rect(x,loungeZ-1.3,2.55,1.15);
  }
  for(const side of [-1,1])rect(side*8.4,outline.back+3.58,6.66,2.16);
  rect(0,outline.back+1.95,2.1,.61);
  rect(-3.06,-33.3,.92,6.1);
  rect(-11.5,-37.6,15.2,.9);
  // The frame shares the open leaf's spindle height. The floor cuts a
  // level chord through the lower arc, leaving the centre aisle flush.
  const spindle=2.26,bore=2.5,sillHalf=Math.sqrt(bore*bore-spindle*spindle);
  const frameFront=-35.56,frameBack=-37.012;
  for(const side of [-1,1])rect(side*(3+sillHalf)/2,(frameFront+frameBack)/2,3-sillHalf,frameFront-frameBack);
  const inside=outline.inside;
  const walled=(x,z,r)=>z<=bounds.z1 && z>=outline.back-r && outline.clearance(x,z)>=-r;
  // The doorway is the only way in: the walls stand closed from the floor up all round.
  const throat=(x,z)=>Math.abs(x)<=3 && z>=-37 && z<=-34.65;
  const clear=(ax,az,bx,bz,r)=>{
    if(!inside(bx,bz) && !throat(bx,bz))return throat(ax,az) && bz>=-35 && Math.abs(bx)<3-r;
    if((bz>bounds.z1-thickness-r || az>bounds.z1-thickness-r) && Math.max(Math.abs(ax),Math.abs(bx))>2.95-r)return false;
    if(bz<=bounds.z1-thickness-r && outline.roomClearance(bx,bz)<r)return false;
    for(const f of solids)if(BL.pokerModels.crosses(ax,az,bx,bz,r,f))return false;
    return true;
  };
  // The terrace continues the marble's grid in hall coordinates. Each groove replaces part
  // of the slab's upper face, so the cut catches light from either side and never floats over a rug.
  const carveDeck=(lid,body,bay)=>{
    let g=lid;
    const F=BL.pokerFloor,{z0,z1,deck}=bounds,{westTurn:x0,eastTurn:x1}=outline,r=F.REACH;
    const rgb=BL.math.hexToRgb,facet=rgb("#6596b0"),lip=rgb("#a4d2e4"),well=rgb("#355e7c");
    const poly=(points,color)=>{
      let area=0;
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];
      }
      const ids=points.map(([x,z,depth=0])=>M.pushVert(g,x,deck-depth,z));
      M.face(g,area>0?ids.reverse():ids,color,{emissive:.34});
    };
    const rect=(a,b,c,d,tone)=>poly([[a,b],[c,b],[c,d],[a,d]],tone);
    // Outline diamonds at the same half-cell offsets as the nero corner stones below.
    const firstRow=Math.ceil(z0/r)*r,lastRow=Math.floor(z1/r)*r;
    const diamond=(a,b)=>{
      const sx=a%(2*r)===0?-1:1,sz=b%(2*r)===0?-1:1,x=sx<0?a+r:a,z=sz<0?b+r:b;
      const patch=(points,color)=>poly(points.map(([u,v,h=0])=>{
        const px=x+sx*u,pz=z+sz*v;
        const border=px===west || F.seamX.includes(px) || pz===firstRow || pz===lastRow;
        return [px,pz,border?0:h];
      }),color);
      const w=.095,h=.032;
      patch([[0,0],[r-w,0],[0,r-w]],facet);
      patch([[r-w,0],[r,0,h],[0,r,h],[0,r-w]],lip);
      patch([[r,0,h],[r,w],[w,r],[0,r,h]],well);
      patch([[r,w],[r,r],[w,r]],body);
    };
    const strip=F.STRIP[0][2],west=F.seamX[0]-F.WEST_EXTENSION;
    const cuts=[x0,x1,west,...F.seamX],channels=[];
    for(const [a,b] of [[-F.RUNNER_HALF,F.RUNNER_HALF],...F.INLAYS.map(q=>[q[0],q[2]])]){
      const inner=a===-F.RUNNER_HALF?strip:F.TILE/2,mid=(a+b)/2;
      for(const x of [a,mid-inner,mid+inner,b]){
        channels.push(x);cuts.push(x-.07,x,x+.07);
      }
    }
    const field=x=>x>west && x<F.seamX[0] || x>F.seamX[1] && x<F.seamX[2] || x>F.seamX[3] && x<F.seamX[4];
    for(let x=Math.ceil(x0/r)*r;x<x1;x+=r)if(field(x))cuts.push(x);
    const xs=[...new Set(cuts.filter(x=>x>=x0 && x<=x1))].sort((a,b)=>a-b),zs=[z0];
    for(let z=firstRow;z<z1;z+=r)if(z>z0)zs.push(z);
    zs.push(z1);
    // Remove the slab's grid inside the square surrounding the compass. The cut
    // goes 82 mm below grade, leaving the underside of the vault ice intact.
    const cz=BL.pokerTreasuryLayout.deck.centerZ,R=5.65,tau=2*Math.PI;
    xs.push(-R,R);zs.push(cz-R,cz+R);xs.sort((a,b)=>a-b);zs.sort((a,b)=>a-b);
    const compass=(angle,r,h=0)=>[Math.sin(angle)*r,cz-Math.cos(angle)*r,h];
    const cell=(pts,tone,emissive=.34)=>{
      const ids=pts.map(([x,z,d])=>M.pushVert(g,x,deck-d,z));
      let area=0;
      for(let j=0;j<pts.length;j++){const a=pts[j],b=pts[(j+1)%pts.length];area+=a[0]*b[1]-a[1]*b[0];}
      if(Math.abs(area)>1e-10)M.face(g,area>0?ids.reverse():ids,typeof tone==="string"?rgb(tone):tone,{emissive});
    };
    const dark="#254966",edge="#47758e",blue="#6596b0",glow="#a4d2e4",pearl="#b2d9e7";
    const ring=(a,b,ra,rb,da,db,col,e)=>cell([compass(a,ra,da),compass(b,ra,da),compass(b,rb,db),compass(a,rb,db)],col,e);
    const cover=a=>R/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));
    for(let i=0;i<256;i++){
      const a=tau*i/256,b=tau*(i+1)/256;
      cell([[0,cz,0],compass(a,2.66),compass(b,2.66)],body);
      for(const [r,s,h,k,color,e] of [
        [2.66,2.72,0,.054,dark,.32],[2.72,2.79,.054,.067,glow,1.2],[2.79,2.84,.067,0,blue,.67],
        [2.84,2.96,0,0,edge,.35],[2.96,3,0,.035,pearl,.92],
        [4.85,4.92,.014,.061,dark,.26],[4.92,4.978,.061,.061,glow,1.27],[4.978,5.025,.061,0,blue,.61],
        [5.025,5.34,0,0,"#295367",.38],[5.34,5.405,0,.05,dark,.3],[5.405,5.455,.05,.05,glow,1.08],[5.455,5.53,.05,0,blue,.65]
      ])ring(a,b,r,s,h,k,color,e);
      cell([compass(a,5.53),compass(b,5.53),compass(b,cover(b)),compass(a,cover(a))],body);
    }
    // Sixteen asymmetric, V-cut needles. Each has a dark cheek, a luminous
    // thread down the centre and a frosted bevel on the opposite wall.
    for(let k=0;k<16;k++){
      const a=tau*k/16,span=tau/32,tip=k%4===0?4.79:k%2===0?4.39:3.81;
      const p=compass(a,tip,.071),base=compass(a,3,.035);
      for(const s of [-1,1]){
        const q=compass(a+s*span,3,.035),shoulder=compass(a+s*span*.64,3.35,.013);
        const ridge=compass(a+s*.016,3.04,.082),ridge2=compass(a+s*.009,tip-.085,.082);
        cell([base,ridge,ridge2,p],pearl,1.36);
        cell([base,q,shoulder,ridge],s<0?dark:edge,.38);
        cell([ridge,shoulder,p,ridge2],s<0?"#3087ae":"#87f2ff",s<0?.61:1.11);
        const outer=compass(a+s*span,4.85,.014);
        cell([q,outer,shoulder],"#4d879f",.36);
        cell([shoulder,outer,p],s<0?"#23536e":"#487996",.36);
        for(let j=0;j<8;j++)cell([p,compass(a+s*span*j/8,4.85,.014),compass(a+s*span*(j+1)/8,4.85,.014)],"#487996",.37);
      }
    }
    const depth=x=>channels.includes(x)?.036:0;
    for(let i=1;i<xs.length;i++){
      const a=xs[i-1],c=xs[i],mid=(a+c)/2,da=depth(a),dc=depth(c);
      for(let j=1;j<zs.length;j++){
        const b=zs[j-1],d=zs[j];
        if(Math.abs(mid)<R && Math.abs((b+d)/2-cz)<R)continue;
        // Keep every facet of a tile in the same batch under the apron.
        g=b<=firstRow && Math.abs(mid)<7 ? bay : lid;
        if(field(mid) && c-a===r && d-b===r){diamond(a,b);continue;}
        if(da || dc){
          const near=b===z0?0:1,far=d===z1?0:1;
          poly([[a,b,da*near],[c,b,dc*near],[c,d,dc*far],[a,d,da*far]],da?well:lip);
        }else rect(a,b,c,d,body);
      }
    }
  };
  const buildSteps=function* (renderer){
    const lite=renderer.kind==="canvas2d",root=S.createNode(),slice={budget:BL.buildTasks.SLICE_MS,until:0,work:0};
    const furnishings=S.createNode();
    S.addChild(root,furnishings);
    let parent=root;
    const node=(g,x=0,y=0,z=0,yaw=0)=>{
      const n=S.createNode({geometry:g,position:{x,y,z},rotation:{x:0,y:yaw,z:0}});
      n.glow=1;S.addChild(parent,n);return n;
    };
    const box=(x,y,z,w,h,d,color,glow=.30)=>M.box({w,h,d,color,emissive:glow,offset:{x,y,z}});
    const bevel=(x,y,z,w,h,d,color,cut=.09)=>M.bevelBox({w,h,d,color,bevel:cut,emissive:.34,offset:{x,y,z}});
    const kit=BL.pokerIce,parts=[];
    const decorate=g=>BL.pokerMarble.staticMesh(kit.frosted(kit.material(g,lite)));
    const install=(frozen=false)=>{
      if(!parts.length)return;
      const g=M.merge(...parts);
      node(frozen?decorate(g):BL.pokerMarble.staticMesh(g));
      parts.length=0;
    };
    const label=(word,x,y,z,cell)=>node(BL.pokerIce.line(word,cell,gold,lite).geometry,x,y,z);
    const ice=g=>{BL.pokerIce.material(g,lite);g.reflectAtlas=true;g.frostSkin=true;g.castShadow=false;return g;};
    const {z0,z1,ceiling,deck}=bounds;
    const {extents,outer,inner}=outline;
    const outerMin=[extents.x0,baseY,extents.z0],outerMax=[extents.x1,deck,z1];
    const doorHalf=3.9,lintel=5.45;
    const body=BL.math.hexToRgb("#779caf"),cut=BL.math.hexToRgb("#a6c4d0");
    let grain=null;
    const finish=(g,plane)=>{
      ice(g);g.glassOpacity=.897;g.glassGrazing=.012;g.frostPlane=plane;
      if(g.imageSurface){
        g.imageSurface.atlasMin=outerMin;g.imageSurface.atlasMax=outerMax;
        if(grain)g.imageSurface.owner=grain;
      }
      if(!grain)grain=g;
      return node(g);
    };
    // Both contours are monotone in z. Fill from one edge to the other
    // in strips, leaving the carved field intact on the upper surface.
    const surface=(g,ring,y,up,carved=false)=>{
      const levels=[...new Set(ring.map(p=>p[1]))].sort((a,b)=>a-b);
      const strip=(z,w,l,r,u,v)=>{
        const n=lite?Math.ceil(Math.max(r-l,v-u)/4):1;
        const target=carved && w<=z0 ? bay : g;
        for(let i=0;i<n;i++){
          const a=i/n,b=(i+1)/n;
          const row=[[l+(r-l)*a,z],[u+(v-u)*a,w],[u+(v-u)*b,w],[l+(r-l)*b,z]];
          if(Math.abs(u-v)<1e-8)row.splice(2,1);
          if(Math.abs(l-r)<1e-8)row.pop();
          if(row.length<3)continue;
          if(!up)row.reverse();
          M.face(target,row.map(([x,z])=>M.pushVert(target,x,y,z)),body,{emissive:.34});
        }
      };
      for(let j=1;j<levels.length;j++){
        const z=levels[j-1],w=levels[j],mid=(z+w)/2;
        if(w-z<1e-8)continue;
        const ends=[];
        for(let i=1;i<ring.length;i++){
          const [x,a]=ring[i-1],[u,b]=ring[i];
          if((a>mid)===(b>mid))continue;
          const slope=(u-x)/(b-a);
          ends.push(x+(z-a)*slope,x+(w-a)*slope);
        }
        const [l,u,r,v]=ends;
        if(carved && mid>=z0){
          strip(z,w,l,outline.westTurn,u,outline.westTurn);
          strip(z,w,outline.eastTurn,r,outline.eastTurn,v);
        }else strip(z,w,l,r,u,v);
      }
    };
    // Sort the ice beneath the bandstand behind its low apron in Canvas.
    // A separate batch keeps the bias off the ceiling and the main deck.
    const lid=M.geometry(),base=M.geometry(),bay=lite?M.geometry():lid;
    carveDeck(lid,body,bay);surface(lid,outer,deck,true,true);surface(lid,inner,ceiling,false);
    surface(base,inner,0,true);surface(base,outer,baseY,false);
    finish(lid,[0,-1,0,deck]);finish(base,[0,1,0,-baseY]);
    if(lite)finish(bay,[0,-1,0,deck]).depthBias=1.3;
    // No radial end caps between panels. The two skins meet the lid and
    // floor at their exact perimeter vertices and share one ice atlas.
    const face=(g,points,tone=body)=>M.face(g,points.map(p=>M.pushVert(g,...p)),tone,{emissive:.34});
    const panel=(g,[x,z],[u,w],a,b,reverse=false)=>{
      const row=[[x,a,z],[x,b,z],[u,b,w],[u,a,w]];
      face(g,reverse?row.reverse():row);
    };
    // Batch neighbouring facets with similar normals for the frost pass.
    for(let i=1;i<outer.length;){
      const [x,z]=outer[i-1],g=M.geometry();
      let u,w;
      do{
        panel(g,outer[i-1],outer[i],baseY,deck);
        panel(g,inner[i-1],inner[i],0,ceiling,true);
        [u,w]=outer[i++];
        if(i===outer.length)break;
        const [a,b]=outer[i],dx=a-u,dz=b-w;
        if((u-x)*dx+(w-z)*dz<.96*Math.hypot(u-x,w-z)*Math.hypot(dx,dz))break;
      }while(true);
      const len=Math.hypot(u-x,w-z),nx=(z-w)/len,nz=(u-x)/len;
      finish(g,[nx,0,nz,-nx*x-nz*z]);
    }
    const front=M.geometry();
    for(const ring of [outer,inner]){
      const a=ring[0],b=ring.at(-1),z=a[1],outside=ring===outer;
      const low=outside?baseY:0,high=outside?deck:ceiling;
      panel(front,b,[doorHalf,z],low,high,!outside);
      panel(front,[-doorHalf,z],a,low,high,!outside);
      panel(front,[doorHalf,z],[-doorHalf,z],lintel,high,!outside);
      if(outside)panel(front,[doorHalf,z],[-doorHalf,z],low,0);
    }
    const j=z1-thickness,h=doorHalf;
    panel(front,[h,z1],[h,j],0,lintel);
    panel(front,[-h,j],[-h,z1],0,lintel);
    face(front,[[-h,0,j],[-h,0,z1],[h,0,z1],[h,0,j]],cut);
    face(front,[[-h,lintel,j],[h,lintel,j],[h,lintel,z1],[-h,lintel,z1]],cut);
    finish(front,[0,0,-1,z1]);
    yield* BL.buildTasks.pause(slice);
    const iron="#24343b",steel="#a6b1b7";
    const stud=(x,y,z,r)=>M.moved(M.turnedX(M.lathe({segments:6,color:"#bd995d",emissive:.4,
      profile:[[r,0],[r*.8,.036],[0,.036]]}),Math.PI/2),x,y,z);
    for(const side of [-1,1]){
      const x=side*3.48;
      parts.push(bevel(x,3.01,-36.19,.84,6.02,1.53,iron,.14),
        box(x,2.73,-36.94,.85,5.46,.17,iron),
        bevel(x,2.73,-37.045,.61,5.41,.09,brass,.04),
        bevel(x,2.73,-37.095,.49,5.29,.05,iron,.02),
        bevel(x,3.13,-35.41,.54,5.58,.08,"#47758e",.034));
      for(const dx of [-.335,.335])parts.push(box(x+dx,3,-35.39,.061,5.84,.074,brass));
      for(const y of [.18,5.94])parts.push(bevel(x,y,-35.81,.96,.27,1.09,brass),
        bevel(x,y,-35.78,.99,.072,1.13,gold,.03));
      for(const y of [1.06,3.54]){
        parts.push(bevel(x,y,-35.36,.805,1.34,.174,brass,.07),bevel(x,y,-35.253,.716,1.22,.08,iron,.036));
        for(const dx of [-.26,.26])for(const dy of [-.49,.49])parts.push(stud(x+dx,y+dy,-35.203,.044));
        if(side>0)for(const dy of [-.31,0,.31])
          parts.push(bevel(x,y+dy,-35.186,.34,.077,.10,steel,.029));
      }
    }
    // Fixed bearing cheeks leave a 50 cm gap for the leaf's three collars.
    for(const y of [1.06,3.54]){
      const pin=(profile,color)=>M.moved(M.lathe({segments:lite?8:16,color,emissive:.41,profile}),-3.34,y,-35.34);
      parts.push(pin([[0,-.635],[.102,-.635],[.145,-.58],[.145,.58],[.102,.635],[0,.635]],steel));
      for(const side of [-1,1]){
        const a=side*.40;
        parts.push(pin([[.19,a-.15],[.26,a-.116],[.26,a+.116],[.19,a+.15]],brass),
          pin([[.262,a-.038],[.277,a-.024],[.277,a+.024],[.262,a+.038]],gold));
      }
    }
    // Sweep the stepped steel rebate and brass lips round the opening.
    // Each radius ends at its own intersection with the marble.
    const arch=M.geometry(),steps=lite?24:40,lower=lite?10:16;
    const section=[[0,-36.98,iron],[0,-35.62,brass],[.04,frameFront,gold],[.08,frameFront,brass],
      [.115,-35.63,iron],[.33,-35.63,brass],[.365,frameFront,gold],[.41,frameFront,brass],
      [.45,-35.63,iron],[.45,-36.98,brass],[.4,frameBack,gold],[.35,frameBack,iron],
      [.31,-36.98,iron],[.1,-36.98,brass],[.06,frameBack,gold],[.02,frameBack,brass],[0,-36.98,iron]];
    const profile=section.map(([offset,z])=>{
      const r=bore+offset;
      return [r,z,Math.asin(spindle/r)];
    });
    let previous;
    for(let i=-lower;i<=steps+lower;i++){
      const top=Math.max(0,Math.min(steps,i)),angle=Math.PI*top/steps,t=(i-top)/lower;
      const row=profile.map(([r,z,end])=>{
        const a=angle+t*end;
        return M.pushVert(arch,r*Math.cos(a),spindle+r*Math.sin(a),z);
      });
      // Fill out to the posts below the spindle and to the corners above it.
      const x=arch.verts[3*row[8]],y=arch.verts[3*row[8]+1];
      const dx=Math.cos(angle),dy=Math.sin(angle),scale=Math.max(Math.abs(dx),dy);
      const edgeX=3.4*dx/scale,edgeY=t ? y : spindle+(6.02-spindle)*dy/scale;
      for(const z of [-35.71,-36.94]){
        const k=row.length,foot=M.pushVert(arch,x,y,z),corner=M.pushVert(arch,edgeX,edgeY,z);
        if(previous){
          const ids=[previous[k],previous[k+1],corner,foot];
          M.face(arch,k===section.length?ids:ids.reverse(),BL.math.hexToRgb("#47758e"),{emissive:.37});
        }
        row.push(foot,corner);
      }
      if(previous)for(let k=1;k<section.length;k++)M.face(arch,[previous[k-1],previous[k],row[k],row[k-1]],
        BL.math.hexToRgb(section[k-1][2]),{emissive:.41});
      previous=row;
    }
    for(let i=-2;i<=10;i++){
      const a=i*Math.PI/8,r=bore+.22;
      parts.push(stud(r*Math.cos(a),spindle+r*Math.sin(a),-35.628,.069));
    }
    parts.push(arch);
    // Low brass shoes seat the two ends of the ring in the frozen sill.
    for(const side of [-1,1]){
      const x=side*1.65;
      parts.push(bevel(x,.065,frameFront,1.14,.14,.43,iron,.035),
        bevel(x,.133,frameFront,1.10,.038,.39,brass,.016));
      for(const dx of [-.41,0,.41])parts.push(stud(x+dx,.071,frameFront+.212,.036));
    }
    for(const side of [-1,1])parts.push(M.moved(M.merge(kit.crystalCluster(lite?3:7,453,1.11)),side*4.44,0,-35.26));
    parts.push(kit.icicles([[-3.16,lintel,j],[3.16,lintel,j]],31,.44,326,lite));
    install(true);
    for(const [x,z] of pillars){
      const base=M.lathe({segments:6,color:"#779caf",profile:[[1.14,0],[1.14,.12],[.95,.21]]});
      node(ice(M.merge(bevel(x,ceiling/2,z,1.65,ceiling,1.65,"#47758e",.27),M.moved(base,x,0,z),
        M.moved(M.merge(kit.crystalCluster(lite?3:6,452,1.32)),x,ceiling-.89,z+.82))));
      for(const y of [.25,bounds.ceiling*.34,bounds.ceiling*.66,bounds.ceiling-.3])parts.push(bevel(x,y,z,1.70,.17,1.70,brass));
      const xx=x+(x<0?.84:-.84);parts.push(box(xx,4.45,z,.25,.67,.38,"#ffc27e",.93));
    }
    for(const x of [-4.5,4.5])parts.push(box(x,.002,(z0+z1)/2,.035,.004,z1-z0-2.5,brass));
    install();
    parent=furnishings;
    for(const x of [-11.2,11.2]){
      parts.push(bevel(x,.54,-44,6.98,1.08,1.1,green),bevel(x,1.09,-44,7,.12,1.16,walnut));
      for(let j=-3;j<=3;j++){
        const xx=x+j;parts.push(box(xx,.56,-43.44,.87,.74,.02,walnut),box(xx,.56,-43.42,.74,.60,.02,green));
        parts.push(box(xx,4.85,-44,.065,2.9,.09,brass));
      }
      for(let j=-3;j<=3;j++){
        const xx=x+j;
        for(let level=0;level<3;level++){
          const yy=1.21+level*.13;
          parts.push(bevel(xx,yy,-44.13,.67,.12,.36,level===1?brass:gold,.03));
        }
        for(const dx of [-.33,.33])parts.push(box(xx+dx,2.22,-44.34,.046,2.19,.055,gold));
      }
      for(const dx of [-3.42,0,3.42])parts.push(bevel(x+dx,3.73,-44,.13,5.15,.16,brass));
      for(const y of [3.43,5.28,6.30])parts.push(bevel(x,y,-44,7,.15,.25,gold));
      install();
    }
    for(const x of cabinets){
      for(const [a,b] of [[-51.9,-45.1],[-57.8,-54.3]]){
        const side=x<0?1:-1,span=b-a,mid=(a+b)/2,n=Math.round(span/.90);
        parts.push(bevel(x,3.4,mid,.70,6.8,span,walnut));
        for(let j=0;j<n;j++)for(let k=0;k<5;k++){
          const z=a+(j+.5)*span/n,y=.8+k*1.2,xx=x+side*.38;
          parts.push(bevel(xx,y,z,.09,.97,span/n-.09,k%2?green:"#52594e",.04),
            box(xx+side*.07,y,z-.21,.06,.19,.08,gold));
          if(k<2)for(let c=0;c<3;c++)parts.push(box(xx+side*.12,y-.17+c*.07,z+.08,.14,.06,.25,["#965451","#d7a85b","#557881"][c]));
        }
        for(let j=0;j<=n;j++){const z=a+j*span/n;parts.push(box(x+side*.48,3.4,z,.08,6.8,.065,brass));}
        for(let k=0;k<=5;k++)parts.push(box(x+side*.43,.20+k*1.2,mid,.21,.09,span,gold));
        parts.push(bevel(x,6.85,mid,1.04,.23,span+.32,brass));install();
      }
      yield* BL.buildTasks.pause(slice);
    }
    const moving=[];
    for(let i=0;i<stations.length;i++){
      const [name,x,z,w,d,h]=stations[i],top=Math.min(h-.48,.95);
      parts.push(bevel(x,top/2,z,w,top,d,walnut),bevel(x,top,z,w,.09,d,brass),
        box(x,top*.48,z+d/2,.78*w,.58*top,.04,green));
      for(const side of [-1,1]){
        const xx=x+side*(w*.5-.11);
        parts.push(box(xx,top*.5,z+d*.5,.12,top,.09,brass),box(xx,top+.08,z-d*.36,.12,.17,.12,gold));
        for(const yy of [.08,top-.09])parts.push(box(x,yy,z+d*.5,w,.044,.075,gold));
        for(let j=0;j<3;j++){
          const count=lite?1:2+(i+j)%3;
          for(let k=0;k<count;k++)parts.push(box(x+side*(w*.5-.32),top+.09+k*.063,z+.24*j-.14,
            .28,.058,.18,["#c89544","#923f38","#4a8477"][j]));
        }
      }
      const brassWheel=(radius,wire)=>M.turnedX(M.torus(radius,wire,gold,.39,20,6),Math.PI/2);
      let mechanism;
      if(i===0 || i===1){
        for(let j=-1;j<=1;j++)parts.push(bevel(x+j*.82,top+.10,z,.67,.16,1.2,green));
        mechanism=M.merge(...[-1,0,1].map(j=>M.moved(M.turnedZ(M.lathe({segments:12,profile:[[.17,-.31],[.17,.31]],color:j?brass:gold}),Math.PI/2),0,0,j*.33)));
      }else if(i===2 || i===5 || i===6){
        parts.push(bevel(x,top+.25,z,1.45,.48,.72,green));
        mechanism=i===6?M.merge(...[-1,0,1].map(j=>bevel(j*.39,0,0,.33,.33,.33,"#82b7cc"))):
          M.merge(bevel(0,0,0,1.05,.13,.68,"#c5ae7d"),box(0,.07,0,.03,.02,.67,brass));
      }else if(i===3){
        parts.push(box(x-.5,top+.31,z,.14,.64,.30,brass),box(x,top+.59,z,1.1,.10,.30,brass));
        mechanism=bevel(0,0,0,.49,.21,.46,gold);
      }else if(i===4){
        // The hinged leaf and the stored bars stay above the counter, inside its walk block.
        const y=(top+h)/2;
        parts.push(bevel(x,y,z-.31,1.9,h-top,.24,green));
        for(const dx of [-.87,.87])parts.push(box(x+dx,y,z,.13,h-top,.78,brass));
        for(const yy of [top+.09,y, h-.09]){
          parts.push(box(x,yy,z,1.79,.1,.81,brass));
          if(yy<h-.1)for(let j=-1;j<=1;j++)for(let k=0;k<2;k++)
            parts.push(bevel(x+j*.47,yy+.14+k*.14,z+.13,.42,.13,.36,gold,.025));
        }
        mechanism=M.merge(bevel(.83,0,0,1.65,h-top-.12,.12,green),M.moved(brassWheel(.28,.05),.83,0,.1),
          box(.83,0,.12,.57,.06,.06,gold),box(.83,0,.12,.06,.57,.06,gold));
      }else{
        parts.push(bevel(x,top+(h-top)/2,z,2,h-top,.87,green));
        mechanism=M.merge(brassWheel(.33,.055),box(0,0,0,.68,.06,.05,brass),box(0,0,0,.06,.68,.05,brass));
      }
      const n=node(mechanism,i===4?x-.83:x,i===4 || i===7?(top+h)/2:Math.min(h-.12,top+.51),z+(i===4 || i===7?.47:0));
      parts.push(M.moved(M.merge(kit.snowflake(.117,6,lite)),x+.5*w-.11,top*.50,z+d/2+.059));
      moving.push(n);label(name.toUpperCase(),x,top*.50,z+d/2+.05,.037);install(true);
    }
    const furniture=BL.pokerModels.geometry(),backWall=outline.back+3.64;
    for(const x of [-8.4,8.4]){
      for(const [w,d,y,c] of [[9,4.75,.008,gold],[8.84,4.59,.014,red],[8.3,4.10,.020,"#63313b"]])parts.push(box(x,y,loungeZ,w,.006,d,c));
      for(const dx of [-2.04,2.04])node(furniture.sofa,x+dx,.025,loungeZ+.9,Math.PI/2);
      node(furniture.lowTable,x,.025,loungeZ-1.3,Math.PI/2);
      for(let j=-3;j<=3;j++)for(const side of [-1,1]){
        const xx=x+j*.88;
        parts.push(M.moved(M.turnedY(box(0,0,0,.18,.014,.18,gold),Math.PI/4),xx,.032,loungeZ+side*2.13));
      }
      install();
      const room=parent;
      parent=node(null,x,0,backWall,-Math.sign(x)*.21);
      parts.push(bevel(0,4.45,.16,6,6.9,.35,brass),bevel(0,4.45,.38,5.66,6.54,.12,green));
      for(const dx of [-2.62,2.62])parts.push(box(dx,4.45,.49,.08,6.18,.09,gold));
      for(const y of [1.36,7.54])parts.push(box(0,y,.49,5.33,.08,.09,gold));
      if(x>0)label("BTC",0,4.2,.50,.25);
      else for(const [dx,y,w,h] of [[0,7.6,1.55,1.42],[0,5.98,2.1,1.83],[-.62,4.45,.69,1.35],[.62,4.45,.69,1.35],[-1.27,6.15,.45,1.45],[1.27,6.15,.45,1.45]])
        parts.push(bevel(dx,y-1.45,.54,w,h,.24,"#b29269"));
      install();parent=room;
    }
    // Tie both framed exhibits into the curved wall with solid plinths.
    for(const side of [-1,1]){
      const x=8.4*side;
      parts.push(M.moved(M.turnedY(bevel(0,4.05,0,6.12,7.98,1.6,walnut),-.21*side),x+.15*side,0,backWall-.85));
      for(const dx of [-3.17,3.17]){
        const px=x+dx,pz=backWall+dx*.21*side+.2;
        parts.push(bevel(px,4.14,pz,.22,8.22,.23,brass),box(px,4.83,pz+.1,.18,2.88,.19,"#ffda93",.98));
      }
    }
    install();
    // Trace the room side of the ice with a continuous cornice and skirting.
    // Warm, narrow bands let the curvature read through the blue grain.
    const trim=outline.inset(thickness+.065);
    let run=0,next=2.6,pendant=.48;
    for(let i=1;i<trim.length;i++){
      const [x,z]=trim[i-1],[u,v]=trim[i],len=Math.hypot(u-x,v-z);
      for(const [y,w,c] of [[.15,.14,brass],[7.98,.13,brass],[8.19,.075,gold]])
        parts.push(M.beam(x,y,z,u,y,v,w,c));
      // Keep the short lower fringe flush with the skirting, behind the walk boundary.
      for(;pendant<run+len;pendant+=lite?7.2:1.8){
        const t=(pendant-run)/len,px=x+t*(u-x),pz=z+t*(v-z);
        for(const y of [.14,7.94]){
          const tip=kit.icicles([[-.01,0,0],[.01,0,0]],1,y<1?.128:.33,725+i%7);
          parts.push(M.moved(M.merge(tip),px,y,pz));
        }
      }
      for(;next<run+len;next+=5.1){
        const t=(next-run)/len,px=x+t*(u-x),pz=z+t*(v-z);
        if(pz<-70 && Math.abs(px)<17)continue;
        parts.push(bevel(px,4.58,pz,.31,1.68,.31,brass,.07),box(px,4.58,pz,.34,1.15,.34,"#ffce8b",.94));
      }
      run+=len;
    }
    install(true);
    const title=kit.inscription("GENESIS PUBLIC TREASURY",8.48,9.3,-.52,.52,0);
    const plaque=decorate(title.surface),titleZ=outline.back+thickness+.13;
    kit.shadeCuts(title.geometry,plaque);
    node(plaque,0,5.04,titleZ);
    node(title.geometry,0,5.04,titleZ);
    const cold=kit.inscription("COLD STORAGE",1.57,1.75,-.18,.18,0,green,true);
    const access=BL.pokerSalons.DOORS[1], storageDoor=node(decorate(M.merge(
      bevel(0,1.34,0,2.05,2.68,.29,brass),bevel(0,1.34,.15,1.82,2.48,.12,green),
      M.moved(M.merge(cold.surface,cold.geometry),0,2.15,.238),
      lite?M.geometry():M.moved(M.merge(kit.hexLattice(1.58,1.49,.112)),0,1.03,.22),
      box(.63,1.15,.26,.13,.32,.12,gold))),access[2],0,access[3]);
    const medium={min:[0,0,0],max:[0,0,0],strength:0,grain};
    const iceAt=({x,y,z})=>{
      if(!root.visible || y>deck || y<baseY || !inside(x,z))return null;
      const edge=outline.clearance(x,z),room=outline.roomClearance(x,z);
      const jamb=Math.abs(x)-doorHalf,portal=z>=z1-thickness && jamb<0;
      if(y>0 && y<ceiling && (room>0 || portal && y<lintel))return null;
      const wall=room<=0 && !portal;
      const low=wall || y<=0?baseY:portal?lintel:ceiling,high=wall || y>=ceiling || portal && y>=lintel?deck:0;
      let depth=Math.min(edge,y-low,high-y);
      if(wall && y>0 && y<ceiling)depth=Math.min(depth,-room,z>z1-thickness && y<lintel?jamb:Infinity);
      const t=Math.min(1,Math.max(0,depth/.19)),r=Math.max(.001,edge);
      medium.min[0]=x-r;medium.min[1]=low;medium.min[2]=z-r;
      medium.max[0]=x+r;medium.max[1]=high;medium.max[2]=z+r;
      medium.strength=t*t*(3-2*t);return medium;
    };
    return {root,furnishings,iceAt,iceGrain:grain,moving,storageDoor,started:new Float64Array(stations.length),promptAfter:0};
  };
  BL.pokerTreasury=Object.freeze({bounds,stations,inside,walled,throat,clear,near,buildSteps});
})();
