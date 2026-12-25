// Additive Mediterranean pieces in the existing shared dressing kit.
// All geometry is opaque, cached and instanced by the DSB placement owner.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,cache=BL.models.scopedMap();
  const coastal=kind=>{
    if(cache.has(kind))return cache.get(kind);
    const simple=kind.endsWith("-low"),shape=simple?kind.slice(0,-4):kind;
    const parts=[],stone="#d8ccb0",blue="#376e9a",wood="#94704a",rope="#c1a47a",leaf="#637851";
    const box=(x,y,z,w,h,d,color,rz=0)=>{const g=M.box({w,h,d,color,emissive:color==="#ffd18a"||color==="#eebd77"?1:0});if(rz)M.turnedZ(g,rz);parts.push(M.moved(g,x,y,z));};
    const beam=(a,b,w,color)=>parts.push(M.beam(...a,...b,w,color));
    if(shape==="flowerbox"||shape==="vine"||kind==="agave"||kind==="herbs"){
      // PROTOTYPE: cartoon foliage from the island's own kit in place of cube chains.
      const H=BL.hubModels,T=l=>l.map(BL.math.hexToRgb),rand=BL.math.mulberry32(BL.math.fnv1a(kind));
      const GREEN=T(["#3f6a35","#528243","#689a52","#82b266"]),BRACT=T(["#96205f","#bb2f7b","#d94d98","#ee7fb6"]),RED=T(["#a8261f","#c8362c","#e04c3c","#f47a62"]);
      const g={verts:[],faces:[],lines:[],normals:[]};
      if(shape==="flowerbox"){
        H.flatInto(g,M.bevelBox({w:1.5,h:.28,d:.46,color:"#3f72a0",bevel:.05,offset:{x:0,y:.14,z:0}}));
        for(let j=0;j<(simple?2:3);j++){const x=(j-(simple?.5:1))*.5;H.puff(g,x,.42,.02,.3,.2,.24,GREEN,rand,simple?3:4,6);H.puff(g,x+.08,.53,.1,.17,.13,.14,j%2?BRACT:RED,rand,3,5,1);}
      }else if(shape==="vine"){
        H.limb(g,0,0,0,.06,1.7,0,.045,.03,4,T(["#6c5e4b"])[0]);H.limb(g,.06,1.7,0,-.1,3.3,0,.03,.02,4,T(["#6c5e4b"])[0]);H.padNormals(g);
        for(let j=0;j<(simple?4:8);j++){const i=simple?j*2:j,x=Math.sin(i*2.4)*.55,y=.5+i*.38,z=.12+Math.cos(i*2.4)*.08;H.puff(g,x,y,z,.42,.3,.2,i%3?BRACT:GREEN,rand,simple?3:4,simple?5:7);if(!simple)H.puff(g,x+.2,y+.16,z+.08,.2,.16,.13,BRACT,rand,3,5,1);}
      }else if(kind==="agave"){
        const A=T(["#4d7763","#6f9a85"]);
        for(let i=0;i<11;i++){const a=i*2.4,up=.35+(i%4)*.22,l=Math.hypot(Math.cos(a),up,Math.sin(a));H.pointedLeaf(g,0,.04,0,Math.cos(a)/l,up/l,Math.sin(a)/l,-Math.sin(a),0,Math.cos(a),0,1,0,.62+(i%3)*.1,A[1],A[0]);}
      }else{
        const S=T(["#5b6c45","#738456","#8d9c6b","#a8b584"]);
        H.puff(g,0,.16,0,.3,.24,.28,S,rand,4,7);H.puff(g,.22,.12,.12,.2,.18,.18,S,rand,3,6);
        for(let i=0;i<3;i++){const a=i*2.1;H.flower(g,Math.cos(a)*.16,.38,Math.sin(a)*.16,Math.cos(a)*.3,.9,Math.sin(a)*.3,BL.math.hexToRgb("#9a78c6"),BL.math.hexToRgb("#f1d44c"),.055,rand);}
      }
      for(let i=1;i<g.verts.length;i+=3)if(g.verts[i]<0)g.verts[i]=0;
      H.padNormals(g);g.normals=Float32Array.from(g.normals);g.castShadow=false;cache.set(kind,g);return g;
    }else if(kind==="lantern"||kind==="glass"){
      if(kind==="glass")box(0,.52,0,.23,.35,.23,"#ffd18a");
      else{
        box(0,.13,0,.4,.26,.4,stone);box(0,.3,0,.34,.09,.34,"#5b4a36");box(0,.75,0,.42,.12,.42,"#5b4a36");
        for(const x of [-.15,.15])for(const z of [-.15,.15])box(x,.52,z,.045,.42,.045,"#584530");
        beam([-.08,.84,0],[0,.96,0],.045,wood);beam([0,.96,0],[.08,.84,0],.045,wood);
      }
    }else if(kind==="shop-door"||kind==="blue-door"||kind==="green-door"){
      // The existing door is the backboard. A glazed transom and a brass pull
      // distinguish an open business from the closed louvres on the houses.
      const open=kind==="shop-door",green=kind==="green-door";
      const paint=green?"#398079":open?"#2868a4":"#406fa0",dark=green?"#184741":"#143b61";
      box(0,1.11,0,1.11,2.2,.03,dark);
      for(const side of [-1,1]){
        box(side*.487,1.12,.024,.123,2.15,.045,paint);
        box(side*.218,.73,.024,.385,.54,.041,paint);
      }
      for(const y of [.36,1.09,2.135])box(0,y,.027,.86,.116,.045,paint);
      if(open){
        box(0,1.61,.02,.816,.9,.02,"#eebd77");
        box(0,1.61,.046,.047,.94,.04,dark);
        box(0,1.7,.046,.84,.045,.04,dark);
        box(.38,1.07,.08,.058,.29,.06,"#9c6233");
        box(.38,1.07,.12,.045,.22,.04,"#ffcd70");
      }else{
        for(let i=0;i<7;i++){
          const slat=M.turnedX(M.box({w:.81,h:.105,d:.042,color:paint}),-.34);
          parts.push(M.moved(slat,0,1.22+i*.13,.037));
        }
        for(const y of [.36,1.09])box(-.36,y,.062,.27,.046,.023,"#273c48");
      }
      for(let i=0;i<parts.length;i++)for(const f of parts[i].faces)f.layer=i;
    }else if(kind==="windowglow"){
      box(0,0,0,.76,.9,.035,"#eebd77");
      box(0,0,.024,.055,.94,.04,"#486877");box(0,0,.024,.8,.055,.04,"#486877");
    }else if(kind==="post"){
      box(0,.5,0,.17,1,.17,wood);
    }else if(kind==="pergola"||kind==="pergolaroof"){
      if(kind==="pergola")for(const x of [-2,2])for(const z of [-1.5,1.5]){box(x,.12,z,.42,.24,.42,stone);box(x,1.48,z,.17,2.96,.17,wood);}
      for(const z of [-1.65,1.65])box(0,3,z,4.6,.24,.2,wood);
      for(let i=0;i<9;i++)box((i-4)*.5,3.17,0,.16,.16,3.6,"#aa8960");
      for(const x of [-2,2])for(const z of [-1.5,1.5])beam([x,2.2,z],[x*.7,3,z],.12,wood);
    }else if(kind==="linen"){
      // Two lengths of sun-bleached cloth with woven borders over a cedar rail.
      for(const side of [-1,1]){
        const x=side*1.08,h=side===1?1.45:1.13,trim=side===1?blue:"#b45845";
        for(let i=0;i<5;i++){
          const u=x+(i-2)*.158,z=i%2?.042:0;
          box(u,h*.5,z,.162,h,.048,i%2?"#eadcbe":"#fff6df");
          for(const y of [h-.22,h-.115])box(u,y,z,.163,.052,.063,trim);
        }
        for(const dx of [-.29,.29])box(x+dx,0,-.04,.052,.17,.15,wood);
      }
    }else if(kind==="shade"){
      for(let i=0;i<7;i++)box((i-3)*.52,3.22,0,.5,.045,2.8,i%2?"#e9dbb9":"#c4ae83");
    }else if(kind==="parasol"){
      box(0,1.35,0,.1,2.7,.1,wood);
      const canopy=M.lathe({profile:[[.06,2.64],[1.5,2.13],[1.5,2.27],[.8,2.59],[.06,2.76]],segments:24,color:"#fff0bf"});
      const coral=BL.math.hexToRgb("#f54b55");
      for(let i=0;i<canopy.faces.length;i++)if(i%4<2)canopy.faces[i].color=coral;
      parts.push(canopy,M.lathe({profile:[[.09,2.65],[.09,2.81],[0,2.9]],color:"#ffbf38"}));
      for(let i=0;i<12;i++){const a=i*Math.PI/6;beam([0,2.62,0],[Math.cos(a)*1.48,2.1,Math.sin(a)*1.48],.04,"#985331");}
    }else if(kind==="lounger"){
      for(const x of [-.35,.35])for(const z of [-.72,.72])box(x,.18,z,.09,.36,.09,wood);
      box(0,.4,0,.85,.15,1.85,wood);box(0,.51,.1,.73,.09,1.44,blue);
      const back=M.box({w:.74,h:.12,d:.66,color:"#e5d6b2"});M.turnedX(back,.48);parts.push(M.moved(back,0,.66,-.7));
      for(const x of [-.4,.4])box(x,.61,.05,.075,.06,.9,wood);
      box(0,.57,.35,.74,.035,.16,"#e7dabe");
    }else if(kind==="ropepost"){
      box(0,.6,0,.16,1.2,.16,wood);box(0,.08,0,.35,.16,.35,stone);box(0,1.05,0,.24,.13,.24,rope);
    }else if(kind==="rope"){
      for(let i=0;i<8;i++)beam([i/8-.5,.94-.2*Math.sin(i/8*Math.PI),0],[(i+1)/8-.5,.94-.2*Math.sin((i+1)/8*Math.PI),0],.045,rope);
    }else if(kind==="coil"){
      for(let j=0;j<3;j++)for(let i=0;i<12;i++){
        const a=i*Math.PI/6,b=(i+1)*Math.PI/6,r=.24+j*.075;
        beam([Math.cos(a)*r,.055+j*.02,Math.sin(a)*r],[Math.cos(b)*r,.055+j*.02,Math.sin(b)*r],.055,rope);
      }
    }else if(kind==="fishing"){
      box(0,.23,0,1,.46,.65,"#608084");
      for(let i=0;i<5;i++){box((i-2)*.18,.48,0,.1,.09,.6,stone);box((i-2)*.18,.52,.1,.18,.08,.08,"#a8bfc0");}
      box(.38,.64,-.1,.16,.32,.16,"#cb9865");
    }else if(kind==="netrack"){
      for(const x of [-.9,.9])box(x,.95,0,.09,1.9,.09,wood);
      box(0,1.85,0,2,.08,.09,wood);
      for(let i=0;i<11;i++)beam([(i-5)*.16,.4+(i%2)*.07,.07],[(i-5)*.16,1.78,.03],.025,rope);
      for(let i=0;i<8;i++)beam([-.84,.48+i*.16,.07],[.84,.53+i*.16,.03],.025,rope);
      for(const x of [-.72,-.24,.24,.72])box(x,.42,.06,.1,.2,.11,"#3b717c");
    }else if(kind==="fender"){
      box(0,.48,0,.25,.96,.23,"#e9ddbc");box(0,.96,0,.14,.12,.14,blue);
    }else if(kind==="boat"){
      // Carvel hull with a rising sheer, painted strakes and a varnished gunwale.
      const hull=M.geometry(),stations=[[-1.95,.04,.22],[-1.45,.56,.1],[-.81,.83,.03],[0,.91,0],[.93,.85,.02],[1.72,.64,.09]];
      const rails=stations.map(([z,w,rise])=>[[-.62,-.21],[.62,-.21],[.98,.23],[1,.32],[1,.6],[1.04,.64],[1.04,.72],[-1.04,.72],[-1.04,.64],[-1,.6],[-1,.32],[-.98,.23]].map(([k,y])=>M.pushVert(hull,w*k,y+rise,z)));
      const paint=["#623328","#f0e5c9","#bf5733","#285c8c","#e7c692","#bc8049","#bd8b53","#bc8049","#e7c692","#285c8c","#bf5733","#f0e5c9"].map(BL.math.hexToRgb);
      for(let i=1;i<rails.length;i++)for(let j=0;j<paint.length;j++){
        const a=rails[i-1],b=rails[i],k=(j+1)%paint.length;
        M.face(hull,[a[j],a[k],b[k],b[j]],paint[j]);
      }
      M.face(hull,rails[0].slice().reverse(),paint[3]);M.face(hull,rails.at(-1),paint[3]);parts.push(hull);
      box(0,.99,.58,1.02,.54,.93,stone);box(0,1.18,.58,1.045,.29,.95,"#254759");
      for(const side of [-1,1]){
        for(const z of [.115,.58,1.045])box(side*.515,1.18,z,.06,.34,.065,stone);
        box(0,1.18,.58+side*.47,.055,.34,.055,stone);
        box(side*.66,.839,-.81,.19,.15,.27,wood);
      }
      parts.push(M.bevelBox({w:1.33,h:.15,d:1.23,bevel:.05,color:blue,offset:{y:1.39,z:.58}}));
      box(0,1.58,-.49,.074,1.75,.074,wood);box(0,2.43,-.49,.11,.1,.11,"#cb943f");
      beam([0,2.32,-.49],[0,.94,-1.9],.025,rope);
      for(let i=0;i<2;i++)parts.push(M.moved(M.torus(.21+i*.047,.026,rope,0,12,4),0,.825,-1.14));
      for(const part of parts)for(const f of part.faces)f.emissive=.26;
    }else if(kind==="wall"){
      for(let j=0;j<3;j++)for(let i=0;i<3;i++)box((i-1)*.55+(j%2)*.08,.13+j*.25,0,.52,.24,.43,j%2?"#c7bda5":stone);
      box(0,.8,0,1.85,.14,.53,"#ece1c7");
    }else if(kind==="column"||kind==="broken"){
      box(0,.14,0,1.35,.28,1.35,stone);box(0,.37,0,1.06,.18,1.06,"#eee0bf");
      const h=kind==="column"?3.15:1.22;
      box(0,.48+h/2,0,.63,h,.63,"#d0c2a3");
      for(let i=0;i<8;i++){const a=i*Math.PI/4;box(Math.cos(a)*.34,.48+h/2,Math.sin(a)*.34,.12,h,.12,i%2?stone:"#eee0bf");}
      if(kind==="column"){box(0,h+.58,0,1.02,.2,1.02,stone);box(0,h+.78,0,1.2,.2,1.2,"#eee0bf");}
      else{box(.08,h+.5,0,.52,.25,.63,"#bdaf92");box(-.23,h+.44,.09,.2,.12,.39,stone);}
    }else if(kind==="lintel"){
      box(0,0,0,1,.7,1.06,stone);box(0,.35,0,1.07,.13,1.22,"#eee0bf");
      for(let i=0;i<5;i++)box((i-2)*.18,0,.54,.065,.4,.04,"#ac9e83");
    }else if(kind==="fragment"){
      box(0,.2,0,1.05,.4,.65,"#d4c7a8");box(-.12,.48,.06,.6,.2,.45,"#eee0bf");
    }else if(kind==="paving"){
      // Hand-cut flags with a lime outline. Each fan lies in the same plane
      // as its joint so distant lanes never flicker between two surfaces.
      const g=M.geometry(),lime=BL.math.hexToRgb("#fbf4dc");
      const flag=(x,z,color,outline)=>{
        const rim=[],core=[];
        for(const [dx,dz] of outline){
          rim.push(M.pushVert(g,x+dx,.007,z+dz));
          core.push(M.pushVert(g,x+dx*.89,.007,z+dz*.89));
        }
        const center=M.pushVert(g,x,.007,z),stoneColor=BL.math.hexToRgb(color);
        for(let i=0;i<rim.length;i++){
          const j=(i+1)%rim.length;
          M.face(g,[center,core[i],core[j]],stoneColor);
          M.face(g,[rim[i],rim[j],core[j],core[i]],lime);
        }
      };
      flag(-.29,-.22,"#b8b2a4",[[-.28,-.21],[-.26,.17],[.13,.22],[.27,.04],[.21,-.25],[-.13,-.27]]);
      flag(.26,-.24,"#bfb8a6",[[-.29,-.23],[-.25,.06],[.03,.22],[.29,.15],[.26,-.2]]);
      flag(-.31,.23,"#c9bdab",[[-.24,-.25],[-.27,.16],[-.09,.26],[.24,.19],[.19,-.2]]);
      flag(.22,.17,"#aaaca4",[[-.2,-.30],[-.31,-.15],[-.24,.26],[.21,.32],[.36,.13],[.34,-.23],[.06,-.16]]);
      parts.push(g);
    }else if(kind==="mosaic"){
      for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++)box(x*.2,.012,z*.2,.18,.024,.18,(x+z)%2?blue:stone);
    }else throw new Error(`Unknown coastal dressing: ${kind}`);
    const geometry=M.merge(...parts);geometry.castShadow=false;cache.set(kind,geometry);return geometry;
  };
  BL.dressing.coastal=coastal;
})();
