// Public Genesis treasury. Geometry, furniture and walk bounds share hall coordinates.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const {bounds,stations,near}=BL.pokerTreasuryLayout;
  const thickness=bounds.deck-bounds.ceiling;
  const brass="#ad8147",gold="#e3bd75",walnut="#4d3024",green="#234337",red="#773641";
  const columns=[bounds.x0+1.25,bounds.x1-1.25],cabinets=[bounds.x0+2.375,bounds.x1-2.375];
  const columnZ=[-42.5,BL.pokerTreasuryLayout.deck.centerZ,bounds.z0+3.2],loungeZ=bounds.z0+6.3;
  const solids=[],rect=(x,z,w,d)=>solids.push({x,z,hx:w/2,hz:d/2});
  for(const [,x,z,w,d] of stations)rect(x,z,w,d);
  for(const x of columns)for(const z of columnZ)rect(x,z,1.65,1.65);
  for(const x of [-11.2,11.2])rect(x,-44,7,1.16);
  for(const x of cabinets)for(const [a,b] of [[-51.9,-45.1],[-57.8,-54.3]])rect(x,(a+b)/2,1.25,b-a+.5);
  for(const x of [-12,12]){
    for(const dx of [-2.04,2.04])rect(x+dx,loungeZ+.9,3.9,1.18);
    rect(x,loungeZ-1.3,2.55,1.15);
  }
  rect(-3.06,-33.3,.92,6.1);
  rect(-11.5,-37.6,15.2,.9);
  const inside=(x,z)=>x>=bounds.x0 && x<=bounds.x1 && z>=bounds.z0 && z<=bounds.z1;
  // Within a body's reach of its outer walls (the hall's own back wall stands at its front), so no one stands in the ice.
  const walled=(x,z,r)=>x>=bounds.x0-r && x<=bounds.x1+r && z>=bounds.z0-r && z<=bounds.z1;
  // The doorway is the only way in: the walls stand closed from the floor up all round.
  const throat=(x,z)=>Math.abs(x)<=3 && z>=-37 && z<=-34.65;
  const clear=(ax,az,bx,bz,r)=>{
    if(!inside(bx,bz) && !throat(bx,bz))return throat(ax,az) && bz>=-35 && Math.abs(bx)<3-r;
    if((bz>bounds.z1-thickness-r || az>bounds.z1-thickness-r) && Math.max(Math.abs(ax),Math.abs(bx))>2.95-r)return false;
    if(bz<bounds.z0+thickness+r || bx<bounds.x0+thickness+r || bx>bounds.x1-thickness-r)return false;
    for(const f of solids)if(BL.pokerModels.crosses(ax,az,bx,bz,r,f))return false;
    return true;
  };
  // The terrace continues the marble's grid in hall coordinates. Each groove replaces part
  // of the slab's upper face, so the cut catches light from either side and never floats over a rug.
  const carveDeck=(g,body)=>{
    const F=BL.pokerFloor,{x0,x1,z0,z1,deck}=bounds,r=F.REACH;
    const rgb=BL.math.hexToRgb,facet=rgb("#6c91a3"),lip=rgb("#abc4ce"),well=rgb("#608195");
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
    const xs=[...new Set(cuts)].sort((a,b)=>a-b),zs=[z0];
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
    const dark="#16394f",edge="#347998",blue="#3fc1e6",glow="#9bf7ff",pearl="#e6ffff";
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
        cell([shoulder,outer,p],s<0?"#23536e":"#42768b",.36);
        for(let j=0;j<8;j++)cell([p,compass(a+s*span*j/8,4.85,.014),compass(a+s*span*(j+1)/8,4.85,.014)],"#436d86",.37);
      }
    }
    const depth=x=>channels.includes(x)?.036:0;
    for(let i=1;i<xs.length;i++){
      const a=xs[i-1],c=xs[i],mid=(a+c)/2,da=depth(a),dc=depth(c);
      for(let j=1;j<zs.length;j++){
        const b=zs[j-1],d=zs[j];
        if(Math.abs(mid)<R && Math.abs((b+d)/2-cz)<R)continue;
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
    const parts=[],install=()=>{if(parts.length){node(BL.pokerMarble.staticMesh(M.merge(...parts)));parts.length=0;}};
    const label=(word,x,y,z,cell)=>node(BL.pokerIce.line(word,cell,gold,lite).geometry,x,y,z);
    const ice=g=>{BL.pokerIce.material(g,lite);g.reflectAtlas=true;g.castShadow=false;return g;};
    const {x0,x1,z0,z1,ceiling,deck}=bounds;
    const outerMin=[x0,-thickness,z0],outerMax=[x1,deck,z1];
    const doorHalf=3.9,lintel=5.45;
    const body=BL.math.hexToRgb("#779caf"),cut=BL.math.hexToRgb("#a6c4d0");
    let grain=null;
    // The outer and inner boxes share eight corner pairs. Joining corresponding
    // edges cuts every slab back by its thickness on both axes of each mitre.
    const makeSlab=(axis,sign)=>{
      const g=M.geometry(),u=(axis+1)%3,v=(axis+2)%3,door=axis===2 && sign===1;
      const outer=sign>0?outerMax[axis]:outerMin[axis];
      const ring=(depth)=>{
        const us=door?[outerMin[u]+depth,-doorHalf,doorHalf,outerMax[u]-depth]:[outerMin[u]+depth,outerMax[u]-depth];
        const vs=door?[outerMin[v]+depth,0,lintel,outerMax[v]-depth]:[outerMin[v]+depth,outerMax[v]-depth];
        return vs.map(h=>us.map(w=>{
          const xyz=[0,0,0];xyz[axis]=outer-sign*depth;xyz[u]=w;xyz[v]=h;return xyz;
        }));
      };
      const outerRing=ring(0),innerRing=ring(thickness);
      const quad=(corners,color)=>{
        if(sign<0)corners.reverse();
        const [a,b,c,d]=corners;
        // The sill ends flush with the floor. Its inner edge collapses to a line.
        const equal=(p,q)=>p.every((n,i)=>n===q[i]);
        const distinct=corners.filter((p,i)=>!equal(p,corners[(i+3)%4]));
        if(distinct.length<3)return;
        if(distinct.length===3){M.face(g,distinct.map(p=>M.pushVert(g,...p)),color,{emissive:.34});return;}
        const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
        // Only the painter needs smaller faces to sort against nearby furniture.
        const cols=lite?Math.ceil(Math.max(distance(a,b),distance(d,c))/5):1;
        const rows=lite?Math.ceil(Math.max(distance(a,d),distance(b,c))/5):1;
        for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
          const t=i/cols,r=j/rows;
          const xyz=a.map((n,k)=>(1-r)*((1-t)*n+t*b[k])+r*((1-t)*d[k]+t*c[k]));
          const n=M.pushVert(g,...xyz);
          if(i && j)M.face(g,[n-cols-2,n-cols-1,n,n-1],color,{emissive:.34});
        }
      };
      const rows=outerRing.length-1,cols=outerRing[0].length-1;
      const filled=(i,j)=>i>=0 && i<cols && j>=0 && j<rows && !(door && i===1 && j===1);
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        if(!filled(i,j))continue;
        const cell=r=>[r[j][i],r[j][i+1],r[j+1][i+1],r[j+1][i]];
        const a=cell(outerRing),b=cell(innerRing);
        if(axis===1 && sign===1)carveDeck(g,body);
        else quad(a.slice(),body);
        quad(b.slice().reverse(),body);
        const exposed=[!filled(i,j-1),!filled(i+1,j),!filled(i,j+1),!filled(i-1,j)];
        for(let k=0;k<4;k++)if(exposed[k]){
          const next=(k+1)%4;quad([a[next],a[k],b[k],b[next]],cut);
        }
      }
      ice(g);g.glassOpacity=.897;g.glassGrazing=.012;
      // Inward distance from this face orders the six convex pieces along a ray.
      g.frostPlane=[0,0,0,sign*outer];g.frostPlane[axis]=-sign;
      if(g.imageSurface){
        g.imageSurface.atlasMin=outerMin;g.imageSurface.atlasMax=outerMax;
        if(grain)g.imageSurface.owner=grain;
      }
      if(!grain)grain=g;
      node(g);
    };
    for(let axis=0;axis<3;axis++)for(const sign of [-1,1])makeSlab(axis,sign);
    // The optical medium is the union. A join inside solid ice has no air gap.
    const slabs=[],volume=(min,max)=>slabs.push({min,max});
    volume([x0,ceiling,z0],[x1,deck,z1]);volume([x0,-thickness,z0],[x1,0,z1]);
    volume([x0,0,z0],[x0+thickness,ceiling,z1]);volume([x1-thickness,0,z0],[x1,ceiling,z1]);
    volume([x0,0,z0],[x1,ceiling,z0+thickness]);
    volume([x0,0,z1-thickness],[-doorHalf,ceiling,z1]);volume([doorHalf,0,z1-thickness],[x1,ceiling,z1]);
    volume([-doorHalf,lintel,z1-thickness],[doorHalf,ceiling,z1]);
    yield* BL.buildTasks.pause(slice);
    for(const side of [-1,1]){
      const x=side*3.48;
      parts.push(bevel(x,3.01,-35.88,.84,6.02,.91,"#578299",.17));
      for(const y of [.18,3.85,6.02])parts.push(bevel(x,y,-35.8,.93,.16,.98,brass));
      parts.push(bevel(x,4.94,-35.33,.31,.63,.30,"#ffca80"));
    }
    // The radial door stands open on the west jamb, on two collared barrel hinges.
    for(const y of [1.06,3.54]){
      parts.push(bevel(-3.59,y,-35.65,.77,.55,.96,brass));
      parts.push(M.moved(M.lathe({segments:lite?8:16,color:gold,emissive:.36,
        profile:[[0,-.54],[.19,-.54],[.25,-.45],[.25,-.31],[.18,-.3],[.18,.3],[.25,.31],[.25,.45],[.19,.54],[0,.54]]}),-3.34,y,-35.34));
    }
    for(let band=0;band<3;band++){
      const r=2.44+band*.23,z=-35.83+band*.14;
      for(let i=0;i<24;i++){
        const a=Math.PI*i/24,b=Math.PI*(i+1)/24;
        parts.push(M.beam(r*Math.cos(a),2.26+r*Math.sin(a),z,r*Math.cos(b),2.26+r*Math.sin(b),z,.18,band===1?gold:brass));
        if(!(i%2))parts.push(bevel(r*Math.cos(a),2.26+r*Math.sin(a),z+.10,.17,.17,.13,gold,.04));
      }
    }
    install();
    for(const x of columns)for(const z of columnZ){
      node(ice(bevel(x,bounds.ceiling/2,z,1.65,bounds.ceiling,1.65,"#47758e",.27)));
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
      moving.push(n);label(name.toUpperCase(),x,top*.50,z+d/2+.05,.037);install();
    }
    const furniture=BL.pokerModels.geometry(),backWall=z0+thickness;
    for(const x of [-12,12]){
      for(const [w,d,y,c] of [[9,4.75,.008,gold],[8.84,4.59,.014,red],[8.3,4.10,.020,"#63313b"]])parts.push(box(x,y,loungeZ,w,.006,d,c));
      for(const dx of [-2.04,2.04])node(furniture.sofa,x+dx,.025,loungeZ+.9,Math.PI/2);
      node(furniture.lowTable,x,.025,loungeZ-1.3,Math.PI/2);
      parts.push(bevel(x,4.45,backWall+.16,6,6.9,.35,brass),bevel(x,4.45,backWall+.38,5.66,6.54,.12,green));
      for(const dx of [-2.62,2.62])parts.push(box(x+dx,4.45,backWall+.49,.08,6.18,.09,gold));
      for(const y of [1.36,7.54])parts.push(box(x,y,backWall+.49,5.33,.08,.09,gold));
      for(let j=-3;j<=3;j++)for(const side of [-1,1]){
        const xx=x+j*.88;
        parts.push(M.moved(M.turnedY(box(0,0,0,.18,.014,.18,gold),Math.PI/4),xx,.032,loungeZ+side*2.13));
      }
      if(x>0)label("BTC",x,4.2,backWall+.50,.25);
      else for(const [dx,y,w,h] of [[0,7.6,1.55,1.42],[0,5.98,2.1,1.83],[-.62,4.45,.69,1.35],[.62,4.45,.69,1.35],[-1.27,6.15,.45,1.45],[1.27,6.15,.45,1.45]])
        parts.push(bevel(x+dx,y-1.45,backWall+.54,w,h,.24,"#b29269"));
      install();
    }
    label("GENESIS PUBLIC TREASURY",0,11.5,z0+1.15,.17);
    const access=BL.pokerSalons.DOORS[1], storageDoor=node(M.merge(
      bevel(0,1.34,0,2.05,2.68,.29,brass),bevel(0,1.34,.15,1.82,2.48,.12,green),
      box(.63,1.15,.26,.13,.32,.12,gold)),access[2],0,access[3]);
    label("COLD STORAGE",access[2],2.15,access[3]+.25,.038);
    const medium={min:[0,0,0],max:[0,0,0],strength:0,grain},at=[0,0,0];
    const iceAt=p=>{
      if(!root.visible || p.x<x0 || p.x>x1 || p.y>deck || p.y< -thickness || p.z<z0 || p.z>z1)return null;
      at[0]=p.x;at[1]=p.y;at[2]=p.z;
      for(const slab of slabs){
        const lo=slab.min,hi=slab.max;
        if(p.x<lo[0] || p.x>hi[0] || p.y<lo[1] || p.y>hi[1] || p.z<lo[2] || p.z>hi[2])continue;
        let depth=Infinity;
        for(let axis=0;axis<3;axis++){
          const u=(axis+1)%3,v=(axis+2)%3;
          let low=lo[axis],high=hi[axis],previous;
          // Follow touching intervals on this axis. An internal joint between
          // the wall and the lid is still ice, even exactly on their common face.
          do{
            previous=high-low;
            for(const other of slabs){
              const l=other.min,h=other.max;
              if(at[u]<l[u] || at[u]>h[u] || at[v]<l[v] || at[v]>h[v] || l[axis]>high || h[axis]<low)continue;
              low=Math.min(low,l[axis]);high=Math.max(high,h[axis]);
            }
          }while(high-low>previous);
          medium.min[axis]=low;medium.max[axis]=high;
          depth=Math.min(depth,at[axis]-low,high-at[axis]);
        }
        const t=Math.min(1,depth/.19);
        medium.strength=t*t*(3-2*t);return medium;
      }
      return null;
    };
    return {root,furnishings,iceAt,iceGrain:grain,moving,storageDoor,started:new Float64Array(stations.length),promptAfter:0};
  };
  BL.pokerTreasury=Object.freeze({bounds,stations,inside,walled,throat,clear,near,buildSteps});
})();
