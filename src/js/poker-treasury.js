// Public Genesis treasury. Geometry, furniture and walk bounds share hall coordinates.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const {bounds,outline}=BL.pokerTreasuryLayout;
  // The ice floor meets the terrace slab. Only the walls and lid take the full thickness.
  const thickness=bounds.deck-bounds.ceiling,baseY=BL.pokerGalleryLifts.soffit;
  const brass="#ad8147",gold="#e3bd75";
  const solids=[],rect=(x,z,w,d)=>solids.push({x,z,hx:w/2,hz:d/2});
  BL.pokerGlacier.solids(rect);
  rect(-3.06,-33.3,.92,6.1);
  rect(-11.5,-37.6,15.2,.9);
  // The arch stays circular above the spindle. Below it the two curves
  // land on the brass borders of the glass. Only the upright jambs block a body.
  const spindle=2.26,bore=2.5,sillHalf=BL.pokerGlacier.streamHalf;
  const {front:frameFront,back:frameBack}=BL.pokerTreasuryLayout.doorFrame;
  const jambs=[-1,1].map(side=>({x:side*(3+bore)/2,z:(frameFront+frameBack)/2,hx:(3-bore)/2,hz:(frameFront-frameBack)/2}));
  const curveX=(offset,t)=>{
    const r=bore+offset,foot=sillHalf+offset*1.44;
    return Math.sqrt(r*r-(r*r-foot*foot)*t*t);
  };
  // Inverse of the inner curve. The last accessible point is less than one
  // walking step above the glass, from either side of the doorway.
  const sillHeight=(x,z)=>{
    if(z<frameBack || z>frameFront+.215 || Math.abs(x)<=sillHalf || Math.abs(x)>bore)return 0;
    const shoe=z>=frameFront-.215?.152:0;
    if(z>frameFront)return shoe;
    return Math.max(shoe,spindle*(1-Math.sqrt((bore*bore-x*x)/(bore*bore-sillHalf*sillHalf))));
  };
  const inside=outline.inside;
  const walled=(x,z,r)=>z<=bounds.z1 && z>=outline.back-r && outline.clearance(x,z)>=-r;
  // The doorway is the only way in: the walls stand closed from the floor up all round.
  const throat=(x,z)=>Math.abs(x)<=3 && z>=-37 && z<=-34.65;
  const headroom=(x,z,r)=>{
    if(z>frameBack-r)return spindle+Math.sqrt(Math.max(0,bore*bore-(Math.abs(x)+r)**2));
    return z>bounds.z1-thickness-r?5.45:bounds.ceiling;
  };
  const clear=(ax,az,bx,bz,r)=>{
    if(!inside(bx,bz) && !throat(bx,bz))return throat(ax,az) && bz>=-35 && Math.abs(bx)<3-r;
    if((bz>bounds.z1-thickness-r || az>bounds.z1-thickness-r) && Math.max(Math.abs(ax),Math.abs(bx))>2.95-r)return false;
    if(bz<=bounds.z1-thickness-r && outline.roomClearance(bx,bz)<r)return false;
    for(const f of jambs)if(BL.pokerModels.crosses(ax,az,bx,bz,Math.max(.4,r),f))return false;
    for(const f of solids)if(BL.pokerModels.crosses(ax,az,bx,bz,r,f))return false;
    return !BL.pokerGlacier.crossesBank(ax,az,bx,bz,r);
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
    // Outline diamonds at the same half-cell offsets as the white corner stones below.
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
  const iceFoot=(bottom,outer,surface,lite)=>{
    const {z1}=bounds;
    // Carry the ice down outside the north glass. Draw the flanks in
    // towards the foot, keeping the first bank of epochs under the shelf.
    const {footY,lowerCuts}=BL.pokerGlacier,front=BL.pokerGalleryLifts.rear;
    const {centerX,centerZ}=BL.pokerTreasuryLayout.deck;
    const rim=outer.map(([x,z])=>[centerX+(x-centerX)*.946,
      z>centerZ?z+(front-z1)*(z-centerZ)/(z1-centerZ):centerZ+(z-centerZ)*.94]);
    surface(bottom,rim,footY,false);
    const rock=M.geometry(),random=BL.math.mulberry32(86121);
    const point=(x,y,z)=>M.pushVert(rock,x,y,z);
    const facet=(a,b,c,k)=>{
      const tone=k===0?"#3c739b":k===1?"#659dbe":"#98d8ee";
      M.face(rock,[a,b,c],BL.math.hexToRgb(tone),{emissive:.54});
    };
    const join=(a,b)=>{
      for(let i=1;i<a.length;i++){
        const k=Math.floor(3*random());
        facet(a[i-1],b[i-1],a[i],k);
        facet(b[i-1],b[i],a[i],(k+1)%3);
      }
    };
    let previous;
    for(let i=0;i<outer.length;i++){
      const [x,z]=outer[i],[u,v]=rim[i],t=.24+random()*.48;
      const row=[point(x,baseY,z),point(x+(u-x)*.32,baseY+(footY-baseY)*t,z+(v-z)*.32),point(u,footY,v)];
      if(previous)join(previous,row);
      previous=row;
    }
    // The front edge joins the sloped ceiling at footY.
    const [left,right,end]=lowerCuts.at(-1);
    // Break the rectangular cut back to a scalloped rim. The top two
    // courses stay clear of the glass. Let the lower lip curl under the
    // corners of the opening, clear of the moving carriage.
    const n=lite?8:17,axis=(left+right)/2;
    const width=BL.pokerFloor.LOCK_WELL.half,stop=BL.pokerGlacier.hatchFar;
    let last;
    for(let i=0;i<=3*n;i++){
      const side=i<n?-1:i>2*n?1:0;
      const t=side?(side<0?i:3*n-i)/n:(i-n)/n;
      const x=side?(side<0?left:right):left+t*(right-left);
      const z=side?front+t*(end-front):end;
      const bend=side?t**6:Math.abs(2*t-1)**6;
      // End each return on the exact line of the gallery opening.
      const seam=i===0 || i===3*n;
      const inset=seam?0:.1+.22*random(),w=width+inset+.34*bend;
      const u=axis+(side || 2*t-1)*w;
      const v=side?front+t*(stop-inset-front)-.39*bend:stop-inset-.39*bend;
      const fang=random()**2,drift=.12+.32*random();
      const row=[point(u,baseY,v),point(u+(x-u)*(seam?0:drift),-1.4-.68*random(),v+(z-v)*drift),
        point(u,seam?footY:-2.81-.21*random(),v),point(u+(x-u)*.28,seam?footY:footY-.09-.66*fang,v+(z-v)*.28),
        point(x,footY,z)];
      if(last)join(row,last);
      last=row;
    }
    return BL.pokerGlacier.galleryIce(rock,lite);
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
      const wells=g===base?BL.pokerGlacier.baseWindows:g===floor?BL.pokerGlacier.windows:g===bottom?BL.pokerGlacier.lowerCuts:[];
      const levels=[...new Set(ring.map(p=>p[1]).concat(wells.flatMap(w=>w.slice(2))))].sort((a,b)=>a-b);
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
        }else {
          // Several windows can share a course. Leave the ice bridges
          // between their openings intact on both faces of the slab.
          let left=l,next=u;
          for(const [a,b,back,front] of wells){
            if(mid<=back || mid>=front)continue;
            strip(z,w,left,a,next,a);
            left=next=b;
          }
          strip(z,w,left,r,next,v);
        }
      }
    };
    // Sort the ice beneath the bandstand behind its low apron in Canvas.
    // A separate batch keeps the bias off the ceiling and the main deck.
    const floor=M.geometry(),lid=M.geometry(),base=M.geometry(),bottom=M.geometry(),bay=lite?M.geometry():lid;
    carveDeck(lid,body,bay);surface(lid,outer,deck,true,true);surface(lid,inner,ceiling,false);
    surface(floor,inner,0,true);
    const j=z1-thickness,h=doorHalf,edge=BL.pokerFloor.LOCK_WELL.half;
    for(const [a,b] of [[-h,-edge],[edge,h]]){
      M.face(floor,[[a,0,j],[a,0,z1],[b,0,z1],[b,0,j]].map(v=>M.pushVert(floor,...v)),body);
    }
    // Both faces use the same grain and window cuts. Only the upper
    // face has a separate slot for the incoming transaction channel.
    const frozen=g=>{
      for(const face of g.faces){face.color=BL.math.hexToRgb("#284e72");face.emissive=.53;}
      return BL.pokerGlacier.layered(g,lite,true);
    };
    node(frozen(floor));
    const rock=iceFoot(bottom,outer,surface,lite);
    surface(base,outer,baseY,false);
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
      if(outside){
        panel(front,[doorHalf,z],[edge,z],low,0);
        panel(front,[-edge,z],[-doorHalf,z],low,0);
      }
    }
    panel(front,[h,z1],[h,j],0,lintel);
    panel(front,[-h,j],[-h,z1],0,lintel);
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
    let previous;
    for(let i=-lower;i<=steps+lower;i++){
      const top=Math.max(0,Math.min(steps,i)),angle=Math.PI*top/steps,t=(i-top)/lower;
      const row=section.map(([offset,z])=>{
        if(t)return M.pushVert(arch,Math.cos(angle)*curveX(offset,t),spindle*(1-Math.abs(t)),z);
        return M.pushVert(arch,(bore+offset)*Math.cos(angle),spindle+(bore+offset)*Math.sin(angle),z);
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
      const t=i<0?-i/3:i>8?(i-8)/3:0;
      parts.push(t?stud((i<0?1:-1)*curveX(.22,t),spindle*(1-t),-35.628,.069):
        stud(r*Math.cos(a),spindle+r*Math.sin(a),-35.628,.069));
    }
    parts.push(arch);
    // Low brass shoes seat the two ends of the ring in the frozen sill.
    for(const side of [-1,1]){
      const x=side*(sillHalf+.39);
      parts.push(bevel(x,.065,frameFront,.78,.14,.43,iron,.035),
        bevel(x,.133,frameFront,.74,.038,.39,brass,.016));
      for(const dx of [-.27,0,.27])parts.push(stud(x+dx,.071,frameFront+.212,.036));
    }
    for(const side of [-1,1])parts.push(M.moved(M.merge(kit.crystalCluster(lite?3:7,453,1.11)),side*4.44,0,-35.26));
    parts.push(kit.icicles([[-3.16,lintel,j],[3.16,lintel,j]],31,.44,326,lite));
    install(true);
    parent=furnishings;
    const glacier=yield* BL.pokerGlacier.build(furnishings,lite,slice);
    root.floorReflectionHidden=glacier.vista.floorReflectionHidden=true;
    glacier.underside.geometry=BL.pokerGlacier.galleryIce(bottom,lite);
    S.addChild(glacier.underside,S.createNode({geometry:rock}));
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
    return {root,furnishings,iceAt,iceGrain:grain,glacier};
  };
  BL.pokerTreasury=Object.freeze({bounds,inside,walled,throat,sillHeight,headroom,clear,buildSteps});
})();
