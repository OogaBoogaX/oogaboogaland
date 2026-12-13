// The Sovereign. Coordinates on the east pier are relative to the last marble slab.
// The train runs towards -Z. Its walkable aisle uses the carriage frame (see poker-journey).
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, S=BL.scene, pi=Math.PI, edge=BL.pokerTerrace.outer(0), cab=210;
  const iron="#171c22", blue="#173436", copper="#905537", gold="#c89a58", wood="#412526",
    red="#56212a", glass="#7dbdb4", fire="#f79b49", cream="#f4dcab";
  const engines=["Block header","Proof of work","Difficulty","Halving","Full node"];
  const prompts=["CHANGE A NUMBER","BEAT THE TARGET","ADJUST THE ODDS","HALVE NEW BTC","CHECK THE REWARD"];
  const cars=["The Sovereign","Treasury","Interest","Entitlements","Healthcare","Defense","Federal Reserve",
    "Bond market","Tax office","Parliament","Dining car","Observation","The last car"];
  const box=(x,y,z,w,h,d,color,emissive=.28)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const beam=(x,y,z,a,b,c,w,color=gold,e=.31)=>M.beam(x,y,z,a,b,c,w,color,e);
  const ring=(x,y,z,r,w,color)=>M.moved(M.turnedX(M.torus(r,w,color,.39,24,6),pi/2),x,y,z);
  const drum=(x,y,z,r,h,color,e=.5,n=12)=>M.moved(M.lathe({profile:[[0,0],[r,0],[r,h],[0,h]],segments:n,color,emissive:e}),x,y,z);
  const mesh=(...parts)=>{
    const g=M.merge(...parts);g.castShadow=false;g.fogPierce=.78;
    return BL.pokerMarble.staticMesh(g);
  };
  const add=(parent,geometry,x=0,y=0,z=0,yaw=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});n.rotation.y=yaw;n.glow=1;S.addChild(parent,n);return n;
  };
  // The east gallery shares the casino's marble and the west crossing's lanterns.
  // Aisles use one repeating woven panel and one painted medallion per design.
  const panel=(w,h,width,height,paint,alpha=false)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.85});
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    paint(canvas.getContext("2d"),width,height);
    g.imageSurface={canvas,rect:[-w/2,-h/2,w,h],smooth:true,version:1};
    if(alpha){g.imageSurface.blend="alpha";g.imageSurface.cutout=true;g.imageSurface.fallback=()=>canvas;}
    g.castShadow=false;g.fogPierce=.85;return g;
  };
  const floorPanel=(root,g,x,y,z,yaw=0)=>{
    const n=add(root,g,x,y,z,yaw);n.rotation.x=-pi/2;return n;
  };
  const carpet=(w,d)=>panel(w,d,256,512,(c,W,H)=>{
    const fill=c.createLinearGradient(0,0,W,0);
    for(const [x,color] of [[0,"#211625"],[.15,"#721f2c"],[.5,"#973745"],[.85,"#721f2c"],[1,"#211625"]])fill.addColorStop(x,color);
    c.fillStyle=fill;c.fillRect(0,0,W,H);
    for(let j=0;j<H;j+=2){c.fillStyle=j%6?"#190b1430":"#ffcb8222";c.fillRect(0,j,W,1);}
    for(const x of [6,13,30,35,221,226,243,250]){
      c.fillStyle="#c89454";c.fillRect(x,0,x===13||x===243?3:1,H);
    }
    c.lineWidth=1.5;
    for(let j=0;j<16;j++){
      c.strokeStyle="#e4b56b";
      for(const x of [22,234]){
        c.beginPath();c.moveTo(x,32*j);c.lineTo(x+6,32*j+16);c.lineTo(x,32*j+32);c.lineTo(x-6,32*j+16);c.closePath();c.stroke();
      }
      c.strokeStyle="#ffca794a";c.beginPath();c.moveTo(40,j*32);c.lineTo(128,j*32-56);c.lineTo(216,j*32);c.stroke();
    }
    c.translate(128,256);c.strokeStyle="#eabd6b98";
    for(let i=0;i<16;i++){
      c.rotate(pi/8);c.beginPath();c.moveTo(0,76);c.lineTo(9,31);c.lineTo(0,17);c.lineTo(-9,31);c.closePath();c.stroke();
    }
  });
  // The clock and rose each have one painted master, shared across all diameters.
  const enamel=clock=>M.cached(()=>panel(1,1,512,512,c=>{
    c.translate(256,256);
    const disk=(r,color)=>{c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,2*pi);c.fill();};
    const band=(r,w,color)=>{c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.arc(0,0,r,0,2*pi);c.stroke();};
    const gilt=c.createLinearGradient(-158,-178,158,178);
    for(const [stop,color] of [[0,"#81441d"],[.19,"#f8ce80"],[.34,"#99612a"],[.48,"#fff0bc"],
      [.72,"#b57632"],[.84,"#f2c680"],[1,"#512512"]])gilt.addColorStop(stop,color);
    disk(254,"#301921");disk(251,gilt);disk(243,"#1d151a");disk(238,gilt);disk(231,"#091a23");
    const rand=BL.math.mulberry32(2100);
    if(!clock){
      // Pairs of pointed lancets interlace between the brass tracery and the milled hub.
      const tones=["#20686c","#174655","#723137","#18505d","#207370","#113542"];
      for(let k=0;k<24;k++){
        c.rotate(pi/12);
        const pane=c.createRadialGradient(0,-173,3,0,-166,77);
        pane.addColorStop(0,k%6===0?"#ffbb61":k%3?"#569b93":"#df8348");
        pane.addColorStop(.53,tones[k%6]);pane.addColorStop(1,"#07101b");
        c.fillStyle=pane;c.strokeStyle="#c38e52";c.lineWidth=2;
        c.beginPath();c.moveTo(0,-228);c.bezierCurveTo(41,-191,17,-142,0,-97);
        c.bezierCurveTo(-17,-142,-41,-191,0,-228);c.closePath();c.fill();c.stroke();
        c.beginPath();c.moveTo(0,-201);c.lineTo(13,-165);c.lineTo(0,-124);c.lineTo(-13,-165);
        c.closePath();c.strokeStyle="#171623";c.lineWidth=3;c.stroke();
        c.fillStyle=k%3?"#d8bb7b":"#f8e6ab";c.fillRect(-2,-181,4,33);
        c.beginPath();c.arc(0,-165,5,0,2*pi);c.fill();
        c.rotate(pi/24);c.beginPath();c.arc(0,-211,8,0,2*pi);
        c.fillStyle=k%2?"#ac4d26":"#306872";c.fill();c.strokeStyle="#e2b173";c.lineWidth=2;c.stroke();c.rotate(-pi/24);
      }
      disk(132,gilt);disk(127,"#24161b");disk(115,gilt);disk(110,"#41201b");
      for(let k=0;k<96;k++){
        c.rotate(pi/48);c.fillStyle=k%4?"#c48643":"#fff1c3";c.fillRect(-1.6,-126,3.2,k%4?6:10);
      }
      // The casino floor and chapel share this outline. Its tilt is already
      // baked in, and the two inner contours leave both bowls open.
      disk(106,"#f7931a");
      c.save();c.scale(56,-56);c.beginPath();
      for(const ring of BL.factoryModels.bitcoinOutline()){
        c.moveTo(ring[0][0],ring[0][1]);
        for(let i=1;i<ring.length;i++)c.lineTo(ring[i][0],ring[i][1]);
        c.closePath();
      }
      c.fillStyle="#fff";c.fill("evenodd");c.restore();
    }else{
      const parchment=c.createRadialGradient(-20,-42,5,0,0,231);
      parchment.addColorStop(0,"#fff4d0");parchment.addColorStop(.8,"#f5ce91");parchment.addColorStop(1,"#8e532d");
      disk(231,parchment);
      for(const r of [124,128,139,143,203,228])band(r,1.6,"#784820");
      c.fillStyle="#2d1f24";c.textAlign="center";c.textBaseline="middle";c.font="bold 36px Georgia,serif";
      for(let j=0;j<60;j++){
        c.rotate(pi/30);c.fillRect(-2,-226,4,j%5?9:21);
        c.beginPath();c.ellipse(0,-134,10,4,pi/4,0,2*pi);c.stroke();
        if(j%5===4)c.fillText(["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"][Math.floor(j/5)],0,-175);
      }
      c.font="bold 24px Georgia,serif";c.fillText("STATION",0,65);c.fillText("XXI",0,94);
    }
    for(let i=0;i<2600;i++){
      const x=rand()*502-251,y=rand()*502-251;
      if((clock || x*x+y*y>11236) && x*x+y*y<61600){c.fillStyle=i%2?"#140f1d31":"#fff3d627";c.fillRect(x,y,rand()*3,1.5);}
    }
  },true).imageSurface);
  const rose=enamel(false),dialFace=enamel(true);
  // At lantern scale the glass petals would leave only a few pixels for the mark.
  const coin=M.cached(()=>panel(1,1,256,256,c=>{
    c.beginPath();c.arc(128,128,127,0,2*pi);c.clip();
    c.drawImage(rose().canvas,123,123,266,266,0,0,256,256);
  },true).imageSurface);
  const medal=(size,clock=false,compact=size<2.2)=>{
    const g=M.panel({w:size,h:size,tilesX:1,tilesY:1,color:"#ffffff",emissive:.85});
    g.imageSurface={...(clock?dialFace():compact?coin():rose()),rect:[-size/2,-size/2,size,size]};
    g.castShadow=false;g.fogPierce=.85;return g;
  };
  const spill=(w,h)=>panel(w,h,96,96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,48);
    g.addColorStop(0,"#ffc46e66");g.addColorStop(.36,"#ffb9552b");g.addColorStop(1,"#e7862800");
    c.fillStyle=g;c.fillRect(0,0,96,96);
  },true);
  const gallery=function* (root,lite){
    const K=BL.pokerMarble,lamp=mesh(BL.pokerTerrace.terraceLamp(0,0,0)),glow=spill(2.2,2.2),wash=spill(3.8,3.8);
    const stone=K.column({h:3.38,r:.247}),inlay=K.slab({w:1.98,h:.19,d:1.98,seed:21,veins:4});
    yield;
    const base=add(root,null,0,0,4,-pi/2),trim=[];
    for(const s of [-1,1]){
      add(base,stone,s*2.09,0,0);
      for(const r of [2.17,2.37]){
        for(let j=0;j<8;j++){
          const a=j*pi/16,b=a+pi/16;
          trim.push(beam(s*r*Math.cos(a),3.14+r*Math.sin(a),0,s*r*Math.cos(b),3.14+r*Math.sin(b),0,.087,gold));
        }
      }
      for(let j=1;j<7;j++){
        const a=j*pi/16;
        trim.push(beam(s*2.36*Math.cos(a),3.14+2.36*Math.sin(a),0,s*2.1*Math.cos(a),3.14+2.1*Math.sin(a),0,.092,copper));
      }
      for(const x of [2.08,5.83,14,19.8,26.85]){
        add(root,lamp,x,1.08,4+s*2);
        add(root,glow,x-.13,1.38,4+s*2,-pi/2);
        if(!lite)floorPanel(root,wash,x,.048,4+s*1.55);
      }
    }
    trim.push(box(0,3.58,.024,4.55,1.14,.34,iron),box(0,3,.03,4.72,.07,.42,gold),box(0,4.18,.03,4.67,.08,.42,gold));
    add(base,mesh(...trim));
    yield;
    const clock=add(base,null,0,4.93,.26);
    add(clock,medal(1.61,true)).glow=.68;
    const drive=yield* BL.pokerRailwayModels.escapement(base,clock,lite);
    const hands=[add(clock,mesh(box(0,.185,0,.055,.42,.04,wood),ring(0,.4,0,.047,.018,wood)),0,0,.026),
      add(clock,mesh(box(0,.261,0,.031,.6,.04,iron),M.turnedZ(box(0,0,0,.079,.079,.021,iron),pi/4)),0,0,.053)];
    hands.push(add(clock,mesh(box(0,.218,0,.017,.856,.011,red),ring(0,-.182,0,.057,.012,red)),0,0,.084));
    yield;
    const runner=carpet(1.69,4);
    for(let i=0;i<7;i++)floorPanel(root,runner,2+i*4,.031,4,pi/2);
    for(let i=0;i<4;i++)for(let j=0;j<8;j++)add(root,inlay,7+i*2,-.085,j*2-6);
    const rails=[];
    for(const s of [-1,1])for(const offset of [.94,1.05])rails.push(box(13.5,.024,4+s*offset,27,.021,.034,gold));
    add(root,mesh(...rails));
    yield;
    // Fluted stone piers, bronze ribs and a broken line of pendant light.
    const pier=K.column({h:4.64,r:.23});
    const end=add(root,null,32,0,41.99,pi);
    add(end,mesh(box(0,4,0,10,8,.21,iron),box(0,8,0,10,.26,.45,gold)));
    for(const s of [-1,1])for(let i=0;i<2;i++)add(root,pier,32+s*(3.83+i*.63),0,40.4);
    yield;
    const amulet=mesh(ring(0,0,0,.45,.047,gold),ring(0,0,0,.365,.034,copper),
      M.turnedZ(box(0,0,0,.44,.44,.085,blue),pi/4),M.turnedZ(box(0,0,.05,.27,.27,.05,glass,1),pi/4));
    const archTrim=[];
    for(let j=0;j<24;j++){
      const a=j*pi/24,b=a+pi/24;
      archTrim.push(beam(4.64*Math.cos(a),4.65+4.64*Math.sin(a),0,4.64*Math.cos(b),4.65+4.64*Math.sin(b),0,.084,gold));
      if(!(j%2))archTrim.push(beam(4.64*Math.cos(a),4.65+4.64*Math.sin(a),0,4.94*Math.cos(a),4.65+4.94*Math.sin(a),0,.084,cream));
    }
    const ribs=mesh(...archTrim),drop=mesh(box(0,1.26,0,.047,2.51,.047,copper),BL.pokerTerrace.terraceLamp(0,0,0));
    for(let j=0;j<=6;j++){
      const z=.4+j*6.3;
      add(root,ribs,32,0,z);
      for(const s of [-1,1]){
        add(root,pier,32+s*4.91,0,z);
        add(root,drop,32+s*2.41,5.96,z);
        add(root,amulet,32+s*2.41,6.97,z);
        if(!lite)add(root,glow,32+s*2.41,6.23,z-.14,pi);
      }
      yield;
    }
    return {hands,drive};
  };
  // Painted on enamel. Reuse the same canvas and texture for changing drum readings.
  const board=(root,x,y,z,yaw,w,h,title,line="",color=cream)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.94});
    g.castShadow=false;g.fogPierce=.9;
    const canvas=document.createElement("canvas");canvas.width=w<h?128:512;canvas.height=Math.max(64,Math.round(canvas.width*h/w));
    const ctx=canvas.getContext("2d"),H=canvas.height*512/canvas.width;
    ctx.scale(canvas.width/512,canvas.width/512);
    const surface=g.imageSurface={canvas,rect:[-w/2,-h/2,w,h],smooth:true,version:0};
    const face=add(root,g,x,y,z,yaw);
    const paint=(a,b="")=>{
      const wash=ctx.createLinearGradient(0,0,0,H);
      wash.addColorStop(0,"#080d10");wash.addColorStop(.21,"#243336");
      wash.addColorStop(.47,"#142327");wash.addColorStop(1,"#060b0e");
      ctx.fillStyle=wash;ctx.fillRect(0,0,512,H);ctx.lineWidth=2;
      ctx.strokeStyle=gold;ctx.strokeRect(5,5,502,H-10);ctx.strokeRect(10,10,492,H-20);
      for(const x of [17,495])for(const y of [17,H-17]){
        ctx.fillStyle="#734626";ctx.beginPath();ctx.arc(x,y,4,0,2*pi);ctx.fill();
        ctx.fillStyle="#efce8e";ctx.fillRect(x-2,y-2,4,2);
      }
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color;
      ctx.font="bold "+Math.min(68,H*(b?.352:.51))+"px Georgia,serif";
      ctx.fillText(a,256,H*(b?.35:.53),460);
      if(b){ctx.fillStyle=gold;ctx.font="bold "+Math.min(38,H*.199)+"px monospace";ctx.fillText(b,256,H*.73,456);}
      surface.version++;
    };
    paint.face=face;paint(title,line);return paint;
  };
  const arch=(p,x,y,z,w,h,depth)=>{
    for(const s of [-1,1])p.push(box(x+s*w,y+h*.5,z,.28,h,depth,iron),box(x+s*w,y+h-.2,z,.46,.26,depth+.14,gold));
    for(let i=0;i<12;i++){
      const a=i*pi/12,b=a+pi/12;
      p.push(beam(x+w*Math.cos(a),y+h+w*Math.sin(a),z,x+w*Math.cos(b),y+h+w*Math.sin(b),z,.33,copper));
    }
  };
  // Use the same fitted jackets, articulated hands and blinking faces as the Den.
  // The timetable is the only clock. These are fixed posts, outside the aisle.
  const clerk=function* (parent,x,y,z,yaw,role,scale=.8){
    const a=BL.agent.create({groundAt:()=>y,x,z,heading:yaw,scale}),w=a.wear;
    const {head,armR,armL}=a.parts,driver=role===0,cook=role===10,agentAtWindow=role<0;
    const coat=cook?"waiter":role===9 || role===12?"pitBoss":"poker";
    S.addChild(parent,a.root);a.setGait("upright");yield;
    if(w.fitted)w.outfit(coat);
    else BL.pokerCrowd.dressStaff({agent:a,parts:a.parts,type:"pitBoss"});
    yield;
    const p=[],hat=driver?blue:agentAtWindow?red:iron;
    if(role===-2){
      p.push(drum(0,0,0,.43,.055,copper),drum(0,.05,0,.36,.21,gold),drum(0,.26,0,.27,.06,copper),
        box(0,.18,.34,.247,.237,.12,iron),box(0,.18,.41,.173,.155,.047,cream,1));
    }else if(cook){
      p.push(drum(0,0,0,.338,.22,"#ffefd6"));
      for(let j=0;j<9;j++){
        const t=j*2*pi/9;
        p.push(drum(.261*Math.cos(t),.135,.261*Math.sin(t),.139,.228+.025*Math.cos(t*3),"#fff3dc",.61,8));
      }
      p.push(drum(0,.22,0,.242,.163,cream));
    }else if(role===9){
      p.push(drum(0,0,0,.481,.043,"#642845",.56,20),drum(0,.038,0,.335,.177,"#642845",.64,20),
        drum(0,.044,0,.344,.065,red,.7,20));
      for(let j=0;j<6;j++){
        const t=j*pi/3;
        p.push(box(.197+.064*Math.cos(t),.121+.064*Math.sin(t),.318,.081,.075,.064,"#e95755"));
      }
      p.push(box(.197,.121,.36,.065,.068,.046,cream));
    }else if(role===12){
      p.push(drum(0,.023,0,.325,.13,"#263933"),drum(0,0,.235,.303,.022,"#338875",.93),
        drum(0,.04,0,.353,.02,gold));
    }else{
      const tall=role===7;
      p.push(drum(0,0,0,tall?.457:.349,.046,iron,.55,20),
        drum(0,.041,0,.325,tall?.41:.206,hat,.55,20),
        drum(0,.057,0,.332,.068,tall?red:gold,.71,20),
        drum(0,tall?.41:.208,0,tall?.347:.377,.061,hat,.57,20));
      if(!tall){
        p.push(drum(0,.236,0,.38,.015,gold,.66,20),drum(0,0,.267,.239,.034,iron),
          ring(0,.14,.344,.076,.013,gold),box(0,.14,.362,.056,.056,.02,cream,1));
        for(const s of [-1,1])for(let j=0;j<3;j++)p.push(box(s*(.11+j*.024),.11+j*.031,.314,.105,.017,.043,gold));
      }
    }
    w.piece("head",mesh(...p),{position:{x:0,y:.475,z:.174}},"head",{position:{x:0,y:.611,z:0}});
    if(role===12 || role===7 || driver){
      const frames=[box(0,.39,.431,.094,.013,.01,gold)];
      for(const s of [-1,1]){
        frames.push(ring(s*.122,.39,.431,.092,driver?.023:.009,driver?copper:gold),
          beam(s*.21,.39,.431,s*.278,.403,.122,.014,gold));
        if(driver)frames.push(box(s*.138,.431,.453,.049,.015,.012,glass,1));
      }
      if(role===12){
        for(const s of [-1,1])for(let j=0;j<3;j++)frames.push(box(s*(.041+.06*j),.153-j*.025,.53,.077,.045,.032,"#d3bfa1"));
      }
      w.piece("head",mesh(...frames),BL.clankerDress.FACE,"head");
    }
    if(cook){
      w.piece("head",mesh(box(0,.108,.548,.057,.077,.026,red),
        box(-.103,.1,.528,.151,.05,.026,"#29161a"),box(.103,.1,.528,.151,.05,.026,"#29161a")),
        BL.clankerDress.FACE,"head");
    }
    // A level cradle keeps the tray horizontal through a handover.
    const hand=cook?[drum(0,.14,0,.305,.026,gold),drum(0,.165,0,.28,.018,iron),
      drum(0,.18,0,.204,.051,cream),drum(0,.23,0,.163,.042,copper),
      drum(0,.27,0,.115,.048,gold),drum(0,.311,0,.038,.057,cream)]:
      driver?[drum(0,.15,0,.148,.04,copper),drum(0,.19,0,.114,.29,cream,1),
        drum(0,.48,0,.158,.048,copper),drum(0,.52,0,.079,.083,iron),ring(0,.618,0,.073,.013,gold)]:
      [box(0,.19,0,.384,.08,.291,red),box(0,.192,.02,.367,.053,.278,cream),
        box(0,.24,0,.389,.016,.293,red),box(0,.25,0,.029,.011,.294,gold)];
    if(driver)for(const s of [-1,1])hand.push(box(s*.115,.334,0,.025,.297,.026,iron));
    const item=w.hold("R",mesh(...hand),"level",{position:{x:0,y:-.963,z:0}});
    w.bend("R",cook?-.73:-.57);
    const pose=(time,calm,speaking=false,effort=0,look=0)=>{
      const t=calm?0:time+role*.71,nod=calm?0:Math.sin(t*5.2)*Math.sin(t*2.6);
      const gesture=speaking?.55+.32*nod:effort;
      a.chest.rotation.x=.104+.014*Math.sin(t*2)+effort*.12;
      head.rotation.y=speaking?0:look+.083*Math.sin(t*.92);
      head.rotation.x=-.09+(speaking?.136*nod:.044*Math.sin(t*1.84))+effort*.17;
      armR.rotation.x=-(cook?1.29:1.02)-.16*gesture+.031*Math.sin(t*1.5);
      armL.rotation.x=-.27-gesture*1.43-.075*Math.sin(t*1.6);
      armL.rotation.z=.05+gesture*.23;
      w.bend("L",-gesture*.57);
      if(!w.fitted)item.rotation.x=-armR.rotation.x-a.chest.rotation.x;
    };
    pose(0,true);
    return {root:a.root,pose};
  };
  const trackX=z=>17+.003*z*z;
  // Draw an orthographic height field from the valley floor back to the
  // divide. Each column only exposes rock above the nearest visible slope.
  // The two passes share the moonlit relief. The coaches get a sunlit one.
  const alpine=function* (lite,night){
    const W=night?(lite?1280:1920):lite?800:1600,H=night?W/4:W/5,scale=W/1280;
    const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
    const c=canvas.getContext("2d"),map=c.createImageData(W,H),pixels=map.data;
    const rand=BL.math.mulberry32(night?2309:6102),grid=new Float32Array(256*256);
    for(let i=0;i<grid.length;i++)grid[i]=rand()*2-1;
    const noise=(x,z)=>{
      const i=Math.floor(x),j=Math.floor(z),a=(j&255)*256,b=((j+1)&255)*256;
      const l=i&255,r=(i+1)&255,dx=x-i,dz=z-j;
      const u=dx*dx*(3-2*dx),v=dz*dz*(3-2*dz);
      return (grid[a+l]*(1-u)+grid[a+r]*u)*(1-v)+(grid[b+l]*(1-u)+grid[b+r]*u)*v;
    };
    // Keep a saddle at the setting sun. Let the portal ridges fall away
    // to the water on both ends instead of ending in vertical cliffs.
    const divide=night?
      [[0,340],[92,244],[174,191],[208,194],[279,137],[303,152],[357,93],[376,115],[395,113],[449,161],[497,186],
        [535,159],[564,131],[584,148],[616,166],[640,158],[699,108],[734,82],[746,103],[789,124],[854,184],
        [893,153],[918,164],[983,128],[1040,176],[1074,176],[1172,234],[1280,340]]:
      [[0,162],[121,119],[226,178],[314,134],[363,143],[403,110],[421,117],[472,166],[536,198],[592,165],[641,144],[665,147],[710,107],[732,114],[761,130],[790,155],[872,114],[947,173],[1073,119],[1174,145],[1280,126]];
    const profile=new Float32Array(W),top=new Int16Array(W).fill(H);
    for(let i=0,j=1;i<W;i++){
      const x=i/scale;
      if(x>divide[j][0])j++;
      const a=divide[j-1],b=divide[j];
      profile[i]=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
    }
    yield;
    let row=new Float32Array(W),near=new Float32Array(W);
    // The lower slopes sit behind the forest. Sample them at half density.
    const depth=night?216:159,interval=night?1.25:1/scale;
    const sun=night?0:Math.floor(536*scale);
    // Warp the divide in both axes. A fold splits into smaller ridges as it
    // descends, with flatter snowfields between the exposed rock faces.
    let step=interval;
    for(let k=0,z=depth;z>=0;k++,z-=step){
      for(let i=0;i<W;i++){
        const x=i/scale;
        const u=x+noise(x/71,z/67)*22+noise(x/23,z/31)*7+noise(x/7,z/10)*2.1;
        const v=z+noise(x/63,7+z/73)*18+noise(x/17,19+z/23)*5;
        const a=u+.37*v,b=v-.28*u;
        const j=Math.max(0,Math.min(W-1,Math.round((u+.17*z)*scale)));
        const folds=19*Math.abs(noise(a/39,b/32))+7*Math.abs(noise(b/14,a/16))+
          3.1*Math.abs(noise(a/6,b/5))+1.21*Math.abs(noise(b/2.6,a/2))+.37*noise(a,b);
        row[i]=profile[j]+v*(1.46-.004*profile[j])+folds-12;
      }
      // Sweep the light over each cross-section. Snow in cast shadow
      // keeps the blue of the sky. The lit faces catch a pale silver rim.
      for(let side=-1;side<=1;side+=2){
        let horizon=H;
        for(let i=sun+(side<0?-1:0);i>=0 && i<W;i+=side){
          const y=row[i],t=Math.max(0,Math.floor(y*scale));
          horizon=Math.min(y,horizon+.47/scale);
          if(t>=top[i])continue;
          const dx=(row[Math.min(W-1,i+1)]-row[Math.max(0,i-1)])*.5*scale;
          const dz=(near[i]-y)/step,up=1/Math.sqrt(1+dx*dx+dz*dz);
          const light=Math.max(0,Math.min(1,(.46-side*dx)*up))*Math.max(0,1-(y-horizon)*.4);
          const snow=Math.max(0,Math.min(1,(up-.44)*4.4+(151-y)*.028+noise(i/13,z/17)*.59));
          const haze=Math.max(0,Math.min(1,(y-144+12*noise(i/W*17,y/11))/95));
          const ice=snow*(.27+.73*light);
          const shade=night?19+14*up+34*light+142*ice:36+51*light+103*ice;
          const red=night?shade*(1-.69*haze)+28*haze:shade+light*43;
          const green=night?red+11+7*haze+ice*10:shade+2+light*14;
          const blue=night?red+28+6*haze+ice*9:shade+22-light*20;
          for(let m=top[i]-1;m>=t;m--){
            const p=(m*W+i)*4;
            pixels[p]=red;pixels[p+1]=green;pixels[p+2]=blue;
            pixels[p+3]=night?255:Math.min(250,Math.max(118,315-y*.83)+snow*16);
          }
          top[i]=t;
        }
      }
      const temp=near;near=row;row=temp;
      step=night && z>85?2*interval:interval;
      if(!(k%5))yield;
    }
    c.putImageData(map,0,0);
    return canvas;
  };
  // A second relief at the timberline moves independently of the snow
  // peaks. Build its wooded slopes once, including the low quality tier.
  const timberline=function* (lite){
    const W=lite?1280:1920,H=W/5,rand=BL.math.mulberry32(4105);
    const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
    const c=canvas.getContext("2d"),map=c.createImageData(W,H),pixels=map.data;
    const line=new Float32Array(W),crest=new Int16Array(W);
    // Fill only the visible interval between successive ridges. Narrow
    // shadowed ravines and firs break through the banks of valley mist.
    for(let layer=3;layer>=0;layer--){
      const phase=layer*4.9,scale=W/1280;
      let slope=0,rise=0;
      for(let i=0;i<W;i++){
        const x=i/scale;
        slope=slope*.84+rand()-.5;rise=rise*.973+slope;
        line[i]=scale*(96+layer*24+24*Math.sin(x*.014+phase)+8*Math.sin(x*.047-phase)+rise*.4+
          Math.max(0,Math.abs(x-640)-498)*1.56);
      }
      for(let i=0;i<W;i++){
        const x=i/scale,high=line[i],low=layer===3?H:crest[i];
        const tree=(1+(3.6+layer*1.6)*rand()**3)*scale;
        const top=Math.max(0,Math.floor(high-tree));
        crest[i]=Math.min(top,low);
        let pine=rand()*7;
        const fold=Math.sin(x*.082)*3+Math.sin(x*.023)*7;
        for(let j=top;j<low;j++){
          const y=(j-high)/scale,k=(j*W+i)*4;
          pine=pine*.73+(rand()-.5)*6;
          const mist=Math.max(0,Math.min(1,(y+fold)/43));
          const shade=29-layer*6.5+(22-layer*4)*mist+pine+1.8*Math.sin(x*.21+y*.05);
          pixels[k]=shade;pixels[k+1]=shade+13-layer+mist*5;
          pixels[k+2]=shade+29-layer*3+mist*8;pixels[k+3]=255;
        }
        if(i%256===255)yield;
      }
    }
    c.putImageData(map,0,0);
    return canvas;
  };
  const landscape=function* (root,lite){
    const rand=BL.math.mulberry32(1789);
    // Project both bakes onto folded terrain. They already include their
    // own moonlight, so don't apply the indoor ambient light a second time.
    const relief=(canvas,w,h,n,seed)=>{
      const g=M.geometry(),rock=BL.math.mulberry32(seed);
      for(let k=0;k<=n;k++){
        const u=k/n,x=(u-.5)*w,z=Math.sin(19*u)*4+Math.sin(53*u)*1.8+rock()*.64;
        const a=M.pushVert(g,x,-11,z+8);
        M.pushVert(g,x,h*.47-11,z+3);M.pushVert(g,x,h-11,z);
        if(k)for(let q=a;q<a+2;q++)M.face(g,[q-3,q,q+1,q-2],[255,255,255],{emissive:.91});
      }
      g.imageSurface={canvas,rect:[-w/2,-11,w,h],background:[24,34,49],smooth:true,cutout:true,version:1};
      g.castShadow=false;g.fogPierce=.92;
      return g;
    };
    const back=relief(yield* alpine(lite,true),211,61,lite?58:104,401);
    const trees=relief(yield* timberline(lite),164,32,lite?64:128,404);
    for(const side of [-1,1]){
      const rock=BL.math.mulberry32(402+side);
      add(root,back,side>0?43:27,0,side*105,side>0?pi:0);
      add(root,trees,side>0?37:40,0,side*78,side>0?pi:0);
      if(side<0){
        const east=add(root,back,117,-2,0,-pi/2);
        east.scale.x=1.18;east.scale.y=.82;
        add(root,trees,90,-1,0,-pi/2).scale.x=1.19;
      }
      yield;
      const portal=add(root,null,trackX(49),4,49*side,Math.atan(.294*side)+(side>0?pi:0)),stone=[];
      arch(stone,0,0,0,4.4,4,.9);
      stone.push(box(0,3,-.6,9,7,.22,"#10151b"),box(0,7,-.66,6,2,.22,iron));
      for(const s of [-1,1])stone.push(box(s*5.8,3.2,0,2.4,9,1.25,blue),box(s*4.12,4,.6,.28,.72,.25,fire,1));
      // Hewn arch stones, fluted jambs and a lantern on each approach.
      for(let k=0;k<19;k++){
        const a=pi*(k+.5)/19,r=4.74;
        stone.push(M.turnedZ(box(0,r,0,.722,k===9?1.06:.72,1.06,k===9?gold:k%2?"#5d5662":"#435268"),a-pi/2));
        const last=stone[stone.length-1];M.moved(last,0,4,0);
      }
      for(const s of [-1,1]){
        for(let k=0;k<9;k++)stone.push(box(s*5.72,.42+k*.89,.23,2.24,.82,1.18,k%2?"#425062":"#384357"));
        for(const y of [1.12,6.28,8.24])stone.push(box(s*5.73,y,.31,2.63,.21,1.38,gold));
        stone.push(box(s*5.74,4.45,1.04,.71,3.02,.44,iron),box(s*5.74,4.45,1.28,.41,2.67,.19,cream,.95),
          box(s*5.74,8.51,.31,2.42,.44,1.53,copper),drum(s*5.74,8.74,.31,.47,1.15,cream,.88));
      }
      add(portal,medal(2.09),0,8.91,.72);
      add(portal,mesh(...stone));yield;
      // A low row of lamp-lit cottages breaks up the cliff face. Keep the
      // portal opening clear, including the outer swing of the coaches.
      for(const sideBank of [-1,1]){
        const village=[],bluff=M.geometry();
        // A continuous broken bank under the cottages, tapering at the headland.
        const samples=lite?19:49;
        for(let i=0;i<=samples;i++){
          const u=i/samples,x=sideBank*(6+u*(lite?17:33));
          const lip=Math.min(1,(1-u)*6)*(5.03+rock()*.78+1.36*Math.sin((Math.abs(x)-8.9)*.204))-3.62;
          const inset=rock()*.79+Math.sin(u*15)*.35;
          const a=M.pushVert(bluff,x,-16,6-inset);
          M.pushVert(bluff,x,lip-2.6,2.83-inset);
          M.pushVert(bluff,x,lip,-.22-inset);
          M.pushVert(bluff,x,lip+.35,-8);
          if(i)for(let j=0;j<3;j++){
            const k=a+j,level=18+Math.round(j*5+rock()*14);
            M.face(bluff,sideBank>0?[k-4,k,k+1,k-3]:[k,k-4,k-3,k+1],[level,level+9,level+18],{emissive:.78});
          }
        }
        village.push(bluff);
        const firs=M.geometry();
        for(let i=0;i<(lite?40:92);i++){
          const x=sideBank*(6.5+rock()*(lite?15:30)),z=-.17+rock()*1.4;
          const y=.63+1.36*Math.sin((Math.abs(x)-8.9)*.204)-z*1.34;
          const h=.84+rock()**2*2.51,tone=11+Math.floor(rock()*11);
          for(let j=0;j<3;j++){
            const w=h*(.22-j*.047),base=y+h*(j*.26-.2);
            const a=M.pushVert(firs,x-w,base,z);
            M.pushVert(firs,x,base+h*(.95-j*.14),z-.04);
            M.pushVert(firs,x+w,base,z);
            M.face(firs,[a+2,a+1,a],[tone,tone+14,tone+16],{emissive:.82});
          }
        }
        village.push(firs);
        for(let j=0;j<(lite?4:9);j++){
          const x=sideBank*(8.9+j*3.14),y=2.96+rand()*.83+Math.sin(j*.64)*1.36,z=-3-rand()*3;
          village.push(box(x,y-1.46,z,3.13,2.92,3.16,"#363437",.62),box(x,y+.66,z,2.62,1.4,2.29,wood),
            box(x,y+1.42,z,3,.12,2.65,copper),box(x,y+1.62,z,1.82,.4,2.44,red),box(x+.7,y+2.08,z,.27,.87,.31,wood));
          for(let k=-1;k<=1;k++)village.push(box(x+k*.73,y+.73,z+1.16,.4,.53,.047,k%2?cream:fire,1));
          for(const s of [-1,1])village.push(box(x+s*1.17,y+.69,z+1.16,.11,1.36,.09,iron),
            beam(x+s*1.42,y+1.51,z+1.25,x,y+2.27,z+1.25,.093,copper));
          for(const s of [-1,1])village.push(M.moved(M.turnedZ(box(0,0,0,1.79,.14,2.73,iron),-s*.482),x+s*.76,y+1.84,z),
            box(x+s*1.21,y-1.4,z+1.59,.18,2.86,.19,wood),box(x+s*.6,y-.71,z+1.59,.32,.68,.06,copper,.81));
          village.push(box(x,y+.41,z+1.22,2.74,.084,.21,copper),box(x,y,z+1.58,3.14,.17,.34,wood));
          if(j%3===1){
            const h=4+rand()*3;
            village.push(drum(x+.74,y,z-1.7,.47,h,wood,.32),drum(x+.74,y+h,z-1.7,.56,.24,copper));
            for(let k=0;k<4;k++)village.push(drum(x+.74,y+h-.31-k*.73,z-1.7,.49,.086,iron));
          }
        }
        add(portal,mesh(...village));yield;
      }
    }
    for(let z=-50;z<50;z+=10){
      const p=[],x=trackX(z),u=trackX(z+10);
      for(const s of [-1,1]){
        const a=x+s*2.28,b=u+s*2.28;
        p.push(beam(a,3.62,z,b,3.62,z+10,.34,iron),beam(a,2.35,z,b,2.35,z+10,.23,copper),
          box(a,-5.2,z,.64,17.5,.65,blue),beam(a,-7,z,b,2.4,z+10,.24,iron),beam(a,2.4,z,b,-7,z+10,.24,iron),
          beam(x+s*1.32,4,z,u+s*1.32,4,z+10,.15,gold),box(a,4.37,z,.1,1.36,.1,copper),box(a,5.1,z,.22,.36,.22,s<0?fire:red,1));
        for(let j=0;j<5;j++)p.push(beam(a+(b-a)*j/5,j%2?2.4:3.6,z+j*2,a+(b-a)*(j+1)/5,j%2?3.6:2.4,z+j*2+2,.13,gold));
      }
      for(let j=0;j<10;j++)p.push(box(trackX(z+j),3.81,z+j,4.6,.19,.48,wood));
      for(const s of [-1,1]){
        const a=x+s*2.28,b=u+s*2.28;
        for(const y of [2.29,3.49])p.push(box(a,y,z,.83,.17,.81,copper),box(a,y+.11,z,.91,.071,.88,gold));
        for(let j=0;j<5;j++){
          const t=j/5;
          p.push(box(a+(b-a)*t,2.95,z+j*2,.11,1.21,.14,iron),
            box(a+(b-a)*t,3.53,z+j*2,.39,.39,.38,copper),box(a+(b-a)*t,3.53,z+j*2,.44,.16,.16,gold));
        }
      }
      add(root,mesh(...p));yield;
    }
    // The head tank stands on a braced trestle behind the foundry.
    const tank=[drum(0,7,0,2.32,3.7,wood,.54,18),drum(0,-12,0,.24,19,copper),
      M.moved(M.lathe({profile:[[2.61,0],[2.61,.12],[.39,1.17],[.39,1.62],[0,1.82]],segments:18,color:blue,emissive:.65}),0,10.71,0)];
    for(const y of [7,7.61,9.98,10.61])tank.push(drum(0,y,0,2.36,.12,copper,.58,18));
    for(const s of [-1,1]){
      for(const t of [-1,1])tank.push(beam(2*s,-12,2*t,1.38*s,7,1.38*t,.28,wood));
      for(let j=0;j<3;j++){
        const y=7-j*6.3,r=1.38+j*.207;
        tank.push(beam(s*r,y,r,-s*(r+.207),y-6.3,r+.207,.16,copper),
          beam(-r,y,s*r,-r-.207,y-6.3,-s*(r+.207),.16,copper));
      }
    }
    add(root,mesh(...tank),47,0,40);
    yield;
  };
  // Two shared window strips, seen behind the real mullions. Swap the
  // occupied compartments down the train without baking a texture per car.
  const compartments=mask=>panel(8.82,1.29,1152,168,(c,W,H)=>{
    const light=c.createLinearGradient(0,0,0,H);
    light.addColorStop(0,"#b8682e");light.addColorStop(.28,"#ffe4a0");
    light.addColorStop(.74,"#e89c52");light.addColorStop(1,"#89452f");
    c.fillStyle=light;c.fillRect(0,0,W,H);
    for(let j=0;j<6;j++){
      c.save();c.translate(96+j*192,0);
      const glow=c.createRadialGradient(0,44,4,0,52,107);
      glow.addColorStop(0,"#fffce4");glow.addColorStop(.36,"#ffcf7777");glow.addColorStop(1,"#39141970");
      c.fillStyle=glow;c.fillRect(-96,0,192,H);
      c.fillStyle="#57312a";c.fillRect(-1,0,2,32);c.fillRect(-15,29,30,17);
      c.fillStyle="#ffefb4";c.fillRect(-12,32,24,11);
      for(const s of [-1,1]){
        c.save();c.scale(s,1);
        if(mask>>j&1 || s>0 && j%2){
          c.fillStyle="#533137";c.fillRect(19,126,54,42);c.fillRect(29,92,32,41);
          c.fillRect(19,109,13,13);c.fillRect(34,83,27,12);
          if(j%3===0){c.fillRect(10,88,65,6);c.fillRect(26,65,39,24);}
        }
        c.fillStyle="#852334";c.beginPath();c.moveTo(42,0);c.lineTo(91,0);
        c.lineTo(91,H);c.lineTo(67,H);c.lineTo(77,100);c.closePath();c.fill();
        c.fillStyle="#e89855";c.fillRect(71,98,20,7);
        c.restore();
      }
      c.fillStyle="#40202c";c.fillRect(-96,0,192,8);
      c.strokeStyle="#713927";c.lineWidth=4;c.beginPath();c.arc(0,96,87,pi,2*pi);c.stroke();
      for(let i=-3;i<=3;i++){
        c.beginPath();c.moveTo(i*22,4);c.lineTo(i*24,96-Math.sqrt(87*87-i*i*576));c.stroke();
      }
      c.fillStyle="#fff7ce27";c.beginPath();c.moveTo(-53,0);c.lineTo(22,0);c.lineTo(-57,137);c.lineTo(-88,137);c.fill();
      c.fillStyle="#42323b";c.fillRect(-96,137,192,7);
      c.fillStyle="#f8bc6c";c.fillRect(-96,144,192,3);
      c.restore();
    }
  });
  const rollingStock=function* (root,lite,plume){
    const loco=add(root,null),p=[box(0,1,0,2.39,.41,9,iron),box(0,1.25,0,2.39,.12,9,gold),
      box(0,1.34,-4.48,3.7,.55,.28,red),box(0,1.87,3.12,3.4,1.21,2.6,blue),box(0,4.19,3.1,3.8,.32,3,iron),
      box(0,4,3.1,3.72,.095,2.94,gold)];
    yield* BL.pokerRailwayModels.engine(loco,lite);
    for(const s of [-1,1]){
      for(const z of [2,4.25])p.push(box(s*1.57,3.1,z,.17,2,.17,gold));
      p.push(box(s*1.26,2,-1,.17,.17,6.2,copper),box(s*1.31,1.24,-3.53,.29,.27,.84,red),
        beam(s*1.7,1.32,-4.5,s*1.7,.26,-5,.14,copper));
      for(let k=0;k<7;k++)p.push(beam(s*k*.24,1.2,-4.51,s*k*.24,.31,-5.19+k*.04,.093,gold));
    }
    for(const s of [-1,1]){
      for(const y of [1.61,2.59])p.push(beam(s*1.24,y,-3.95,s*1.24,y,1.98,.093,gold),
        beam(s*1.24,y,-3.95,s*.7,y,-4.23,.093,copper));
      for(let j=0;j<15;j++)p.push(box(s*1.734,1.385,-4.1+j*.58,.068,.085,.087,gold));
      p.push(box(s*1.67,3.78,3.14,.12,.32,2.4,red),box(s*1.67,3.61,3.14,.15,.054,2.4,gold),
        box(s*1.43,1.53,-4.64,.29,.28,.15,cream,1),box(s*1.02,3.69,1.62,.16,.81,.18,copper));
    }
    p.push(box(0,.29,-5.05,3.63,.17,.28,red));
    for(const s of [-1,1]){
      p.push(box(s*1.48,1.42,-.97,.52,.071,5.93,iron),box(s*1.73,1.416,-.97,.04,.054,5.93,gold),
        box(s*.377,3.79,-1.28,.073,.733,.105,copper),
        box(s*1.61,3.07,2.07,.198,1.08,.29,red),box(s*1.61,3.07,4.128,.198,1.08,.29,red),
        box(s*1.805,4.29,3.07,.061,.048,3.09,gold));
      for(let j=0;j<5;j++)p.push(beam(s*1.14,2.53,-3.41+j*1.14,s*1.24,2.53,-3.41+j*1.14,.082,copper));
      for(let j=0;j<3;j++){
        const z=-.63+j*.154;
        p.push(drum(s*.68,3.25,z,.058,.57+j*.13,gold,1,8),drum(s*.68,3.78+j*.13,z,.078,.082,copper,.7,8));
      }
      for(const z of [-3.29,1.54])p.push(drum(s*1.455,1.47,z,.182,.23,copper),drum(s*1.455,1.7,z,.2,.041,gold));
    }
    p.push(box(0,4.143,-1.28,.84,.08,.107,gold),box(0,4.379,3.09,2.61,.14,1.63,blue),
      box(0,4.457,3.09,2.72,.06,1.7,copper),drum(0,4.065,.41,.16,.042,gold));
    const chassis=mesh(...p);chassis.tintedMetal=.47;add(loco,chassis);yield;
    const bell=add(loco,mesh(M.lathe({segments:14,profile:[[.274,-.42],[.266,-.363],[.181,-.253],[.141,-.11],[.082,-.054],[.031,0]],color:gold,emissive:.82}),
      drum(0,-.469,0,.067,.294,copper)),0,4.119,-1.28);
    board(loco,0,1.335,-4.647,pi,1.054,.413,"Nº  21");
    // Winged enamel badge, fastened outside the boiler handrail.
    const crest=medal(.566),wings=[ring(0,0,0,.29,.026,gold)];
    for(const side of [-1,1])for(let k=0;k<3;k++){
      const y=.064-.096*k,x=side*(1.09-.204*k);
      wings.push(beam(side*.236,y,0,x,y+.119,0,.077,copper),
        beam(side*.253,y+.016,.04,x,y+.135,.04,.031,gold,.72));
    }
    const wing=mesh(...wings);wing.tintedMetal=.48;
    for(const s of [-1,1])add(add(loco,wing,s*1.398,2.206,-1.079,s*pi/2),crest,0,0,.034);
    const driver=yield* clerk(loco,-1.19,2.13,3.17,-pi/2,0,.65);yield;
    board(loco,-1.714,1.93,3.1,-pi/2,2.29,.77,"THE SOVEREIGN","U.S. TREASURY · 1789");
    const gear=yield* BL.pokerRailwayModels.runningGear(loco,lite);
    // Brass sill and louvred firebox. The firelight stays inside the cab.
    const live=add(loco,mesh(box(0,2.77,2.22,2.9,.53,.09,fire,1)));
    const grate=[];
    for(let i=-8;i<=8;i++)grate.push(box(i*.17,2.77,2.3,.076,.59,.093,iron));
    add(loco,mesh(...grate));
    const coach=[box(0,1.63,0,3.47,1.6,9.3,"#14443e"),box(0,3.98,0,3.68,.36,9.5,iron),box(0,2.36,0,3.56,.1,9.34,gold),
      box(0,3.11,0,3.21,1.5,9.19,cream,.89),box(0,1,0,1,.34,10.5,iron)];
    for(const s of [-1,1]){
      for(let j=-3;j<=3;j++)coach.push(box(s*1.65,3.1,j*1.47,.17,1.54,.23,wood),
        box(s*1.74,3.09,j*1.47,.04,1.5,.046,gold),box(s*1.68,3.66,j*1.47,.18,.24,.51,red));
      for(const y of [.94,1.08,3.41,3.78])coach.push(box(s*1.72,y,0,.067,.054,9.36,gold));
      for(const z of [-3.85,3.85])coach.push(box(s*1.75,1.66,z,.06,1.36,.98,wood),box(s*1.79,1.66,z,.03,.9,.61,copper));
      for(const j of [-3.4,-2.24,2.24,3.4])coach.push(M.moved(M.turnedZ(drum(0,0,0,.56,.21,iron),pi/2),s*1.44,.56,j));
    }
    coach.push(box(0,4.234,0,1.947,.181,8.52,blue),box(0,4.353,0,2.084,.073,8.57,copper));
    for(let j=-3;j<=3;j++){
      coach.push(box(0,4.392,j*1.332,2.14,.047,.066,gold));
      if(j%2===0)coach.push(drum(0,4.39,j*1.332,.239,.121,iron,.51,8),drum(0,4.507,j*1.332,.271,.04,gold,.59,8));
    }
    const body=mesh(...coach),train=[loco],windows=[],flares=[];
    const cladding=[];
    for(const s of [-1,1]){
      cladding.push(box(s*1.747,1.73,0,.02,1.17,7.14,"#b12027",.63));
      for(const y of [1.18,2.27])cladding.push(box(s*1.767,y,0,.03,.044,7.15,gold));
      for(let k=-3;k<=3;k++)cladding.push(box(s*1.772,1.74,k*1.17,.033,1.03,.031,copper));
    }
    const crimson=mesh(...cladding),spark=spill(2.19,1.52);
    spark.imageSurface.blend="add";yield;
    body.tintedMetal=.38;
    const panes=[compartments(21),compartments(42)],wash=spill(13.6,3.76),pulse=[];
    wash.imageSurface.blend="add";yield;
    for(let i=1;i<=cars.length+3;i++){
      const n=add(root,body);train.push(n);if(i%4===0)yield;
      for(const s of [-1,1])windows.push(add(n,panes[(i+(s>0?1:0))%2],s*1.614,3.09,0,s*pi/2));
      pulse.push(add(n,wash,-1.84,3.02,0,-pi/2));
      if(i>=cars.length){
        add(n,crimson);flares.push(add(n,spark,-1.8,1.08,-4.91,-pi/2));
        board(n,-1.8,1.71,0,-pi/2,4.57,.91,"+ $1  /  YEAR","INTEREST","#ffb258");
      }
      if(!lite && i<cars.length)board(n,-1.744,1.71,0,-pi/2,5.2,.95,cars[i].toUpperCase());
    }
    // Shattered amber glints on the basin, clipped by its walkable piers.
    const glints=[],reflections=[],vents=[],embers=[];
    for(let j=0;j<24;j++){
      const u=j/24;
      glints.push(box(-u*4,0,3.9*Math.sin(j*17.71),.032+u*.042,.009,.19+.52*(1-u),j%4?"#d98d41":"#ffd785",.78));
    }
    const streak=mesh(...glints);
    for(let j=1;j<train.length;j++)reflections.push(add(root,streak,0,BL.pokerFloor.TOP+.034,0));
    for(let j=0;j<(lite?4:8);j++)vents.push(add(loco,plume));
    const coal=mesh(box(0,0,0,.039,.062,.041,fire,1));
    for(let j=0;j<(lite?4:11);j++)embers.push(add(loco,coal));
    const steam=[],sparks=[];
    const fleck=mesh(box(0,0,0,.05,.06,.32,fire,1));
    for(let i=0;i<(lite?5:14);i++){steam.push(add(root,plume));sparks.push(add(loco,fleck));}
    const jets=[];
    for(let i=0;i<(lite?4:10);i++)jets.push(add(loco,plume));
    return (distance,t,brake,extra,calm,impact=-1,age=-1)=>{
      // Arc length of the shallow parabolic track, through the cubic term.
      const front=62-distance%280,spin=-front*(1+.000006*front*front)/.9;
      for(let i=0;i<train.length;i++){
        // During the cutaway the tail approaches as one coupled rake.
        const gap=i>=cars.length && impact>=0?Math.max(0,1-impact)*6:0;
        const n=train[i],z=front+i*(10-.21*brake)+gap;
        n.visible=Math.abs(z)<54 && i<cars.length+extra;
        if(i)reflections[i-1].visible=n.visible && Math.abs(z)>11;
        if(!n.visible)continue;
        if(i){
          const wave=calm?0:Math.max(0,1-Math.abs(age-16-i*.49)*1.4);
          const glint=reflections[i-1];
          glint.position.z=z;glint.position.x=trackX(z)-2.2;
          glint.scale.z=.93+.12*Math.sin(t*3+i);
          glint.glow=.61+.19*Math.cos(t*4+i)+wave*1.84;
          pulse[i-1].visible=wave>0;pulse[i-1].glow=wave*2.74;
          windows[2*i-2].glow=windows[2*i-1].glow=1+wave*2.6;
          if(i>=cars.length)flares[i-cars.length].glow=impact<0?0:Math.max(0,1-Math.abs(impact-1)*3)*4;
        }
        n.position.x=trackX(z);n.position.y=4.1;n.position.z=z;n.rotation.y=Math.atan(.006*z);
      }
      if(loco.visible){
        bell.rotation.x=calm?0:.46*Math.sin(t*4.8);
        gear(spin+(calm?0:brake*.047*Math.sin(t*36)));
        for(let j=0;j<vents.length;j++){
          const n=vents[j],side=j%2?1:-1,u=(t*1.63+j*.32)%1;
          n.visible=!calm && (brake>.24 || Math.sin(spin+side*1.8)>.41);
          n.position.x=side*(.68+u*.64);n.position.y=3.92+1.59*u;n.position.z=-.48+u*u;
          n.rotation.y=-pi/2;n.rotation.z=u+side;
          n.scale.x=.099+.51*u;n.scale.y=.33+.64*u;n.smokeOpacity=.67*(1-u);
        }
        for(let j=0;j<embers.length;j++){
          const n=embers[j],u=(t*1.24+j*.39)%1;
          n.visible=!calm;n.position.x=Math.sin(j*19+u*.43)*1.33;n.position.z=2.36;
          n.position.y=2.56+u*.77;n.glow=2.1*(1-u);
        }
        live.glow=calm?1:1.3+.3*Math.sin(t*11);
        for(let i=0;i<jets.length;i++){
          const n=jets[i],s=i%2?1:-1,u=(t*1.86+i*.39)%1;
          n.visible=!calm && (brake>.05 || Math.sin(spin*2+s)>.32 || u>.44);
          n.position.x=s*(1.65+u*1.73);n.position.y=.73+u*u*.93;n.position.z=-3.62+u*1.69;
          n.rotation.y=-pi*.27;n.rotation.z=i+u;
          n.scale.x=n.scale.y=.16+u*(.78+brake);n.smokeOpacity=(1-u)*(.38+brake*.46);
        }
        driver.pose(t,calm,false,brake,-.2);
      }
      for(let i=0;i<steam.length;i++){
        const u=(t*.52+i/steam.length)%1,n=steam[i],z=front-2.9+u*10.26;
        // Four exhaust strokes per revolution. Drift away from the stack
        // only after the jet expands, so the wind never detaches its base.
        const pulse=Math.cos(4*spin-45.6*u),swirl=t*2.9+7*u+i*.43;
        n.visible=!calm && Math.abs(z)<49;
        if(n.visible){
          n.position.x=trackX(z)+u*(1.45+.72*Math.sin(swirl));n.position.z=z;n.position.y=8.87+u*(7.6-2.6*u+.41*pulse);
          n.scale.x=.77+u*3.31;n.scale.y=.93+u*(2.38+.49*pulse);n.rotation.y=-pi/2;n.rotation.z=u+i;
          n.smokeOpacity=(1-u)*(.86+.13*pulse);
        }
        const f=sparks[i];f.visible=brake>.1 && !calm;
        f.position.x=-1.73-u;f.position.y=.15+u*(1-u);f.position.z=(i%4)*1.8-2.64+u*3;
      }
      return front;
    };
  };
  const liftX=z=>{
    const u=BL.math.clamp((-z-8)/20,0,1);
    return 11.88+3.9*u*u;
  };
  const liftY=z=>{
    const u=BL.math.clamp((-z-7)/21,0,1);
    return .12+5.32*u*u*(3-2*u);
  };
  // The bronze bays share their trusses, mineral floor and inspection lamps.
  // Each engine owns one animated valve and one bank of indicator lamps.
  const smithy=function* (root,lite,vault){
    const ribs=[],floor=[],stand=[],dial=[],signal=[],wheels=[],racks=[],lamps=[],shaft=[];
    const K=BL.pokerMarble,stone=K.slab({w:1.94,h:.14,d:2.085,seed:6102,color:"#455460",veins:4});
    for(const s of [-1,1]){
      for(const r of [3.98,4.34]){
        for(let j=0;j<10;j++){
          const a=j*pi/20,b=a+pi/20;
          ribs.push(beam(s*r*Math.cos(a),4.65+r*Math.sin(a),0,s*r*Math.cos(b),4.65+r*Math.sin(b),0,.075,gold));
          if(r<4.2)ribs.push(beam(s*r*Math.cos(a),4.65+r*Math.sin(a),0,s*4.63*Math.cos(b),4.65+4.63*Math.sin(b),0,.067,copper));
        }
      }
      ribs.push(beam(s*4.01,4.65,0,s*4.9,3.01,0,.15,copper),beam(s*4.33,4.65,0,s*4.9,3.6,0,.069,gold));
      for(let j=0;j<6;j++)ribs.push(box(s*(3.96+j*.14),4.62,0,.071,.2,.26,gold));
    }
    const truss=mesh(...ribs);
    yield;
    for(let j=0;j<3;j++){
      const x=j*1.95-1.95;
      floor.push(box(x,.027,0,.036,.022,6.3,gold));
      for(let k=-1;k<=1;k++){
        floor.push(box(x+.97,.027,k*2.1,1.92,.027,.035,copper),
          M.moved(M.turnedY(box(0,0,0,.18,.051,.18,gold),pi/4),x,.024,k*2.1));
      }
    }
    for(const s of [-1,1]){
      floor.push(box(-2.47+s*.8,.053,0,.063,.073,6.3,gold));
      for(let j=0;j<6;j++)floor.push(box(-2.47+s*.78,.104,j-2.5,.083,.025,.23,glass,.88));
      stand.push(box(s*1.44,.64,0,.12,1.37,.26,copper),box(s*1.44,1.43,0,.17,.096,.3,gold),
        box(s*1.44,.61,.13,.057,.62,.08,glass,.94));
      for(let j=0;j<3;j++)stand.push(box(s*(1.12-j*.11),.45,.15,.045,.47,.049,gold));
      stand.push(beam(s*1.44,1.59,0,s*.35,1.93,0,.044,gold));
    }
    stand.push(box(0,1.25,0,2.99,.827,.214,iron),box(0,.84,.05,3.03,.06,.26,gold),
      box(0,1.64,.05,3.03,.06,.26,copper),box(0,.46,.015,1.72,.69,.19,iron));
    dial.push(ring(0,0,0,.275,.04,copper),ring(0,0,0,.207,.017,gold),box(0,0,0,.11,.11,.1,gold));
    for(let j=0;j<4;j++)dial.push(M.turnedZ(box(0,0,0,.54,.028,.039,red),j*pi/4));
    for(let j=-2;j<=2;j++)signal.push(box(j*.23,0,0,.125,.057,.041,glass,1));
    const ground=mesh(...floor),valve=mesh(...dial),housing=mesh(...stand),bulbs=mesh(...signal);
    yield;
    housing.tintedMetal=.5;valve.tintedMetal=.64;truss.tintedMetal=.6;
    const lamp=mesh(BL.pokerTerrace.terraceLamp(0,0,0)),pool=spill(2.9,2.9);
    for(let j=0;j<5;j++){
      const z=3.4+j*6.3;
      add(root,truss,32,0,z-3);
      for(let k=-1;k<=1;k++)for(let i=0;i<3;i++)add(root,stone,31.025+i*1.95,-.055,z+k*2.1);
      add(root,ground,32,0,z);
      const desk=add(root,housing,36.49,0,z,-pi/2);
      wheels.push(add(desk,valve,0,.46,.219));
      racks.push(add(desk,bulbs,0,1.74,.121));
      for(const s of [-1,1]){
        lamps.push(add(desk,lamp,1.44*s,1.49,0));
        if(!lite)add(desk,pool,1.44*s,1.76,.11);
      }
      yield;
    }
    // A 21-ray sunburst is the stationary silhouette behind the rotating wheel.
    const rays=[],rim=[];
    for(let i=0;i<21;i++){
      const a=2*pi*i/21;
      rays.push(M.turnedZ(box(0,2.92,0,.104,1.15,.165,copper),a),
        M.turnedZ(box(0,2.87,-.1,.044,1.08,.078,cream,.85),a));
      rim.push(M.turnedZ(box(0,2.68,0,.16,.25,.106,glass,.86),a));
    }
    for(const r of [2.58,2.78,3.32])rays.push(ring(0,0,0,r,.047,gold));
    const star=add(root,mesh(...rays),32,4.64,39.14),rimNode=add(root,mesh(...rim),32,4.64,39.01);
    yield;
    const aureole=panel(10.3,10.3,192,192,c=>{
      const g=c.createRadialGradient(96,96,25,96,96,96);
      g.addColorStop(0,"#ffb83100");g.addColorStop(.27,"#ff9e357d");g.addColorStop(.72,"#e2661121");g.addColorStop(1,"#e2661100");
      c.fillStyle=g;c.fillRect(0,0,192,192);
    },true);
    const light=add(root,aureole,32,4.64,39.36,pi);
    for(const s of [-1,1]){
      const pipe=[];
      for(let i=0;i<3;i++){
        const h=4.1+i*.87;
        const x=s*(3.19+i*.42);
        pipe.push(drum(x,0,0,.151,h,copper),drum(x,h-.32,0,.175,.21,iron),
          drum(x,h-.11,0,.196,.075,gold),drum(x,h,0,.134,.48,cream,.92),
          M.moved(M.lathe({profile:[[.21,.45],[.21,.52],[.14,.56],[.17,.64],[.083,.79],[.04,.93],[0,.95]],
            segments:12,color:blue,emissive:.43}),x,h,0),drum(x,h+.82,0,.049,.29,gold));
        for(const y of [.41,1.72,2.98,h-.41,h+.41])pipe.push(drum(x,y,0,.184,.073,gold));
        for(const a of [-1,1])pipe.push(box(x+a*.101,h+.21,-.108,.029,.46,.029,iron),
          box(x+a*.063,h*.5,-.14,.017,h-.89,.022,gold));
      }
      const organ=mesh(...pipe);organ.tintedMetal=.68;add(root,organ,32,0,38.41);
    }
    const mote=mesh(box(0,0,0,.041,.09,.05,fire,1));
    for(let j=0;j<(lite?12:32);j++)shaft.push(add(root,mote));
    return (t,age,round)=>{
      const active=age>=0 && age<30,peak=active?Math.max(0,1-Math.abs(age-23)*.2):0;
      for(let j=0;j<5;j++){
        const lit=active && age>3+j*1.2 || j<round;
        wheels[j].rotation.z=.28*Math.sin(t*.8+j)+.55*peak;
        lamps[j*2].glow=lamps[j*2+1].glow=lit?1.92:1;
        racks[j].glow=lit?2.5:.53;
      }
      vault.turn(t,peak);
      rimNode.rotation.z=t*.09;rimNode.glow=1+peak*2;
      star.glow=1+peak;light.glow=.82+peak*1.3;
      for(let j=0;j<shaft.length;j++){
        const n=shaft[j],u=(t*.14+j*.618)%1;
        n.position.x=32+Math.sin(j*17+u*2)*(2.2+u*2);
        n.position.z=36+Math.cos(j*13+u*1.4)*1.7;
        n.position.y=.36+u*7.3;n.glow=(.65+peak*1.8)*Math.sin(u*pi);
      }
    };
  };
  // A two-ink engraving for the station broadsheet and the reader's copy.
  // Each crimson coach represents one extra dollar of annual interest.
  const vignette=(c,count)=>{
    const ink="#282126",paper="#f7e5bf";
    c.fillStyle=ink;c.fillRect(0,79,480,2);
    for(let i=0;i<60;i++)c.fillRect(i*8,82,5,2);
    const wheel=(x,r)=>{
      c.fillStyle=ink;c.beginPath();c.arc(x,78-r,r,0,2*pi);c.fill();
      c.strokeStyle=paper;c.lineWidth=1;c.beginPath();c.arc(x,78-r,r*.72,0,2*pi);c.stroke();
      if(r>8)for(let j=0;j<5;j++){
        c.save();c.translate(x,78-r);c.rotate(j*pi/5);c.fillStyle=paper;c.fillRect(-.5,-r*.7,1,r*1.4);c.restore();
      }
    };
    c.fillRect(10,54,141,9);c.fillRect(22,29,87,26);c.fillRect(104,16,38,43);c.fillRect(99,12,48,4);
    c.fillRect(31,11,11,19);c.fillRect(26,8,21,6);c.fillRect(74,22,14,8);c.fillRect(70,19,22,4);
    c.fillStyle=paper;c.fillRect(111,21,23,15);c.fillRect(25,32,76,2);
    for(let j=0;j<5;j++)c.fillRect(30+j*16,36,2,18);
    for(let j=0;j<4;j++)wheel(43+27*j,13);
    c.fillStyle="#b17a48";c.fillRect(41,63,85,3);
    for(let j=0;j<count;j++){
      const x=151+j*82;
      c.fillStyle="#862f21";c.fillRect(x,30,76,33);c.fillRect(x-3,26,82,3);
      c.fillStyle=ink;c.fillRect(x-5,61,86,4);
      for(let k=0;k<2;k++)wheel(x+13+50*k,7);
      c.fillStyle=paper;c.textAlign="center";c.font="bold 26px Georgia,serif";c.fillText("$1",x+38,54);
    }
  };
  const pier=function* (root,lite,vapour){
    const vault=yield* BL.pokerRailwayModels.canopy(root,lite);
    const work=yield* smithy(root,lite,vault);
    const p=[],deck=(x,z,w,d)=>{
      p.push(box(x,-.24,z,w,.46,d,iron));
      for(let i=0;i<w;i++)p.push(box(x-w/2+i+.5,-.052,z,.974,.104,d,i%2?wood:"#754535"));
    };
    deck(3,4,6,4);deck(10,1,8,16);deck(20.5,4,13,4);deck(32,21,10,42);
    const flush=()=>{add(root,mesh(...p));p.length=0;};
    flush();yield;
    const rail=(x,z,a,b)=>{
      const n=Math.ceil(Math.hypot(x-a,z-b)/2.4);
      for(let i=0;i<=n;i++){
        const u=x+(a-x)*i/n,v=z+(b-z)*i/n;
        p.push(box(u,.51,v,.095,1.02,.095,iron),box(u,1.07,v,.13,.12,.13,gold,.92));
      }
      for(const y of [.38,1])p.push(beam(x,y,z,a,y,b,.08,copper));
    };
    for(const x of [0,14])for(const z of [2,6])rail(x,z,x?27:6,z);
    for(const x of [6,14,27]){rail(x,2,x,x===27?0:-7);rail(x,6,x,x===27?42:9);}
    rail(6,-7,10,-7);rail(6,9,14,9);rail(27,0,37,0);rail(37,0,37,42);rail(27,42,37,42);
    flush();yield;
    // Decorative balustrade stays below elbow height, leaving the view
    // across the valley clear. One cast panel repeats between deck posts.
    const railwork=[box(0,.445,0,1,.036,.046,gold),box(0,.919,0,1,.028,.046,gold)];
    for(const side of [-1,1]){
      railwork.push(beam(0,.462,0,side*.237,.68,0,.023,gold),beam(side*.237,.68,0,0,.91,0,.023,gold),
        beam(side*.237,.68,0,side*.5,.461,0,.029,copper),beam(side*.237,.68,0,side*.5,.91,0,.029,copper));
    }
    railwork.push(M.moved(M.turnedZ(box(0,0,0,.078,.078,.071,glass,.66),pi/4),0,.68,0));
    const panelRail=mesh(...railwork);panelRail.tintedMetal=.43;
    for(const z of [2,6])for(const start of [0,14]){
      const span=start?13/6:2;
      for(let j=0;j<(start?6:3);j++)add(root,panelRail,start+(j+.5)*span,0,z).scale.x=span;
    }
    yield;
    const post=[box(0,1.73,0,.23,4.2,.23,iron),box(0,.23,0,.32,.46,.32,blue),
      drum(0,3.69,0,.193,.48,cream,1,8),
      M.moved(M.lathe({profile:[[.266,0],[.266,.052],[.093,.164],[0,.281]],segments:8,color:copper,emissive:.55}),0,4.17,0)];
    for(const y of [.07,.46,1.06,2.17,3.58])post.push(box(0,y,0,.36,.07,.36,copper),box(0,y+.057,0,.32,.038,.32,gold));
    for(const s of [-1,1])for(const t of [-1,1])post.push(box(s*.113,2.36,t*.113,.035,2.512,.035,gold),
      box(s*.136,3.92,t*.136,.03,.51,.03,iron));
    const newel=mesh(...post);
    for(const x of [6,14,27])for(const z of [2,6])add(root,newel,x,0,z);
    for(const z of [2,6]){
      for(let j=0;j<13;j++){
        const a=(j-6.5)/6.5,b=(j-5.5)/6.5,h=1.52+2*a*a;
        p.push(beam(14+j,h,z,15+j,1.52+2*b*b,z,.08),box(14+j,h/2,z,.04,h,.04,gold));
      }
    }
    for(const z of [-6.8,.8,8.7])arch(p,10,0,z,3.8,3,.25);
    p.push(box(8.14,2,-6.86,3.9,4,.16,blue),box(8,.48,-5.13,2.8,.96,.78,wood),
      box(8,1,-5.13,2.96,.08,.92,gold),box(10,6.69,-3,.074,.14,7.6,copper));
    for(const x of [6.3,13.7])p.push(box(x,3.7,1,.26,.28,16,copper));
    for(const x of [7.2,8,8.8])p.push(box(x,.26,8.42,.7,.52,.56,wood),box(x,.56,8.42,.31,.11,.14,gold));
    p.push(box(10.4,.46,8.48,2.4,.2,.71,wood),box(10.4,.94,8.82,2.4,.9,.08,copper));
    flush();yield;
    // Brass ticket grille, luggage straps, counter bell and a mechanical
    // departures dial. Repaint its enamel strip only as the second changes.
    const cashier=yield* clerk(root,8,0,-5.94,0,-1);yield;
    // Brass key tags and letters waiting in pigeonholes behind the grille.
    for(const side of [-1,1]){
      const x=8+side*.908;
      p.push(box(x,1.63,-6.697,1.07,1.54,.072,wood));
      for(let j=0;j<5;j++){
        const y=1.01+j*.3;
        p.push(box(x,y-.074,-6.564,1.07,.035,.24,copper));
        for(let k=0;k<3;k++){
          const a=x+(k-1)*.337;
          p.push(box(a,y+.072,-6.629,.293,.237,.041,iron));
          if((j+k)%3!==0)p.push(box(a,y,-6.528,.24,.091,.127,j%2?"#dfbd87":cream),box(a,y,-6.455,.038,.096,.026,red));
          else p.push(ring(a,y+.11,-6.554,.051,.009,gold),box(a,y+.027,-6.554,.019,.093,.019,gold));
        }
      }
    }
    flush();yield;
    p.push(box(8,2.98,-5.09,3.26,.88,.18,wood),box(8,.58,-4.71,2.62,.69,.058,copper),box(8,.58,-4.67,2.49,.61,.053,blue),
      box(8,2.41,-5.22,3.2,.143,.39,copper),box(8,2.5,-5.22,3.26,.074,.44,gold));
    for(const s of [-1,1]){
      for(let j=0;j<4;j++)p.push(drum(8+s*(.72+j*.215),1.03,-5.17,.027,1.32,gold));
      p.push(drum(8+s*1.45,1.04,-5.17,.088,1.38,copper),BL.pokerTerrace.terraceLamp(8+s*1.35,1.05,-4.84));
    }
    for(const x of [7.2,8,8.8])for(const s of [-1,1]){
      p.push(box(x+s*.206,.26,8.42,.053,.539,.584,copper),box(x+s*.206,.29,8.11,.072,.11,.041,gold));
    }
    for(const x of [10.27,13.38]){
      for(let j=0;j<7;j++)p.push(box(x,.03,-5.36+j*.79,.077,.026,.35,cream,1));
      p.push(box(x,.027,-2.95,.034,.022,5.43,gold));
    }
    p.push(drum(8.51,1.068,-4.88,.13,.071,iron),drum(8.51,1.14,-4.88,.099,.11,gold),
      drum(8.51,1.25,-4.88,.033,.072,cream),box(7.64,1.079,-4.9,.47,.052,.29,cream));
    board(root,8,.58,-4.61,0,2.25,.53,"STATION 21");
    flush();yield;
    // Five inspection rails. Readings are local to the visitor. The
    // signed-in room and the live block register never see a test result.
    const nonce=add(root,null,36.19,2.42,3.4,-pi/2);
    add(nonce,mesh(ring(0,0,0,.38,.052,gold),ring(0,0,0,.297,.021,copper)));
    const pointer=add(nonce,mesh(box(0,.171,0,.043,.327,.053,cream,1),ring(0,0,0,.068,.023,gold)),0,0,.086);
    for(let k=-1;k<=1;k++)board(nonce,.48*Math.sin(k),.48*Math.cos(k),.07,0,.254,.169,String(2+k));
    let digit=0;
    const indicators=[],leaves=[],values=[-1,-1,-1,-1,-1];
    const port=mesh(box(0,0,0,.117,.129,.055,"#7dfbdd",1)),bar=mesh(
      box(0,0,0,1.03,.132,.061,"#a8321f",.85),box(0,.072,0,1.06,.025,.07,gold));
    const bays=[],departure=board(root,11.8,3.31,-6.53,0,3.23,.79,"NIGHT EXPRESS","BOARD NOW");
    // Keep the complete front page inside the central column, even when
    // the platform fills a portrait view at the first OPEN prompt.
    const edition=panel(1.92,1.26,960,630,c=>{
      c.fillStyle="#14272b";c.fillRect(0,0,960,630);
      c.strokeStyle="#bea36b";c.lineWidth=4;c.strokeRect(10,10,940,610);
      for(const x of [133,827]){
        c.save();c.translate(x,315);c.strokeRect(-101,-282,202,564);
        for(const side of [-1,1]){
          c.beginPath();c.moveTo(-82,side*82);c.lineTo(0,side*257);c.lineTo(82,side*82);c.stroke();
          c.fillStyle="#d5a14f";c.fillRect(-3,side*153-45,6,90);
        }
        for(const r of [90,80,28]){
          c.beginPath();c.arc(0,0,r,0,2*pi);c.stroke();
        }
        for(let i=0;i<12;i++){c.rotate(pi/6);c.fillRect(-3,34,6,39);}
        c.restore();
      }
      c.fillStyle="#ebce97";c.fillRect(256,16,448,598);
      c.fillStyle="#ffebc5";c.fillRect(265,24,430,582);
      c.fillStyle="#282126";c.textAlign="center";c.font="bold 47px Georgia,serif";
      c.fillText("The Night Edition",480,92,392);
      c.fillRect(284,112,392,4);c.fillRect(284,120,392,2);
      c.font="bold 28px monospace";c.fillText("8 SEPTEMBER 2024",480,161);
      c.font="bold 49px Georgia,serif";c.fillText("Why Nothing",480,244);
      c.fillText("Stops This",480,300);c.fillText("Fiscal Train",480,356);
      c.font="bold 31px monospace";c.fillText("LYN ALDEN",480,419);
      c.fillRect(284,452,392,3);c.fillRect(284,574,392,3);
      c.translate(288,478);c.scale(.8,.8);vignette(c,4);
    });
    // The newspaper is also the platform gate. Lower the framed panel
    // between the guide posts before the funicular reaches the sill.
    const gate=add(root,null);
    add(gate,edition,11.8,1.68,-6.37);
    add(gate,mesh(box(11.8,1.68,-6.43,2.02,1.36,.09,copper),box(11.8,1.32,-6.68,3.02,2.46,.17,blue),
      box(11.8,2.52,-6.57,3.04,.066,.25,gold)));
    for(const x of [10.25,13.51])p.push(box(x,1.72,-6.62,.105,3.44,.11,copper),
      box(x,.16,-6.62,.21,.32,.21,iron),box(x,.34,-6.62,.22,.06,.22,gold));
    let remaining=-1;
    board(root,-.215,3.58,4,-pi/2,4.16,1.02,"STATION  21","SOVEREIGN   /   FOUNDRY");

    board(root,10,4.36,-6.55,0,6.82,1.04,"NOTHING STOPS THIS TRAIN","FISCAL DOMINANCE   •   INSPIRED BY LYN ALDEN");
    board(root,8,2.99,-4.978,0,3.19,.79,"TICKET OFFICE","SOVEREIGN   /   PLATFORM 21");
    board(root,13.87,1.68,-2,-pi/2,3.7,.81,"EXPRESS SHUTTLE","BOARD HERE");
    flush();yield;
    for(let j=0;j<5;j++){
      const z=3.4+j*6.3;
      p.push(box(35.45,.014,z,1.76,.027,1.97,blue),box(35.45,.031,z,1.57,.016,1.76,"#206267",.74));
      const rack=add(root,null,36.204,1.81,z,-pi/2);
      add(rack,mesh(box(0,0,0,2.24,.257,.073,iron),box(0,.137,0,2.32,.025,.091,gold),
        box(0,-.137,0,2.32,.025,.091,gold)));
      for(let k=0;k<12;k++)indicators.push(add(rack,port,(k-5.5)*.174,0,.071));
      if(j===4)for(const s of [-1,1]){
        const hinge=add(rack,null,s*1.044,0,.139);
        add(hinge,bar,-s*.517,0,0);leaves.push(hinge);
      }
      bays.push(board(root,36.32,1.27,z,-pi/2,2.75,.68,(j+1)+"  "+engines[j].toUpperCase(),prompts[j]));
      arch(p,32,0,z-3,4.91,4.65,.42);
      p.push(box(32,8.67,z,.26,.34,6.4,copper),box(28.25,4.03,z,.18,.18,6.4,gold));
      flush();yield;
    }
    for(const z of [31.9,38.2])arch(p,32,0,z,4.91,4.65,.42);
    flush();yield;
    // Walk over the covered hash channel. The ceiling carries a five-bay chain.
    p.push(box(29.53,.018,16,1.42,.032,31,iron));
    for(const x of [28.77,30.3])p.push(box(x,.031,16,.08,.062,31,copper));
    const links=[],link=[box(0,0,0,1.16,1.16,1.16,blue),box(0,.68,0,.11,.11,4.55,gold),
      box(0,1.39,0,.057,2.78,.057,copper),M.turnedY(box(0,-.601,0,.55,.061,.55,glass,1),pi/4)];
    for(const a of [-1,1])for(const b of [-1,1])link.push(box(a*.57,b*.57,0,.05,.05,1.22,gold),
      box(a*.57,0,b*.57,.05,1.22,.05,gold),box(0,a*.57,b*.57,1.22,.05,.05,gold));
    const bronze=mesh(...link),jewel=medal(.92);
    for(let i=0;i<6;i++){
      const n=add(root,bronze,32,6.26,4+i*4.55);links.push(n);add(n,vault.crown);
      for(const s of [-1,1]){
        add(n,jewel,0,0,s*.597,s<0?pi:0);add(n,jewel,s*.597,0,0,s*pi/2);
      }
    }
    yield;
    board(root,32,8.36,38.84,pi,6.6,.75,"HEART OF THE FOUNDRY");
    for(const s of [-1,1])p.push(beam(32+s*3,0,39,32+s*3,6.84,39,.21,copper),
      beam(32+s*3,6.84,39,32,7.88,39,.17,gold),box(32+s*3,1.72,39,.34,.21,.34,gold));
    const dial=board(root,32,1.48,38.68,pi,5.7,1.07,"21 MILLION","NOMINAL CAP");
    const mark=board(root,32,.58,38.68,pi,5.7,.71,"TIMECHAIN","WAITING FOR NETWORK");
    add(root,mesh(...p));
    yield;
    const heart=add(root,null,32,4.61,38.34);
    const teeth=[];
    for(let i=0;i<48;i++)teeth.push(M.turnedZ(box(0,2.29,0,.17,.37,.29,i%2?gold:copper),pi*i/24));
    const gear=mesh(...teeth);gear.tintedMetal=.74;
    const wheel=add(heart,gear);
    add(heart,mesh(ring(0,0,0,2.28,.12,gold),ring(0,0,0,2.06,.07,copper)));
    const stained=medal(4.1);
    add(heart,stained,0,0,.052);add(heart,stained,0,0,-.052,pi);
    yield;
    const glyphs=[],jets=[],chips=[],flash=[],stars=[],readers=[];
    for(let i=0;i<8;i++){
      const row=add(root,null,29.53,.043,0);row.rotation.x=-pi/2;
      readers.push(board(row,0,0,0,0,1.3,3.11,["A7","DD","89","0E","C5","23","4B","00"][i],"SHA256",i===7?fire:glass));
      glyphs.push(row);
    }
    yield;
    // A flush copper return from the engines to the foot of the viaduct.
    const race=[],inlay=mesh(box(0,0,0,1.08,.019,.079,fire,1)),pipes=[];
    for(let j=0;j<32;j++){
      const z=j<18?28.6-j*1.4:4,x=j<18?34.6:34.6-(j-17)*1.24;
      pipes.push(box(x,.022,z,j<18?.144:1.26,.032,j<18?1.42:.144,copper));
      race.push(add(root,inlay,x,.045,z,j<18?pi/2:0));
    }
    add(root,mesh(...pipes));
    const parcels=lite?3:7;
    for(let i=0;i<5;i++){
      for(let k=0;k<parcels;k++)jets.push(add(root,vapour,40,6.4,5.14+i*6.3,-pi/2));
      flash.push(add(root,mesh(box(0,0,0,.1,.15,2.66,fire,1)),36.26,.8,3.4+i*6.3));
    }
    const frame=[box(0,0,0,1.82,1.82,1.82,copper,.84),ring(0,0,-.93,.72,.066,cream)];
    for(const s of [-1,1])for(const a of [-1,1])frame.push(box(s*.9,a*.9,0,.09,.09,1.89,gold),
      box(s*.9,0,a*.9,.09,1.89,.09,gold),box(0,s*.9,a*.9,1.89,.09,.09,gold));
    const cube=add(root,mesh(...frame),32,6.26,29);
    const iris=medal(1.38);
    add(cube,iris,0,0,.94);
    const under=add(cube,iris,0,-.94,0);under.rotation.x=pi/2;
    const flare=[],ray=mesh(box(0,0,0,.044,.206,.044,cream,1));
    for(let j=0;j<(lite?14:42);j++)flare.push(add(root,ray));
    for(const s of [-1,1])add(cube,iris,s*.93,0,0,s*pi/2);
    const veins=[],wire=mesh(box(0,0,0,.044,.08,.06,cream,1));
    for(let i=0;i<16;i++)veins.push(add(cube,wire,(i-7.5)*.072,0,-.941));
    const engrave=hash=>{
      if(hash.length===64)for(let j=0;j<8;j++)readers[j](hash.slice(48+j*2,50+j*2).toUpperCase(),"TIP");
      for(let i=0;i<16;i++){
        const n=veins[i],value=parseInt(hash[48+i],16)||0;
        n.scale.y=1+value*.69;n.visible=hash.length===64;
      }
    };
    engrave("");
    const chip=mesh(box(0,0,0,.064,.13,.064,gold,1));
    for(let i=0;i<(lite?16:48);i++)chips.push(add(root,chip));
    // 210 points, each representing 100,000 of the nominal cap.
    const dots=[];
    for(let j=0;j<10;j++)dots.push(box(0,j*.27,0,.118,.119,.118,fire,1));
    const million=mesh(...dots);
    for(let i=0;i<21;i++)stars.push(add(root,million,27.8+i*.42,3.14,41.69));
    // The funicular runs on its own pair of brass rails to meet the running
    // board. Sample the same curve used by the trolley to keep wheels on rail.
    for(const side of [-1,1]){
      for(let j=0;j<24;j++){
        const z=-2-j*26/24,b=z-26/24;
        const x=liftX(z)+side*.82,a=liftX(b)+side*.82;
        p.push(beam(x,liftY(z)-.45,z,a,liftY(b)-.45,b,.103,gold));
        if(j%4===0 && j>=4)p.push(box(x,liftY(z)*.5-3,z,.22,liftY(z)+5,.23,iron),
          box(x,liftY(z)-.61,z,2.2,.18,.23,copper));
      }
    }
    flush();yield;
    const cage=[box(0,-.18,0,2.74,.29,3.26,iron),box(0,-.091,0,2.81,.051,3.3,gold)];
    for(let j=-5;j<=5;j++)cage.push(box(j*.24,-.022,0,.228,.054,3.13,j%2?wood:"#794036"));
    for(const s of [-1,1]){
      cage.push(box(s*1.31,.43,0,.121,.84,3.16,blue),box(s*1.31,.94,0,.122,.1,3.23,gold),
        box(s*1.31,.27,0,.154,.061,3.25,copper),box(0,.38,s*1.52,2.66,.72,.129,wood),
        box(0,.8,s*1.52,2.66,.081,.145,gold));
      for(const z of [-1.51,1.51]){
        cage.push(box(s*1.31,.66,z,.154,1.46,.153,copper),BL.pokerTerrace.terraceLamp(s*1.31,1.29,z),
          M.moved(M.turnedZ(drum(0,0,0,.23,.18,iron),pi/2),s*.82,-.288,z*.61));
      }
      for(let j=-3;j<=3;j++)cage.push(box(s*1.31,.59,j*.37,.153,.694,.043,gold));
    }
    const shuttle=add(root,mesh(...cage));
    board(shuttle,0,.426,1.61,0,2.25,.56,"STATION  21","NIGHT EXPRESS");
    shuttle.visible=false;
    const update=(t,age,seed,calm,round,dt)=>{
      work(t,age,round);
      pointer.rotation.z=calm?digit:BL.math.damp(pointer.rotation.z,digit,16,dt);
      for(let j=0;j<5;j++){
        const value=values[j];
        for(let k=0;k<12;k++){
          const on=j===0?(value>>(11-k))&1:k<value;
          indicators[12*j+k].glow=value<0?.26:on?1.74:.085;
        }
      }
      for(let j=0;j<2;j++){
        const n=leaves[j],angle=(j?-1:1)*(values[4]===0?0:1.36);
        n.rotation.z=calm?angle:BL.math.damp(n.rotation.z,angle,14,dt);
      }
      const party=age>=0 && age<30,beat=party && !calm;
      for(let j=0;j<race.length;j++){
        const u=Math.abs(age-9.5-j*.187);
        race[j].visible=beat && u<1.21;
        if(race[j].visible)race[j].glow=(1.21-u)*2.49;
      }
      for(let i=0;i<5;i++){
        for(let k=0;k<parcels;k++){
          const u=(age-9-i*.69-k*.21)/4,n=jets[i*parcels+k];
          n.visible=beat && u>0 && u<1;
          if(!n.visible)continue;
          n.position.y=6.36+u*12;n.position.z=5.14+i*6.3+u*u*3;
          n.rotation.z=u*1.5+k;n.scale.x=n.scale.y=1.4+u*3;
          n.smokeOpacity=(1-u)*.91;
        }
        flash[i].glow=party && age>3+i*.61?3:1;
      }
      heart.rotation.y=calm?0:.31*Math.sin(t*.24);
      for(let i=0;i<8;i++)glyphs[i].position.z=.5+(i*3.78+t*2.7)%30;
      for(let j=0;j<links.length;j++)links[j].glow=party && age>8+j*1.61?1.84:1;
      const rise=beat?BL.math.clamp((age-18)/4,0,1):1;
      cube.visible=!party || age>=18;cube.position.y=6.26+7*(1-rise);cube.rotation.y=(1-rise)*pi*2;
      cube.glow=party?2.2:1;
      const rare=seed%64===0;
      for(let j=0;j<flare.length;j++){
        const n=flare[j],u=(age-21.86-j%3*.19)/3.44;
        n.visible=beat && u>0 && u<1;
        if(!n.visible)continue;
        const a=j*2.4,r=.8+u*(3.9+j%5*.4);
        n.position.x=32+r*Math.sin(a);n.position.z=29+r*Math.cos(a);
        n.position.y=6.26+(3.1+j%4)*u*(1-u)-5*u*u;
        n.scale.y=.68+Math.sin(pi*u)*1.65;n.rotation.z=.38*Math.sin(a);n.glow=(1-u)*2.83;
      }
      wheel.rotation.z=calm?0:.12*Math.sin(t*.23)+(beat && rare?2*pi*rise:0);
      for(let i=0;i<chips.length;i++){
        const n=chips[i],u=(age-14-i*.054)/8,a=i*2.4+u*4+seed*.01;
        n.visible=beat && u>=0 && u<=1;
        if(!n.visible)continue;
        n.position.x=32+Math.cos(a)*(1-u)*(rare?11:6);n.position.y=.25+u*6+Math.sin(pi*u)*6;n.position.z=4+25*u+Math.sin(a)*3;
      }
    };
    const miner=yield* clerk(root,36.76,0,30.48,-pi/2,-2);
    const dispatch=(front,t,calm,speaker,block,age)=>{
      departure.face.scale.y=calm || age<17 || age>19?1:Math.max(.024,Math.abs(Math.cos((age-17)*pi*.5)));
      miner.pose(t,calm,speaker===-2);
      if(block){
        if(remaining!==-block)departure("BLOCK  "+block,"WITNESSED AT STATION 21");
        remaining=-block;
      }
      const next=calm?0:Math.ceil(((front-4+280)%280)*52.5/280);
      if(!block && next!==remaining){
        remaining=next;
        departure("NIGHT EXPRESS",next?"NEXT PASS   /   "+next+" S":"AT THE VIADUCT");
      }
      cashier.pose(t,calm,speaker===-1,calm?0:Math.max(0,1-Math.abs(front-4)*.09));
    };
    const reading=(j,line,value=-1,k=1)=>{
      if(!j)digit=1-k;
      values[j]=value;
      bays[j]((j+1)+"  "+engines[j].toUpperCase(),line||prompts[j]);
    };
    return {shuttle,gate,reading,update,dial,mark,stars,engrave,dispatch};
  };
  const build=function* (parent,lite,vapour){
    const root=add(parent,null,edge);root.visible=false;
    const {hands,drive}=yield* gallery(root,lite);
    yield* landscape(root,lite);
    const train=yield* rollingStock(root,lite,vapour);
    const station=yield* pier(root,lite,vapour);
    return {root,train,station,hands,drive};
  };
  BL.pokerRailway={build,vignette,alpine,liftX,liftY,edge,cab,engines,cars,mesh,add,board,carpet,medal,spill,floorPanel,panel,arch,clerk,box,beam,ring,drum,iron,blue,copper,gold,wood,red,glass,fire,cream};
})();
