// Dressing stays inside the existing suite footprints. Room order follows
// the four persistent door numbers, west then east on each gallery.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI,tau=2*pi;
  const brass="#e4ab5b",ivory="#ffedbd",oak="#542f2b",ink="#091629";
  const rooms=[
    {title:"The Leviathan",wall:"#102d49",silk:"#21557a",light:"#92f3ff",trim:"#edcf9e",lamp:[1.36,2.14,2.64]},
    {title:"The Abyss",wall:"#14112e",silk:"#4a3780",light:"#68fff3",trim:"#aa9ff2",lamp:[1.38,1.04,2.85]},
    {title:"The Sunken Crown",wall:"#431a25",silk:"#953444",light:"#ffd472",trim:"#edaa50",lamp:[2.78,1.46,.62]},
    {title:"Coral Palace",wall:"#0c3939",silk:"#087365",light:"#ff9982",trim:"#ffd5a5",lamp:[1.25,2.46,1.85]}
  ];
  const pack=g=>{g.castShadow=false;return BL.pokerMarble.staticMesh(g);};
  const box=(x,y,z,w,h,d,color,emissive=.48)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const bead=(x,y,z,r,c,e=.86)=>M.moved(M.lathe({segments:7,profile:[[0,-r],[r,0],[0,r]],color:c,emissive:e}),x,y,z);
  const bar=(a,b,w,c,e=.63)=>M.beam(...a,...b,w,c,e);
  // The four crests are drawn with the same leadwork as the public windows.
  // Their silhouettes repeat on the chair backs and on the table felt.
  const crest=(p,id,t)=>{
    const {pane,stroke,gem,ring}=p;
    const line=(a,b,w,z,c)=>stroke(a,b,w,z,c,.86);
    if(id===0){
      // Twin flukes rising through foam.
      for(const k of [-1,1]){
        const spine=[[0,.49],[.56,.87],[1.35,1.08],[2.14,1.05],[2.75,1.52]];
        const lip=[[0,-1.52],[.44,-.73],[1.02,-.36],[1.94,.02],[2.75,1.52]];
        for(let j=0;j<4;j++){
          const at=(row,i)=>[k*row[i][0],row[i][1]];
          const a=at(spine,j),b=at(spine,j+1),c=at(lip,j+1),d=at(lip,j);
          pane(.067,j%2?t.light:ivory,.84,a,b,d);
          if(j<3)pane(.068,j%2?"#56b4c8":"#2783a3",.82,b,c,d);
          line(d,c,.058,.073,brass);
        }
        for(let i=0;i<6;i++)gem(k*(.34+i*.31),-.97-.6*Math.cos(.62*i),.045,.18,.08,t.light);
      }
    }else if(id===1){
      // Lantern squid with a pair of curled feeding arms.
      for(const s of [-1,1]){
        for(let j=0;j<4;j++){
          const at=u=>[s*(.33+j*.14+u*(.59+j*.29)+.27*Math.sin(u*7+j)),.15-u*(2.21-j*.17)+.51*Math.sin(u*5+j)];
          for(let i=0;i<14;i++)line(at(i/14),at((i+1)/14),.146-i*.008,.06,j%2?t.trim:t.light);
        }
        pane(.07,t.trim,.87,[0,2.49],[s*1.29,1.32],[s*.81,.76]);
        pane(.072,t.light,.87,[0,2.49],[s*.84,.91],[s*.63,.05],[0,-.34]);
        ring(.39*s,.46,.21,.21,.08,ink,.73,12);
        ring(.42*s,.53,.074,.074,.085,ivory,1,10);
      }
    }else if(id===2){
      // Five points of a jewelled diadem.
      for(let i=-2;i<=2;i++){
        const h=i===0?1.91:i%2?1.18:1.43;
        pane(.066,t.trim,.76,[i*.79-.39,-.75],[i*1.12,h],[i*.79+.39,-.75]);
        gem(i*1.12,h,.135,.19,.073,t.light);
        gem(i*.79,-.96,.16,.19,.08,i%2?"#53ffda":ivory);
      }
      for(const h of [-1.34,-.71])line([-1.96,h],[1.96,h],.15,.084,t.light);
      line([-1.83,-1.6],[1.83,-1.6],.065,.08,brass);
    }else{
      for(let i=-5;i<=5;i++){
        const a=i*.24,r=3.39-.038*i*i;
        const tip=v=>[r*Math.sin(v),r*Math.cos(v)-1.31];
        pane(.063,i%2?t.light:t.trim,.76,[0,-1.31],tip(a-.115),tip(a+.115));
        line([0,-1.31],tip(a),.043,.072,ivory);
        ring(...tip(a),.117,.117,.078,ivory,.93,10);
      }
      ring(0,-1.12,.67,.67,.081,brass,.77,24);
      ring(0,-1.08,.56,.56,.087,ivory,.97,24);
    }
  };
  const wall=(id,t,lite)=>{
    const p=BL.pokerGalleryArt.panel(),{g,pane,stroke,ring,gem}=p,parts=[g],n=lite?32:72;
    const point=(a,r)=>[r*Math.sin(a),r*Math.cos(a)];
    for(let j=0;j<n;j++){
      const a=j*tau/n,b=(j+1)*tau/n;
      pane(.006,j%2?t.silk:t.wall,.62,[0,0],point(a,4.18),point(b,4.18));
      if(j%2===0)gem(...point(a,3.61),.083,.127,.037,t.light);
    }
    for(const [r,w,z,c] of [[4.27,.14,.015,brass],[4.06,.055,.021,t.light],[3.83,.087,.022,t.trim],
      [3.4,.06,.027,brass],[3.27,3.27,.033,ink],[3.18,.046,.042,t.trim]])ring(0,0,r,w,z,c,.69,n);
    crest(p,id,t);
    for(const side of [-1,1]){
      for(let i=0;i<9;i++){
        const a=pi*(.19+i*.072);
        stroke([side*4.33*Math.sin(a),4.33*Math.cos(a)],[side*(5.28+.12*Math.sin(a)),5.04*Math.cos(a)],.049,.026,t.trim);
      }
      const x=side*6.76;
      for(let j=-4;j<=4;j++){
        const h=8.42-.17*j*j;
        parts.push(box(x+j*.29,0,.014,.268,h,.075,j%2?t.wall:t.silk));
        parts.push(box(x+j*.29,0,.073,.037,h-.14,.054,t.trim));
        gem(x+j*.29,h*.5,.128,.19,.093,t.light);
      }
      for(const h of [-1,1])parts.push(box(x,h*1.2,.097,1.16,.16,.14,brass));
      for(let i=-2;i<=2;i++)parts.push(box(x+.178*i,0,.088,.138,2.17,.152,i%2?t.light:ivory,.94));
      for(let j=0;j<9;j++){
        const x=side*(j+.5)*.91;
        parts.push(box(x,-5.02,0,.79,1.31,.097,t.silk));
        gem(x,-5.04,.22,.43,.062,t.trim,.69);
      }
    }
    for(const y of [-5.86,-4.39,4.4,5.84]){
      parts.push(box(0,y,.019,16.97,.112,.141,brass),box(0,y+.115,.015,16.97,.046,.1,t.trim));
    }
    return pack(M.merge(...parts));
  };
  const chair=(t,id)=>{
    const p=BL.pokerGalleryArt.panel(),parts=[box(0,.39,0,.69,.08,.56,oak),
      box(0,.45,0,.68,.04,.54,t.silk),box(0,.774,-.225,.63,.62,.094,t.silk)];
    for(const k of [-1,1]){
      for(const s of [-1,1])parts.push(bar([k*.32,0,s*.24],[k*.27,.38,s*.21],.063,oak),
        box(k*.313,.051,s*.236,.079,.064,.08,brass));
      parts.push(box(k*.324,.77,-.225,.045,.75,.099,brass),bead(k*.324,1.17,-.225,.065,t.light));
    }
    const top=i=>[i*.107,1.09+(.11-.009*i*i)*(id===1?1.5:1),-.225];
    for(let j=-3;j<3;j++)parts.push(bar(top(j),top(j+1),.061,t.trim));
    crest(p,id,t);
    for(let i=0;i<p.g.verts.length;i+=3){
      p.g.verts[i]*=-.093;p.g.verts[i+1]=.802+p.g.verts[i+1]*.093;p.g.verts[i+2]=-.277-.12*p.g.verts[i+2];
    }
    // Turning the crest about Y keeps its front facing the aisle.
    return pack(M.merge(p.g,...parts));
  };
  const carpet=(id,t,lite)=>{
    const {g,pane,gem,stroke,ring}=BL.pokerGalleryArt.panel();
    for(const [w,z,c] of [[7.62,.009,oak],[7.49,.012,brass],[7.4,.015,t.wall],[6.68,.019,t.trim],[6.59,.022,t.silk]]){
      pane(z,c,.42,[-w,-w],[w,-w],[w,w],[-w,w]);
    }
    const n=lite?32:64;
    for(let i=0;i<n;i++){
      const a=i*tau/n,b=(i+1)*tau/n;
      const ray=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
      const r=5.41+.75*Math.cos((4+id*2)*a);
      pane(.025,i%2?t.wall:t.silk,.48,ray(a,2.6),ray(a,r),ray(b,2.6));
      stroke(ray(a,4.27),ray(a,r),.047,.03,t.trim,.53);
    }
    for(const [r,w,c] of [[4.41,.084,t.trim],[4.19,.23,t.wall],[3.77,.052,brass]])ring(0,0,r,w,.034,c,.53,n);
    for(const s of [-1,1])for(let j=-8;j<=8;j++){
      gem(j*.83,s*7.02,.38,.21,.026,j%2?t.silk:t.light,.58);
      gem(s*7.02,j*.83,.21,.38,.026,j%2?t.silk:t.light,.58);
    }
    return pack(M.turnedX(g,-pi/2));
  };
  // Suspended from the vault. Whalebone hoops, crystalline drops, ship's
  // wheels and branching coral have distinct profiles from the doorway.
  const canopy=(id,t,lite)=>{
    const parts=[],n=lite?10:18;
    const point=(i,r,y)=>[r*Math.sin(i*tau/n),y,r*Math.cos(i*tau/n)];
    for(let j=0;j<n;j++){
      const a=point(j,4.11,6.05),b=point(j+1,4.11,6.05);
      parts.push(bar(a,b,.142,brass),bar(point(j,4.14,6.24),point(j+1,4.14,6.24),.048,t.light,.93));
      const rib=u=>point(j+u*(id===1?1.46:0),4.1+3.84*u,6.12+5.79*Math.sin(u*pi/2));
      for(let k=0;k<6;k++)parts.push(bar(rib(k/6),rib((k+1)/6),id===0?.22:.108,id===0?ivory:t.trim));
      if(id===0){
        const lower=point(j,3.84,4.85);
        parts.push(bar(a,lower,.119,t.trim),bar(lower,point(j+.5,3.27,4.32),.077,t.light));
      }else if(id===1){
        const h=3.99+.69*Math.cos(j*2.31);
        const end=point(j,4.11,h);
        parts.push(bar(a,end,.035,brass),bead(...end,.18,t.light));
        for(const k of [-1,1])parts.push(bar(point(j+k*.24,4.11,5),end,.073,t.trim));
      }else if(id===2){
        const v=point(j,4.11,5.21);
        parts.push(bar(a,v,.128,oak),bar(v,point(j,4.11,4.78),.11,brass),bead(...v,.19,t.light));
        for(const k of [-1,1])parts.push(bar(v,point(j+k*.5,4.11,5.6),.045,t.light));
      }else{
        const v=point(j+.13,4.21,5.45);
        parts.push(bar(a,v,.133,t.light));
        for(const k of [-1,1]){
          const tip=point(j+k*.32,4.28,4.9+.15*k);
          parts.push(bar(v,tip,.096,t.light),bead(...tip,.133,ivory));
        }
      }
    }
    return pack(M.merge(...parts));
  };
  const buildSteps=function* (add,lite,slice,q,id){
    const t=rooms[id],{x,y,sign}=q,chairGeo=chair(t,id);
    add(carpet(id,t,lite),x,y);
    const thread=BL.pokerGalleryArt.panel();
    crest(thread,id,t);
    const felt=thread.g;
    for(let i=0;i<felt.verts.length;i+=3){
      felt.verts[i]*=.087;felt.verts[i+1]*=.125;felt.verts[i+2]*=.036;
    }
    for(const [r,w,h,c] of [[.94,.011,0,t.trim],[.91,.004,0,ivory]])thread.ring(0,0,r,w,h,c,.68,lite?28:56);
    add(pack(M.turnedX(felt,-pi/2)),x,y+BL.pokerModels.FELT_Y+.005,0,0,BL.pokerModels.FELT_A,BL.pokerModels.FELT_B);
    for(const seat of BL.pokerModels.SEATS)add(chairGeo,x+seat.tuckX,y,seat.tuckZ,seat.yaw);
    yield* BL.buildTasks.pause(slice);
    const art=wall(id,t,lite);
    for(const k of [-1,1])add(art,x+sign*.19,y+6.12,k*11.8,k>0?pi:0);
    yield* BL.buildTasks.pause(slice);
    add(canopy(id,t,lite),x,y);
    yield* BL.buildTasks.pause(slice);
  };
  BL.pokerSuiteArt=Object.freeze({rooms,buildSteps});
})();
