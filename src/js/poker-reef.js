// Below the Ember Den. Distant spires and scattered light share a painted depth
// field. The nearer shelves, coral gardens and passing animals have true parallax.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI,tau=2*pi;
  const pack=g=>{
    g.castShadow=false;g.fogPierce=.96;
    return BL.pokerMarble.staticMesh(g);
  };
  const polygon=(g,points,color,e=.81)=>{
    const v=points.map(p=>M.pushVert(g,...p)),rgb=BL.math.hexToRgb(color);
    M.face(g,v,rgb,{emissive:e});M.face(g,v.slice().reverse(),rgb,{emissive:e});
  };
  const water=M.variants(still=>{
    const canvas=document.createElement("canvas"),w=canvas.width=2048,h=canvas.height=512;
    const c=canvas.getContext("2d"),rand=BL.math.mulberry32(71203);
    const grad=c.createLinearGradient(0,0,0,h);
    for(const [p,col] of [[0,"#cafff5"],[.11,"#62efe6"],[.24,"#18c3cd"],[.42,"#068eb2"],
      [.55,"#0b5894"],[.70,"#101c54"],[.88,"#090e35"],[1,"#040920"]])grad.addColorStop(p,col);
    c.fillStyle=grad;c.fillRect(0,0,w,h);
    // A broken wave ceiling focuses fans of sunlight down through the blue.
    for(let i=0;i<94;i++){
      const x=rand()*(w+200)-70,n=3+rand()*80,dir=-210+rand()*80;
      const beam=c.createLinearGradient(x,0,x+dir,h*.82);
      beam.addColorStop(0,"rgba(198,255,243,"+(.08+rand()*.26)+")");beam.addColorStop(1,"rgba(88,221,255,0)");
      c.fillStyle=beam;c.beginPath();c.moveTo(x,0);c.lineTo(x+n,0);
      c.lineTo(x+n+dir,h);c.lineTo(x+dir-n,h);c.fill();
    }
    for(let i=0;i<2400;i++){
      const x=w*rand(),y=rand()*100;
      c.fillStyle="rgba(225,255,249,"+rand()*.48*(1-y/100)+")";
      c.beginPath();c.ellipse(x,y,rand()*46,rand()*2.2,rand()*.1-.05,0,tau);c.fill();
    }
    for(let j=0;j<3;j++){
      c.fillStyle=["#02518942","#063e6d63","#042951ad"][j];
      c.beginPath();c.moveTo(0,h);
      let rough=0;
      for(let x=0;x<=w;x+=2){
        rough=rough*.84+(rand()-.5)*15;
        const s=Math.cos(x*.009+j*1.84)+.46*Math.sin(x*.023+2*j);
        c.lineTo(x,315+68*j-110*s-27*Math.sin(x*.057)+rough);
      }
      c.lineTo(w,h);c.fill();
    }
    for(let i=0;i<2600;i++){
      const x=rand()*w,y=rand()*178;
      c.strokeStyle="rgba(210,255,250,"+(.12+rand()*.35)*(1-y/178)+")";
      c.lineWidth=rand()*2.5+.4;c.beginPath();c.moveTo(x,y);
      c.quadraticCurveTo(x+6,y+rand()*9-4,x+12+rand()*23,y+rand()*7-3);c.stroke();
    }
    // The far schools, but in Cold Storj's sea (`still`).
    for(let j=0;j<(still?0:14);j++){
      const a=rand()*w,b=219+rand()*120;
      c.fillStyle="#072e5d80";
      for(let i=0;i<54;i++){
        const dx=rand()*143,x=a+dx,y=b+Math.sin(dx*.026)*20+(rand()-.5)*64*rand(),r=rand()*3+1;
        c.beginPath();c.ellipse(x,y,r,r*.39,-.13,0,tau);c.fill();
        c.beginPath();c.moveTo(x-r*.66,y);c.lineTo(x-r*1.54,y-r*.47);c.lineTo(x-r*1.42,y+r*.62);c.fill();
      }
    }
    for(let i=0;i<3400;i++){
      c.fillStyle="rgba(155,255,246,"+rand()*.63+")";c.beginPath();
      c.arc(w*rand(),h*rand(),.2+rand()**4*1.35,0,tau);c.fill();
    }
    const g=M.panel({w:168,h:82,tilesX:24,tilesY:6,color:"#ffffff",emissive:1});
    g.imageSurface={canvas,rect:[-84,-41,168,82],version:1,smooth:true};
    g.fogPierce=1;g.castShadow=false;
    return g;
  });
  // Split the underside at the same landing boundaries as the upstairs
  // water and at the vault windows. No face can bridge a dry opening.
  // Away from the den (Cold Storj's cave) the surface is whole.
  const makeCanopy=(lite,cx,cz,den,still)=>{
    const g=M.geometry(),left=cx-112,right=cx+112,rear=cz-84,front=den?BL.pokerAquarium.farBank:cz+84;
    const holes=den?[...BL.pokerGalleryLifts.shells,...BL.pokerGlacier.panes.map(([x0,x1,z0,z1])=>({x0,x1,z0,z1}))]:[];
    const xs=new Set([left,right]),zs=new Set([rear,front]);
    for(const h of holes){xs.add(h.x0);xs.add(h.x1);zs.add(h.z0);zs.add(h.z1);}
    // Shorter tiles keep the Canvas painter's depth ordering local.
    if(lite){
      for(let x=left+9;x<right;x+=9)xs.add(x);
      for(let z=rear+9;z<front;z+=9)zs.add(z);
    }
    const cols=[...xs].sort((a,b)=>a-b),rows=[...zs].sort((a,b)=>a-b);
    const point=(x,z)=>M.pushVert(g,x,-z,0);
    for(let i=1;i<cols.length;i++)for(let j=1;j<rows.length;j++){
      const x=cols[i-1],X=cols[i],z=rows[j-1],Z=rows[j];
      if(holes.some(h=>x<h.x1 && X>h.x0 && z<h.z1 && Z>h.z0))continue;
      M.face(g,[point(x,z),point(X,z),point(X,Z),point(x,Z)],[255,255,255],{emissive:lite?1:.08});
    }
    if(lite){
      const h=(front-rear)*1.8;
      g.imageSurface={canvas:water(still?1:0).imageSurface.canvas,rect:[left-2,-rear-h,right-left+4,h],version:1,smooth:true};
    }else for(const f of g.faces)f.water="undersea";
    g.fogPierce=1;g.castShadow=false;
    return g;
  };
  // The plume spreads under the waterline and dims the southern light shafts.
  const volcanicWater=M.cached(()=>{
    const canvas=document.createElement("canvas"),c=canvas.getContext("2d");
    canvas.width=1024;canvas.height=256;
    c.fillStyle="#060509";c.fillRect(0,0,1024,256);
    const rand=BL.math.mulberry32(8191);
    const cloud=(x,y,r,color,alpha)=>{
      c.globalAlpha=alpha;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(1,color+"00");
      c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
    };
    cloud(512,128,147,"#771605",.83);
    for(let j=0;j<470;j++){
      const t=rand(),x=512+(rand()-.5)*(30+286*t),y=106-57*t+11*rand();
      cloud(x,y,4+rand()*27,rand()<.57?"#0a060a":"#462024",.23+.57*rand());
    }
    c.globalCompositeOperation="lighter";
    cloud(512,110,63,"#a31c02",.83);cloud(512,109,25,"#ff6607",.97);
    return {...water(0),imageSurface:{...water(0).imageSurface,canvas}};
  });
  const jelly=M.cached(()=>{
    const p=[],dome=M.lathe({segments:22,profile:[[0,.015],[.39,.024],[.61,-.11],[.63,-.05],[.55,.14],[.41,.26],[.21,.34],[0,.37]],
      color:t=>t<.27?"#af4fbf":t<.46?"#ffb1f3":t<.73?"#ac97ff":"#91eeff",emissive:.94});
    for(let j=0;j<dome.verts.length;j+=3){
      const angle=Math.atan2(dome.verts[j],dome.verts[j+2]);
      dome.verts[j+1]+=.031*Math.cos(angle*11);
    }
    for(let i=0;i<11;i++){
      const a=i*tau/11,r=i%2?.26:.48,h=i%2?1.75+Math.cos(a)*.43:1.04+.21*Math.sin(3*a);
      let last=[r*Math.cos(a),.045,r*Math.sin(a)];
      for(let j=1;j<=10;j++){
        const t=j/10,b=a+.33*Math.sin(8*t);
        const pt=[r*Math.cos(b)-.52*t*t,-h*t,r*Math.sin(b)+t*.15];
        p.push(M.beam(...last,...pt,(i%2?.052:.025)*(1-.66*t),i%2?"#f792e7":"#9effff",.95));last=pt;
      }
    }
    return pack(M.merge(dome,...p));
  });
  // A thin moving layer of suspended plankton gives scale to passes close to the glass.
  const marineSnow=M.cached(()=>{
    const g=M.geometry(),rand=BL.math.mulberry32(91389);
    for(let i=0;i<320;i++){
      const x=rand()*38-19,y=-1.8-rand()*29,z=rand()*6,r=.009+.026*rand()**2;
      polygon(g,[[x-r,y,z],[x,y+r,z],[x+r,y,z],[x,y-r,z]],i%3?"#5ee5ee":"#c4fff3",.88);
    }
    return pack(g);
  });
  // Octocoral fans, layered table coral, fluted vase sponges and ribbon kelp.
  const garden=(kind,lite,rand,far)=>{
    const parts=[],leaves=M.geometry(),palette=[
      ["#ca2e59","#ff6861","#ffba76","#ffa83e"],["#752ebb","#c85ef7","#ffaeda","#ef4a7a"],
      ["#ce4c25","#ff9032","#ffe084","#e65885"],["#cf2873","#ff549f","#ffbbbd","#955cf2"]
    ][kind];
    const stage=(x,y,z,profile,color,n=8,e=.78)=>parts.push(M.moved(M.lathe({profile,segments:n,color,emissive:e}),x,y,z));
    for(let i=0;i<8;i++){
      const a=tau*i/8,r=1.2+rand()*.75,h=i===0?0:rand()*2;
      const x=i?r*Math.cos(a):0,z=i?r*Math.sin(a):0;
      stage(x,-h,z,[[2.55,-21],[1.85,-4],[1.69,-2.1],[1.9,-1.5],[1.44,-.34],[1,.03],[0,.22]],
        t=>t<.3?"#102345":t<.6?"#164567":t<.7?"#177980":"#279888",7,.67);
      if(i%2){
        for(let j=0;j<4;j++){
          const q=.54+rand()*.63,angle=a+rand()*1.25-.62,reach=1+j*.12;
          const X=x+reach*Math.cos(angle),Z=z+reach*Math.sin(angle),y=-h+j*.21-.71;
          parts.push(M.beam(x,-h-.98,z,X,y,Z,.24,"#9a3f63",.66));
          const cap=M.lathe({profile:[[0,-.29],[q,-.055],[q,0],[q*.75,.06],[0,.12]],
            color:t=>t<.2?"#793452":t<.5?palette[2]:palette[3],segments:11,emissive:.72});
          for(let k=0;k<cap.verts.length;k+=3){
            const w=cap.verts[k],v=cap.verts[k+2];
            cap.verts[k+1]+=.1*Math.sin(w*4+v*3)+.05*Math.sin(v*9);
            cap.verts[k]*=1+.16*Math.cos(v*9);cap.verts[k+2]*=.76;
          }
          parts.push(M.moved(cap,X,y,Z));
        }
      }else for(let j=0;j<4;j++){
        const h1=.47+rand()*.77,r=.13+rand()*.13;
        stage(x+.59*Math.cos(j*1.58),-h,z+.59*Math.sin(j*1.58),[[.12,-.12],[r*.72,h1*.44],[r,h1],
          [r*.7,h1+.02],[r*.55,h1*.69],[0,h1*.63]],t=>t<.5?palette[3]:t<.72?palette[2]:"#401a48",7);
      }
    }
    const branch=(x,y,z,a,l,depth,dir)=>{
      const step=l*Math.sin(a),X=x+step*Math.cos(dir),Y=y+l*Math.cos(a),Z=z+step*Math.sin(dir);
      parts.push(M.beam(x,y,z,X,Y,Z,.03+depth*.04,palette[depth>2?0:depth?1:2],.87));
      if(!depth)return;
      for(const sign of [-1,1])branch(X,Y,Z,a*.74+sign*(.23+rand()*.65),l*(.62+.29*rand()),depth-1,dir+rand()*.4-.2);
    };
    for(let j=0;j<(lite?3:7);j++){
      const a=j*2.4;
      branch(Math.sin(a)*1.52,-.42,Math.cos(a)*1.52,a%1-.5,.65+rand()*.74,lite?3:4,a+1.5);
    }
    for(let i=0;i<(lite?5:14);i++){
      const a=rand()*tau,x=1.87*Math.cos(a),z=1.87*Math.sin(a),h=1.5+rand()*4;
      const leaf=(u,sign)=>{
        const d=.39*Math.sin(u*7+a)+u,w=sign*.21*Math.sin(pi*u);
        return [x+d*Math.cos(a)+w*Math.sin(a),h*u-1.1,z+d*Math.sin(a)-w*Math.cos(a)];
      };
      for(let k=0;k<8;k++)polygon(leaves,[leaf(k/8,-1),leaf(k/8,1),leaf((k+1)/8,1),leaf((k+1)/8,-1)],
        k<3?"#087070":i%2?"#31cf91":"#8de56c",.72);
    }
    // Bake the colour loss with depth and the ripples of refracted sunlight.
    const g=M.merge(leaves,...parts),v=g.verts;
    for(const f of g.faces){
      const k=f.i[0]*3,x=v[k],y=v[k+1],z=v[k+2];
      const ripple=Math.cos(4*x+1.8*Math.sin(3*z)+y)*Math.cos(3*z+Math.sin(5*x));
      const value=Math.min(1,.79+.065*y+rand()*.14+.32*ripple**6);
      const amount=(far?.38:.95)*Math.max(.22,value),c=f.color;
      f.color=[Math.round(5+(c[0]-5)*amount),Math.round((far?112:55)*(1-amount)+c[1]*amount),
        Math.round((far?161:98)*(1-amount)+c[2]*amount)];
    }
    return pack(g);
  };
  const fish=(i,lite)=>{
    const [scale,fin,stripe]=[["#ff9728","#ff6325","#fff1bd"],["#1760ee","#ffe142","#142757"],
      ["#ffc835","#ff8c1e","#4c253f"],["#67eae5","#ff578f","#1855ae"]][i];
    const hull=M.turnedZ(M.lathe({segments:lite?5:9,profile:[[0,-.36],[.12,-.22],[.185,-.13],[.21,-.07],
      [.215,.085],[.186,.14],[.127,.217],[.045,.36],[0,.37]],color:t=>t===.25||t===.625?stripe:scale,emissive:.87}),-pi/2);
    for(let j=2;j<hull.verts.length;j+=3)hull.verts[j]*=.47;
    const fluke=M.geometry();
    for(const s of [-1,1]){
      polygon(fluke,[[-.24,0,0],[-.5,s*.155,0],[-.54,s*.125,0],[-.46,0,0]],fin);
      polygon(fluke,[[-.26,s*.11,0],[-.235,s*.23,0],[-.14,s*.254,0],[.125,s*.16,0]],fin);
      polygon(fluke,[[.048,.014,s*.105],[-.096,-.079,s*.156],[-.121,-.045,s*.138],[-.04,.02,s*.11]],fin);
    }
    for(const face of hull.faces){
      const y=hull.verts[3*face.i[0]+1],f=Math.max(0,y*1.5);
      face.color=face.color.map(c=>Math.round((.85+f*.15)*c+f*(255-c)));
      face.emissive=.74+y*.9;
    }
    const eye=M.moved(M.turnedX(M.lathe({segments:7,profile:[[0,-.089],[.036,-.09],[.036,.09],[0,.089]],color:"#061028",emissive:.65}),pi/2),.194,.036,0);
    return pack(M.merge(hull,fluke,eye));
  };
  // Small glints below the reef crest. Bake a school once and let several
  // groups cross at different depths, sharing a single mesh and pose per group.
  const silversides=M.cached(()=>{
    const g=M.geometry(),rand=BL.math.mulberry32(307);
    for(let i=0;i<52;i++){
      const t=rand()*2-1,x=t*6,y=.94*Math.sin(t*3)+(rand()-.5)*2.6*(1-t*t),z=rand()*3-1.5;
      const r=.14+rand()*.32;
      const nose=[x+r,y,z],tail=[x-r,y,z];
      for(const side of [-1,1]){
        const edge=[x+.09,y+r*.23,z+side*.14*r];
        polygon(g,[tail,nose,edge],i%3?"#288dbe":"#30bfb6");
        polygon(g,[tail,[x+.06,y-.23*r,z],edge,nose],i%3?"#8be7f6":"#ffe69c");
      }
      polygon(g,[tail,[x-r*1.49,y+r*.31,z],[x-r*1.49,y-r*.31,z]],"#ffcc5d");
    }
    return pack(g);
  });
  const manta=()=>{
    const back="#17365c",belly="#bcebe5",g=M.geometry();
    const body=M.turnedZ(M.lathe({segments:12,profile:[[0,-2],[.34,-.97],[.68,.18],[.62,1],[.45,1.37],[0,1.39]],
      color:back,emissive:.65}),-pi/2);
    for(let j=1;j<body.verts.length;j+=3)body.verts[j]*=.52;
    const parts=[body];
    for(const s of [-1,1]){
      parts.push(M.beam(1,.01,.44*s,1.87,-.08,.69*s,.185,back,.69),
        M.beam(1.87,-.08,.69*s,2,.17,.72*s,.118,belly,.72),
        M.beam(.97,.02,.59*s,.99,.02,.68*s,.13,"#061630",.72));
      polygon(g,[[1.32,-.14,0],[1,-.22,s*.54],[-.85,-.155,s*.32],[-1.43,-.12,0]],belly);
    }
    parts.push(M.beam(-1.52,0,0,-3.84,.13,0,.052,back,.61));
    const wing=M.geometry();
    for(let j=0;j<12;j++){
      const rib=(k,t)=>{
        const u=k/12;
        return [(.99-1.61*u**1.6)*(1-t)+(-1.5+1.74*u-1.02*u*u)*t,.19*Math.sin(t*pi)*(1-u)-.3*u*u,.26+3.65*u];
      };
      for(let k=0;k<4;k++)polygon(wing,[rib(j,k/4),rib(j+1,k/4),rib(j+1,(k+1)/4),rib(j,(k+1)/4)],
        !k && j<5?"#5d9da9":k===3?"#265078":back,.71);
    }
    return {body:pack(M.merge(g,...parts)),wing:pack(wing)};
  };
  // `den` false builds the same sea round any other glass (Cold Storj's cave, keep-storj-cave.js): no volcano, none
  // of the Ember Den's own landings, ledges or channel, and the schools kept over `clear` (a box: x0, x1, z0, z1, and
  // the depth `y` they rise to over it) where a way in runs under the sea.
  // `still` is Cold Storj's: the water alone, its floor its own (keep-graves.js).
  const buildSteps=function* (add,lite,slice,{west,east,rear,front,den=true,clear=null,still=false}) {
    const rand=BL.math.mulberry32(36704),cx=(west+east)/2,cz=(rear+front)/2;
    const lid=add(makeCanopy(lite,cx,cz,den,still),0,-.12,0);
    lid.rotation.x=-pi/2;
    if(lite)lid.depthBias=10;
    const a=(east-west)/2,b=(front-rear)/2,blue=water(still?1:0),landing=den?BL.pokerGalleryLifts.front:-Infinity;
    // Extend the south backdrop beyond the crater. The side sheets grow
    // only at that end so the north wall stays by the vault windows.
    const stretch=112/84,southReach=den?BL.pokerAquarium.farBank-cz:84;
    const shift=(southReach-84)/2;
    for(let j=0;j<4;j++){
      const angle=j*pi/2;
      const x=cx-112*Math.sin(angle),z=cz-(j===2?southReach:84)*Math.cos(angle);
      const south=den && j===2?volcanicWater():null;
      const wall=add(south || blue,x,-11.65,z,angle);
      if(j%2){
        wall.position.z+=shift;
        wall.scale.x=1+shift/84;
      }else wall.scale.x=stretch;
    }
    yield* BL.buildTasks.pause(slice);
    const gardens=[],shoals=[],animals=[],rays=manta();
    if(!still)for(let j=0;j<8;j++){
      gardens.push(garden(j%4,lite || j>=4,rand,j>=4));
      if(j<4)shoals.push(fish(j,lite));
      yield* BL.buildTasks.pause(slice);
    }
    if(!still)for(let side=0;side<4;side++){
      const sign=side<2?1:-1,span=side%2?b:a;
      // Keep a channel for the blue whale outside the near banks.
      for(let row=0;row<2;row++){
        const n=lite?4:row?8:5;
        for(let j=0;j<n;j++){
          const along=span*(2*(j+.15+.7*rand())/n-1);
          const offset=(side%2?a:b)+(row?34+rand()*5:(side===2?8:6)+rand()*3);
          const x=cx+(side%2?sign*offset:along),z=cz+(side%2?along:sign*offset);
          // Keep the full radius of the near coral beds outside the glass.
          if(den && !row && z<rear && Math.abs(x-cx)>22)continue;
          if(!row && side%2 && z<landing+7)continue;
          const height=row?-12-rand()*16:-20-rand()*8;
          if(den && (!row && (Math.abs(along)<4 || side%2 && Math.abs(z)<13) || side===0 && (row || Math.abs(along)<14)))continue;
          // None in the rock round the way in.
          if(clear && x>clear.x0-6 && x<clear.x1+6 && z>clear.z0-6 && z<clear.z1+6)continue;
          const size=row?1.4+rand()*.76:.93+rand()*.43;
          const node=add(gardens[4*row+(side+j+row)%4],x,height,z,rand()*tau,size,size);
          node.scale.y=size;
        }
      }
      yield* BL.buildTasks.pause(slice);
    }
    // Continue the eastern reef along the crabs' paths. Each garden
    // has a bare central rock with the fans and kelp around its edge.
    if(den)for(let j=0;j<3;j++){
      const size=j%2?.75:1.03;
      const bed=add(gardens[j%4],east+6+(j%2)*2,-28.6+1.5*Math.cos(j*1.63),6*j-12,j,size,size);
      bed.scale.y=size;
    }
    if(den){
      let ledge=0;
      for(const [x,z] of BL.pokerOceanModels.crabLedges)add(gardens[ledge++],x,-27.98,z);
      // Coral and basalt continue into the deeper water west and south.
      add(gardens[5],-48,-26,0);
      add(gardens[6],-13,-42,67);
      add(gardens[7],1,-42,67);
    }
    // Reuse the shallow coral shelves in the view through each cabin.
    if(den)for(const side of [-1,1])for(let j=0;j<3;j++){
      const q=32+j*6.3,x=side<0?-12-q:q;
      add(gardens[j],x,-12-j*5.9,-53-j%2*2,j*1.9);
    }
    const snow=[];
    if(!lite)for(let j=0;j<4;j++){
      // Each cloud spans 38 m and drifts up to 6 m towards the glass.
      const angle=j*pi/2,d=j===0?b+14:(j%2?a:b)+8.5;
      const centre=den && j%2?landing+39:cz;
      for(const u of [-19,19])snow.push(add(marineSnow(),cx-d*Math.sin(angle)+u*Math.cos(angle),0,
        centre-d*Math.cos(angle)-u*Math.sin(angle),angle));
    }
    // Each school follows the same rounded rectangle at its own offset,
    // with a small vertical travelling wave passing through its ranks.
    const stock=(g,offset,start,y,speed,size,winged=false)=>{
      const node=add(g,0,0,0,0,size,size);node.scale.y=size;
      const wings=winged?[add(rays.wing,0,0,0,0,size,size),add(rays.wing,0,0,0,0,size,-size)]:null;
      if(wings)for(const w of wings)w.scale.y=size;
      const arc=pi*offset/2,lap=4*(a+b+arc);
      const bell=!lite && g===jelly(),school=!lite && g===silversides();
      animals.push({node,wings,bell,school,offset,start,arc,lap,y,speed,phase:rand()*tau});
    };
    if(!still){
      for(let j=0;j<(lite?9:24);j++){
        const offset=1.9+j%3*.94,start=j*38+27,speed=(j%2?-1:1)*(.88+rand()*.96),y=-6.4-(j*4.63)%18.7;
        for(let i=0;i<(lite?5:14);i++){
          const u=rand()-.5;
          stock(shoals[j%4],offset+rand()*1.6,start+u*14,y+u*1.7+rand()*2.1-1,speed,.46+rand()*.98);
        }
      }
      for(let i=0;i<5;i++)stock(rays.body,12,31+82*i,-10.7-i%3*5.4,1.75,i%2?.83:1.23,true);
      if(!lite)for(let j=0;j<11;j++)stock(silversides(),18+j%3*2,24+j*37,-24.3+j%5*3,1.6,1);
      if(!lite)for(let j=0;j<6;j++)for(let k=0;k<3;k++){
        stock(jelly(),6.7+k*.86,14+j*56+k*2.2,-12.2-j%2*10.6+Math.sin(k*4)*1.7,.31,1.06-k*.2);
      }
    }
    // A second current, above the reef under the east suite windows.
    const bells=[];
    for(let j=0;j<(still?0:lite?4:11);j++){
      const r=j===0?2.25:.63+.64*rand();
      bells.push(add(jelly(),east+4+j%4*1.4,0,(den?0:cz)+(j?j*2.24-12:2),0,r,r));
    }
    const update=(time,calm,scatter,sharks,above=false)=>{
      // The underside of the water is a backdrop only for eyes below it.
      const t=calm?0:time;
      lid.visible=!above;
      if(lite && !above){
        const rect=lid.geometry.imageSurface.rect;
        rect[0]=cx-rect[2]/2+1.7*Math.sin(.48*t);
        lid.glow=.84+.07*Math.sin(.72*t);
      }
      for(let i=0;i<bells.length;i++){
        const bell=bells[i],u=t*.52+i*2.4;
        bell.position.y=-7.1+2.3*Math.sin(u*.48);
        bell.scale.y=bell.scale.x*(1+.12*Math.sin(u*2.8));
        bell.rotation.y=.4*Math.sin(u*.34);bell.glow=.93+.28*Math.sin(u*2.8);
      }
      for(let i=0;i<snow.length;i++)snow[i].position.y=.64*Math.sin(.34*t+i);
      for(let i=0;i<animals.length;i++){
        const animal=animals[i];
        const {node,wings,bell,school,offset:r,arc,lap,start,speed,y,phase}=animal;
        let u=((start+t*speed)%lap+lap)%lap;
        const sign=u>=lap/2?-1:1;
        if(sign===-1)u-=lap/2;
        let x,z,angle;
        if(u<2*a){x=u-a;z=b+r;angle=0;}
        else if((u-=2*a)<arc){angle=u/r;x=a+r*Math.sin(angle);z=b+r*Math.cos(angle);}
        else if((u-=arc)<2*b){x=a+r;z=b-u;angle=pi/2;}
        else{angle=pi/2+(u-2*b)/r;x=a+r*Math.sin(angle);z=-b+r*Math.cos(angle);}
        const p=node.position,rot=node.rotation;
        p.x=cx+sign*x;p.z=cz+sign*z;p.y=y+scatter*2.6*Math.sin(phase)+.54*Math.sin(.49*t+start*.21)+.24*Math.cos(phase+t);
        rot.y=angle+(sign*speed<0?pi:0);
        // Reach the outer lane before the leading fins reach either landing.
        if(p.z<landing+19 && r<28){
          const q=Math.min(1,(landing+19-p.z)/14);
          const ease=q*q*(3-2*q);
          p.x+=(p.x-cx)/a*Math.max(0,26-r)*ease;
          // Clear the outside wall before turning behind the shaft.
          const back=Math.min(1,Math.max(0,(rear+13-p.z)/13));
          p.z-=Math.max(0,24-r)*back*back*(3-2*back);
        }
        // Split schools above and below the nearest hammerhead. Evaluate
        // from the undisturbed lane so the two streams rejoin without drift.
        if(!calm && !wings && !bell && p.z>front && p.y< -9){
          let pressure=0;
          for(let j=0;j<sharks.length;j++){
            const q=sharks[j].body.position,dx=p.x-q.x,dy=p.y-q.y,dz=p.z-q.z;
            pressure=Math.max(pressure,1-(dx*dx+dy*dy+dz*dz)/100);
          }
          const flee=pressure*pressure*(3-2*pressure);
          p.y+=(i%2?3.1:-3.1)*flee;
          rot.z=(i%2?.31:-.31)*flee*Math.sin(t*2+phase);
        }else if(!wings && !bell)rot.z=0;
        // Apply after both scatter and flight so neither can push a school
        // back into the basalt. The detached wings inherit the same depth.
        if(den)p.y=BL.pokerOceanModels.channelY(p.y,p.z);
        else if(clear){
          // Eased up over the last 6 m before the box, so no school jumps.
          const inside=Math.min(p.x-clear.x0,clear.x1-p.x,p.z-clear.z0,clear.z1-p.z);
          if(inside>-6 && p.y<clear.y){const q=Math.min(1,(inside+6)/6);p.y+=(clear.y-p.y)*q*q*(3-2*q);}
        }
        if(wings){
          const flap=.38*Math.sin(t*1.48+phase)+.12;
          for(let k=0;k<2;k++){
            const w=wings[k];w.position.x=p.x;w.position.y=p.y;w.position.z=p.z;
            w.rotation.y=rot.y;w.rotation.x=k?flap:-flap;
          }
        }else if(bell){
          node.scale.y=node.scale.x*(1+.12*Math.sin(phase+t*2.1));
        }else if(!school)rot.y+=.14*Math.sin(t*6+phase);
      }
    };
    return {update,lid};
  };
  BL.pokerReef=Object.freeze({buildSteps,makeCanopy});
})();
