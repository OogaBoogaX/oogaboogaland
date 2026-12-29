// The Sovereign. Coordinates on the east pier are relative to the last marble slab.
// The train runs towards -Z. Its walkable aisle uses the carriage frame (see poker-journey).
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, S=BL.scene, pi=Math.PI, edge=BL.pokerTerrace.outer(0), cab=210;
  // The station is laid out about its own origin, four metres north of the arch. The coaches' interior, off at `cab`, is not
  // moved with it: `shift` is what a world z has over the railway's own at x.
  const origin=BL.pokerTerrace.pier-4, shift=x=>x<cab-40?origin:0;
  const iron="#171c22", blue="#173436", copper="#905537", gold="#c89a58", wood="#412526",
    red="#56212a", glass="#7dbdb4", fire="#f79b49", cream="#f4dcab";
  const engines=["Block header","Proof of work","Difficulty","Halving","Full node"];
  const prompts=["CHANGE A NUMBER","BEAT THE TARGET","ADJUST THE ODDS","HALVE NEW BTC","CHECK THE REWARD"];
  const cars=["The Sovereign","U.S. Treasury","Debt service","Social Security","Medicare","U.S. Navy","Federal Reserve",
    "Treasury bills","Capital gains","Congress","Dining car","Block time","Bitcoin"];
  // Each window has one berth. Reserve the instrument bays, staff posts
  // and luggage desk. The seats are also the room's pose landmarks.
  // Dimensions shared by the rolling stock, walking, camera and remote poses.
  const pitch=15,tailZ=(cars.length-1)*pitch,seatX=1.22,aisle=.84;
  const hallBays=[-7,1,7,13,19,25,31,37,43],waiting=[10,16,22,28,34,40],stationSeats=[],seats=[];
  // Three things to try beside the waiting room's rug, clear of the benches. `r` is the floor each takes up.
  const diversions=[{page:"drop",x:5.5,z:13,r:.62,act:"POUR COINS",title:"The trillion drop"},
    {page:"toy",x:10.5,z:13,r:.4,act:"LOAD TRAIN",title:"The little train"},
    {page:"edition",x:5.5,z:19,r:.7,act:"READ PAPERS",title:"The newspapers"}];
  const stationBank=origin+hallBays[0],northBank=-BL.pokerGlazing.END_Z;
  const hallWidth=z=>z>=19?7.66:5.74;
  // The raised glass and clock share the line of the viewing galleries.
  const clerestory=3.88,entrance=8-hallWidth(4);
  for(const side of [-1,1])for(const z of waiting)for(const d of [-1.14,1.14])
    stationSeats.push({side,x:8+side*(hallWidth(z)-.97),z:z+d});
  for(let i=0;i<cars.length;i++){
    const row=seats[i]=[];
    for(const side of [1,-1])for(const z of [-1.195,1.195,-3.585,3.585]){
      if(side<0 && Math.abs(z)<2 || (!i && z< -2) || (i===12 && z>2))continue;
      if(side>0 && z>2 && (i===7 || i===9 || i===10))continue;
      row.push({side,x:side*seatX,z:z*pitch/10});
    }
  }
  const seatedAt=(x,z,aboard)=>{
    if(!aboard)z-=origin;
    if(!aboard && (x<edge+1 || x>edge+15 || z<8 || z>42))return false;
    const i=aboard?Math.round(z/pitch):0,list=aboard?seats[i]:stationSeats;
    if(!list)return false;
    x-=aboard?cab:edge;z-=i*pitch;
    for(let j=0;j<list.length;j++)if(Math.abs(x-list[j].x)<.08 && Math.abs(z-list[j].z)<.08)return true;
    return false;
  };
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
  // `share`: what a touch device paints of it (pokerMarble.picture), 1 for a view that fills its screen.
  // Painted when a renderer first shows it: most visits see few of the cars. An opaque one then rests (picture-rest.js),
  // so a caller that paints on it or reads it later sets `rests` false.
  const panel=(w,h,width,height,paint,alpha=false,share=.5)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.85});
    let canvas=null;
    const draw=()=>{
      if(canvas)return canvas;
      canvas=BL.pokerMarble.picture(width,height,share);
      paint(canvas.getContext("2d"),width,height);
      return canvas;
    };
    g.imageSurface={get canvas(){return draw();},rect:[-w/2,-h/2,w,h],smooth:true,version:1,rests:!alpha};
    if(alpha){g.imageSurface.blend="alpha";g.imageSurface.cutout=true;g.imageSurface.fallback=draw;}
    g.castShadow=false;g.fogPierce=.85;return g;
  };
  const floorPanel=(root,g,x,y,z,yaw=0)=>{
    const n=add(root,g,x,y,z,yaw);n.rotation.x=-pi/2;return n;
  };
  // A lamp-lit field and a woven border. The scallops meet again at the
  // sill. Coves along the edge stay dark even beside a bright window.
  const carpet=(w,d,dye="#973745")=>panel(w,d,256,512,(c,W,H)=>{
    const fill=c.createLinearGradient(0,0,W,0);
    for(const [x,color] of [[0,"#130f17"],[.15,dye],[.85,dye],[1,"#130f17"]])fill.addColorStop(x,color);
    c.fillStyle=fill;c.fillRect(0,0,W,H);
    const pool=c.createRadialGradient(128,256,14,128,256,263);
    pool.addColorStop(0,"#ffc57d10");pool.addColorStop(.63,"#13081238");pool.addColorStop(1,"#07041187");
    c.fillStyle=pool;c.fillRect(0,0,W,H);
    for(let j=0;j<H;j+=2){c.fillStyle=j%6?"#190b1426":"#ffcb8222";c.fillRect(0,j,W,1);}
    const rand=BL.math.mulberry32(921);
    for(let j=0;j<2200;j++){c.fillStyle=j%2?"#fcbb682a":"#030a1b2b";c.fillRect(rand()*W,rand()*H,1+rand()*2,1);}
    c.fillStyle="#141725ba";
    for(const x of [8,222])c.fillRect(x,0,26,H);
    for(const x of [6,11,33,37,218,222,244,249]){
      c.fillStyle="#d3ab6e";c.fillRect(x,0,x===33||x===222?2:1,H);
    }
    c.translate(128,256);
    for(let i=0;i<2;i++){
      c.rotate(pi);
      for(let j=-4;j<4;j++){
        const y=j*64;
        c.lineWidth=1.4;c.strokeStyle="#dca764";
        c.beginPath();c.moveTo(106,y);c.bezierCurveTo(80,y+30,132,y+34,106,y+64);
        c.bezierCurveTo(80,y+34,132,y+30,106,y);c.closePath();c.stroke();
        for(const d of [-1,1]){
          c.fillStyle="#e9bd76";c.beginPath();c.ellipse(106+d*3,y+32,1.9,4,d*.53,0,pi*2);c.fill();
        }
        c.strokeStyle="#ffdb8c39";c.lineWidth=1;
        c.beginPath();c.moveTo(86,y);c.quadraticCurveTo(47,y+10,0,y+44);c.quadraticCurveTo(-47,y+10,-86,y);c.stroke();
      }
      for(let j=0;j<4;j++){
        const r=74-j*5;
        c.strokeStyle=j===1?"#d4a158":"#f9d47c80";
        c.beginPath();c.moveTo(-r,0);c.bezierCurveTo(-r*.49,-r*.16,-r*.82,-r*.91,0,-r*1.61);
        c.bezierCurveTo(r*.82,-r*.91,r*.49,-r*.16,r,0);c.stroke();
      }
    }
    for(let j=0;j<16;j++){
      c.rotate(pi/8);c.fillStyle=j%2?"#f1bc602f":"#331a276b";c.strokeStyle="#f6cc798c";
      c.beginPath();c.moveTo(0,59);c.lineTo(8,31);c.lineTo(0,11);c.lineTo(-8,31);c.closePath();c.fill();c.stroke();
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
    const flower=rose().canvas,k=flower.width/512;
    c.drawImage(flower,123*k,123*k,266*k,266*k,0,0,256,256);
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
  // Each upholstery colour instances one chair throughout its saloons.
  const bench=(velvet="#711c2e",welt="#791f2d")=>{
    const cushion=(x,y,z,w,h,d,color,bevel)=>M.bevelBox({w,h,d,color,bevel,emissive:.32,offset:{x,y,z}});
    const base=[cushion(0,.47,0,.91,.21,1.83,velvet,.068),box(0,.23,0,.74,.47,1.64,wood),
      cushion(.4,.97,0,.19,1.08,1.83,wood,.042),box(.4,1.51,0,.23,.044,1.88,gold),
      box(-.375,.128,0,.041,.047,1.62,copper),box(-.455,.478,0,.014,.013,1.68,copper)];
    const upholstery=[];
    for(let j=-3;j<=3;j++){
      const z=j*.244;
      upholstery.push(cushion(.292,1.018,z,.123,.891,.243,j%2?velvet:welt,.041),
        M.moved(M.turnedZ(drum(0,0,0,.029,.024,gold,.53,8),pi/2),.235,1.082,z));
    }
    for(const s of [-1,1])upholstery.push(cushion(0,.66,s*.91,.96,.127,.116,wood,.045),
      box(0,.604,s*.91,.881,.023,.112,gold),beam(-.38,.471,s*.91,-.38,.621,s*.91,.065,copper));
    for(const z of [-.897,.897]){
      base.push(box(.276,1.004,z,.056,.891,.039,gold),box(-.03,.583,z,.85,.029,.028,copper),
        beam(.26,1.44,z,.346,1.52,z,.045,gold),box(-.39,.671,z,.147,.092,.137,gold));
    }
    for(const y of [.126,.38,1.45])base.push(box(y>1?.259:-.38,y,0,.034,.032,1.77,gold));
    return mesh(...base,...upholstery);
  };
  const seatShade=()=>panel(1.93,2.78,64,64,c=>{
    const g=c.createRadialGradient(32,32,9,32,32,32);
    g.addColorStop(0,"#09040bd9");g.addColorStop(.57,"#0c040b74");g.addColorStop(1,"#13040b00");
    c.fillStyle=g;c.fillRect(0,0,64,64);
  },true);
  // A narrow table between the armrests. The shade sits towards the
  // window and above the saucer, clear of both adjacent seat cameras.
  const readingTable=()=>{
    const turn=(x,y,profile,color,e=.4,n=12)=>M.moved(M.lathe({profile,color,emissive:e,segments:n}),x,y,0);
    const p=[box(0,.702,0,.82,.096,.297,wood),box(0,.728,0,.829,.018,.304,gold),
      box(0,.751,0,.743,.008,.246,blue),turn(0,.022,[[.15,0],[.144,.05],[.047,.128],[.047,.53],[.14,.643]],copper),
      turn(.18,.755,[[0,0],[.113,0],[.113,.032],[.064,.051],[.029,.106],[.029,.249],[.064,.289],[.022,.36]],gold),
      turn(.18,1.101,[[0,0],[.174,0],[.09,.216],[0,.216]],"#ffe6a2",1,20),
      turn(.18,1.315,[[.098,0],[.089,.023],[.027,.028],[.021,.062],[0,.068]],gold),
      drum(.18,1.089,0,.18,.02,gold),drum(-.202,.757,0,.113,.014,cream),
      turn(-.202,.77,[[.043,0],[.073,.036],[.081,.116],[.072,.116],[.067,.092],[0,.092]],"#ffeece",.68),
      drum(-.202,.862,0,.069,.004,"#642d18"),drum(-.202,.881,0,.082,.007,gold),
      M.moved(M.torus(.033,.009,cream,.64,10,5),-.287,.831,0)];
    for(let j=0;j<16;j++){
      const a=j*pi/8,x=Math.cos(a),z=Math.sin(a);
      p.push(beam(.18+.174*x,1.11,.174*z,.18+.09*x,1.321,.09*z,.009,copper));
    }
    return mesh(...p);
  };
  const gallery=function* (root,lite){
    const K=BL.pokerMarble,lamp=mesh(BL.pokerTerrace.terraceLamp(0,0,0)),glow=spill(2.2,2.2),wash=spill(3.8,3.8);
    const inlay=K.slab({w:1.98,h:.19,d:1.98,seed:21,veins:4});
    yield;
    const base=add(root,null,entrance,clerestory,4,-pi/2),trim=[];
    for(const s of [-1,1]){
      trim.push(box(s*2.09,3.14,0,.18,.62,.31,copper));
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
      for(const x of [14.45,19.8,26.85]){
        add(root,lamp,x,1.08,4+s*3);
        add(root,glow,x-.13,1.38,4+s*3,-pi/2);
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
    const slate=K.slab({w:1.98,h:.19,d:1.98,color:"#27464a",seed:63,veins:6});
    for(let j=0;j<25;j++){
      const wing=j>=13?1:0;
      for(let i=-wing;i<6+wing;i++)add(root,(i+j)%2?slate:inlay,3+i*2,-.085,j*2-6);
    }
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
  // Station 21 uses the Den's carved alphabet. Keep the narrow second line clear of the gold lip.
  const stationBlank=(w,h)=>[box(0,0,0,w,h,.072,"#ce9b50",.36),
    box(0,0,0,w-.09*h,.91*h,.084,"#1b3030",.1)].map(BL.pokerTerrace.signBacking);
  const signCell=(words,w,h)=>Math.min(h/5,(w*.92)/BL.poolModels.carveCells(words));
  // The island's signs have no dollar sign. This one stays with the train, out of the alphabet every land shares.
  let alphabet=null;
  const carving=(words,cell,color)=>{
    alphabet||={...BL.hubModels.SIGN_GLYPHS,$:["01111","10100","01110","00101","11110"]};
    const ins=BL.poolModels.carve(words,{joined:true,cell,color,emissive:.88,glyphs:alphabet});
    // Shallow relief even on the small letters of the timetable.
    const v=ins.geometry.verts;
    for(let i=2;i<v.length;i+=3)v[i]=(v[i]-.12)*.35;
    return M.moved(ins.geometry,cell-ins.width/2,2*cell,.045);
  };
  const stationSign=(root,x,y,z,yaw,w,h,title,line)=>{
    const board=add(root,mesh(...stationBlank(w,h)),x,y,z,yaw);board.canvasSign=true;
    const parts=[M.moved(carving(title,signCell(title,w,h*.4),"#ffdfa0"),0,line?h*.161:0,0)];
    if(line)parts.push(M.moved(carving(line,signCell(line,w*.90,h*.225),"#efbd72"),0,-h*.226,0));
    BL.pokerTerrace.signRelief(board,mesh(...parts));
  };
  // Keep the platform number in sight even as the lower flap turns over.
  const departureBoard=(root,x,y,z,w,h)=>{
    const face=add(root,mesh(...stationBlank(w,h)),x,y,z);face.canvasSign=true;
    const title="PLATFORM 21";
    BL.pokerTerrace.signRelief(face,mesh(M.moved(carving(title,signCell(title,w,h*.33),"#ffdfa0"),0,h*.161,0)));
    const nameplate=face.children[0];
    const line=(y,count,width,height,color)=>{
      const flap=add(face,null,0,y),letters=Object.create(null);
      // Reuse glyphs across ticks.
      const slots=Array.from({length:count},()=>{
        const n=add(flap,null);n.canvasDecal=true;n.layerAnchor=face;n.visible=false;return n;
      });
      const write=words=>{
        const cell=signCell(words,width,height);
        let cursor=-BL.poolModels.carveCells(words)/2,k=0;
        for(let i=0;i<words.length;i++){
          const ch=words[i];
          if(ch===" "){cursor+=2.4;continue;}
          const n=slots[k++];
          n.visible=true;n.geometry=letters[ch] || (letters[ch]=mesh(carving(ch,1,color)));
          n.position.x=(cursor+2)*cell;n.scale.x=n.scale.y=cell;
          cursor+=4;
        }
        for(;k<slots.length;k++)slots[k].visible=false;
      };
      write.flap=flap;return write;
    };
    // BLOCK plus the digits of a safe integer.
    const write=line(-h*.226,21,w*.9,h*.207,"#efbd72"),head=line(h*.161,10,w,h*.33,"#ffdfa0");
    // The upper flaps cover the platform number only while the timetable counts through the years.
    write.head=words=>{nameplate.visible=!words;head(words);};
    write.turn=k=>{write.flap.scale.y=head.flap.scale.y=k;};
    write("THE SOVEREIGN");return write;
  };
  // Painted on enamel, once a renderer first shows it. Reuse the same canvas and texture for changing drum readings.
  const board=(root,x,y,z,yaw,w,h,title,line="",color=cream)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.94});
    g.castShadow=false;g.fogPierce=.9;
    let canvas=null,a="",b="";
    const surface=g.imageSurface={get canvas(){
      if(canvas)return canvas;
      canvas=document.createElement("canvas");canvas.width=w<h?128:512;canvas.height=Math.max(64,Math.round(canvas.width*h/w));
      canvas.getContext("2d").scale(canvas.width/512,canvas.width/512);
      draw();return canvas;
    },rect:[-w/2,-h/2,w,h],smooth:true,version:0};
    const face=add(root,g,x,y,z,yaw);
    const draw=()=>{
      const ctx=canvas.getContext("2d"),H=canvas.height*512/canvas.width;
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
    };
    const paint=(words,under="")=>{
      a=words;b=under;
      if(canvas)draw();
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
    const hand=role===-3?null:cook?[drum(0,.14,0,.305,.026,gold),drum(0,.165,0,.28,.018,iron),
      drum(0,.18,0,.204,.051,cream),drum(0,.23,0,.163,.042,copper),
      drum(0,.27,0,.115,.048,gold),drum(0,.311,0,.038,.057,cream)]:
      driver?[drum(0,.15,0,.148,.04,copper),drum(0,.19,0,.114,.29,cream,1),
        drum(0,.48,0,.158,.048,copper),drum(0,.52,0,.079,.083,iron),ring(0,.618,0,.073,.013,gold)]:
      [box(0,.19,0,.384,.08,.291,red),box(0,.192,.02,.367,.053,.278,cream),
        box(0,.24,0,.389,.016,.293,red),box(0,.25,0,.029,.011,.294,gold)];
    if(driver)for(const s of [-1,1])hand.push(box(s*.115,.334,0,.025,.297,.026,iron));
    const item=hand && w.hold("R",mesh(...hand),"level",{position:{x:0,y:-.963,z:0}});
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
      if(role===-3){
        a.chest.rotation.x=.36-.65*effort;
        armR.rotation.x=-.52-.39*effort;
        armL.rotation.x=-.33+effort*.85;
        w.bend("R",-.15-effort*1.02);
      }
      if(item && !w.fitted)item.rotation.x=-armR.rotation.x-a.chest.rotation.x;
    };
    pose(0,true);
    return {root:a.root,pose,grip:a.grip};
  };
  // Reset the whole express in the mountain, after its tail has passed the
  // back of the bore. No car wraps independently. The spare four lengths
  // keep the timetable everybody's room already runs to.
  const portalZ=109,hiddenArc=152;
  const circuit=2*hiddenArc+(cars.length+3)*pitch,period=102,speed=circuit/period,trackX=z=>17+.003*z*z;
  // Arc length on the parabolic viaduct. Two Newton steps are enough
  // over this circuit, even at the far end of either tunnel.
  const lengthAt=z=>.5*(z*Math.sqrt(1+.000036*z*z)+Math.asinh(.006*z)/.006);
  const trackZ=arc=>{
    let z=arc/(1+.000006*arc*arc);
    for(let i=0;i<2;i++)z-=(lengthAt(z)-arc)/Math.sqrt(1+.000036*z*z);
    return z;
  };
  // Draw an orthographic height field from the valley floor back to the
  // divide. Each column only exposes rock above the nearest visible slope.
  // This sunlit panorama travels with the carriage windows.
  const alpine=function* (lite){
    const W=lite?800:1600,H=W/5,scale=W/1280;
    const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
    const c=canvas.getContext("2d"),map=c.createImageData(W,H),pixels=map.data;
    const rand=BL.math.mulberry32(6102),grid=new Float32Array(256*256);
    for(let i=0;i<grid.length;i++)grid[i]=rand()*2-1;
    const noise=(x,z)=>{
      const i=Math.floor(x),j=Math.floor(z),a=(j&255)*256,b=((j+1)&255)*256;
      const l=i&255,r=(i+1)&255,dx=x-i,dz=z-j;
      const u=dx*dx*(3-2*dx),v=dz*dz*(3-2*dz);
      return (grid[a+l]*(1-u)+grid[a+r]*u)*(1-v)+(grid[b+l]*(1-u)+grid[b+r]*u)*v;
    };
    // Keep a saddle at the setting sun.
    const divide=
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
    const depth=159,step=1/scale,sun=Math.floor(536*scale);
    // Warp the divide in both axes. A fold splits into smaller ridges as it
    // descends, with flatter snowfields between the exposed rock faces.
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
          const ice=snow*(.27+.73*light);
          const shade=36+51*light+103*ice;
          const red=shade+light*43;
          const green=shade+2+light*14;
          const blue=shade+22-light*20;
          for(let m=top[i]-1;m>=t;m--){
            const p=(m*W+i)*4;
            pixels[p]=red;pixels[p+1]=green;pixels[p+2]=blue;
            pixels[p+3]=Math.min(250,Math.max(118,315-y*.83)+snow*16);
          }
          top[i]=t;
        }
      }
      const temp=near;near=row;row=temp;
      if(!(k%5))yield;
    }
    c.putImageData(map,0,0);
    return canvas;
  };
  // The portal's local +Z faces the station. A continuous vault sits
  // behind the jointed stonework so the sky never shows through a seam.
  const bore=16;
  const tunnel=function* (){
    const p=[],n=19;
    const course=(inner,outer,z,depth,color,e,gap=0)=>{
      const point=(r,a)=>[r*Math.cos(a),4+r*Math.sin(a)];
      for(let k=0;k<n;k++){
        const a=k*pi/n+gap,b=(k+1)*pi/n-gap;
        const block=M.prism([point(inner,a),point(outer,a),point(outer,b),point(inner,b)],
          depth,Array.isArray(color)?color[k%color.length]:color,e);
        p.push(M.moved(block,0,0,z));
      }
    };
    // Abutment continues down past the lake. The track bed meets the
    // last viaduct span and the rails follow the bend into the mountain.
    p.push(box(0,-7,-7,14,13.44,17,"#293649",.56),box(0,-.48,.74,13.8,.36,1.91,"#657282",.49));
    for(let k=0;k<7;k++){
      const shift=k%2?.7:0;
      for(let j=-2;j<=2;j++)p.push(box(j*2.61+shift,-1.12-k*.86,1.51,2.57,.82,.17,
        (k+j)%2?"#354050":"#2f3b51",.54));
    }
    for(const s of [-1,1]){
      p.push(box(s*5.91,-4,.65,1.93,7.2,2.62,"#2f3e4a",.5),
        box(s*5.91,-.76,.72,2.09,.28,2.84,"#695646",.65));
      p.push(box(s*5.59,3.94,-7.8,2.59,8.6,17,"#212633",.62));
      for(let k=0;k<9;k++){
        const x=s*5.67,y=.37+k*.91;
        p.push(box(x,y,.45,2.59,.86,1.6,k%3===0?"#617082":"#526175",.59));
        for(const d of [-1,1])p.push(box(x+d*.98,y,1.29,.32,.86,.18,"#758393",.6));
      }
      for(const y of [.21,3.97,7.86,8.38])p.push(box(s*5.67,y,.56,2.85,.22,1.8,"#867364",.68),
        box(s*5.67,y+.1,.55,2.91,.063,1.89,gold,.81));
      // Recessed fluted brass lanterns and copper cap roofs.
      const x=s*5.67;
      p.push(box(x,4.18,1.33,1.27,5.94,.18,iron),box(x,4.18,1.46,.63,4.85,.19,"#ffd795",.94),
        box(x,4.18,1.57,.29,4.81,.05,"#fff0c4",1));
      for(const d of [-1,1])p.push(box(x+d*.41,4.18,1.55,.079,5.23,.15,gold,.7));
      for(const y of [1.65,2.1,4.18,6.26,6.71])p.push(box(x,y,1.59,.97,.11,.18,copper,.6));
      p.push(M.moved(M.lathe({profile:[[1.29,0],[.76,.45],[.62,.52],[.54,.56],[.54,1.22],[.74,1.28],[.18,1.68],[0,1.89]],
        segments:8,color:"#497069",emissive:.63}),x,8.49,.47),drum(x,9.07,.47,.57,.61,cream,.96));
    }
    course(4.28,5.44,-.22,1.84,"#262733",.6);
    course(4.17,5.32,.72,.94,["#778798","#87939f","#687a8f","#8d8c91"],.69,.005);
    course(4.08,4.21,1.15,.24,gold,.76);
    course(5.32,5.48,.81,.33,"#ab764d",.74);
    yield;
    const brick=["#855d48","#594339","#493b36","#312d32","#272530","#1b1e28","#151a22","#10141e"];
    for(let i=0;i<brick.length;i++){
      const z=-i*2-1,e=.72-i*.04;
      course(4.29,4.58,z,2.015,brick[i],e);
      if(!(i%2))course(4.07,4.32,z,.37,i?"#524d4d":"#a07756",e,.003);
      for(const s of [-1,1]){
        p.push(box(4.25*s,1.89,z,.22,4.3,2.01,brick[i],e));
        if(i%2)continue;
        p.push(box(4.17*s,1.9,z,.28,4.2,.37,i?"#524d4d":"#a07756",e),
          box(3.95*s,2.56,z,.32,1.03,.48,iron),box(3.86*s,2.56,z,.31,.69,.34,"#ffbd67",1-i*.076),
          box(3.86*s,2.56,z,.32,.066,.36,copper),box(3.89*s,3.12,z,.56,.14,.64,gold,e));
      }
    }
    p.push(box(0,4,-bore,10,9,.26,"#070d16",.8));
    return mesh(...p);
  };
  const tunnelTrack=side=>{
    const p=[],bend=z=>-side*.00265*z*z;
    for(let z=0;z<bore;z++){
      const e=.79-.039*z;
      if(z)p.push(box(bend(z),-.19,-z,4.56,.18,.44,wood,e));
      for(const s of [-1,1]){
        const x=1.33*s;
        p.push(beam(x+bend(z),.025,-z,x+bend(z+1),.025,-z-1,.15,"#c69867",e));
      }
    }
    return mesh(...p);
  };
  // A shoulder of fractured granite wraps the arch, rising behind the
  // coping and dropping away into the two wooded banks.
  const outcrop=(rock,lite)=>{
    const g=M.geometry(),trees=M.geometry(),n=lite?48:92,rows=12;
    let spine=0;
    for(let k=0;k<=n;k++){
      const a=k*pi/n,c=Math.cos(a),h=Math.sin(a);
      spine=spine*.68+rock()-.5;
      const rise=spine+Math.sin(a*7)*.83+Math.sin(a*13)*.4;
      for(let j=0;j<=rows;j++){
        const u=j/rows,d=Math.min(1,u*5),r=4.89+u*10.76;
        const x=r*c+d*(rock()-.5)*.52,z=-.19-18*u*u-(rock()*.97+spine*.52+.52)*d;
        const y=4+4.89*h+d*(rise*h+rock()*.58)+u*(8*h-6)+h*Math.sin(pi*u)*2.23;
        const v=M.pushVert(g,x,y,z);
        if(j && k){
          const b=v-rows-1,t=Math.floor(18+rock()*13+j*1.27+9*c+5*spine);
          const frost=h>.61 && j>4 && rock()<.19?24:0;
          M.face(g,[b-1,b,v-1],[t,t+10,t+21],{emissive:.73});
          M.face(g,[v-1,b,v],[t+frost,t+12+frost,t+26+frost],{emissive:.77});
        }
        if(j>=4 && j<=10 && h>.24 && rock()<.46)
          fir(trees,x,y-.28,z,.76+rock()**2*2.95,rock);
      }
    }
    return M.merge(g,trees);
  };
  // Set each chalet on its own stone plinth. Keep the overhanging
  // eaves, shutters and balcony rails in relief for oblique views.
  const chalet=(p,x,y,z,rand,lite)=>{
    const w=1.14+rand()*.45,h=1.28+rand()*.39,rise=.66+rand()*.63;
    const paint=["#944b36","#3d615b","#ae7954","#785145"][Math.floor(rand()*4)];
    const snow="#acbfd0",oak="#482b26",wall=rand()<.5?"#836a59":"#635f60";
    const part=(u,v,d,b,a,l,col,e=.62)=>p.push(box(x+u,y+v,z+d,b,a,l,col,e));
    part(0,-.81,0,2*w,1.62,2.5,wall);
    part(0,-2.94,0,2*w+.23,2.84,2.86,"#37394a");
    part(0,-1.58,.15,2*w+.39,.17,3.08,"#696364");
    part(0,-1.46,1.51,2*w+.34,.08,.46,snow);
    part(0,-.92,1.31,.59,1.16,.17,oak);
    part(0,-.92,1.41,.43,1.13,.07,paint);
    part(0,-.67,1.46,.24,.31,.045,"#ffbb6c",.91);
    part(0,-.68,1.49,.037,.34,.025,wood);
    part(.16,-1,1.47,.055,.069,.05,gold);
    if(!lite)for(let j=0;j<4;j++)part(0,-1.89-j*.32,1.42,w*2+.23,.034,.13,"#51505b");
    part(0,h*.5,0,w*2,h,2.53,paint);
    part(0,0,.18,w*2+.28,.16,2.94,oak);
    part(0,h,0,w*2+.33,.17,2.78,oak);
    p.push(M.moved(M.prism([[-w,0],[w,0],[0,rise]],2.5,paint,.63),x,y+h,z));
    const slope=Math.atan2(rise,w),len=(w+.32)/Math.cos(slope);
    for(const s of [-1,1]){
      const cx=x+s*(w+.32)/2,cy=y+h+rise-len*Math.sin(slope)/2;
      p.push(M.moved(M.turnedZ(box(0,0,0,len+.07,.17,3.17,iron,.62),-s*slope),cx,cy,z),
        M.moved(M.turnedZ(box(0,0,0,len+.05,.087,3.2,snow,.71),-s*slope),cx,cy+.13,z),
        beam(x,y+h+rise,z+1.61,x+s*(w+.27),y+h-.27*Math.tan(slope),z+1.61,.11,oak,.77));
      part(s*(w-.09),(h-1.52)*.5,1.28,.12,h+1.52,.14,oak);
      p.push(beam(x+s*w*.81,y-.61,z+1.31,x+s*w*.81,y-.04,z+1.69,.091,oak,.63));
      part(s*w*.8,-.27,1.45,.106,.5,.35,oak);
      if(!lite){
        part(s*(w+.01),h*.49,.04,.05,.58,.61,fire,.83);
        part(s*w*.46,h+rise*.2,1.26,.079,rise*.5,.09,oak);
      }
    }
    const flue=(rand()<.5?-.58:.58)*w;
    part(flue,h+rise-.17,-.36,.32,1.42,.44,"#734039");
    part(flue,h+rise+.48,-.36,.43,.17,.53,iron);
    part(flue,h+rise+.58,-.36,.45,.06,.56,snow);
    part(0,h+rise*.33,1.27,.31,.28,.08,oak);
    part(0,h+rise*.33,1.32,.19,.19,.045,rand()>.4?fire:iron,.89);
    const panes=rand()>.48?3:2;
    for(let i=0;i<panes+2;i++){
      const low=i>=panes,u=low?(i===panes?-1:1)*w*.52:(i-(panes-1)*.5)*w*1.21/(panes-1);
      const v=low?-.75:h*.51;
      const lit=rand()>(low?.49:.13);
      part(u,v,1.29,.55,.81,.1,oak);
      part(u,v,1.36,.435,.69,.058,lit?(rand()<.45?"#ffac57":"#ffdf99"):"#263446",lit?1:.66);
      part(u,v,1.4,.043,.72,.044,oak);
      part(u,v+.084,1.401,.47,.043,.044,oak);
      if(!lite){
        for(const s of [-1,1])part(u+s*.333,v,1.32,.107,.75,.09,low?paint:oak);
        part(u,v-.407,1.38,.71,.068,.21,snow,.75);
      }
    }
    if(!lite)for(let i=0;i<5;i++)part(0,h*(i+.5)/5,1.267,2*w,.032,.021,oak);
    part(0,.46,1.61,w*2+.17,.071,.09,oak);
    part(0,.51,1.61,w*2+.18,.036,.1,snow,.78);
    for(let j=-5;j<=5;j++)part(w*j/5,.25,1.61,.066,.45,.076,oak);
  };
  // Broken tiers of branches catch the moon on their upper edges.
  const fir=(g,x,y,z,h,rand)=>{
    const shade=8+Math.floor(rand()*12);
    for(let j=0;j<6;j++){
      const w=h*(.25-j*.032)*(.84+rand()*.28),base=y+h*(j*.134-.06);
      const a=M.pushVert(g,x-w,base,z);
      M.pushVert(g,x,base+h*(.32-j*.007),z-.04);
      M.pushVert(g,x+w,base+.033*h,z);
      M.pushVert(g,x+w*(rand()-.5),base-h*.066,z+w*.74);
      M.face(g,[a+3,a+1,a],[shade,shade+15,shade+21],{emissive:.88});
      M.face(g,[a+2,a+1,a+3],[shade,shade+7,shade+11],{emissive:.71});
    }
  };
  // One continuous divide around the basin, in degrees from due east.
  // Each sector faces the station so the firs use the same upright
  // branch geometry as the shoulders of the two tunnels.
  const skyline=[[-144,-14],[-123,13],[-115,19],[-110,17],[-104,29],[-100,26],[-97,33],[-94,31],[-92,32],[-87,21],
    [-82,29],[-79,30],[-75,37],[-71,28],[-67,25],[-60,21],[-53,26],[-50,24],[-44,19],[-36,15],[-27,22],
    [-20,23],[-12,28],[-8,24],[1,19],[7,20],[14,15],[25,19],[32,28],[35,26],[39,30],[49,17],
    [56,23],[60,22],[65,29],[68,30],[71,34],[77,24],[80,23],[83,18],[86,14],[89,8],[92,3],[96,-7]];
  // The valley seen from the chapel. Use the same bearings, peaks and curved
  // viaduct as the full railway without starting a train or loading its cars.
  const distantValley=M.cached(()=>{
    const range=M.geometry(),parts=[range],rand=BL.math.mulberry32(2309);
    let last;
    for(let i=1;i<skyline.length;i++){
      const [a,h]=skyline[i-1],[b,k]=skyline[i];
      for(let j=0;j<4;j++){
        const t=j/4,angle=(a+(b-a)*t)*pi/180,top=h+(k-h)*t+rand()*2-1;
        const reach=BL.math.clamp((Math.abs(Math.sin(angle))-.18)*1.8,0,1);
        const radius=115+74*reach*reach*(3-2*reach)+rand()*6;
        const vertex=(r,y)=>M.pushVert(range,24+r*Math.cos(angle),y,r*Math.sin(angle));
        const row=[vertex(radius,top),vertex(radius-14,top*.7),vertex(radius-46,-4)];
        if(last)for(let n=0;n<2;n++){
          const tone=(n?16:30)+Math.floor(rand()*12)+(n===0 && top>27?33:0);
          M.face(range,[last[n],last[n+1],row[n+1],row[n]],[tone,tone+12,tone+29],{emissive:.9});
        }
        // A broken fir line below the snow caps, in the same batch as the ridge.
        for(let n=0;n<3;n++){
          const f=rand(),r=radius-44+27*f,y=-4+f*(top*.7+4);
          const tree=[vertex(r,y+2+rand()*5)];
          for(const side of [-1,1])tree.push(M.pushVert(range,24+r*Math.cos(angle),y,r*Math.sin(angle)+side*1.6));
          M.face(range,tree,[12,27,37],{emissive:.65});
        }
        last=row;
      }
    }
    for(let z=-portalZ;z<portalZ;z+=10){
      const end=Math.min(z+10,portalZ);
      const x=trackX(z),u=trackX(end);
      parts.push(beam(x,3.4,z,u,3.4,end,1.3,copper),box(x,4.4,z,.7,.7,.7,fire,1),
        box(x,0,z,.8,7,.8,iron),beam(x,3,z,u,-2,end,.5,iron));
    }
    for(let i=1;i<hallBays.length;i++){
      const start=hallBays[i-1],end=hallBays[i],w=hallWidth(start),z=(start+end)/2;
      parts.push(box(8,2,z,2*w,4,end-start,blue),box(8,6,z,2*w-1,4,end-start,"#294558",.62),
        M.moved(M.prism([[-w,0],[w,0],[w*.7,2],[0,3],[-w*.7,2]],end-start,blue,.72),8,8,z),
        box(8-w,4.5,start,.4,9,.4,gold,.8),box(8-w,3.8,z,.6,.32,end-start,fire,.85));
    }
    for(const s of [-1,1]){
      const z=s*portalZ,x=trackX(z);
      // Each portal faces along the tangent to the track.
      const homes=[box(0,0,-4,66,9,14,"#2b3541"),box(0,6,3,8,6,1,iron)];
      for(const dx of [-27,-13,13,27]){
        const y=8+Math.cos(dx*.49);
        homes.push(box(dx,y,-4,9,9,9,wood),box(dx,y+.5,.5,7,1.5,.6,fire,1),
          M.moved(M.prism([[-5,0],[5,0],[0,4]],10,"#a1b4cc",.7),dx,y+4.5,-4));
      }
      parts.push(M.moved(M.turnedY(M.merge(...homes),Math.atan(.006*z)+(s>0?pi:0)),x,0,z));
    }
    const g=M.merge(...parts);
    g.castShadow=false;g.twoSided=true;g.fogPierce=.61;
    return BL.pokerMarble.staticMesh(g);
  });
  const mountains=function* (root,lite){
    const rand=BL.math.mulberry32(2309),grid=new Float32Array(1024);
    for(let i=0;i<grid.length;i++)grid[i]=rand()*2-1;
    const noise=x=>{
      const k=Math.floor(x),t=x-k;
      return grid[k&1023]*(1-t)+grid[(k+1)&1023]*t;
    };
    // A cold skylight fills the shadowed rock. Snow settles on shelves
    // and retreats from the steep faces, even above the snow line.
    let sunX,sunZ;
    const facet=(g,a,b,c,woods,random=rand)=>{
      const v=g.verts,i=a*3,j=b*3,k=c*3;
      const x=v[j]-v[i],y=v[j+1]-v[i+1],z=v[j+2]-v[i+2];
      const dx=v[k]-v[i],dy=v[k+1]-v[i+1],dz=v[k+2]-v[i+2];
      const nx=y*dz-z*dy,ny=z*dx-x*dz,nz=x*dy-y*dx;
      const norm=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
      const light=Math.max(0,(ny*.69+nx*sunX+nz*sunZ)*norm);
      const h=(v[i+1]+v[j+1]+v[k+1])/3;
      const ice=woods?0:BL.math.clamp((h-27.4)*.145+ny*norm*1.31+random()*.22-.75,0,1);
      const mist=BL.math.clamp(1-h/19,0,1);
      const t=Math.round((woods?13+light*15:21+light*28+ice*(31+78*light))+mist*8+random()*5);
      M.face(g,[a,b,c],[t,t+12,t+(woods?23:32)],{emissive:.84});
    };
    const n=lite?36:72,rows=lite?10:16;
    // The southern ridge is visible end-on across the bay. Return the
    // crest around the far slope and under the water to the same foot
    // vertices, so the rock stays continuous even at the last headland.
    const rock=BL.math.mulberry32(23091);
    const closeRidge=(g,mid)=>{
      const v=g.verts;
      let prev;
      for(let i=0;i<=n;i++){
        const angle=mid-24+i*48/n,r=(angle-mid)*pi/180;
        const top=i*(rows+1),foot=top+rows;
        const x=v[3*top],y=v[3*top+1],z=v[3*top+2];
        const depth=v[3*foot+1]-12-4*noise(angle*.66);
        const width=20+5*noise(angle*.25)+2*noise(angle*1.3);
        const outer=(d,h)=>M.pushVert(g,x+d*Math.sin(r),h,z-d*Math.cos(r));
        const strip=[top,outer(width*.38,y-4+noise(angle*.87)),
          outer(width,y*.46-7),outer(width*1.16,depth*.63),
          outer(width*.64,depth),outer(-13,depth-6),foot];
        if(prev)for(let k=1;k<strip.length;k++){
          facet(g,prev[k-1],strip[k-1],strip[k],k>2,rock);
          facet(g,prev[k-1],strip[k],prev[k],k>2,rock);
        }
        if(angle===48 || angle===96){
          const centre=outer(-7,(y+depth)/2);
          const cap=(a,b)=>angle===48?facet(g,b,a,centre,true,rock):facet(g,a,b,centre,true,rock);
          for(let j=top;j<foot;j++)cap(j,j+1);
          for(let j=1;j<strip.length;j++)cap(strip[j],strip[j-1]);
        }
        prev=strip;
      }
    };
    let crest=1;
    for(let sector=0;sector<5;sector++){
      const g=M.geometry(),trees=M.geometry(),mid=sector*48-120;
      const azimuth=mid*pi/180;
      sunX=.65*Math.sin(azimuth)+.32*Math.cos(azimuth);
      sunZ=.65*Math.cos(azimuth)-.32*Math.sin(azimuth);
      for(let i=0;i<=n;i++){
        const angle=mid-24+i*48/n,r=(angle-mid)*pi/180;
        while(angle>skyline[crest][0])crest++;
        const a=skyline[crest-1],b=skyline[crest];
        const peak=a[1]+(b[1]-a[1])*(angle-a[0])/(b[0]-a[0]);
        const top=peak+1.56*noise(angle*.43)+.77*noise(angle*1.3);
        const shoulder=Math.min(top-1,13.6+4.1*noise(214+angle*.124)+1.44*noise(angle*.59));
        // Let the railway ridge run out into the water east of the
        // crater. Keep low shoulders descending all the way to the tip.
        const dip=angle>77?Math.min(2.08,(top-shoulder)*.24):2.08;
        for(let j=0;j<=rows;j++){
          const u=j/rows,low=j>rows-4;
          const h=low?shoulder-(j-rows+4)**2*1.78:top+(shoulder-top)*j/(rows-4)-Math.sin(j*pi/(rows-4))*dip;
          // Long flutes break into narrow ribs on the descent. Match
          // boundary vertices exactly, including across sector joins.
          const sweep=angle+u*noise(angle*.073)*7;
          const fold=5*noise(sweep*.26)+2.3*noise(sweep*.71+u*2)+1.07*noise(sweep*1.67-u);
          // The valley opens towards both tunnel mouths.
          const retreat=BL.math.clamp((Math.abs(Math.sin(angle*pi/180))-.18)*1.8,0,1);
          const radius=115-47*u+fold+noise(angle*2.3+j*47)*.61+74*retreat*retreat*(3-2*retreat);
          const y=h+(j?noise(angle*1.54+j*31)*.89:0);
          const bearing=r+Math.sin(j*.39+angle*.256)*Math.sin(i*pi/n)*.021;
          const v=M.pushVert(g,radius*Math.sin(bearing),y,-radius*Math.cos(bearing));
          if(i && j){
            const q=v-rows-1;
            if(rand()<.5){
              facet(g,q-1,q,v-1,low);facet(g,v-1,q,v,low);
            }else{
              facet(g,q-1,q,v,low);facet(g,q-1,v,v-1,low);
            }
          }
          if(i && j>=rows-5 && j<rows && y>0 && rand()<(j===rows-5?.39:.84)){
            const size=2.4+rand()**2*9.1;
            fir(trees,(radius-.09)*Math.sin(bearing),y-.33,-(radius-.09)*Math.cos(bearing),size,rand);
          }
        }
        if(i%16===15)yield;
      }
      // The rail cut exposes the foot of the eastern cliff. Carry its folds
      // down behind the falling code, losing the cold skylight with depth.
      if(mid===-24){
        const bands=6;
        for(let i=0;i<=n;i++){
          const foot=i*(rows+1)+rows,x=g.verts[foot*3],y=g.verts[foot*3+1],z=g.verts[foot*3+2];
          let above=foot;
          for(let j=1;j<=bands;j++){
            const u=j/bands,fold=noise(i*.43+j*.86);
            const v=M.pushVert(g,x,y-146*u*u+2*fold,z-3*fold);
            if(i){
              const left=j===1?foot-rows-1:above-bands;
              const k=Math.round((1-u)**2*(18+5*fold));
              M.face(g,[left,v-bands,v,above],[7+k,7+1.5*k,12+2*k],{emissive:.84});
            }
            above=v;
          }
        }
      }
      if(mid===72)closeRidge(g,mid);
      add(root,mesh(g,trees),24,0,0,-azimuth-pi/2);
      yield;
    }
  };
  const landscape=function* (root,lite){
    const rand=BL.math.mulberry32(1789);
    yield* mountains(root,lite);
    const lining=yield* tunnel();yield;
    for(const side of [-1,1]){
      const rock=BL.math.mulberry32(402+side);
      const mouth=side*portalZ;
      const portal=add(root,null,trackX(mouth),4,mouth,Math.atan(.006*mouth)+(side>0?pi:0));
      add(portal,lining);
      add(portal,mesh(outcrop(rock,lite)));
      add(portal,tunnelTrack(side));
      add(portal,medal(1.87),0,8.94,1.47);
      yield;
      // A low row of lamp-lit cottages breaks up the cliff face. Keep the
      // portal opening clear, including the outer swing of the coaches.
      for(const sideBank of [-1,1]){
        const village=[],bluff=M.geometry(),trees=M.geometry();
        const span=34,samples=lite?40:82;
        const ground=u=>1.57+Math.sin((u-3)*.24)*1.45+.51*Math.sin(u*.61);
        for(let i=0;i<=samples;i++){
          const u=span*i/samples,x=sideBank*(6+u),rise=ground(u)-Math.max(0,u-span+4)*1.1;
          const inset=rock()*.7+Math.sin(u*1.33)*.3;
          // The front ledges, house foundations and the slope behind
          // them are one section. Fan the upper ridges into the divide.
          // Fold the far end of the southern bluff into the descending
          // ridge, leaving the level foundations at t = 0 unchanged.
          const tip=side>0 && sideBank>0?BL.math.clamp((u-11)/(span-11),0,1):0;
          const taper=tip*tip*(3-2*tip);
          const rows=lite?15:23;
          for(let j=0;j<=rows;j++){
            const t=Math.max(0,(j-7)/(rows-7)),ridge=Math.sin(u*.37+t*3)+.46*Math.sin(u*1.19-t*7);
            const shoulder=Math.sin(t*pi);
            const y=j<7?rise-(6-j)*1.52-(j===0?14:rock()*.77):
              rise+.2+(18-25*taper)*t+shoulder*(1-.69*taper)*(3.25*ridge+rock()*2.61+1.2);
            const z=j<7?(6-j)*1.21-.36-inset+rock()*.44:-9-(53-22*taper)*t+shoulder*ridge*2.24;
            const p=x+sideBank*t*(1.45*u-7.2-26*taper);
            const a=M.pushVert(bluff,p,y,z);
            if(i && j){
              const b=a-rows-1,v=12+Math.floor(rock()*16+Math.min(9,j)*1.6+16*t+6*ridge);
              M.face(bluff,sideBank>0?[b-1,a-1,a]:[a,a-1,b-1],[v,v+9,v+20],{emissive:.74});
              M.face(bluff,sideBank>0?[b-1,a,b]:[b,a,b-1],[v+4,v+13,v+23],{emissive:.74});
            }
            if(j>7 && t<.78 && y> -4 && rock()<(lite?.18:.28))fir(trees,p,y-.38,z,1.34+rock()*4.66,rock);
          }
        }
        village.push(bluff);
        for(let i=0;i<(lite?108:231);i++){
          const u=1.14+rock()*(span-4),z=rock()*5.48;
          fir(trees,sideBank*(6+u),ground(u)-1.36-z*1.26,z,1.26+rock()**2*4.51,rock);
        }
        // Set the doors at carriage scale. Widen the spacing
        // and bury the deeper foundations in the same hillside.
        const scale=2.28;
        let u=3.23*scale;
        const path=[];
        while(u<span-2.1*scale){
          const x=sideBank*(6+u),y=ground(u)+1.37+rand()*.43,z=-3.55-rand()*1.74;
          const house=[];
          chalet(house,0,0,0,rand,lite);
          const home=M.merge(...house);
          for(let k=0;k<home.verts.length;k+=3){
            home.verts[k]=x+home.verts[k]*scale;
            home.verts[k+1]=y+(scale-1)*1.52+home.verts[k+1]*scale;
            home.verts[k+2]=z+home.verts[k+2]*scale;
          }
          village.push(home);
          // The doorsteps meet a stone lane climbing around the bluff.
          // A retaining wall follows the grade below the snowy coping.
          const sill=y-1.52;
          path.push({x,y:sill});
          village.push(box(x,sill-.18,z+3.96,1.84,.28,2.32,"#75685e"),
            box(x,sill-.08,z+4.02,1.87,.112,2.46,"#a59f98"));
          for(const s of [-1,1])village.push(box(x+s*.94,sill+.27,z+4.21,.089,.74,1.78,wood));
          for(let j=0;j<4;j++)fir(trees,x+rand()*9-4.5,y-1.57,z-4.3,5.9+rock()*8.1,rock);
          u+=(3.93+rand()*1.74)*scale;
        }
        for(let j=1;j<path.length;j++){
          const a=path[j-1],b=path[j],angle=Math.atan((b.y-a.y)/(b.x-a.x)),w=Math.hypot(b.y-a.y,b.x-a.x);
          const span=(h,d,y,z,color)=>M.moved(M.turnedZ(box(0,0,0,w+.12,h,d,color,.64),angle),
            (a.x+b.x)/2,(a.y+b.y)/2+y,z);
          village.push(span(2.5,1.65,-1.35,.21,"#474251"),span(.15,1.96,-.11,.27,"#9498a3"),
            span(.083,.18,.88,1.19,copper),span(.11,.19,-.061,1.19,cream));
          for(let k=0;k<=5;k++){
            const x=a.x+(b.x-a.x)*k/5,y=a.y+(b.y-a.y)*k/5;
            village.push(box(x,y+.39,1.19,.103,1,.104,iron));
            if(k===2)village.push(box(x,y+1.22,1.19,.13,1.83,.13,iron),box(x,y+2.13,1.19,.34,.53,.34,fire,1),
              box(x,y+2.43,1.19,.47,.094,.47,copper));
          }
        }
        // At the end of the lane the stream leaves the lip in
        // separate strands, widening under gravity over the lower rocks.
        if(sideBank===-1){
          const falls=M.geometry(),rand=BL.math.mulberry32(479),x=-36,y=ground(30);
          for(let j=0;j<12;j++){
            const dx=(j-5.5)*.145,reach=2.85+rand()*.67;
            for(let k=0;k<=9;k++){
              const t=k/9,u=x+dx*(1+t*t*.56),v=y+.08-14*t*t,z=-1.47+reach*t*3+.12*rand();
              const a=M.pushVert(falls,u-.08,v,z);
              M.pushVert(falls,u+.09,v,z);
              if(k){
                const l=48+Math.floor(rand()*37+35*t);
                M.face(falls,[a-2,a,a+1,a-1],[l,l+36,l+53],{emissive:.77});
              }
            }
          }
          village.push(falls);
        }
        village.push(trees);
        add(portal,mesh(...village));yield;
      }
    }
    // Keep the gauge normal to the curve, including the last sleepers
    // under the portal arches. The running surface meets the tyre at 4.1.
    const railX=(z,s)=>trackX(z)+s*1.33*Math.sqrt(1+.000036*z*z);
    for(let z=-portalZ-1;z<portalZ;z+=10){
      const p=[],x=trackX(z),u=trackX(z+10),sill=z===0?3.05:2.35;
      const bankZ=z+origin,overFalls=bankZ<stationBank && bankZ+10>northBank;
      for(const s of [-1,1]){
        // Low amber markers on the casino side leave the passing names clear.
        const a=x+s*2.28,b=u+s*2.28,signal=s<0?4.22:5.1;
        p.push(beam(a,3.62,z,b,3.62,z+10,.34,iron),beam(a,sill,z,b,sill,z+10,.23,copper),
          bankZ>northBank && bankZ<stationBank?box(a,1.77,z,.51,3.56,.51,blue):box(a,-5.2,z,.64,17.5,.65,blue),
          box(a,(3.69+signal)/2,z,.1,signal-3.69,.1,copper),box(a,signal,z,.22,.36,.22,s<0?fire:red,1));
        for(let v=z;v<z+10;v+=2)p.push(beam(railX(v,s),4.025,v,railX(v+2,s),4.025,v+2,.15,gold));
        // The concourse crosses underneath this span. Tie it below the deck.
        const top=z===0?-.74:2.4;
        // A continuous lower chord carries the open span between the falls.
        if(overFalls){
          p.push(beam(a,.12,z,b,.12,z+10,.36,blue));
          for(let j=0;j<4;j++)p.push(beam(a+(b-a)*j/4,j%2?top:.12,z+j*2.5,
            a+(b-a)*(j+1)/4,j%2?.12:top,z+(j+1)*2.5,.23,copper));
        }else p.push(beam(a,-7,z,b,top,z+10,.24,iron),beam(a,top,z,b,-7,z+10,.24,iron));
        for(let j=0;j<5;j++)p.push(beam(a+(b-a)*j/5,j%2?sill+.05:3.6,z+j*2,a+(b-a)*(j+1)/5,j%2?3.6:sill+.05,z+j*2+2,.13,gold));
      }
      for(let v=z;v<z+10;v++)p.push(M.moved(M.turnedY(box(0,0,0,4.6,.19,.48,wood),
        Math.atan(.006*v)),trackX(v),3.85,v));
      for(const s of [-1,1]){
        const a=x+s*2.28,b=u+s*2.28;
        for(const y of [2.29,3.49])p.push(box(a,y,z,.83,.17,.81,copper),box(a,y+.11,z,.91,.071,.88,gold));
        for(let j=0;j<5;j++){
          const t=j/5;
          p.push(box(a+(b-a)*t,(sill+3.55)/2,z+j*2,.11,3.56-sill,.14,iron),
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
  const compartments=mask=>panel(9.28,1.52,1152,168,(c,W,H)=>{
    const light=c.createLinearGradient(0,0,0,H);
    light.addColorStop(0,"#b8682e");light.addColorStop(.28,"#ffe4a0");
    light.addColorStop(.74,"#e89c52");light.addColorStop(1,"#89452f");
    c.fillStyle=light;c.fillRect(0,0,W,H);
    for(let j=0;j<4;j++){
      c.save();c.translate(144+j*288,0);c.scale(1.5,1);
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
  // The tender has an open drawbar. Passenger cars also share a pleated
  // vestibule, inset into both end walls even on the outside of a curve.
  const coupling=(covered,lite)=>{
    const p=[box(0,.88,0,.46,.23,1.64,iron),box(0,1.074,0,2.19,.18,1.49,"#403436"),
      box(0,1.17,0,2.23,.045,1.46,copper)];
    for(const s of [-1,1]){
      const x=s*1.32;
      p.push(box(x,.95,0,.25,.26,1.55,iron),box(x,.95,0,.32,.33,.12,copper),
        box(x,.95,0,.35,.36,.056,gold),box(s*1.104,1.13,0,.056,.088,1.4,gold));
      // Paired air lines with turned fittings below the buffer beam.
      for(const end of [-1,1]){
        p.push(beam(s*.84,.87,end*.66,s*.84,.49,0,.083,"#332930"),
          box(s*.84,.74,end*.43,.13,.138,.145,copper));
      }
      p.push(box(s*.84,.49,0,.143,.146,.174,gold));
    }
    if(covered){
      p.push(box(0,2.51,0,2.09,2.71,1.39,"#16191e"),box(0,3.88,0,2.2,.105,1.33,iron));
      for(let j=-3;j<=3;j++){
        const z=j*.144,end=Math.abs(j)===3,col=end?copper:"#393033";
        p.push(box(0,3.93,z,2.21,.092,.064,col));
        for(const s of [-1,1]){
          p.push(box(s*1.071,2.54,z,.094,2.76,.071,col));
          if(end){
            p.push(box(s*1.128,2.52,z,.043,2.73,.032,gold));
            if(!lite)for(let k=0;k<6;k++)p.push(box(s*1.16,1.32+k*.471,z,.04,.055,.061,gold));
          }
        }
      }
      for(const s of [-1,1]){
        p.push(box(s*1.127,3.29,0,.142,.38,.26,iron),box(s*1.21,3.29,0,.099,.24,.174,fire,1));
        for(const y of [3.14,3.44])p.push(box(s*1.197,y,0,.223,.064,.27,gold));
      }
    }
    const g=mesh(...p);g.tintedMetal=.46;return g;
  };
  // Painted once per coach, shared by both sides. Compensate for the
  // lengthwise scale of the body so the brass number disc stays round.
  const bands=["#853841","#1d5951","#3b485d","#703d28"];
  const coachPlate=(i,last)=>{
    const w=last?4.89:6.43,h=last?1.12:1.37;
    const g=panel(w,h,last?672:864,124,(c,W,H)=>{
      const enamel=c.createLinearGradient(0,0,0,H);
      enamel.addColorStop(0,"#295354");enamel.addColorStop(.32,"#0b282e");enamel.addColorStop(1,"#05151c");
      c.fillStyle=enamel;c.fillRect(0,0,W,H);
      c.fillStyle="#d3a35e";
      for(const y of [0,H-4])c.fillRect(0,y,W,4);
      for(const x of [0,W-4])c.fillRect(x,0,4,H);
      c.fillStyle="#ecc078";c.beginPath();c.arc(59,62,42,0,2*pi);c.fill();
      c.fillStyle=bands[(i-1)%bands.length];c.beginPath();c.arc(59,62,37,0,2*pi);c.fill();
      c.textAlign="center";c.textBaseline="middle";
      c.fillStyle="#ffdd94";c.font="bold 43px Georgia,serif";c.fillText(String(i).padStart(2,"0"),59,64);
      const name=cars[i].toUpperCase();
      c.font="900 116px Arial,sans-serif";c.fillStyle="#fff2bf";
      const m=c.measureText(name);
      c.fillText(name,(W+96)/2,(H+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2,W-136);
      for(const x of [13,W-13])for(const y of [13,H-13]){
        c.fillStyle=gold;c.beginPath();c.arc(x,y,3,0,2*pi);c.fill();
      }
    });
    g.fogPierce=1;
    return g;
  };
  const rollingStock=function* (root,lite,plume){
    const loco=add(root,null),p=[box(0,1,0,2.39,.41,9,iron),box(0,1.25,0,2.39,.12,9,gold),
      box(0,1.34,-4.48,3.7,.55,.28,red),box(0,1.56,3.12,2.25,.54,2.6,iron),
      box(0,dock.floor-.06,3.12,3.4,.12,2.6,wood),
      box(0,2.48,4.33,3.4,1.13,.16,blue),box(1.62,2.48,3.1,.16,1.13,2.46,blue),
      box(-1.68,1.87,3.1,.14,.1,2.47,gold),box(0,3.02,4.33,3.4,.08,.18,gold),box(0,4.77,3.1,3.8,.32,3,iron),
      box(0,4.58,3.1,3.72,.095,2.94,gold)];
    yield* BL.pokerRailwayModels.engine(loco,lite);
    for(const s of [-1,1]){
      for(const z of [2,4.25])p.push(box(s*1.57,3.3,z,.17,2.76,.17,gold));
      p.push(box(s*1.26,2,-1,.17,.17,6.2,copper),box(s*1.31,1.24,-3.86,.29,.27,.55,red),
        beam(s*1.7,1.32,-4.5,s*1.7,.26,-5,.14,copper));
      for(let k=0;k<7;k++)p.push(beam(s*k*.24,1.2,-4.51,s*k*.24,.31,-5.19+k*.04,.093,gold));
    }
    for(const s of [-1,1]){
      for(const y of [1.87,2.59])p.push(beam(s*1.24,y,-3.95,s*1.24,y,1.98,.093,gold),
        beam(s*1.24,y,-3.95,s*.7,y,-4.23,.093,copper));
      for(let j=0;j<15;j++)p.push(box(s*1.734,1.855,-4.1+j*.58,.068,.085,.087,gold));
      p.push(box(s*1.67,4.36,3.14,.12,.32,2.4,red),box(s*1.67,4.19,3.14,.15,.054,2.4,gold),
        box(s*1.43,1.53,-4.64,.29,.28,.15,cream,1),box(s*1.02,3.69,1.62,.16,.81,.18,copper));
    }
    p.push(box(0,.29,-5.05,3.63,.17,.28,red));
    for(const s of [-1,1]){
      p.push(box(s*1.48,1.88,-.97,.52,.071,5.93,iron),box(s*1.73,1.876,-.97,.04,.054,5.93,gold),
        box(s*.377,3.79,-1.28,.073,.733,.105,copper),
        box(s*1.61,3.65,2.07,.198,1.08,.29,red),box(s*1.61,3.65,4.128,.198,1.08,.29,red),
        box(s*1.805,4.87,3.07,.061,.048,3.09,gold));
      for(let j=0;j<5;j++)p.push(beam(s*1.14,2.53,-3.41+j*1.14,s*1.24,2.53,-3.41+j*1.14,.082,copper));
      for(let j=0;j<3;j++){
        const z=-.63+j*.154;
        p.push(drum(s*.68,3.25,z,.058,.57+j*.13,gold,1,8),drum(s*.68,3.78+j*.13,z,.078,.082,copper,.7,8));
      }
      for(const z of [-3.16,1.28])p.push(drum(s*1.42,1.91,z,.196,.042,gold));
    }
    p.push(box(0,4.143,-1.28,.84,.08,.107,gold),box(0,4.959,3.09,2.61,.14,1.63,blue),
      box(0,5.037,3.09,2.72,.06,1.7,copper),drum(0,4.065,.41,.16,.042,gold));
    // The drivers rise to 1.8 m. Keep the planked floor and brass sill
    // above the tyres, with room for the side rods below.
    for(let i=0;i<10;i++)p.push(box(0,dock.floor-.01,1.96+i*.25,3.32,.026,.236,i%2?wood:"#6e3932"));
    for(const z of [2.09,4.14])p.push(box(-1.61,2.47,z,.16,1.1,.19,blue),
      box(-1.71,2.49,z,.047,.81,.052,gold));
    p.push(box(0,2.97,2.13,3.14,2.1,.14,iron),box(0,3.23,2.21,2.96,.066,.042,copper),
      box(0,4.12,2.18,2.9,.063,.067,gold),box(.06,4.47,3.13,.71,.079,.43,cream,1));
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
    const driver=yield* clerk(loco,.84,dock.floor,2.99,-pi/2,0,.78);yield;
    const door=add(loco,mesh(box(0,0,0,.092,1.1,2.42,blue),box(0,.56,0,.124,.067,2.45,gold),
      box(0,-.53,0,.124,.058,2.45,copper)),-1.86,2.51,3.1);
    board(door,-.051,0,0,-pi/2,2.29,.77,"THE SOVEREIGN","U.S. TREASURY · 1789");
    // A riveted coal tender fills the extra wheelbase behind the cab.
    // Keep the driver, door and circular driving wheels at their true size.
    const tender=[box(0,1,6.03,3.14,.48,2.94,iron),box(0,1.78,6.01,3.01,1.19,2.77,blue),
      box(0,2.39,6.01,3.12,.09,2.85,copper),box(0,2.46,6.01,2.9,.16,2.58,iron)];
    const coalRand=BL.math.mulberry32(112);
    for(let i=0;i<42;i++)tender.push(M.moved(M.turnedZ(box(0,0,0,.41,.33,.44,i%3?iron:"#30313b"),
      coalRand()),(i%7-3)*.39,2.48+.21*coalRand(),5+Math.floor(i/7)*.4));
    for(const s of [-1,1]){
      for(const y of [1.31,2.24])tender.push(box(s*1.51,y,6.01,.062,.043,2.69,gold));
      for(let j=0;j<6;j++)tender.push(box(s*1.52,1.77,4.73+j*.51,.078,1.07,.053,copper));
      tender.push(box(s*1.55,.84,6.01,.13,.12,2.87,"#60626a"),box(s*1.59,.91,6.01,.061,.044,2.9,gold),
        beam(s*1.52,1.33,4.74,s*1.52,2.22,5.72,.05,copper),beam(s*1.52,2.22,6.26,s*1.52,1.33,7.26,.05,copper));
      for(let j=0;j<6;j++)for(const y of [1.34,2.2])
        tender.push(box(s*1.57,y,4.73+j*.51,.053,.066,.065,gold));
    }
    const bunker=mesh(...tender);bunker.tintedMetal=.42;add(loco,bunker);yield;
    const {driverRadius,trailerRadius,trailerAxle,runningGear}=BL.pokerRailwayModels;
    const gear=yield* runningGear(loco,lite);
    // Keep the bogies in metres, outside the length scale of the coachwork.
    // Each frame pivots under the body, with two independently rolling axles.
    const axle=trailerAxle(lite),bogies=[];
    const frame=half=>{
      const parts=[];
      for(const s of [-1,1]){
        parts.push(box(s*1.56,.656,0,.148,.133,2*half+.37,iron),
          box(s*1.635,.733,0,.054,.044,2*half+.34,copper));
        for(let j=0;j<3;j++)parts.push(box(s*1.63,.547-j*.047,0,.081,.038,1.26*half-j*.18,"#687278"));
        parts.push(box(s*1.654,.552,0,.081,.264,.096,gold),box(s*1.53,.783,0,.18,.172,.42,iron));
        for(const z of [-half,half]){
          parts.push(box(s*1.58,trailerRadius,z,.192,.297,.318,copper),
            box(s*1.686,trailerRadius,z,.048,.22,.23,iron),box(s*1.722,trailerRadius,z,.04,.134,.134,gold));
        }
      }
      return mesh(...parts);
    };
    const bogie=(parent,body,z,half)=>{
      const pivot=add(parent,body,0,0,z);
      bogies.push({pivot,front:add(pivot,axle,0,trailerRadius,-half),rear:add(pivot,axle,0,trailerRadius,half)});
    };
    bogie(loco,frame(.68),6,.68);
    const base=2.82*pitch/10,half=.58*pitch/10,truck=frame(half);yield;
    // Brass sill and louvred firebox. The firelight stays inside the cab.
    const live=add(loco,mesh(box(0,2.77,2.22,2.9,.53,.09,fire,1)));
    const grate=[];
    for(let i=-8;i<=8;i++)grate.push(box(i*.17,2.77,2.3,.076,.59,.093,iron));
    add(loco,mesh(...grate));
    // A shared barrel roof with a raised, ventilated clerestory. The
    // compartment light ends inside the vestibule at each end of the car.
    const underframe=[box(0,.91,0,2.31,.26,9.34,iron),box(0,1,0,.53,.26,9.42,iron)];
    const coach=[box(0,1.44,0,3.47,1.22,9.3,"#14443e"),box(0,2.04,0,3.56,.1,9.34,gold),
      box(0,2.92,0,3.21,1.88,9.19,cream,.89),
      box(0,4.17,0,1.94,.41,8.49,blue),
      box(0,4.384,0,2.09,.086,8.62,copper),box(0,4.449,0,1.96,.058,8.48,iron)];
    for(const s of [-1,1]){
      for(let k=0;k<4;k++){
        const a=(k+.5)*.12;
        const panel=M.turnedZ(box(0,0,0,.486,.145,9.53,k%2?"#273536":"#202a2c"),-s*a);
        coach.push(M.moved(panel,s*3.99*Math.sin(a),.27+3.99*Math.cos(a),0));
      }
      coach.push(box(s*1.81,3.766,0,.082,.096,9.54,gold),box(s*.98,4.25,0,.035,.098,8.32,"#ecad60",.79));
      for(let j=-2;j<=2;j++){
        const z=j*2.32;
        coach.push(box(s*1.65,2.93,z,.17,1.83,.23,wood),box(s*1.74,2.93,z,.04,1.82,.046,gold),
          box(s*1.68,3.66,z,.18,.24,.51,red),box(s*1.735,3.54,z,.058,.042,.48,copper));
        if(j!==2)coach.push(box(s,4.253,z+1.16,.068,.164,.103,copper));
      }
      for(const y of [.94,1.08,3.41,3.78])coach.push(box(s*1.72,y,0,.067,.054,9.36,gold));
      for(const z of [-3.85,3.85]){
        // Brass-tipped grab rails and two timber steps below each door.
        for(const side of [-1,1]){
          const u=z+side*.467;
          coach.push(box(s*1.849,1.72,u,.047,.92,.047,gold),
            box(s*1.772,.674,u,.114,.491,.063,iron));
          for(const y of [1.283,2.165])coach.push(box(s*1.798,y,u,.172,.061,.052,copper));
        }
        for(let j=0;j<2;j++){
          const x=s*(1.755+.093*j),y=.798-.271*j;
          coach.push(box(x,y,z,.26,.068,1.06,wood),box(x+s*.135,y,z,.03,.06,1.07,gold));
        }
        coach.push(box(s*1.75,1.66,z,.06,1.36,.98,wood),box(s*1.79,1.66,z,.03,.9,.61,copper),
          box(s*1.812,1.66,z,.023,.79,.49,blue),box(s*1.81,1.91,z+.32,.063,.06,.19,gold));
      }
      const z=s*4.65;
      coach.push(box(0,3.09,z,3.47,1.47,.12,blue),box(0,3.91,z,2.36,.37,.123,iron),box(0,4.12,z,1.64,.209,.123,iron),
        box(0,2.32,s*4.77,1.51,2.89,.18,iron),box(0,2.35,s*4.872,1.23,2.6,.043,wood),
        box(0,2.97,s*4.9,.82,1.02,.022,copper),box(0,2.97,s*4.92,.71,.91,.023,"#ffc279",.83));
      for(const side of [-1,1]){
        coach.push(box(side*1.57,2.35,s*4.723,.077,2.83,.085,gold),
          box(side*1.24,2.28,s*4.74,.274,.37,.17,iron),box(side*1.24,2.28,s*4.84,.16,.23,.058,"#ff5932",1));
      }
      underframe.push(beam(s*1.44,.87,-1.94,s*1.44,.34,0,.079,copper),
        beam(s*1.44,.34,0,s*1.44,.87,1.94,.079,copper),box(s*1.44,.59,0,.082,.54,.082,gold));
    }
    for(let j=-3;j<=3;j++){
      coach.push(box(0,4.487,j*1.332,1.97,.036,.053,gold));
      if(j%2===0)coach.push(drum(0,4.48,j*1.332,.239,.121,iron,.51,8),drum(0,4.598,j*1.332,.271,.04,gold,.59,8));
    }
    yield;
    // Gilded rain gutter and brass diamonds set into the enamel doors.
    for(const s of [-1,1]){
      coach.push(box(s*1.831,3.86,0,.063,.074,9.5,copper),box(s*1.863,3.91,0,.054,.032,9.48,gold));
      for(const side of [-1,1]){
        const z=side*3.85,x=s*1.828;
        for(let j=0;j<3;j++){
          const u=.21-j*.055,v=.34-j*.063;
          for(const d of [-1,1])coach.push(beam(x,1.66-v,z,x,1.66,z+d*u,.026,gold),
            beam(x,1.66,z+d*u,x,1.66+v,z,.026,gold));
        }
      }
      for(let k=0;k<4;k++){
        const z=(k-1.5)*2.32;
        coach.push(box(s*1.753,3.706,z,.088,.117,.091,gold),
          box(s*1.753,2.104,z,.093,.051,2.08,copper));
        if(!lite)for(const d of [-1,1])coach.push(box(s*1.793,2.104,z+d*.97,.055,.058,.059,gold));
        for(let j=0;j<6;j++){
          const a=j*pi/6,b=a+pi/6;
          coach.push(beam(s*1.753,3.23+.475*Math.sin(a),z+1.063*Math.cos(a),
            s*1.753,3.23+.475*Math.sin(b),z+1.063*Math.cos(b),.038,gold,.46));
        }
      }
    }
    const body=mesh(...underframe,...coach),train=[loco],links=[],windows=[];
    const hitch=coupling(false,lite),gangway=coupling(true,lite);yield;
    body.tintedMetal=.38;
    const panes=[compartments(9),compartments(6)],wash=spill(13.6,3.76),pulse=[];
    wash.imageSurface.blend="add";yield;
    // The clock saloon shares the running gear and both buffer faces.
    // Recess its rear wall to leave a gallery either side of the gangway.
    const observation=[...underframe,box(0,1.04,0,3.52,.37,9.42,wood),box(0,1.55,-.39,3.46,.92,8.6,blue),
      box(0,2.53,-.39,3.19,1.19,8.53,"#91b8a0",.76),box(0,2.56,3.91,3.38,2.79,.12,wood)];
    const clockHands=[];
    for(let k=0;k<12;k++){
      const a=k*pi/12,b=(k+1)*pi/12;
      const x=1.68*Math.cos(a),y=3.13+2.36*Math.sin(a),u=1.68*Math.cos(b),v=3.13+2.36*Math.sin(b);
      const pane=box(0,0,0,Math.hypot(u-x,v-y)+.014,.052,8.65,k%3?"#30747a":"#599895",.73);
      observation.push(M.moved(M.turnedZ(pane,Math.atan2(v-y,u-x)),(x+u)/2,(y+v)/2,-.39),
        beam(x,y,-4.73,x,y,3.96,.056,copper));
      for(let j=0;j<=6;j++){
        const z=-4.7+j*1.435;
        observation.push(beam(x,y,z,u,v,z,.086,gold,.61));
        if(!lite)observation.push(box(x,y,z,.112,.114,.078,"#fad08a",.72));
        if(j<6 && k!==0 && k!==11){
          // A leaded transom and the reflected strip of sky in each light.
          const dx=u-x,dy=v-y;
          observation.push(beam(x+.21*dx,y+.21*dy,z,x+.21*dx,y+.21*dy,z+1.435,.032,copper),
            beam(x+.28*dx,y+.28*dy,z+.12,x+.28*dx,y+.28*dy,z+1.31,.022,"#89d5cd",.82));
        }
      }
    }
    for(const s of [-1,1]){
      for(let k=0;k<12;k++){
        const a=k*pi/12,b=a+pi/12,z=s*4.29-.39;
        const x=1.66*Math.cos(a),u=1.66*Math.cos(b),y=3.13+2.32*Math.sin(a),v=3.13+2.32*Math.sin(b);
        const fan=M.geometry();
        for(const [px,py] of [[0,3.11],[x,y],[u,v]])M.pushVert(fan,px,py,z);
        M.face(fan,s>0?[0,1,2]:[2,1,0],[42,100,107],{emissive:.71});
        observation.push(fan,beam(0,3.11,z,x,y,z,.052,copper));
      }
      observation.push(box(0,2.49,s*4.64,1.56,2.72,.54,blue),box(0,2.51,s*4.921,1.32,2.52,.031,wood),
        box(0,2.92,s*4.944,.79,1,.027,cream,.89),box(s*1.74,1.99,-.39,.073,.082,8.67,gold),
        box(s*1.695,3.13,-.39,.096,.089,8.74,gold),box(s*1.54,2.19,4.32,.094,.078,.81,gold),
        box(s*1.19,2.19,4.69,.83,.079,.081,gold),box(s*1.52,2.38,4.68,.15,.23,.13,"#ff633a",1));
      for(let k=0;k<=6;k++){
        const z=-4.7+k*1.435;
        observation.push(box(s*1.67,2.56,z,.12,1.16,.077,copper),box(s*1.74,2.56,z,.035,1.14,.033,gold));
      }
      for(let k=0;k<5;k++)observation.push(box(s*1.54,1.67,3.99+k*.175,.051,1,.04,copper),
        box(s*(1.51-k*.16),1.67,4.69,.051,1,.047,copper));
      observation.push(box(s*1.52,1.24,4.34,.22,.091,.8,gold));
    }
    observation.push(ring(0,4.51,4.02,.707,.092,gold),ring(0,4.51,4.06,.598,.043,copper),
      box(0,5.52,-.38,.17,.12,8.8,gold));
    const saloon=mesh(...observation),dial=medal(1.28,true),bitcoin=medal(.78);
    saloon.tintedMetal=.42;
    yield;
    for(let i=1;i<cars.length;i++){
      links.push(add(root,i===1?hitch:gangway));
      const last=i===cars.length-1;
      const n=add(root,last?saloon:body);n.scale.z=pitch/10;train.push(n);
      const car=add(n,null);car.scale.z=10/pitch;
      bogie(car,truck,-base,half);bogie(car,truck,base,half);
      if(i%4===0)yield;
      if(last){
        const face=add(n,dial,0,4.51,4.13);
        clockHands.push(add(face,mesh(box(0,.141,0,.052,.35,.04,wood)),0,0,.025),
          add(face,mesh(box(0,.196,0,.03,.449,.028,iron),ring(0,0,0,.049,.027,gold)),0,0,.052));
        for(const s of [-1,1])add(n,bitcoin,s*1.79,1.54,2.95,s*pi/2).scale.x=10/pitch;
      }
      for(const s of [-1,1]){
        const pane=add(n,panes[(i+(s>0?1:0))%2],s*1.614,last?2.56:2.86,last?-.39:0,s*pi/2);
        if(last){pane.scale.x=.92;pane.scale.y=.7;}
        windows.push(pane);
      }
      pulse.push(add(n,wash,-1.84,3.02,0,-pi/2));
      const plate=coachPlate(i,last);
      for(const s of [-1,1])add(n,plate,s*1.81,last?1.47:1.56,0,s*pi/2).glow=1.17;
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
    const move=(distance,t,brake,calm,age=-1,open=0)=>{
      door.position.z=3.1-2.47*open;
      // Arc length already accounts for braking. With travel toward -Z,
      // negative rotation about X cancels that motion at the rail head.
      const front=hiddenArc-((distance+hiddenArc-62)%circuit+circuit)%circuit;
      const headZ=trackZ(front),spin=-front/driverRadius;
      for(let i=0;i<train.length;i++){
        // Braking acts on the whole train.
        const n=train[i],z=i?trackZ(front+i*pitch):headZ;
        n.visible=Math.abs(z)<portalZ+bore+6;
        if(i)links[i-1].visible=n.visible && train[i-1].visible;
        if(i)reflections[i-1].visible=n.visible && Math.abs(z)>11 && Math.abs(z)<portalZ;
        if(!n.visible)continue;
        if(i){
          const wave=calm?0:Math.max(0,1-Math.abs(age-16-i*.49)*1.4);
          const glint=reflections[i-1];
          glint.position.z=z;glint.position.x=trackX(z)-2.2;
          // Clip reflected windows to the nearer bank. There is no water between them.
          const bankZ=z+origin,reach=Math.max(northBank-bankZ,bankZ-stationBank);
          if(reach<=0)glint.visible=false;
          glint.position.y=(bankZ>=stationBank?BL.pokerAquarium.BAY:BL.pokerFloor.TOP)+.034;
          glint.scale.z=Math.min(.93+.12*Math.sin(t*3+i),Math.max(0,reach)/4.4);
          glint.glow=.61+.19*Math.cos(t*4+i)+wave*1.84;
          pulse[i-1].visible=wave>0;pulse[i-1].glow=wave*2.74;
          windows[2*i-2].glow=windows[2*i-1].glow=1+wave*2.6;
        }
        n.position.x=trackX(z);n.position.y=4.1;n.position.z=z;n.rotation.y=Math.atan(.006*z);
        // Curvature of the parabola at this car. Offset the pivot from
        // the tangent and turn the wheelsets into the bend together.
        const slope=.006*z,curve=.006/((1+slope*slope)*Math.sqrt(1+slope*slope));
        const roll=(front+i*pitch)/trailerRadius;
        for(let j=i?2*i-1:0;j<=2*i;j++){
          const b=bogies[j],offset=b.pivot.position.z;
          b.pivot.position.x=.5*curve*offset*offset;
          b.pivot.rotation.y=curve*offset;
          b.front.rotation.x=roll;
          b.rear.rotation.x=roll+pi/6;
        }
        if(i && links[i-1].visible){
          // Bisect the adjoining tangents at the two buffer faces. The
          // midpoint of the car centres would drift outside on bends.
          const a=train[i-1],link=links[i-1],u=a.rotation.y,v=n.rotation.y;
          link.rotation.y=(u+v)*.5;
          link.position.x=(a.position.x+n.position.x+pitch*.5*(Math.sin(u)-Math.sin(v)))*.5;
          link.position.z=(a.position.z+z+pitch*.5*(Math.cos(u)-Math.cos(v)))*.5;
          link.position.y=n.position.y;
        }
      }
      if(loco.visible){
        bell.rotation.x=calm?0:.46*Math.sin(t*4.8);
        gear(spin);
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
          // Quartered cylinders exhaust alternately. Let each puff fade as
          // it leaves the drain cock instead of blinking the whole jet off.
          const release=.5+.5*s*Math.cos(2*spin-2*pi*u);
          n.visible=!calm;
          n.position.x=s*(1.78+u*1.27);n.position.y=.714+u*u*.88;n.position.z=-3.62+u*1.69;
          n.rotation.y=-pi*.27;n.rotation.z=i+u;
          n.scale.x=n.scale.y=.104+u*(.65+brake);n.smokeOpacity=(1-u)*(.07+.39*release*release+brake*.38);
        }
        driver.pose(t,calm,false,brake+.63*open,-.2+.2*open);
      }
      for(let i=0;i<steam.length;i++){
        const u=(t*.52+i/steam.length)%1,n=steam[i],z=headZ-2.9+u*10.26;
        // Four exhaust strokes per revolution. Drift away from the stack
        // only after the jet expands, so the wind never detaches its base.
        const pulse=Math.cos(4*spin-45.6*u),swirl=t*2.9+7*u+i*.43;
        n.visible=!calm && Math.abs(z)<portalZ;
        if(n.visible){
          n.position.x=trackX(z)+u*(1.45+.72*Math.sin(swirl));n.position.z=z;n.position.y=8.87+u*(7.6-2.6*u+.41*pulse);
          n.scale.x=.77+u*3.31;n.scale.y=.93+u*(2.38+.49*pulse);n.rotation.y=-pi/2;n.rotation.z=u+i;
          n.smokeOpacity=(1-u)*(.86+.13*pulse);
        }
        const f=sparks[i];f.visible=brake>.1 && !calm;
        f.position.x=-1.73-u;f.position.y=.15+u*(1-u);f.position.z=(i%4)*1.8-2.64+u*3;
      }
      return headZ;
    };
    return {move,train,links,clockHands};
  };
  // The two tracks share a tangent at the stop. Measure from the cab
  // threshold in locomotive coordinates, including the bend of the viaduct.
  const stop=-29.75,angle=Math.atan(.006*stop),across=4.55;
  const dock={arc:lengthAt(stop),x:11.88,z:-8.64,floor:1.92,stop,angle,across,
    endX:trackX(stop)+3.1*Math.sin(angle)-across*Math.cos(angle),
    endZ:stop+3.1*Math.cos(angle)+across*Math.sin(angle)};
  const span=dock.endZ-dock.z;
  const liftX=u=>dock.x+(dock.endX-dock.x)*u*u*(3-2*u)+span*Math.tan(angle)*u*u*(u-1);
  const liftY=u=>(4.1+dock.floor)*u*u*(3-2*u);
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
  // A two-ink engraving for the station broadsheet. The crimson coaches are the load.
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
      c.fillStyle=paper;c.textAlign="center";c.font="bold 26px Georgia,serif";c.fillText("IOU",x+38,54);
    }
  };
  // The conductor hauls a loose runner sideways. Draw the two gold
  // pulls after his rig so they meet the fist on either body model.
  const rugPull=function* (root){
    const stage=add(root,null,10.9);stage.visible=false;
    const conductor=yield* clerk(stage,-2.48,0,-2.33,1.19,-3,.91);
    const rug=add(stage,null,0,.047,-2.38);
    floorPanel(rug,carpet(2.32,3.52),0,0,0);
    const trim=[];
    for(const side of [-1,1]){
      trim.push(box(1.14*side,0,0,.052,.025,3.52,gold));
      for(let i=-15;i<=15;i++)trim.push(box(side*1.207,0,i*.11,.112,.026,.052,cream));
    }
    add(rug,mesh(...trim));
    const cord=mesh(box(0,0,.5,.044,.044,1,"#e9ae58",.66));
    const hand=new Float64Array(3),inverse=BL.math.mat4.create();
    for(const side of [-1,1]){
      const line=add(stage,cord);
      line.beforeWorld=world=>{
        conductor.grip("armR",hand);
        BL.math.mat4.invert(inverse,world);
        BL.math.mat4.transformPoint(hand,inverse,hand[0],hand[1],hand[2]);
        const q=line.position;
        q.x=rug.position.x-1.14*rug.scale.x;q.y=rug.position.y;q.z=rug.position.z+side*.86;
        const x=hand[0]-q.x,y=hand[1]-q.y,z=hand[2]-q.z;
        line.rotation.y=Math.atan2(x,z);line.rotation.x=-Math.atan2(y,Math.hypot(x,z));
        line.scale.z=Math.hypot(x,y,z);
      };
    }
    const play=(time,pull)=>{
      stage.visible=true;
      const effort=pull*(.76+.24*Math.cos(Math.min(pi,Math.max(0,time-1.48)*5)));
      conductor.root.position.x=-2.48-.57*pull;
      conductor.pose(time,false,false,effort,-.14);
      // The far hem catches up with the near hem as the fabric bunches.
      rug.position.x=-1.75*pull;rug.scale.x=1-.56*pull*pull;
      rug.position.y=.047+.12*pull*(1-pull);
    };
    return {stage,play};
  };
  const pier=function* (root,lite,vapour){
    const vault=yield* BL.pokerRailwayModels.canopy(root,lite);
    const work=yield* smithy(root,lite,vault);
    const p=[],deck=(x,z,w,d)=>{
      p.push(box(x,-.24,z,w,.46,d,iron));
      for(let i=0;i<w;i++)p.push(box(x-w/2+i+.5,-.052,z,.974,.104,d,i%2?wood:"#754535"));
    };
    deck(1,4,2,4);deck(8,6,12,26);deck(8,31,16,24);deck(20.5,4,13,6);deck(32,21,10,42);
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
    for(const z of [2,6])rail(0,z,2,z);
    for(const z of [1,7])rail(14,z,27,z);
    rail(2,2,2,-7);rail(2,6,2,19);
    for(const x of [14,27]){rail(x,1,x,x===27?0:-7);rail(x,7,x,x===27?42:19);}
    rail(2,-7,10,-7);rail(0,43,16,43);
    for(const s of [-1,1]){
      rail(8+s*6,19,8+s*8,19);rail(8+s*8,19,8+s*8,43);
    }
    rail(27,0,37,0);rail(37,0,37,42);rail(27,42,37,42);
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
    for(const start of [0,14])for(const z of start?[1,7]:[2,6]){
      const span=start?13/6:2;
      for(let j=0;j<(start?6:1);j++)add(root,panelRail,start+(j+.5)*span,0,z).scale.x=span;
    }
    yield;
    const post=[box(0,1.73,0,.23,4.2,.23,iron),box(0,.23,0,.32,.46,.32,blue),
      drum(0,3.69,0,.193,.48,cream,1,8),
      M.moved(M.lathe({profile:[[.266,0],[.266,.052],[.093,.164],[0,.281]],segments:8,color:copper,emissive:.55}),0,4.17,0)];
    for(const y of [.07,.46,1.06,2.17,3.58])post.push(box(0,y,0,.36,.07,.36,copper),box(0,y+.057,0,.32,.038,.32,gold));
    for(const s of [-1,1])for(const t of [-1,1])post.push(box(s*.113,2.36,t*.113,.035,2.512,.035,gold),
      box(s*.136,3.92,t*.136,.03,.51,.03,iron));
    const newel=mesh(...post);
    for(const x of [14.45,26.83])for(const z of [1,7])add(root,newel,x,0,z);
    for(const z of [1,7]){
      for(let j=0;j<13;j++){
        const a=(j-6.5)/6.5,b=(j-5.5)/6.5,h=1.52+2*a*a;
        p.push(beam(14+j,h,z,15+j,1.52+2*b*b,z,.08),box(14+j,h/2,z,.04,h,.04,gold));
      }
    }
    p.push(box(6.15,2,-6.86,7.9,4,.16,blue),box(8,.48,-5.13,2.8,.96,.78,wood),
      box(8,1,-5.13,2.96,.08,.92,gold));
    for(const x of [3.4,4.2,5])p.push(box(x,.26,-5.42,.7,.52,.56,wood),box(x,.56,-5.42,.31,.11,.14,gold));
    flush();yield;
    // Brass ticket grille, luggage straps, counter bell and a mechanical
    // departures dial. Set its letters only as the second changes.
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
    for(const x of [3.4,4.2,5])for(const s of [-1,1]){
      p.push(box(x+s*.206,.26,-5.42,.053,.539,.584,copper),box(x+s*.206,.29,-5.11,.072,.11,.041,gold));
    }
    for(const x of [10.27,13.38]){
      for(let j=0;j<7;j++)p.push(box(x,.03,-5.36+j*.79,.077,.026,.35,cream,1));
      p.push(box(x,.027,-2.95,.034,.022,5.43,gold));
    }
    p.push(drum(8.51,1.068,-4.88,.13,.071,iron),drum(8.51,1.14,-4.88,.099,.11,gold),
      drum(8.51,1.25,-4.88,.033,.072,cream),box(7.64,1.079,-4.9,.47,.052,.29,cream));
    stationSign(root,8,2.99,-4.978,0,3.19,.79,"TICKETS","WHAT'S YOUR FIX?");
    // A brass line in the floor, from the arch to Ada's window and on to the gate. Its arrows light as far as the
    // visitor's next stop.
    const guide=[],arrow=mesh(beam(-.15,0,-.17,.12,0,0,.075,gold,1),beam(-.15,0,.17,.12,0,0,.075,gold,1));
    let reach=0,windowAt=0,aim=0;
    for(const leg of [[[.7,2.62],[3.2,2.62],[8,-2.2],[8,-3.9]],[[8,-2.7],[9,-2.2],[10.8,-2.2],[11.8,-3.2],[11.8,-5.3]]]){
      for(let i=1;i<leg.length;i++){
        const [x,z]=leg[i-1],dx=leg[i][0]-x,dz=leg[i][1]-z,d=Math.hypot(dx,dz),yaw=Math.atan2(-dz,dx),n=Math.max(1,Math.round(d/1.15));
        p.push(M.moved(M.turnedY(box(0,0,0,d,.012,.05,gold,.5),yaw),x+dx/2,.03,z+dz/2));
        for(let k=0;k<n;k++){
          const u=(k+.5)/n,at=add(root,arrow,x+dx*u,.036,z+dz*u,yaw);
          at.scale.y=.3;guide.push({node:at,at:reach+d*u});
        }
        reach+=d;
      }
      if(!windowAt)windowAt=reach;
    }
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
    // Project the board past the booth's sightline on the way in from the terrace.
    const bays=[],departure=departureBoard(root,11.8,3.36,-5.47,2.7,.74);
    p.push(box(11.8,3.36,-5.58,2.78,.82,.14,iron));
    for(const x of [10.73,12.87]){
      p.push(box(x,3.71,-6.16,.074,.088,1.19,copper),box(x,3.51,-5.68,.074,.47,.077,gold),
        beam(x,3.34,-6.71,x,3.71,-5.74,.062,gold),box(x,3.54,-6.65,.17,.59,.085,copper));
    }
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
    stationSign(root,entrance+.215,clerestory+3.58,4,pi/2,4.16,1.02,"EMBER  DEN","EAST TERRACE");
    stationSign(root,entrance-.215,clerestory+3.58,4,-pi/2,4.16,1.02,"STATION  21","SOVEREIGN / FOUNDRY");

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
    // Stringers, sleepers and the running gear all follow the same incline.
    // The wheel carriers telescope under the level passenger deck.
    for(let j=-1;j<=20;j++){
      const u=j/20,b=(j+1)/20,x=liftX(u),y=liftY(u)-1,z=dock.z+u*span;
      for(const side of [-.82,.82]){
        const a=liftX(b)+side,h=liftY(b)-1;
        p.push(beam(x+side,y,z,a,h,z+span/20,.084,gold),
          beam(x+side,y-.135,z,a,h-.135,z+span/20,.189,iron));
      }
      p.push(box(x,y-.275,z,2.22,.119,.19,wood));
      if(j%4===0){
        // Cantilever the incline from the viaduct instead of planting posts in the gap.
        const girder=trackX(z)-2.28;
        p.push(box(x,y-.43,z,2.11,.19,.24,copper),
          beam(x,y-.48,z,girder,.12,z,.24,blue),beam(x,y-.48,z,girder,2.35,z,.17,copper));
      }
    }
    flush();yield;
    const cage=[box(0,-.18,0,2.74,.29,3.25,iron),box(0,-.056,0,2.81,.067,3.27,gold),
      box(-1.31,.43,0,.121,.84,3.16,blue),box(-1.31,.94,0,.122,.1,3.23,gold),
      box(0,.4,-1.52,2.66,.77,.129,wood),box(0,.82,-1.52,2.66,.081,.145,gold)];
    for(let j=-5;j<=5;j++)cage.push(box(j*.24,-.027,0,.228,.054,3.17,j%2?wood:"#794036"));
    for(const side of [-1,1])for(const z of [-1.51,1.51]){
      cage.push(box(side*1.31,.58,z,.154,1.26,.153,copper),BL.pokerTerrace.terraceLamp(side*1.31,1.16,z),
        box(side*1.31,.97,z,.2,.079,.2,gold));
    }
    const shuttle=add(root,mesh(...cage));
    const barrier=mesh(box(0,.04,0,2.58,.08,.082,copper),box(0,.91,0,2.58,.085,.108,gold),
      box(0,.34,0,2.54,.58,.077,blue),box(0,.64,0,2.57,.048,.087,copper));
    const rear=add(shuttle,barrier,0,0,1.52),side=add(shuttle,barrier,1.31,0,0,pi/2);
    const plate=[box(.5,-.058,0,1,.1,1.48,iron)];
    for(const z of [-.7,.7])plate.push(box(.5,-.029,z,1,.057,.071,gold));
    for(let j=0;j<8;j++)plate.push(box((j+.5)/8,-.008,0,.085,.016,1.31,copper));
    const bridge=add(shuttle,mesh(...plate),1.37);
    bridge.scale.x=across-1.7-1.37;
    const axle=[box(0,0,0,1.73,.107,.115,copper)];
    for(const x of [-.82,.82])axle.push(M.moved(M.turnedZ(drum(0,0,0,.24,.18,iron),pi/2),x,0,0));
    const wheels=mesh(...axle),carriers=[add(root,wheels),add(root,wheels)];
    const strut=mesh(box(0,.5,0,.39,1,.25,copper)),legs=[add(root,strut),add(root,strut)];
    const move=(u=0,shut=0,open=0,reach=0)=>{
      const q=shuttle.position;
      q.x=liftX(u);q.y=liftY(u);q.z=dock.z+span*u;
      shuttle.rotation.y=Math.atan((liftX(u+.001)-liftX(u-.001))/(.002*span));
      rear.visible=shut>0;rear.position.y=shut-1;
      side.visible=open<1;side.position.y=-open;
      bridge.visible=reach>0;bridge.position.x=1.37-bridge.scale.x*(1-reach);
      for(let i=0;i<2;i++){
        const b=u+(i?.86:-.86)/span,w=carriers[i].position,l=legs[i];
        w.x=l.position.x=liftX(b);w.z=l.position.z=dock.z+b*span;
        w.y=l.position.y=liftY(b)-.76;l.scale.y=q.y-w.y;
      }
    };
    move();
    const update=(t,age,seed,calm,round,dt)=>{
      work(t,age,round);
      const end=aim?reach:windowAt,wave=t*4.6%(end+4);
      for(let j=0;j<guide.length;j++){
        const {node,at}=guide[j];
        node.glow=at>end?.12:calm?1.2:.62+1.5*Math.max(0,1-Math.abs(at-wave)/1.5);
      }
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
    const runner=yield* rugPull(root);yield;
    const miner=yield* clerk(root,36.76,0,30.48,-pi/2,-2);
    let page=null;
    const allAboard=()=>{
      page=null;departure.head("");departure("ALL ABOARD");departure.turn(1);remaining=-1;
    };
    // `flaps` is a pair of lines from the timetable and `turn` how far open they stand. A new block goes first.
    const dispatch=(front,t,calm,speaker,block,age,flaps,turn)=>{
      if(block)flaps=null;
      if(flaps!==page){
        page=flaps;departure.head(page?page[0]:"");remaining=-1;
        if(page)departure(page[1]);
      }
      departure.turn(page?turn:calm || age<17 || age>19?1:Math.max(.024,Math.abs(Math.cos((age-17)*pi*.5))));
      miner.pose(t,calm,speaker===-2);
      if(block){
        if(remaining!==-block)departure("BLOCK  "+block);
        remaining=-block;
      }
      const next=calm?0:Math.ceil(((lengthAt(front)-4+circuit)%circuit)*period/circuit);
      if(!block && !page && next!==remaining){
        remaining=next;
        departure(next?"NEXT PASS   /   "+next+" S":"AT THE VIADUCT");
      }
      cashier.pose(t,calm,speaker===-1,calm?0:Math.max(0,1-Math.abs(front-4)*.09));
    };
    const reading=(j,line,value=-1,k=1)=>{
      if(!j)digit=1-k;
      values[j]=value;
      bays[j]((j+1)+"  "+engines[j].toUpperCase(),line||prompts[j]);
    };
    return {tick:vault.tick,waiting:vault.waiting,lead(gate){aim=gate;},shuttle,move,gate,runner,allAboard,reading,update,dial,mark,stars,engrave,dispatch};
  };
  const build=function* (parent,lite,vapour){
    const root=add(parent,null,edge,0,origin);root.visible=false;
    const {hands,drive}=yield* gallery(root,lite);
    yield* landscape(root,lite);
    const stock=yield* rollingStock(root,lite,vapour);
    const station=yield* pier(root,lite,vapour);
    return {root,stock,station,hands,drive(t){
      drive(t);station.tick(t,hands);
      for(let i=0;i<2;i++)stock.clockHands[i].rotation.z=hands[i].rotation.z;
    }};
  };
  BL.pokerRailway={distantValley,diversions,carving,signCell,vignette,build,alpine,dock,edge,cab,origin,stationBank,shift,engines,cars,pitch,tailZ,aisle,circuit,period,speed,trackZ,fir,hallBays,hallWidth,clerestory,waiting,stationSeats,seats,seatedAt,bench,readingTable,seatShade,mesh,add,board,carpet,medal,spill,floorPanel,panel,arch,clerk,box,beam,ring,drum,iron,blue,copper,gold,wood,red,glass,fire,cream};
})();
