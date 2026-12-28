// Build the aisle on first boarding. Moving the scenery around a fixed coach keeps
// passengers in the room's normal coordinate system, including occupied cushions.
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, pi=Math.PI;
  const {cars,cab,pitch,tailZ,add,panel,board,mesh,clerk,beam,box,ring,drum,iron,blue,copper,gold,wood,red,glass,fire,cream}=BL.pokerRailway;
  const chapters=["1870s · The American West","1971 · The U.S. gold window","Washington borrows","3 January 2009 · Genesis","Around 2140 · A fee market"];

  // Carpet, upholstery and the pair of pictures seen when entering
  // each car. Each painting is recessed into both faces of one bulkhead.
  const salons=[
    ["#812d38","#681b32","#812538","#b35245"],
    ["#155153","#0e4045","#175755","#2c8e83"],
    ["#213762","#172549","#243a60","#536eb3"],
    ["#532e52","#4a2541","#632d52","#985080"]
  ];
  const decor=[[0,5,0],[1,0,3],[2,3,2],[3,1,4],[1,1,0],[2,2,3],[3,3,5],
    [1,2,0],[0,3,4],[2,1,3],[0,4,1],[1,0,2],[2,5,1]];
  const marquetry=lite=>{
    const sheets=[],w=lite?192:336,h=w*1.5;
    for(let i=0;i<6;i++)sheets.push(panel(1.94,3.54,w,h,(c,W,H)=>{
      c.fillStyle="#462423";c.fillRect(0,0,W,H);
      c.strokeStyle=gold;c.strokeRect(8,8,W-16,H-16);
    }));
    for(const sheet of sheets)sheet.imageSurface.rests=false;
    const image=new Image();
    image.onload=()=>{
      const sw=image.naturalWidth/3,sh=image.naturalHeight/2;
      for(let i=0;i<6;i++){
        const surface=sheets[i].imageSurface,c=surface.canvas.getContext("2d");
        c.drawImage(image,(i%3)*sw+4,Math.floor(i/3)*sh+5,sw-8,sh-10,0,0,w,h);
        const stain=c.createLinearGradient(0,0,0,h);
        stain.addColorStop(0,"#0e0814a3");stain.addColorStop(.31,"#2810192c");
        stain.addColorStop(.7,"#260d1722");stain.addColorStop(1,"#100819ab");
        c.fillStyle=stain;c.fillRect(0,0,w,h);
        c.strokeStyle="#482416";c.lineWidth=w*.086;c.strokeRect(0,0,w,h);
        for(const t of [.019,.035,.048]){
          const u=t*w;c.strokeStyle=t===.035?"#bb8741":"#e8b769";c.lineWidth=w*.005;
          c.strokeRect(u,u,w-2*u,h-2*u);
        }
        surface.version++;surface.rests=true;
      }
    };
    image.src=BL.pokerInlayArt;
    return sheets;
  };
  const skylight=tint=>panel(3.65,4.79,256,512,(c,W,H)=>{
    c.fillStyle="#11192b";c.fillRect(0,0,W,H);
    c.translate(128,256);
    for(let j=0;j<32;j++){
      c.rotate(pi/16);
      for(let k=0;k<6;k++){
        const r=k*20;
        c.fillStyle=["#ffbd63",tint,"#17445b","#18847f","#b8f4de","#cd7541"][(k+(j%4===0?0:j%2?2:3))%6];
        c.beginPath();c.moveTo(0,-r);c.lineTo((r+10)*.09,-r-10);c.lineTo(0,-r-21);c.lineTo(-(r+10)*.09,-r-10);
        c.closePath();c.fill();
      }
    }
    c.strokeStyle="#e5b566";c.lineWidth=1.7;
    for(let j=0;j<2;j++){
      for(const r of [18,42,108,121]){
        c.beginPath();c.arc(0,0,r,0,pi*2);c.stroke();
      }
      for(let k=-5;k<=5;k++){
        const x=k*22;
        c.beginPath();c.moveTo(x,-250);c.lineTo(x,-198);c.lineTo(x*.46,-118);c.stroke();
        c.fillStyle=k%2?"#56bfb5":"#eaa958";c.fillRect(x-4,-226,8,17);
      }
      c.rotate(pi);
    }
  });
  // Cloisonné spandrels. The feathers are painted once. The projecting
  // cornice and recessed nameplate throw separate highlights on the brass.
  const frieze=()=>panel(9.43,1.05,1536,242,(c,w,h)=>{
    const rand=BL.math.mulberry32(1869);
    c.fillStyle="#101317";c.fillRect(0,0,w,h);
    c.translate(w/2,h/2);
    for(const s of [-1,1]){
      c.save();c.scale(s,1);
      for(let j=0;j<6;j++){
        const x=332+j*76;
        c.save();c.translate(x,62);
        for(let k=-3;k<=3;k++){
          c.save();c.rotate(k*.14);
          const l=143-8*Math.abs(k);
          const patina=c.createLinearGradient(0,0,0,-l);
          patina.addColorStop(0,"#07212c");patina.addColorStop(.6,k%2?"#176964":"#184356");
          patina.addColorStop(.85,k%2?"#81c9aa":"#4e9394");patina.addColorStop(1,"#12303c");
          c.fillStyle=patina;c.strokeStyle="#d0a564";c.lineWidth=2;
          c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-17,-l*.84,0,-l);
          c.quadraticCurveTo(17,-l*.84,0,0);c.closePath();c.fill();c.stroke();
          c.fillStyle=k%2?"#83461e":"#ffe7a6";
          c.beginPath();c.ellipse(0,-l*.82,3,12,0,0,pi*2);c.fill();
          c.restore();
        }
        c.fillStyle="#e6b775";c.beginPath();c.arc(0,0,6,0,2*pi);c.fill();
        c.restore();
      }
      for(let j=0;j<8;j++){
        c.strokeStyle=j%2?"#916132":"#eac17b";c.lineWidth=2;
        c.beginPath();c.moveTo(0,-90-j*3);c.bezierCurveTo(390,-102,181,86+j*3,499,86+j*3);c.lineTo(768,86+j*3);c.stroke();
      }
      c.restore();
    }
    for(let j=0;j<4600;j++){c.fillStyle=j%2?"#ffdd8829":"#08091366";c.fillRect(rand()*w-w/2,rand()*h-h/2,rand()*3,2);}
  });
  const outfitting=function* (){
    const brass="#cd9446",amber="#ffba71";
    const trim=[],cloth=[],dome=[],stuff=[];
    for(const s of [-1,1]){
      const x=s*2.76;
      trim.push(box(x,1.79,0,.088,3.58,.38,brass),box(x*1.03,1.79,0,.044,3.58,.36,cream));
      for(const y of [.15,.34,2.41,2.78])trim.push(box(x,y,0,.21,.083,.43,gold));
      for(const h of [3.59,4.57])trim.push(box(0,h,s*.12,9.5,.054,.18,gold));
      for(let j=0;j<8;j++){
        const h=.53+j*.05;
        trim.push(beam(s*(4.68-h),4.57,.215,s*4.68,4.57-h,.215,.043,j%2?copper:gold));
      }
      // Smoked glass shade below a crown of scalloped brass.
      dome.push(box(s*.175,.14,0,.02,.34,.02,copper));
      cloth.push(beam(s*.09,1.19,.163,s*.227,.94,.171,.019,gold),
        drum(s*.227,.84,.171,.034,.104,brass),drum(s*.227,.931,.171,.039,.027,gold));
    }
    // A single pleated surface. Taper the folds at the tie so no strips
    // intersect where the fabric gathers.
    const velvet=M.geometry();
    for(let j=0;j<=32;j++){
      const u=j/16-1,fold=Math.cos(j*pi/2);
      for(const [y,w,z] of [[0,.31,.07],[.42,.298,.064],[1.03,.184,.043],[1.21,.139,.024],[1.42,.186,.045],[1.88,.332,.068]]){
        const k=M.pushVert(velvet,u*w,y,.077+z*fold);
        if(j && k%6)M.face(velvet,[k-7,k-1,k,k-6],fold>0?[145,41,51]:[99,24,44],{emissive:.32});
      }
    }
    cloth.push(velvet,box(0,1.88,.053,.724,.082,.21,brass),box(0,1.817,.053,.67,.041,.207,copper));
    for(let j=0;j<10;j++){
      const a=j*pi/5,x=.196*Math.sin(a),z=.196*Math.cos(a),y=j%2?-.19:-.13;
      dome.push(beam(x,.33,z,x*.97,-.01,z*.97,.018,gold),beam(x,0,z,x*.64,y,z*.64,.029,cream,1),
        box(x*.64,y,z*.64,.055,.085,.055,j%2?glass:cream,.95));
    }
    dome.push(drum(0,.024,0,.18,.26,cream,1),drum(0,.3,0,.24,.057,gold),drum(0,0,0,.22,.041,brass),
      drum(0,.345,0,.053,.31,brass),drum(0,.592,0,.27,.083,copper),drum(0,-.17,0,.076,.174,amber,.97));
    cloth.push(box(0,1.21,.069,.321,.079,.161,gold));
    yield;
    // Two straps, a pair of locks and a handle on each case in the rack.
    for(let j=0;j<3;j++){
      const z=(j-1)*.72,h=.4+(j%2)*.13;
      stuff.push(box(0,h/2,z,.44,h,.68,[wood,"#185047","#903731"][j]),box(0,h+.039,z,.086,.083,.253,iron));
      for(const s of [-1,1])stuff.push(box(0,h/2,z+s*.23,.46,h+.015,.06,brass),box(-.24,h*.67,z+s*.23,.043,.107,.084,gold));
    }
    stuff.push(box(0,-.056,0,.68,.103,2.31,wood),box(-.33,.057,0,.047,.057,2.31,gold));
    for(const z of [-1.08,1.08])stuff.push(beam(-.32,-.08,z,.39,-.54,z,.073,copper));
    const cases=mesh(...stuff),post=mesh(...trim),curtain=mesh(...cloth),pendant=mesh(...dome);
    post.tintedMetal=.5;pendant.tintedMetal=.32;
    return {pendant,dress:(car,i,fan,leaves,side,overhead)=>{
      for(const s of [-1,1]){
        if(i!==12)overhead(add(car,fan,0,4.805,2.45*s),4.79,2.41).rotation.x=pi/2;
        add(car,leaves[s>0?1:0],s*3.787,1.79,-4.835);
        if(i)add(car,leaves[s>0?1:0],s*3.787,1.79,-5.02,pi);
        if(i===12)add(car,leaves[s>0?1:0],s*3.787,1.79,4.81,pi);
        if(i!==12)for(const z of [-2.39,2.39])side(add(car,curtain,s*4.343,.991,z,-s*pi/2),s*4.08,.45);
      }
      if(i)add(car,post,0,0,-4.93);
      if(i && i<9 && i!==7)side(add(car,cases,4.25,3.03,3.58),3.84,1.2);
    }};
  };

  // The far bank is a painted cyclorama. Its horizon is at seated eye height.
  // Real banks, islands and telegraph poles pass in front at independent speeds.
  const R=BL.pokerRailway,amberSky="#ffba6b";
  const panelSky=(chapter,width,massif)=>R.panel(108,43,width,width*.4,(c,W,H)=>{
    c.scale(W/1280,H/512);
    const rand=BL.math.mulberry32(12101),colors=[
      ["#101924","#514052","#d4945c","#8c5136"],
      ["#091129","#284877","#f28c64","#fa7261"],
      ["#101a2c","#523447","#c37872","#814657"],
      ["#070f24","#14334b","#81bcbb","#36778a"],
      ["#07152c","#164458","#69ffd5","#75eabf"]][chapter];
    const gradient=c.createLinearGradient(0,0,0,512);
    for(const [pos,i] of [[0,0],[.28,1],[.51,2],[.54,1],[.87,0],[1,0]])gradient.addColorStop(pos,colors[i]);
    c.fillStyle=gradient;c.fillRect(0,0,1280,512);
    for(let j=0;j<560;j++){
      const x=rand()*1280,y=rand()*211,r=.34+rand()**6*1.11;
      c.fillStyle=j%6?"#fff2d2b9":"#aaeeffff";c.fillRect(x,y,r,r);
      if(r>1.58){c.fillRect(x-2,y+.7,6,.55);c.fillRect(x+.6,y-2,.55,6);}
    }
    const sun=chapter===3?amberSky:colors[2];
    const glow=c.createRadialGradient(536,162,21,536,162,126);
    glow.addColorStop(0,sun+"c9");glow.addColorStop(1,sun+"00");c.fillStyle=glow;c.fillRect(402,31,269,270);
    c.fillStyle="#ffe4ae";c.beginPath();c.arc(536,162,22,0,pi*2);c.fill();
    for(let j=0;j<21;j++){
      const x=rand()*1280,y=129+rand()*65;
      for(let i=0;i<8;i++){
        c.fillStyle="#20233314";c.beginPath();c.ellipse(x+i*7,y+rand()*4,12+rand()*52,2+rand()*4,0,0,pi*2);c.fill();
      }
    }
    for(let j=0;j<58;j++){
      const x=rand()*1280,y=136+rand()*108;
      c.fillStyle=j%3?"#ffcfac36":"#c4f8ff38";c.fillRect(x,y,rand()*112,rand()*2.7);
    }
    if(chapter>=3){
      for(let j=0;j<500;j++){
        const x=j*2.6,h=108+Math.sin(j*.027)*30+Math.sin(j*.053)*17;
        const w=c.createLinearGradient(x,h-67,x,h+16);w.addColorStop(0,"#47ffdc00");
        w.addColorStop(.81,j%5?"#46fcd968":"#59ffd997");w.addColorStop(1,"#4fe1ee00");
        c.fillStyle=w;c.fillRect(x,h-67,2.8,83);
      }
    }
    // Haze gathers at the foot of the massif. The nearest wooded spurs
    // cut through it, silhouetted against the valley light.
    const mist=c.createLinearGradient(0,134,0,249);
    mist.addColorStop(0,colors[2]+"00");mist.addColorStop(1,colors[2]+"68");
    c.drawImage(massif,0,-78,1280,334);
    c.fillStyle=mist;c.fillRect(0,134,1280,115);
    for(let k=0;k<3;k++){
      const stone=c.createLinearGradient(0,164,0,257);
      stone.addColorStop(0,["#39384f","#22283b","#111b26"][k]);
      stone.addColorStop(1,chapter<3?["#b87b72","#705464","#29283a"][k]:["#617588","#39546a","#142534"][k]);
      c.fillStyle=stone;c.globalAlpha=.54+k*.19;
      c.beginPath();c.moveTo(0,264);
      let slope=0;
      for(let x=0;x<=1280;x++){
        slope=slope*.91+rand()-.5;
        const y=201+15*k+(12-3*k)*Math.sin(x*.024+k*4)+5*Math.sin(x*.067+k)+slope*1.6;
        c.lineTo(x,y-(k===2?rand()**3*4:0));
      }
      c.lineTo(1280,264);c.fill();c.globalAlpha=1;
    }
    // Distinct silhouettes survive the short view between window mullions.
    if(chapter===2){
      for(let j=0;j<64;j++){
        const x=rand()*1280,w=9+rand()*27,h=26+rand()**2*112;
        for(let k=0;k<4;k++){
          const y=249-h-k*5;
          c.fillStyle=k%2?"#19202d":"#0d151e";c.fillRect(x+k*1.3,y,w-k*2.6,249-y);
          c.fillStyle="#f4c57f";
          for(let a=2;a<w-2*k-1;a+=4)for(let b=y+4;b<247;b+=6)if(rand()<.42)c.fillRect(x+k+a,b,1.4,2.8);
        }
      }
    }else if(chapter===4){
      c.lineWidth=1.28;
      for(let i=0;i<24;i++){
        const x=i*59,y=193+rand()*44;
        c.strokeStyle="#ffc777c7";c.beginPath();c.moveTo(x,y);
        c.quadraticCurveTo(x+78,54+rand()*120,x+164,213);c.stroke();
        for(let k=0;k<5;k++){
          c.fillStyle=k?"#ffd68299":"#ffae55";c.beginPath();c.arc(x,y,5-k,0,pi*2);c.fill();
        }
      }
    }
    // Girders, domed gasometers and furnace chimneys against the last light.
    c.fillStyle="#141c26";c.fillRect(0,248,1280,4);
    c.strokeStyle="#141c26";c.lineWidth=3;
    for(let x=-4;x<1280;x+=34){
      c.fillRect(x,249,4,17);c.beginPath();c.arc(x+19,265,17,pi,2*pi);c.stroke();
    }
    for(let j=0;j<117;j++){
      const x=rand()*1280,w=6+rand()*19,h=3+rand()**3*(chapter===2?58:22),y=264-h;
      c.fillStyle="#101922";c.fillRect(x,y,w,h);
      if(j%8===0){
        c.beginPath();c.arc(x+w/2,y,w/2,pi,pi*2);c.fill();c.fillRect(x+w/2,y-w,1,w);
      }
      if(j%6===1){
        const top=y-9-rand()*24;
        c.fillRect(x,top,4,y-top);c.fillRect(x-1,top,6,2);
        c.fillStyle="#ffc990";c.fillRect(x,top+4,1,6);
        for(let k=0;k<6;k++){
          c.fillStyle="#25263838";c.beginPath();c.ellipse(x+2+k*k*.61,top-3-k*2.3,2+k*1.7,3+k*.6,0,0,pi*2);c.fill();
        }
      }
      c.fillStyle=rand()<.7?"#ffe2a6":"#d88246";
      for(let k=3;k<h;k+=5)for(let l=2;l<w-1;l+=4)if(rand()<.58)c.fillRect(x+l,y+k,1.68,1.48);
    }
    const fog=c.createLinearGradient(0,228,0,264);
    fog.addColorStop(0,"#c4c2c000");fog.addColorStop(1,"#a6afa930");c.fillStyle=fog;c.fillRect(0,228,1280,36);
    // Mirror the actual skyline in broken bands. A second foreshortened
    // sheet below the sill continues the glints in the moving foreground.
    c.fillStyle="#142435";c.fillRect(0,264,1280,248);
    for(let j=0;j<44;j++){
      const drift=(rand()-.5)*(3+j*.47);
      c.globalAlpha=.61*(1-j/44);
      c.drawImage(c.canvas,0,(263-j*.83-rand()*3)*H/512,W,H/512,drift-12,264+j,1304,1.1);
    }
    c.globalAlpha=1;
    for(let j=0;j<860;j++){
      const x=rand()*1280,y=264+rand()*37;
      c.fillStyle=j%2?"#a4baca30":"#0d1b3455";
      c.fillRect(x,y,1+rand()*8,.3+rand()*.55);
    }
    for(let j=0;j<171;j++){
      const y=rand()*38,x=536+(rand()-.5)*(25+1.21*y);
      c.fillStyle=j%4?"#ffc27266":"#ffe6adba";
      c.fillRect(x,264+y,rand()*7+.5,.31+rand()*.61);
    }
  },false,1);
  // The end walls meet the same vertical slices as the long windows.
  // Fade their inner edges into the pass without repeating the sun.
  const endSky=sky=>panel(62.04,43,sky.width*.5,sky.height,(c,w,h)=>{
    c.translate(w,0);c.scale(-1,1);
    c.drawImage(sky,0,0,sky.width*.33,h,0,0,w*.59,h);
    const fade=c.createLinearGradient(w*.41,0,w*.59,0);
    fade.addColorStop(0,"#fff");fade.addColorStop(1,"#fff0");
    c.globalCompositeOperation="destination-in";c.fillStyle=fade;c.fillRect(0,0,w,h);
    c.globalCompositeOperation="destination-over";
    c.drawImage(sky,sky.width*.67,0,sky.width*.33,h,w*.41,0,w*.59,h);
  },false,1);
  const waterlight=()=>panel(105,28,1024,256,(c,W,H)=>{
    const rand=BL.math.mulberry32(983),deep=c.createLinearGradient(0,0,0,H);
    deep.addColorStop(0,"#142435");deep.addColorStop(.45,"#192c3d");deep.addColorStop(1,"#0c1623");
    c.fillStyle=deep;c.fillRect(0,0,W,H);
    // Foreshorten the light path toward the track. The sun is 8.8 m
    // off centre on the sky panel, so its image begins there too.
    for(let i=0;i<4800;i++){
      const x=rand()*W,y=rand()*H;
      c.fillStyle=i%3?"#080f1a50":"#a1bbce29";
      c.fillRect(x,y,rand()*11+1,.27+rand()*.76);
    }
    for(let i=0;i<1140;i++){
      const y=rand()*H,u=y/H,x=427+85*u+(rand()+rand()-1)*(41+66*u);
      c.globalAlpha=(1-u)**2;
      c.fillStyle=i%6?"#e6a36582":"#ffecb6";
      c.fillRect(x,y,rand()*7+1,.37+rand()*.96);
    }
  });
  // Broken columns of window light and the shadow of the quay travel
  // with the buildings. Leave clear water between the reflected lamps.
  const reflectedLights=()=>panel(12,8,384,256,(c,W,H)=>{
    const rand=BL.math.mulberry32(1910);
    for(let j=0;j<H;j++){
      const u=j/H,spread=2+u*28,fade=(1-u)**2;
      c.globalAlpha=fade;
      c.fillStyle="#020715e0";
      c.fillRect(52+rand()*spread,j,280-rand()*spread,1);
      for(let k=-3;k<=3;k++){
        if(rand()<.47)continue;
        const x=W/2+k*39+(rand()-.5)*spread;
        c.fillStyle=k%2?"#ffb76d99":"#96d0ced1";
        c.fillRect(x-6,j,4+rand()*12,1);
      }
    }
  },true);
  // One brick bay shared by both walls. Bake the falloff into the mortar so
  // the passing lamps need no point lights or changes to the saloon lighting.
  const cuttingBay=()=>{
    const wall=panel(4,8,384,768,c=>{
      const rand=BL.math.mulberry32(1843);
      c.fillStyle="#10151c";c.fillRect(0,0,384,768);
      for(let j=0;j<48;j++)for(let i=-1;i<9;i++){
        const x=i*48+(j%2)*24,y=j*16;
        c.fillStyle=["#273136","#2d353a","#3c3736","#302d33","#222a33"][Math.floor(rand()*5)];
        c.fillRect(x,y,47,15);c.fillStyle="#a19a862b";c.fillRect(x+1,y,45,1);
      }
      c.translate(192,392);
      c.fillStyle="#080f18";c.beginPath();c.arc(0,0,129,pi,2*pi);c.lineTo(129,165);c.lineTo(-129,165);c.fill();
      c.lineWidth=20;
      for(let j=0;j<19;j++){
        c.strokeStyle=j%2?"#494548":"#393941";
        c.beginPath();c.arc(0,0,141,pi+j*pi/19,pi+(j+.94)*pi/19);c.stroke();
      }
      for(const r of [94,102,126,154]){
        c.lineWidth=r===126?6:2;c.strokeStyle=r<120?"#70614c":"#ba8251";
        c.beginPath();c.arc(0,0,r,pi,2*pi);c.stroke();
      }
      for(let j=1;j<16;j++){
        const a=j*pi/16;
        c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*124,-Math.sin(a)*124);c.stroke();
      }
      for(let j=-6;j<=6;j++){
        c.fillStyle="#27323b";c.fillRect(j*19-7,6,14,137);
        c.fillStyle="#695341";c.fillRect(j*19-7,6,2,137);
      }
      const haze=c.createRadialGradient(0,-8,12,0,-8,204);
      haze.addColorStop(0,"#ffbe69db");haze.addColorStop(.38,"#e67a3145");
      haze.addColorStop(.82,"#10152255");haze.addColorStop(1,"#070e18b3");
      c.fillStyle=haze;c.fillRect(-192,-392,384,768);
    });
    const p=[box(-1.92,0,.08,.16,8,.16,iron),box(-1.92,0,.17,.048,8,.044,copper)];
    for(const y of [-1.59,-1.48,-.13,1.66])p.push(box(0,y,.055,4,.069,.084,copper));
    for(const s of [-1,1]){
      p.push(box(s*1.44,-.82,.07,.21,1.43,.14,iron),box(s*1.44,-.82,.15,.063,1.43,.043,gold),
        box(s*1.44,-.13,.12,.36,.17,.23,copper),box(s*1.44,-1.41,.12,.33,.21,.23,copper),
        box(s*.15,0,.43,.029,.64,.042,wood),drum(0,s*.32,.29,.264,.061,copper,.64,8));
    }
    p.push(drum(0,-.29,.29,.181,.61,"#ffdf9f",1,8),drum(0,.37,.29,.165,.085,gold,.56,8),
      box(0,0,.472,.024,.65,.034,copper),box(0,0,.134,.23,1.25,.18,iron));
    const ribs=mesh(...p),halo=R.spill(1.98,2.27);halo.imageSurface.blend="add";
    return parent=>{
      add(parent,wall);add(parent,ribs);add(parent,halo,0,0,.52);
    };
  };
  const shoreline=function* (root,lite,scenery,vapour){
    const caps=[],ends=[],chimneys=[];
    const rand=BL.math.mulberry32(2109),banks=[],buildings=[],shadows=[],posts=[],distant=[],ripples=[],isles=[],skies=[],landmarks=[];
    const massif=yield* R.alpine(lite);
    for(let i=0;i<5;i++){
      skies.push(panelSky(i,massif.width,massif));yield;
      caps.push(endSky(skies[i].imageSurface.canvas));
      // The chapters swap these in and out, so each keeps its canvas and never comes back as a thumbnail.
      skies[i].imageSurface.rests=caps[i].imageSurface.rests=false;yield;
      const p=[box(0,-.59,0,3.64,.46,6.78,iron),box(0,-.38,0,3.79,.11,6.89,wood)];
      // Common quay. Both faces are visible from the opposite rows of seats.
      for(const side of [-1,1]){
        const x=side*1.74;
        p.push(box(x*1.09,-.439,0,.05,.06,6.91,gold),box(x,.21,0,.05,.043,6.4,copper));
        for(let j=-3;j<=3;j++){
          const z=j*1.06;
          p.push(drum(x,-1.81,z,.123,1.51,wood,.27,7),drum(x,-.91,z,.138,.11,copper,.42,7),
            box(x,-.07,z,.07,.69,.07,iron),box(x,.28,z,.109,.09,.109,gold));
          if(j<3)p.push(beam(x,-1.54,z,x,-.73,z+1.06,.09,iron));
          if(Math.abs(j)===3)p.push(drum(x,.29,z,.042,.68,copper,.35,6),drum(x,.97,z,.089,.27,cream,1,6),
            drum(x,1.24,z,.134,.068,iron,.4,6),drum(x,1.31,z,.04,.12,gold,.48,6));
        }
      }
      if(i===0){
        // Cable hoist with a suspended ore skip above the bullion.
        for(let j=-2;j<=2;j++)for(let k=0;k<4-Math.abs(j);k++)
          p.push(M.bevelBox({w:1.33,h:.285,d:.77,bevel:.061,color:k%2?"#ffd178":"#c88936",emissive:.69,
            offset:{x:.12,y:-.18+k*.31,z:j*.81}}));
        for(const side of [-1,1]){
          const z=side*2.35;
          for(const x of [-.53,.53]){
            for(const span of [-.32,.32])p.push(box(x,2.07,z+span,.103,4.82,.103,iron));
            for(let k=0;k<6;k++)p.push(beam(x,-.32+k*.8,z-.32,x,.48+k*.8,z+.32,.073,copper),
              beam(x,-.32+k*.8,z+.32,x,.48+k*.8,z-.32,.062,wood));
          }
          p.push(box(0,4.47,z,1.57,.18,1.12,copper),box(0,4.81,z,.99,.59,.77,blue),
            box(0,4.83,z,1.01,.27,.53,cream,.86),box(0,5.16,z,1.31,.105,1.07,iron),
            box(side*.47,4.18,0,.17,.29,5.76,wood),box(side*.47,4.31,0,.18,.061,5.8,gold),
            beam(0,4.1,.39+side*.31,0,2.36,.39+side*.51,.044,iron));
        }
        p.push(box(0,1.97,.39,.78,.79,1.04,wood),box(0,2.38,.39,.68,.1,.91,"#e6ac52",.76));
        for(const y of [1.69,2.32])p.push(box(0,y,.39,.8,.079,1.09,copper));
        for(const z of [.04,.74])p.push(box(0,1.99,z,.83,.78,.055,gold));
      }else if(i===1){
        p.push(box(0,1.79,0,1.39,4.21,4.97,blue),box(0,1.89,0,1.54,3.48,3.09,copper));
        for(let j=0;j<12;j++)p.push(box(0,.34+.285*j,0,1.63,.254,2.96,j%3?wood:"#633d29"));
        // The open vault shows the bullion that the sliding door shuts away.
        p.push(box(-.832,1.83,0,.04,1.71,1.79,gold),box(-.87,1.83,0,.05,1.6,1.69,iron));
        for(let row=0;row<5;row++)for(let k=-1;k<=1;k++){
          const y=1.29+row*.27,z=k*.51;
          p.push(box(-.967,y,z,.17,.224,.46,"#e9a03e",.82),box(-1.061,y+.081,z,.028,.041,.41,cream,.96));
        }
        for(const side of [-1,1]){
          for(const z of [-2.37,-1.74,1.74,2.37]){
            p.push(drum(side*.96,0,z,.204,3.77,iron),drum(side*.96,-.34,z,.286,.56,copper),
              drum(side*.96,3.48,z,.264,.28,gold));
            for(const dz of [-.092,.092])p.push(box(side*1.147,1.86,z+dz,.028,3.28,.035,gold));
          }
          p.push(beam(0,4.13,side*2.93,0,5.21,0,.19,gold),beam(.92*side,.19,-1.52,.92*side,3.49,1.52,.13,red));
        }
        for(let j=-5;j<=5;j++)p.push(box(0,4.05,.47*j,1.69,1.98-.32*Math.abs(j),.46,iron));
        p.push(box(0,3.91,0,2.58,.36,5.79,wood),box(0,4.11,0,2.71,.092,5.96,gold));
      }else if(i===2){
        for(let j=-2;j<=2;j++){
          const z=j*1.19,h=5.23-Math.abs(j)*1.29+(j<0?.57:0);
          p.push(box(0,h*.5-.17,z,1.67,h+.34,1.09,j%2?blue:iron),box(0,h,z,1.82,.13,1.16,copper),
            box(0,h+.29,z,1.33,.51,.81,iron),box(0,h+.62,z,.97,.19,.59,copper),
            drum(0,h+.71,z,.044,.69,gold,.4,6));
          for(let k=0;k<h-.35;k+=.43)p.push(box(0,k,z,1.69,.18,.81,(j+Math.floor(k*3))%4?"#d29a63":wood,.78));
          for(const t of [-1,1])p.push(box(0,h*.5,z+t*.144,1.71,h,.061,iron),
            box(0,h*.5,z+t*.48,1.73,h,.051,copper));
        }
      }else if(i===3){
        // A single amber terminal in the telegraph office. Narrow slats keep the CRT recessed.
        p.push(box(0,.24,0,1.97,1.13,3.53,wood),box(0,.87,0,2.35,.15,3.78,copper),
          box(0,2.04,0,1.55,2.11,3.13,blue),box(0,2.09,-.25,1.59,1.83,2.29,gold),
          box(0,2.09,-.25,1.64,1.72,2.19,iron),box(0,2.09,-.25,1.66,1.49,1.97,"#74300e",.84));
        for(let k=0;k<9;k++)p.push(box(0,2.61-k*.123,-1.05+(k%4)*.096+.41,1.69,.045,.82+(k%4)*.192,fire,1),
          box(0,2.78-k*.109,1.22,1.62,.046,.41,copper));
        for(const side of [-1,1]){
          for(let k=-5;k<=5;k++)p.push(box(side*1.01,.98,k*.197,.27,.066,.152,gold));
          const z=side*2.09;
          p.push(drum(0,-.34,z,.113,5.68,wood),drum(0,4.34,z,.165,.14,copper),
            box(0,3.38,z*.5,2.91,.17,2.47,iron),box(0,4.87,z,2.42,.11,.11,copper));
          for(const x of [-1,0,1])p.push(beam(x,4.99,z,x,4.38,0,.033,iron),drum(x,4.91,z,.081,.19,glass,.68,6));
          for(const x of [-1.21,1.21])p.push(drum(x,-.34,z,.066,3.72,copper,.4,6),beam(x,2.65,z,x,3.35,z*.61,.072,gold));
        }
      }else{
        for(let j=-2;j<=2;j++){
          const z=j*1.21,h=4.54-.83*Math.abs(j);
          p.push(drum(0,-.33,z,.55,h-.85,blue),drum(0,h-1.18,z,.47,1.18,j%2?glass:"#ffcb89",.81),
            M.moved(M.lathe({profile:[[.61,h],[.61,h+.1],[.45,h+.18],[.38,h+.49],[.15,h+.77],[.059,h+1.19],[0,h+1.21]],
              segments:12,color:"#235054",emissive:.37}),0,0,z),drum(0,h+.79,z,.083,.16,gold));
          for(const y of [.31,h-1.27,h-.63,h-.06])p.push(drum(0,y,z,.559,.085,copper));
          for(const x of [-.26,0,.26]){
            const front=x?-.49:-.553;
            p.push(box(front,(h-.27)*.5,z+x,.072,h-2.47,.076,copper),
              box(front-.044,(h-.27)*.5,z+x,.029,h-2.58,.039,glass,.78));
          }
          for(let k=0;k<8;k++){
            const a=k*pi/4;
            p.push(box(.506*Math.cos(a),h-.56,z+.506*Math.sin(a),.069,1.21,.069,iron));
          }
        }
      }
      if(i===2)for(let j=0;j<5;j++){
        const z=(j-2)*1.14;
        for(let k=0;k<4+j;k++)p.push(box(-1.22,-.26+k*.176,z,.59,.164,.87,cream),
          box(-1.226,-.26+k*.176,z,.62,.17,.13,red));
      }
      if(i===4)for(let j=-2;j<=2;j++){
        const z=j*1.21;
        p.push(box(-1.04,.23,z,.77,1.16,.95,blue),box(-1.08,.84,z,.85,.098,.98,copper));
        for(let k=0;k<6;k++)p.push(box(-1.44,-.19+k*.169,z,.054,.063,.77,fire,1));
        if(j<2)p.push(beam(-1,3.86-.83*Math.abs(j),z,-1,3.86-.83*Math.abs(j+1),z+1.21,.056,fire,1));
      }
      const pier=mesh(...p);pier.tintedMetal=.39;landmarks.push(pier);yield;
    }
    // The quay faces the windows along -X. Two deep cottages share a
    // cobbled landing, with a stone waterline and timber balconies.
    const hamlet=[box(0,-1.11,3,7.9,1.68,18.6,"#42404a"),box(0,-.32,3,8.1,.18,18.85,"#726459")];
    for(let i=0;i<2;i++){
      const z=i?7.35:-1.35,h=i?5.06:2.66,rise=i?1.92:2.14,paint=i?"#7d4431":"#426161";
      hamlet.push(box(0,h/2-.23,z,5.1,h,6.2,paint),box(-.05,.05,z,5.24,.56,6.31,"#66554d"),
        box(-2.59,.73,z,.16,1.92,.98,wood),box(-2.69,.98,z,.06,.52,.57,"#fcba65",.93),
        box(1,h+1,z+1.62,.65,3.44,.63,"#754e40"),box(1,h+2.7,z+1.62,.82,.18,.78,iron));
      hamlet.push(M.moved(M.turnedY(M.prism([[-3.1,0],[3.1,0],[0,rise]],5.1,paint,.6),pi/2),0,h-.23,z));
      for(const s of [-1,1]){
        const slope=Math.atan2(rise,3.1),y=h-.23+rise*.426;
        for(const [dy,col] of [[0,iron],[.12,"#bdcad6"]])
          hamlet.push(M.moved(M.turnedX(box(0,0,0,6.02,.14,3.64/Math.cos(slope),col,.62),s*slope),0,y+dy,z+s*1.78));
        hamlet.push(box(-2.58,h/2-.23,z+s*3,.17,h,.17,wood));
        hamlet.push(beam(-2.67,h-.23,z+3.14*s,-2.67,h+rise-.23,z,.14,wood),
          beam(-2.65,h-.26,z+2.94*s,-2.65,h-1.08,z+2.25*s,.13,wood));
        for(let level=0;level<=i;level++){
          const v=1.08+level*2.43,u=z+s*1.83;
          hamlet.push(box(-2.58,v,u,.12,1.34,1.29,wood),box(-2.66,v,u,.053,1.12,1.08,"#ffc47c",.95),
            box(-2.71,v,u,.06,1.14,.069,wood),box(-2.71,v,u,.06,.068,1.13,wood),
            box(-2.73,v-.65,u,.44,.12,1.51,copper));
          for(const d of [-1,1])hamlet.push(box(-2.64,v,u+d*.78,.09,1.2,.25,i?"#30534b":"#85392d"));
          if(!lite)hamlet.push(box(-2.76,v-.57,u,.32,.062,1.48,"#afbdca"));
        }
      }
      hamlet.push(box(-2.66,h-.25,z,.22,.18,6.4,wood),box(-2.6,h+rise*.32-.22,z,.09,.58,.58,wood),
        box(-2.66,h+rise*.32-.22,z,.08,.39,.39,cream,.93),box(-2.71,.49,z+.33,.12,.11,.11,gold),
        box(-2.76,-.17,z,.81,.14,1.49,"#958372"));
      if(i){
        hamlet.push(box(-2.61,3.23,z,.14,1.94,1,wood),box(-2.71,3.58,z,.06,.82,.64,cream,.81));
        hamlet.push(box(-3.05,2.22,z,1.18,.2,6.48,wood),box(-3.56,3.14,z,.11,.13,6.41,copper));
        for(let j=-7;j<=7;j++)hamlet.push(box(-3.56,2.69,z+j*.45,.074,.92,.074,wood));
      }
      for(let j=-3;j<=3;j++)hamlet.push(box(-3.94,-.82,z+j*1.26,.16,1.72,.19,iron));
    }
    // The landing runs the length of both houses. Leave breaks in the
    // ironwork at the steps down to the mooring and light each doorway.
    for(let j=-5;j<=11;j++){
      if(j===-2 || j===7)continue;
      hamlet.push(box(-3.96,.22,j,.075,.93,.077,iron),box(-3.96,.68,j,.12,.067,.12,copper));
      if(j!==-3 && j!==6 && j<11)hamlet.push(box(-3.96,.615,j+.5,.061,.073,1,wood));
    }
    for(const z of [-1.35,7.35]){
      hamlet.push(box(-4.82,-.54,z,1.84,.29,1.51,wood),box(-4.22,-.32,z,.66,.17,1.51,"#958372"),
        box(-2.96,1.85,z,.86,.074,.064,iron),box(-3.3,1.73,z,.08,.27,.08,copper),
        box(-3.3,1.48,z,.19,.26,.19,cream,1),box(-3.3,1.34,z,.23,.062,.23,iron));
      for(const s of [-1,1])hamlet.push(drum(-5.54,-1.63,z+s*.7,.118,1.51,wood,.39,7),
        drum(-5.54,-.18,z+s*.7,.13,.09,copper,.6,7));
      if(!lite)for(let k=0;k<8;k++)hamlet.push(box(-4.54-k*.15,-.39,z,.14,.044,1.48,k%2?"#59392e":"#674334"));
    }
    // A distant passenger waiting with a lamp. Bake the silhouette
    // into the quay so it shares the shore's draw and reflection.
    const x=-3.42,z=-3.36;
    for(const s of [-1,1])hamlet.push(box(x,.02,z+s*.119,.24,.5,.185,wood),
      box(x,.56,z+s*.287,.185,.49,.14,red));
    hamlet.push(box(x,.58,z,.36,.68,.49,blue),box(x,1.04,z,.42,.39,.44,"#be794c"),
      box(x,1.23,z,.45,.17,.49,red),box(x,.86,z,.43,.117,.51,gold),
      box(x-.18,.28,z-.32,.18,.22,.17,fire,1),box(x-.18,.42,z-.32,.21,.062,.22,iron));
    const needles=BL.math.mulberry32(785);
    for(const [x,z,h] of [[-.47,2.83,7.7],[1.1,2.21,6.2],[.33,11.45,8.6],[-.4,-5.64,5.3]]){
      const tree=M.geometry();
      R.fir(tree,0,0,0,h,needles);
      hamlet.push(M.moved(M.turnedY(tree,-pi/2),x,-.18,z));
    }
    yield;
    // Low lights along the viaduct leave the horizon clear from a seated position.
    const town=mesh(...hamlet),beacon=[M.lathe({profile:[[.19,-1.76],[.19,-.56],[.11,-.36],[.073,.24],
      [.17,.31],[.17,.36],[.115,.41],[0,.41]],segments:10,color:iron,emissive:.29}),
      drum(0,.36,0,.146,.044,gold),drum(0,.41,0,.116,.29,"#ffca76",.96,8),
      M.lathe({profile:[[.174,.69],[.174,.74],[.07,.79],[.04,.9],[0,.95]],segments:10,color:blue,emissive:.42})];
    for(const s of [-1,1])for(const t of [-1,1])beacon.push(box(s*.09,.55,t*.09,.029,.33,.029,copper));
    const pole=mesh(...beacon);
    // A geared door closes on the bullion. The far bank changes from a
    // gasworks to electric towers, then goes dark around the Genesis workshop.
    const doorParts=[drum(0,0,0,1.31,.17,copper,.51,32),drum(0,.17,0,1.228,.044,gold,.61,32),
      drum(0,.214,0,1.19,.05,"#26373c",.47,32),drum(0,.264,0,.99,.033,iron,.39,32)];
    for(let j=0;j<10;j++){
      const a=j*pi/5;
      const x=Math.cos(a),z=Math.sin(a);
      doorParts.push(beam(0,.351,0,.88*x,.351,.88*z,.064,gold),
        drum(1.099*x,.264,1.099*z,.061,.048,gold,.67,6),box(.7*x,.299,.7*z,.099,.13,.099,copper));
    }
    doorParts.push(M.moved(M.torus(.882,.052,copper,.69,32,6),0,.351,0),drum(0,.3,0,.39,.106,copper),
      drum(0,.405,0,.316,.061,gold),drum(0,.467,0,.25,.054,blue),drum(0,.522,0,.123,.041,gold,.76,8));
    const door=mesh(M.turnedZ(M.merge(...doorParts),pi/2)),lenses=[],doors=[],reflections=[];
    const lamp=R.spill(6,6);lamp.imageSurface.blend="add";
    const gleam=[];
    for(let j=0;j<48;j++){
      const r=rand(),z=(rand()-.5)*(1.3+3*r);
      gleam.push(box(-r*6,0,z,.046,.009,.08+rand()*.61,j%4?"#b28456":"#ffe4a4",.83));
    }
    const path=mesh(...gleam);yield;
    const city=[];
    for(let j=0;j<8;j++){
      const z=j*1.81,h=3+rand()*7;
      city.push(box(0,h*.5-1,z,1.41,h,1.58,blue),box(0,h-1,z,1.44,.15,1.62,copper),
        beam(0,h-1,z,0,h+.54,z,.053,gold));
      for(let y=.4;y<h-1.3;y+=.54)city.push(box(0,y,z,1.43,.14,1.26,rand()<.4?glass:cream,.94));
    }
    city.push(box(0,-1.24,6.34,1.84,.68,14.51,iron),box(0,-.88,6.34,1.92,.089,14.59,copper));
    const towers=mesh(...city);yield;
    // The mining town has a candlelit counting house, a pair of boilers
    // and a bullion wagon travelling across the apron in front of the hoist.
    const foundry=[box(0,-.92,3,3,1.26,8.3,iron),box(0,1.1,3,2,2.81,6.7,wood),
      box(0,2.51,3,2.33,.17,7,blue),box(0,2.68,3,2.41,.12,7.24,copper)];
    for(let j=0;j<6;j++){
      const z=j*1.1;
      foundry.push(box(0,1.21,z,2.04,1.32,.78,amberSky,.94),box(0,1.24,z,2.09,.064,.83,iron),
        box(0,1.18,z,2.09,1.41,.063,iron),drum(0,-.32,z-.47,.11,2.85,gold));
    }
    for(const z of [4,5])foundry.push(drum(0,2.51,z,.37,2.83,iron),drum(0,5.27,z,.43,.27,copper));
    const mill=mesh(...foundry),horse=[box(0,.49,.66,.44,.51,.91,"#814633"),
      beam(0,.54,.97,0,.97,1.26,.25,wood),box(0,.96,1.34,.31,.32,.48,"#994a2b"),
      box(0,.21,-.69,.71,.39,1.31,wood),box(0,.47,-.69,.67,.16,1.12,gold)];
    horse.push(box(0,1.04,1.11,.18,.32,.16,iron),box(0,.922,1.52,.327,.227,.191,"#be7754"),
      beam(0,.688,.25,0,.36,-.019,.118,iron),box(0,.57,.86,.474,.45,.078,copper),
      box(0,.53,-.69,.56,.169,.86,"#f4b855",.84));
    for(const s of [-1,1]){
      horse.push(box(s*.14,1.16,1.25,.07,.18,.095,iron),box(s*.16,1.01,1.39,.05,.058,.058,cream),
        beam(s*.27,.46,.78,s*.34,.17,-.47,.04,copper));
      for(const z of [-1.12,-.27]){
        horse.push(M.moved(M.turnedY(ring(0,0,0,.256,.048,copper),pi/2),s*.36,-.024,z),
          box(s*.39,-.024,z,.093,.105,.105,gold));
        for(let k=0;k<4;k++)horse.push(M.moved(M.turnedX(box(0,0,0,.033,.49,.032,wood),k*pi/4),s*.36,-.024,z));
      }
    }
    const wagon=mesh(...horse),leg=mesh(box(0,-.28,0,.107,.56,.117,wood),box(0,-.589,.016,.121,.099,.143,iron));
    const wagons=[],feet=[],fans=[],rotor=mesh(box(0,0,0,.044,.67,.11,gold),box(0,0,0,.044,.11,.67,gold));
    yield;
    const wave=[],surface=waterlight(),shade=reflectedLights(),waterRows=[];yield;
    for(let j=0;j<58;j++)wave.push(box(rand()*11,-1.41+rand()*.13,rand()*21,.032,.008,.071+rand()*.53,j%5?"#708796":"#ca8e61",.48));
    const glints=mesh(...wave);
    const water=add(root,mesh(box(0,-1.62,0,65,.15,114,"#0e253c",.77)));
    const roof=add(root,panel(62.1,108.1,256,512,(c,w,h)=>{
      c.fillStyle="#0b1528";c.fillRect(0,0,w,h);c.fillStyle="#b1bccf";
      const stars=BL.math.mulberry32(211);
      for(let j=0;j<354;j++)c.fillRect(stars()*w,stars()*h,.56,.56);
    }),0,23.49);
    roof.rotation.x=pi/2;
    yield;
    for(const s of [-1,1]){
      const sheet=add(root,null,s*17,-1.526,0,-s*pi/2);
      add(sheet,surface).rotation.x=-pi/2;waterRows.push(sheet);
      ends.push(add(root,caps[0],0,2,0,s>0?pi:0));
      distant.push(add(root,skies[0],s*31,2,0,-s*pi/2));
      for(let j=0;j<4;j++){
        const bank=add(root,null,s*24,0,0,s<0?pi:0);
        banks.push(bank);buildings.push(add(bank,town));
        if(j%2)for(let k=0;k<(lite?2:4);k++)chimneys.push(add(bank,vapour,1));
        const reflection=add(bank,null,-4.95,-1.505,3,-pi/2);
        add(reflection,shade).rotation.x=-pi/2;shadows.push(reflection);
        ripples.push(add(root,glints,s*7,0,0,s<0?pi:0));
        const island=add(root,landmarks[0],s*13,0,0,s<0?pi:0);
        isles.push(island);
        const cart=add(island,wagon,-1.16,0,0);wagons.push(cart);
        for(const side of [-1,1])for(const end of [-1,1])feet.push(add(cart,leg,side*.128,.31,.66+end*.265));
        for(let k=-1;k<=1;k++)fans.push(add(island,rotor,-1.52,.26,k*1.21));
        doors.push(add(island,door,-1.228,1.83,0));
        lenses.push(add(island,lamp,-1.26,2.16,-.28,-pi/2));
        reflections.push(add(island,path,-2,-1.476,0));
      }
      for(let j=0;j<8;j++)posts.push(add(root,pole,s*6.23,0,0));
    }
    // Both sides pass the same lamps as the landscape changes behind them.
    const cutting=add(root,null),bay=cuttingBay();
    for(const side of [-1,1])for(let j=-2;j<=2;j++)bay(add(cutting,null,side*5.86,1.88,j*4,-side*pi/2));
    cutting.visible=false;
    yield;
    // Include every chapter in preparation and the director's live set.
    // Otherwise its minute sweep evicts the skies between tunnel changes.
    scenery.push(...skies,...caps,...landmarks,town,mill,towers);
    // Wrap each row outside both panes. Relative speeds convey distance.
    const pass=(nodes,spacing,offset,p,distance)=>{
      const span=nodes.length*spacing*.5;
      for(let j=0;j<nodes.length;j++)nodes[j].position.z=p.z-span*.5+(((distance-p.z+j*spacing)%span+span)%span)+offset;
    };
    return (p,distance,chapter,elapsed,calm)=>{
      const offset=(elapsed+21)%42-21;
      cutting.visible=!calm && elapsed>21 && Math.abs(offset)<4;
      if(cutting.visible)cutting.position.z=p.z+offset*R.speed;
      // Keep the painted ends outside the whole carriage shell, not
      // just outside the current view. Span the sides between those ends.
      const eyeZone=p.z+2*Math.sin(distance*.012);
      const front=Math.min(eyeZone-53.99,-pitch/2-1);
      const back=Math.max(eyeZone+53.99,tailZ+pitch/2+1);
      const centre=(front+back)/2,span=back-front;
      roof.position.z=water.position.z=centre;
      roof.scale.y=span/108.1;water.scale.z=Math.max(1,span/114);
      for(let j=0;j<2;j++){
        ends[j].geometry=caps[chapter];ends[j].position.z=j?back:front;
        distant[j].geometry=skies[chapter];distant[j].scale.x=span/108;
        distant[j].position.z=centre;
        waterRows[j].position.z=eyeZone;
      }
      pass(banks,28,-3,p,distance*.38);
      for(let j=0;j<banks.length;j++){
        banks[j].visible=chapter!==3;
        const city=chapter===2 || chapter===4 || chapter===1 && j%2;
        const building=buildings[j],reflection=shadows[j];
        building.geometry=city?towers:j%2?town:mill;
        // Grow the new skyline from the waterline, keeping its quay submerged.
        building.scale.y=city && !calm && chapter!==4?.37+.63*BL.math.clamp((banks[j].position.z-p.z+22)/24,0,1):1;
        building.position.y=(building.scale.y-1)*1.53;
        reflection.position.z=city?6.34:3;
        reflection.scale.x=city?1.68:building.geometry===town?2.22:1;
        reflection.scale.z=1+.07*Math.sin(distance*.51+j);
      }
      for(let j=0;j<chimneys.length;j++){
        const n=chimneys[j],bank=1+2*Math.floor(j/(lite?2:4));
        n.visible=!calm && banks[bank].visible && buildings[bank].geometry===town;
        if(!n.visible)continue;
        const u=(elapsed*.34+j*.281)%1;
        n.position.y=(j%2?7.88:5.48)+u*1.96;
        n.position.z=(j%2?8.97:.27)+u*u*1.6;
        n.scale.x=n.scale.y=.16+.51*u;n.rotation.y=-pi/2;n.smokeOpacity=.47*(1-u);
      }
      // Centre a landmark in a still window. Align the first workshop
      // with the end of the cutting, independent of the chosen seat.
      const progress=elapsed%42;
      pass(isles,36,0,p,calm?p.z-2:chapter===3?p.z-2+(progress-4)*3.94:distance*.74);
      for(let j=0;j<isles.length;j++){
        const island=isles[j],z=island.position.z-p.z;
        island.geometry=landmarks[chapter];
        wagons[j].visible=chapter===0;
        if(wagons[j].visible){
          const stride=calm?0:z*(j<4?.072:-.072);
          wagons[j].position.z=stride;
          for(let k=0;k<4;k++)feet[4*j+k].rotation.x=.26*Math.sin(stride*9+k*1.5*pi);
        }
        for(let k=0;k<3;k++){
          const fan=fans[j*3+k];
          fan.visible=chapter===4;
          if(fan.visible)fan.rotation.x=distance*1.31+k;
        }
        // The seat looks about two metres ahead. Close across that sightline
        // while the bullion is still inside a portrait window.
        const phase=calm?0:BL.math.clamp((.28-z)/4.2,0,1),open=phase*phase*(3-2*phase);
        doors[j].visible=chapter===1;
        doors[j].position.z=2.29*open;doors[j].rotation.x=open*pi*1.5;
        lenses[j].visible=chapter===3 || chapter===4;
        lenses[j].glow=calm?1:chapter===3?BL.math.clamp((progress-1.15)*2,0,1)+.27:1.13+.31*Math.sin(elapsed*2.6+j);
        reflections[j].glow=.83+.29*Math.sin(distance*1.14+j);
        reflections[j].scale.z=1+.18*Math.sin(distance*.72+j);
      }
      pass(ripples,21,-8,p,distance*.65);
      pass(posts,16,0,p,distance);
      for(let j=0;j<ripples.length;j++)ripples[j].glow=.61+.26*Math.sin(distance*1.2+j*5);
    };
  };
  // A brass-edged travelling desk. Its hinges are on the window side.
  const archive=function* (root,glow){
    const trunk=add(root,null,-1.22,1.06,tailZ,pi/2);
    trunk.scale.x=trunk.scale.y=trunk.scale.z=.76;
    const base=[box(0,-.73,0,1.31,1.26,.84,wood),box(0,-.071,0,1.47,.113,.95,gold),
      box(0,.156,0,1.14,.316,.73,"#803521"),box(0,.315,0,1.16,.028,.749,gold),
      box(0,.332,0,1.04,.018,.63,red),box(0,.11,.427,.38,.046,.068,wood)];
    const top=[box(0,.101,.365,1.14,.198,.73,"#a7512d"),box(0,.204,.365,1.15,.031,.742,copper)];
    for(const s of [-1,1]){
      base.push(box(s*.19,.11,.389,.054,.063,.13,gold),box(s*.399,.156,0,.085,.33,.757,wood),
        box(s*.399,.242,.393,.107,.146,.041,gold),box(s*.399,.242,.42,.05,.04,.016,iron));
      top.push(box(s*.399,.106,.365,.085,.249,.764,wood),box(s*.399,.06,.763,.093,.115,.02,gold));
      for(const k of [-1,1]){
        base.push(box(s*.53,.049,k*.333,.1,.1,.096,gold));
        top.push(box(s*.53,.174,.365+k*.333,.1,.1,.096,gold));
      }
    }
    add(trunk,mesh(...base));
    const lid=add(trunk,mesh(...top),0,.34,-.365);
    board(trunk,0,.247,.387,0,.491,.151,"6102");
    add(lid,panel(.644,.595,256,224,(c,W,H)=>{
      c.fillStyle="#f6deb3";c.fillRect(0,0,W,H);c.fillStyle=wood;c.textAlign="center";
      c.font="bold 24px Georgia,serif";c.fillText("The Night Mail",128,35);
      c.fillRect(12,45,232,3);c.font="bold 18px monospace";c.fillText("SATURDAY   JAN 03",128,72);
      c.fillStyle="#a93c21";c.font="bold 26px Georgia,serif";c.fillText("BLOCK ZERO",128,112);
      for(let i=0;i<9;i++)for(let j=0;j<3;j++)c.fillRect(14+j*78,133+i*9,65-i%3*6,3);
    }),0,-.012,.365).rotation.x=pi/2;
    const ingot=mesh(box(0,0,0,.243,.064,.393,gold,.79));
    for(let j=-1;j<=1;j++)add(trunk,ingot,.285*j,.366,0);
    yield;
    // Front is +Z in the desk frame. Amber phosphor, stacked in-tray,
    // a green glass banker's shade, coiled cable and individually keyed rows.
    const desk=add(root,null,0,0,tailZ+4.89,pi),bakelite="#b5a487",bone="#e5cda4";
    desk.visible=false;desk.scale.x=desk.scale.y=desk.scale.z=.74;
    const d=[box(0,.94,0,2.72,.106,1.25,wood),box(0,.881,0,2.72,.028,1.26,gold),
      box(0,.995,0,2.61,.013,1.15,"#194039"),box(0,1.087,-.187,1.34,.16,.73,bakelite),
      box(0,1.21,-.223,.74,.127,.54,iron),box(0,1.681,-.231,1.187,.876,.682,bakelite),
      box(0,1.681,.127,1.22,.907,.127,bone),box(-.044,1.7,.195,1.035,.743,.038,iron),
      box(.556,1.426,.21,.049,.033,.03,glass,1),box(.34,1.101,.189,.495,.035,.048,iron),
      box(-.566,1.1,.186,.05,.025,.023,fire,1),box(-.033,1.036,.411,1.21,.049,.34,bakelite)];
    for(const s of [-1,1]){
      d.push(box(s*1.08,.426,0,.457,.852,1.12,wood));
      for(let j=0;j<3;j++)d.push(box(s*1.08,.17+j*.254,.568,.387,.221,.053,copper),
        box(s*1.08,.17+j*.254,.606,.144,.028,.043,gold));
      for(let j=0;j<6;j++)d.push(box(s*.596,1.555+j*.066,-.24,.013,.025,.352,iron));
    }
    for(let j=0;j<4;j++)for(let k=0;k<14;k++){
      if(j===3 && k>=4 && k<=9)continue;
      d.push(box((k-7)*.08+.015*j,1.07,.298+j*.074,.068,.043,.057,k===13?copper:bone));
    }
    d.push(box(0,1.07,.52,.454,.043,.057,bone),drum(-.997,1,.175,.176,.052,gold),
      drum(-.997,1.05,.175,.039,.519,copper),box(-.997,1.58,.175,.476,.045,.06,gold),
      box(-.997,1.534,.175,.361,.078,.179,cream,1),
      M.moved(M.turnedZ(drum(0,-.23,0,.131,.46,"#178c68",.85),pi/2),-.997,1.656,.175));
    for(let j=0;j<5;j++)d.push(M.moved(M.turnedY(box(0,0,0,.414,.036,.572,j%2?bone:wood),j*.045),.949,1.025+.036*j,-.121));
    for(let j=0;j<7;j++)d.push(ring(.672+j*.037,1.045,.346,.036,.008,iron));
    for(const s of [-1,1]){
      for(let j=0;j<7;j++){
        const h=2.46-j*.163;
        d.push(box(s*(.439+j*.219),h*.5,-1.453,.128,h,.103,copper),
          box(s*(.439+j*.219),h,-1.453,.14,.084,.133,gold));
      }
      d.push(box(s*1.04,.77,-1.391,1.5,.066,.113,gold));
    }
    add(desk,mesh(...d));yield;
    add(desk,glow,-.997,1.49,.313).scale.x=.48;
    add(desk,panel(.998,.697,512,352,(c,W,H)=>{
      const phosphor=c.createRadialGradient(243,168,18,243,168,285);
      phosphor.addColorStop(0,"#362315");phosphor.addColorStop(1,"#100f0d");c.fillStyle=phosphor;c.fillRect(0,0,W,H);
      c.fillStyle="#ffbd64";c.shadowBlur=6;c.shadowColor="#e17128";
      c.font="bold 34px monospace";c.fillText("BLOCK 0   /   GENESIS",26,53);
      c.font="22px monospace";
      const rows=["03 JAN 2009     18:15:05 UTC","VERSION  1     NONCE  2083236893","HASH",
        "000000000019d6689c085ae165831e93","4ff763ae46a2a6c172b3f1b60a8ce26f",">"];
      for(let j=0;j<rows.length;j++)c.fillText(rows[j],26,97+j*43);
      c.shadowBlur=0;c.fillStyle="#0003";
      for(let j=0;j<H;j+=4)c.fillRect(0,j,W,1);
    }),-.044,1.7,.218);
    const cursor=add(desk,mesh(box(0,0,0,.028,.009,.007,fire,1)),-.44,1.42,.223);
    return {desk,update(dt,t,open,calm){
      lid.rotation.x=calm?(open?-1.58:0):BL.math.damp(lid.rotation.x,open?-1.58:0,7,dt);
      cursor.visible=calm || t%1<.63;
    }};
  };
  const firebox=(root,glow,lite)=>{
    const grate=[],flames=[],ember=mesh(box(0,0,0,.015,.036,.012,cream,1)),sparks=[];
    for(let j=-6;j<=6;j++){
      const x=.14*j;
      grate.push(box(x,.144,-2.78,.115,.078+.017*(j%3),.087,wood),
        box(x,.128,-2.71,.041,.048,.03,gold),box(x,.795,-2.71,.041,.048,.03,gold));
    }
    for(const y of [.12,.8])grate.push(box(0,y,-2.753,1.85,.068,.042,copper));
    add(root,mesh(...grate));
    const tongue=mesh(M.lathe({segments:5,profile:[[.068,0],[.054,.26],[0,.49]],color:"#ffcf55",emissive:1}));
    for(let j=0;j<12;j++)flames.push(add(root,tongue,(j-5.5)*.14,.172,-2.804));
    if(!lite)for(let j=0;j<11;j++)sparks.push(add(root,ember));
    const meal=add(root,null,-.892,.94,-3.185),bowl=[];
    bowl.push(drum(0,0,0,.234,.024,gold),M.lathe({segments:16,profile:[[.104,.02],[.196,.144],[.19,.163],[.17,.163],[.155,.128]],color:cream,emissive:.6}),
      drum(0,.13,0,.171,.023,"#b93b13"),beam(.07,.145,.019,.23,.347,.015,.025,gold));
    for(let j=0;j<11;j++)bowl.push(box(Math.sin(j*4)*.103,.158,Math.cos(j*3)*.098,.034,.025,.029,j%2?"#699734":fire));
    add(meal,mesh(...bowl));
    const tea=add(meal,mesh(drum(0,0,0,.115,.017,cream),drum(0,.017,0,.08,.135,cream),
      drum(0,.153,0,.068,.003,wood),ring(.081,.091,0,.044,.009,gold)),.36,0,0);
    const bill=add(meal,null,.38,.144,0,.1);
    board(bill,0,0,0,0,.263,.262,"IOU","2 AT DAWN");
    const steam=[];
    for(let j=0;j<3;j++)steam.push(add(meal,glow));
    return (time,braking,calm,supper)=>{
      const t=calm?0:time;
      meal.visible=supper>=7;tea.visible=supper===8;bill.visible=supper===7;
      if(meal.visible)for(let j=0;j<steam.length;j++){
        const u=(t*.62+j/3)%1,n=steam[j];
        n.position.x=.042*Math.sin(8*u+j);n.position.y=.205+.44*u;
        n.scale.x=.067+u*.042;n.scale.y=.177;n.glow=1-u;
      }
      for(let j=0;j<flames.length;j++){
        const f=flames[j];
        f.scale.y=.64+.16*Math.sin(t*7+j*6.7)+.14*Math.cos(t*13+j*3.5)+.19*braking;
        f.rotation.z=.069*Math.sin(t*4+j);
      }
      for(let j=0;j<sparks.length;j++){
        const u=(t*.91+j*.618)%1,n=sparks[j];
        n.visible=!calm;n.position.x=.797*Math.sin(j*4.27)+u*.12;n.position.y=.182+u*.56;
        n.position.z=-2.733;n.glow=1-u*u;
      }
    };
  };
  // The communication cord across the last car, above the windows and clear of the tallest hood. Each fix
  // the visitor clipped hangs from it as a card. One picture holds the cord and its cards.
  const bellCord=(root,clips)=>{
    const W=1024,H=184,sag=x=>18+40*(1-(2*x/W-1)**2),high=2.79;
    const sheet=panel(3.12,.56,W,H,()=>{},true,1),surface=sheet.imageSurface,c=surface.canvas.getContext("2d");
    const line=add(root,sheet,0,high,tailZ+1.6,pi);
    const hang=clips=>{
      c.clearRect(0,0,W,H);c.lineCap="round";
      for(const [color,width] of [["#3a1512",13],["#a92f22",8],["#ee8a55",2]]){
        c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(4,sag(0));
        for(let x=16;x<=W;x+=16)c.lineTo(Math.min(x,W-4),sag(x));
        c.stroke();
      }
      let n=0,j=0;
      for(const v of clips)if(v)n++;
      const step=n?(W-40)/n:0,w=Math.min(190,step-8);
      c.textAlign="center";c.textBaseline="middle";
      for(let i=1;i<clips.length;i++){
        if(!clips[i])continue;
        const x=20+step*(j++ +.5),y=sag(x);
        c.fillStyle="#c88f45";c.fillRect(x-7,y-10,14,30);
        c.fillStyle="#f7e2b4";c.fillRect(x-w/2,y+18,w,102);
        c.strokeStyle="#7a3b22";c.lineWidth=4;c.strokeRect(x-w/2+5,y+23,w-10,92);
        c.fillStyle="#7a3b22";c.font="bold 24px monospace";c.fillText("CAR "+i,x,y+43,w-18);
        c.fillStyle="#1d2a2c";c.font="bold 44px Georgia,serif";c.fillText(BL.pokerDispatch.clips[i].tag(clips[i]-1),x,y+85,w-22);
      }
      surface.version++;
    };
    hang(clips);
    let strain=0,time=0;
    return {hang,tug(){strain=1;time=0;},sway(dt,calm){
      if(!strain)return;
      time+=dt;strain=calm || time>2.4?0:Math.exp(-2.2*time);
      line.position.y=high+.07*strain*Math.abs(Math.sin(time*9));
    }};
  };
  const E=BL.pokerExhibits;
  const build=function* (parent,lite,stamps,clips,vapour,prepareGeometry,scenery=[]){
    const root=add(parent,null,cab),joinery=marquetry(lite),exhibits=[],guests=[];
    root.visible=false;
    const {carpet,spill,floorPanel}=BL.pokerRailway;
    const across=.35,up=.7,along=pitch/10;
    const glow=spill(2.2,2.2),halo=spill(3.2,2.3);
    const needles=[],dial=panel(.73,.73,192,192,c=>{
      c.translate(96,96);
      for(const [radius,color] of [[96,copper],[90,gold],[83,iron],[76,cream]]){
        c.fillStyle=color;c.beginPath();c.arc(0,0,radius,0,2*pi);c.fill();
      }
      const ivory=c.createRadialGradient(-21,-26,4,0,0,75);
      ivory.addColorStop(0,"#fff4d6");ivory.addColorStop(.82,"#e4d0a3");ivory.addColorStop(1,"#967349");
      c.fillStyle=ivory;c.fill();c.textAlign="center";c.textBaseline="middle";
      c.font="bold 13px Georgia,serif";
      for(let k=0;k<=40;k++){
        const a=-2.32+k*.116;
        c.fillStyle=k>31?"#921e13":iron;c.save();c.rotate(a);
        c.fillRect(-1,-71,k%5?1:3,k%5?6:13);c.restore();
        if(k%5===0)c.fillText(String(k*5),47*Math.sin(a),-47*Math.cos(a));
      }
      c.fillStyle=iron;c.font="bold 11px Georgia,serif";c.fillText("P.S.I.",0,24);
      c.font="9px Georgia,serif";c.fillText("SOVEREIGN",0,54);
    },true);
    const needle=mesh(box(0,.087,0,.015,.285,.024,"#65121a"),ring(0,0,0,.031,.009,gold));
    const brass=[];
    for(let j=-1;j<=1;j++){
      add(root,dial,j*.84,1.68,-4.13);
      needles.push(add(root,needle,j*.84,1.68,-4.08));
    }
    brass.push(box(0,1.54,-4.43,2.59,1,.52,iron),box(0,2.07,-4.42,2.76,.082,.65,gold),
      box(0,.92,-2.84,2.53,.077,.125,gold),box(0,.46,-2.847,1.79,.64,.079,fire,1));
    for(let j=-6;j<=6;j++)brass.push(box(j*.14,.46,-2.79,.061,.72,.08,iron));
    add(root,mesh(...brass));add(root,halo,0,.49,-2.73);
    yield;
    const cabDetail=add(root,null),stoke=firebox(cabDetail,glow,lite);yield;
    yield* BL.pokerRailwayModels.cab(cabDetail);
    cabDetail.scale.x=.65;
    const exhaust=[];
    for(const s of [-1,1])for(let j=0;j<(lite?3:6);j++)exhaust.push(add(cabDetail,vapour,s*1.37,1.96,-3.981));
    const grip=M.turnedZ(M.turn([[0,-.35],[.081,-.35],[.089,-.31],[.061,-.272],[.061,.272],[.089,.31],[.081,.35],[0,.35]],20,"#641c19",.31),pi/2);
    const handle=[drum(0,0,0,.045,.461,gold),M.moved(grip,0,.461,0),drum(0,.355,0,.064,.052,copper)];
    for(const s of [-1,1]){
      for(const x of [.087,.239,.264,.327]){
        const r=x>.3?.091:.065;
        handle.push(M.moved(M.turnedZ(M.turn([[r-.01,-.01],[r,-.008],[r,.008],[r-.01,.01]],16,gold,.32),pi/2),s*x,.461,0));
      }
      handle.push(M.moved(M.turnedZ(M.turn([[.057,-.013],[.057,.013],[0,.014]],16,copper,.36),pi*s/2),s*.356,.461,0));
    }
    const brake=add(root,mesh(...handle),0,1.082,-3.13);
    brake.geometry.tintedMetal=.37;
    const gauge=board(root,0,2.54,-4.17,0,2.67,.59,"EMERGENCY BRAKE","PULL TO STOP THE TRAIN");
    yield;
    const driver=yield* clerk(root,-1.08,0,-2.13,.49,0,.64);yield;
    // The era shares the first lintel. A second hanging board would
    // dip into the headroom above the cab passage.
    let firstSign;
    const clock=chapter=>firstSign("1  ·  "+cars[1].toUpperCase(),chapter);
    const echo=board(root,0,2.81,tailZ+6.69,pi,2.36,.34,"12  ·  BITCOIN","210 000 BLOCKS PER ERA");
    yield;
    const archiveRoom=add(root,null),cord=bellCord(archiveRoom,clips);
    const accountant=yield* clerk(archiveRoom,1.07,0,tailZ+3.46,pi+.24,12,.64),keeper=accountant.root;yield;
    const vault=yield* archive(archiveRoom,glow),genesis=vault.desk;
    keeper.visible=false;
    const fabrics=[];
    for(const [dye,velvet,welt,tint] of salons){
      fabrics.push({bench:R.bench(velvet,welt),runner:carpet(4.68,5,dye),fan:skylight(tint)});
      yield;
    }
    // Raised lantern roof. Opal coves run along the car and carved ribs
    // follow the vault. The lower edge clears both the windows and cabinets.
    const fixtures=[],curves=[],lining=[],ribs=[];
    for(const s of [-1,1]){
      for(let j=0;j<8;j++){
        const a=j*pi/16,b=a+pi/16;
        const x=s*(1.82+2.89*Math.sin(a)),y=3.16+1.65*Math.cos(a);
        const u=s*(1.82+2.89*Math.sin(b)),v=3.16+1.65*Math.cos(b);
        const slat=box(0,0,0,Math.hypot(u-x,v-y)+.015,.087,9.99,j%2?"#412124":"#542a23");
        lining.push(M.moved(M.turnedZ(slat,Math.atan2(v-y,u-x)),(x+u)/2,(y+v)/2,0),
          box(x,y-.069,0,.047,.057,10,j===4?cream:gold,j===4?.98:.36));
        ribs.push(beam(x,y-.147,0,u,v-.147,0,.145,wood),beam(x,y-.218,0,u,v-.218,0,.046,gold));
        curves.push(beam(s*(2.71+.77*(1-Math.cos(a))),2.72+.86*Math.sin(a),-4.76,
          s*(2.71+.77*(1-Math.cos(b))),2.72+.86*Math.sin(b),-4.76,.087,gold));
      }
      fixtures.push(box(s*4.5,3.17,0,.34,.21,10,wood),box(s*4.38,3.047,0,.085,.055,10,gold),
        box(s*4.36,3.29,0,.127,.063,10,cream,.93));
      for(let j=-1;j<=1;j++){
        if(s<0 && j===0)continue;
        const z=j*2.39;
        fixtures.push(box(s*4.55,2,z,.29,2.21,.24,wood),box(s*4.39,1.97,z,.061,2.06,.044,gold),
          box(s*4.53,2.95,z,.46,.19,.48,gold),box(s*4.53,1,z,.43,.15,.42,copper));
      }
      for(const y of [.081,.847])fixtures.push(box(s*4.57,y,0,.085,.055,9.68,copper));
      for(const x of [2.41,2.54,3.22])fixtures.push(box(s*x,.023,0,.029,.018,9.97,gold));
      for(let j=-8;j<=8;j++){
        const z=j*.56;
        for(const d of [-1,1])fixtures.push(beam(s*2.56,.025,z,s*3.21,.025,z+.28*d,.018,copper));
        fixtures.push(M.moved(M.turnedY(box(0,0,0,.124,.018,.124,gold),pi/4),s*2.894,.027,z));
      }
    }
    ribs.push(box(0,4.66,0,3.73,.12,.146,wood),box(0,4.59,0,3.71,.037,.158,gold));
    const finery=mesh(...fixtures),arches=mesh(...curves),vaultRoof=mesh(...lining),rib=mesh(...ribs);
    finery.tintedMetal=.24;arches.tintedMetal=.7;rib.tintedMetal=.34;
    yield;
    const tables=R.readingTable(),shade=R.seatShade();
    const enamel=frieze(),jambs=[],outer=[],moulding=[];
    for(const side of [-1,1]){
      for(const x of [2.81,4.61]){
        const parts=x>4?outer:jambs;
        parts.push(drum(side*x,.18,0,.091,2.72,copper),drum(side*x,.11,0,.139,.214,gold),
          drum(side*x,2.79,0,.119,.23,gold),drum(side*x,2.71,0,.151,.041,cream));
        for(const h of [.42,.51,2.54,2.63])parts.push(drum(side*x,h,0,.112,.042,gold));
      }
      // Ribbed opal sleeves light the two sides of each passage.
      const post=side*2.81;
      jambs.push(drum(post,1.84,0,.119,.501,"#ffe4a3",.94));
      for(const h of [1.794,1.848,2.303,2.357])jambs.push(drum(post,h,0,.133,.041,gold));
      for(const s of [-1,1])jambs.push(box(post+s*.091,2.09,0,.016,.476,.175,copper));
      for(let k=0;k<4;k++){
        const x=side*(2.78+k*.109);
        moulding.push(beam(x,2.8,0,side*2.35,3.56,0,.039,k%2?copper:gold));
      }
      for(const z of [-.15,.15]){
        moulding.push(box(side*2.297,4.05,z,.066,.79,.06,gold),
          M.moved(M.turnedZ(box(0,0,0,.18,.18,.078,cream,.87),pi/4),side*2.297,4.05,z));
      }
    }
    for(const y of [3.562,3.633,4.477])moulding.push(box(0,y,0,9.41,.051,.394,gold));
    const columns=mesh(...jambs),posts=mesh(...outer),cornice=mesh(...moulding);
    columns.tintedMetal=posts.tintedMetal=.71;cornice.tintedMetal=.54;yield;
    const meshHanger=mesh(box(0,.34,0,.05,.77,.05,gold));
    const lamps=[],fittings=[],{dress,pendant}=yield* outfitting();
    yield;
    // The cabinet's sloping upper reflection and the shadow below the
    // sill are painted once. Keep the working area optically clear.
    const relief=panel(3.216,1.893,384,224,(c,w,h)=>{
      const wash=c.createLinearGradient(0,0,0,h);
      wash.addColorStop(0,"#ffe1a575");wash.addColorStop(.25,"#ffe19800");
      wash.addColorStop(.81,"#27162100");wash.addColorStop(1,"#230d1b41");
      c.fillStyle=wash;c.fillRect(0,0,w,h);
      for(const x of [48,59,307]){
        c.beginPath();c.moveTo(x,0);c.lineTo(x+7,0);c.lineTo(x-93,h);c.lineTo(x-100,h);
        c.closePath();c.fillStyle="#fff9e010";c.fill();
      }
    },true);
    const kit={fix:BL.pokerFixes.kit(),frame:E.casework(),relief,seal:mesh(
      ring(0,0,0,.122,.024,gold),M.turnedZ(box(0,0,0,.148,.148,.055,glass,1),pi/4))};
    yield;
    for(let i=0;i<cars.length;i++){
      const z=i*pitch,car=add(root,null,0,0,z),accent=E.palette[i],p=[];
      // The ornate ribs and panels share a ten-bay drawing grid. Fit that
      // shell to the body. Furniture and people use passenger dimensions.
      car.scale.x=across;car.scale.y=up;car.scale.z=along;
      const furnish=(node,w,h,d)=>{
        node.scale.x=w/across;node.scale.y=h/up;node.scale.z=d/along;
        return node;
      };
      const [fabric,left,right]=decor[i],{bench,runner,fan}=fabrics[fabric],leaves=[joinery[left],joinery[right]];
      // Cache the last wall before each fitting in either direction.
      // The opening is slightly oversized so grazing views stay intact.
      const fit=(node,half,x,y=0,pair=false)=>{
        const at=node.parent===car?z+node.position.z*along:node.position.z;
        half*=along;
        const first=5.07*along,last=first+pitch*(cars.length-2);
        const front=Math.min(last,first+pitch*Math.floor((at-half-first-.01)/pitch));
        const back=Math.max(first,first+pitch*Math.ceil((at+half-first+.01)/pitch));
        fittings.push({node,front,back,near:at-half,far:at+half,x,y,pair});
        return node;
      };
      const side=(node,x,half)=>fit(node,half,x);
      const overhead=(node,y,half)=>fit(node,half,0,y);
      const pillars=at=>{
        add(car,columns,0,0,at).scale.y=1.18;
        fit(add(car,posts,0,0,at),.16,4.44,0,true);
      };
      dress(car,i,fan,leaves,side,overhead);
      if(i!==12){
        add(car,finery);fit(add(car,vaultRoof),5.02,4,3.5,true);
        for(const z of [-4.63,-2.39,0,2.39,4.63])fit(add(car,rib,0,0,z),.12,4,3.5,true);
      }else{
        // A glazed barrel vault above the aisle. Brass sectors share each
        // pane edge. The side openings keep the seated horizon clear.
        const glasshouse=[],pane=panel(1.69,1.13,128,96,(c,w,h)=>{
          const grad=c.createLinearGradient(0,0,w,h);
          grad.addColorStop(0,"#529ab835");grad.addColorStop(.46,"#30948e14");grad.addColorStop(1,"#88c8ff40");
          c.fillStyle=grad;c.fillRect(0,0,w,h);
          c.strokeStyle="#cda774a1";c.lineWidth=2;c.strokeRect(3,3,w-6,h-6);
        },true);
        for(let k=0;k<8;k++){
          const a=k*pi/8,b=a+pi/8;
          const x=4.67*Math.cos(a),y=2.86+3.38*Math.sin(a),u=4.67*Math.cos(b),v=2.86+3.38*Math.sin(b);
          glasshouse.push(beam(x,y,-4.9,x,y,4.88,.059,copper));
          for(let j=-3;j<=3;j++){
            const z=j*1.63;
            glasshouse.push(beam(x,y,z,u,v,z,.071,gold));
            if(j===3)continue;
            const g=add(car,null,(x+u)*.5,(y+v)*.5,z+.815);
            g.rotation.z=Math.atan2(v-y,u-x)-pi/2;
            const sheet=add(g,pane,0,0,0,-pi/2);
            sheet.scale.y=Math.hypot(u-x,v-y)/1.13;
          }
        }
        for(const s of [-1,1]){
          glasshouse.push(beam(s*4.67,2.86,-4.9,s*4.67,2.86,4.88,.079,gold));
        }
        for(const s of [-1,1]){
          const z=s*4.825;
          glasshouse.push(box(0,4.88,z,7.48,.088,.092,gold));
          const fan=add(car,BL.pokerRailwayModels.fanlight(),0,5.53,z,s>0?pi:0);
          fan.scale.x=1.57;fan.scale.y=.59;
        }
        add(car,mesh(...glasshouse));yield;
      }
      pillars(-4.788);
      add(car,cornice,0,0,-4.93);
      overhead(add(car,enamel,0,4.123,-4.841),3.59,0);
      if(i){
        overhead(add(car,enamel,0,4.123,-5.019,pi),3.59,0);
        pillars(-5.072);
        add(car,arches);
      }
      if(i===12){
        add(car,enamel,0,4.123,4.827,pi);
        pillars(4.742);
      }
      for(const z of [-2.5,2.5]){
        floorPanel(car,runner,0,.035,z);
        const x=z<0?-2.63:2.63;
        const mount=i===12?5.01:4.49;
        const hanger=add(car,meshHanger,x,mount-.57,z);
        if(i!==12)overhead(hanger,mount-.63,.03);
        lamps.push(furnish(add(car,pendant,x,mount-1.23,z),.72,.7,.72));
        if(!lite){
          add(car,glow,x,mount-1.09,z+.35);add(car,glow,x,mount-1.09,z-.35,pi);
          floorPanel(car,halo,0,.044,z);
        }
      }
      p.push(box(0,-.13,0,9.6,.26,10,wood),box(0,.012,0,4.72,.024,10,red));
      if(i!==12)p.push(box(0,4.95,0,9.6,.18,10,accent));
      for(const s of [-1,1]){
        p.push(box(2.38*s,.029,0,.05,.01,10,gold),box(s*4.72,.47,0,.16,.94,10,accent),
          box(s*4.72,i===12?2.97:3.43,0,.16,i===12?.18:.84,10,accent),box(s*4.63,.95,0,.26,.09,10,gold),
          box(s*3.78,1.79,-4.93,2.02,3.58,.14,wood),box(s*2.75,1.79,-4.82,.1,3.58,.11,gold));
        for(let j=-2;j<=2;j++)if(s>0 || j)p.push(box(s*4.69,2,j*2.39,.19,2,.12,copper));
      }
      // Keep 2.47 m clear under the brass edging for tall hoods in motion.
      p.push(box(0,4.24,-4.93,9.6,1.3,.14,wood));
      if(!i || i===12)p.push(box(0,2.44,i?4.94:-4.94,9.6,4.88,.15,blue));
      if(i){
        overhead(board(root,0,4.05*up,z-4.665*along,0,3.65,.4,i===1?"ENGINE CAB":(i-1)+"  ·  "+cars[i-1].toUpperCase()).face,3.72,0).scale.x=.56;
        const sign=board(root,0,4.05*up,z-5.205*along,pi,3.65,.4,i+"  ·  "+cars[i].toUpperCase());
        overhead(sign.face,3.72,0).scale.x=.56;
        if(i===1){firstSign=sign;clock(chapters[0]);}
      }
      for(const seat of R.seats[i]){
        const x=(seat.x+seat.side*.025)/across,at=seat.z/along;
        side(furnish(add(car,bench,x,0,at,seat.side>0?0:pi),.76,.84,1.18),seat.side*2.51,1);
        if(!lite)floorPanel(car,shade,x,.019,at);
      }
      const table=at=>side(furnish(add(car,tables,3.58,0,at),.77,.87,.88),2.6,.32);
      table(0);
      if(i===10 || i===11)table(-2.39);
      if(i===11)table(2.39);
      if(!i){
        add(root,mesh(box(0,.47,-3.57,2.43,.94,1.39,iron),box(0,1.15,-4.24,2.3,.44,.2,copper)));
        const whistle=add(root,null,-1.55,0,0,pi/2);
        board(whistle,0,2.384,0,0,.796,.227,"WHISTLE");
        add(whistle,mesh(drum(0,1.34,0,.014,.924,gold,.44,8),ring(0,1.217,0,.119,.023,copper),
          box(0,1.097,0,.293,.041,.048,wood),box(0,2.214,0,.054,.114,.081,gold)));

      }else{
        if(i<12){
          // The instrument fronts remain square and recessed into the window bay.
          const bay=furnish(add(car,null,(-1.23+4.09*.61)/across),.61,.61,.61);
          side(bay,-2.48,1.1);
          const exhibit=exhibits[i]=E.fit(bay,i,kit),punched=!!(stamps&(1<<(i-1)));
          exhibit.reset(punched);
          if(i===9 || i===7 || i===10){
            yield;
            guests[i]=yield* clerk(root,1.16,0,z+4.71,-pi/2,i,.65);
          }
          yield;
        }
      }
      add(car,mesh(...p));yield;
    }
    // A ray from the aisle to a fitting crosses a solid bulkhead if
    // even its innermost, farthest corner misses the clear opening.
    // Test the last intervening wall, on either side of the eye. Leave
    // the aisle, portals and end walls intact, including the view back.
    const sight=eye=>{
      const x=(eye.x-cab)/across,y=eye.y/up,inside=Math.abs(x)<2.7 && y>0 && y<3.56;
      for(let i=0;i<fittings.length;i++){
        const part=fittings[i],forward=eye.z<part.near;
        const reach=forward?part.front-eye.z:eye.z-part.back;
        // Leave the world transforms and the minimap floor plan intact.
        if(!inside || reach<=0){part.node.cutawayWholeHidden=false;continue;}
        const beyond=forward?part.far-part.front:part.back-part.near;
        // Both halves of a paired mesh must be hidden. A curved rib
        // can also show along the sides even when its crown is hidden.
        const offset=part.pair?-Math.abs(x):part.x<0?-x:x;
        part.node.cutawayWholeHidden=(!part.x || (Math.abs(part.x)-2.78)*reach>(2.78-offset)*beyond) &&
          (!part.y || (part.y-3.6)*reach>(3.6-y)*beyond);
      }
    };
    // Moving scenery has no walkable floor in the passenger compartment.
    const coast=add(root,null);coast.omitFloorPlan=true;
    const vista=yield* shoreline(coast,lite,scenery,vapour);
    const regulator=yield* BL.pokerRailwayModels.regulator(archiveRoom,lite,stamps);
    const reveal=()=>echo("NIGHT SERVICE","ELEVEN PUNCHES");
    if(stamps===E.sealMask)reveal();
    const draw=(p,distance,chapter,braking,calm,height,dt,elapsed,speaker,supper,opening,age)=>{
      vault.update(dt,elapsed,opening || genesis.visible,calm);
      regulator.update(dt,elapsed,height,calm);
      for(let j=0;j<3;j++)needles[j].rotation.z=1.12-j*.79-braking*1.45+.12*Math.sin(distance+j);
      for(let j=0;j<cars.length;j++){
        const flash=calm?0:Math.max(0,1-Math.abs(age-16-j*.49)*1.4);
        lamps[2*j].glow=lamps[2*j+1].glow=1+flash*1.8;
        if(guests[j])guests[j].pose(elapsed,calm,speaker===j,0,Math.atan((p.z-j*pitch-4.71)*.21)*.48);
        if(exhibits[j])exhibits[j].update(dt,distance*.24,calm);
      }
      vista(p,distance,chapter,elapsed,calm);
      stoke(elapsed,braking,calm,supper);
      cord.sway(dt,calm);
      driver.pose(elapsed,calm,speaker===0 || braking>.15,braking,-.077+.44*braking);
      if(keeper.visible)accountant.pose(elapsed,calm,speaker===12);
      brake.rotation.x=braking*(1.37+(calm?0:.052*Math.sin(elapsed*31)));
      for(let j=0;j<exhaust.length;j++){
        const n=exhaust[j],u=(elapsed*1.21+j*.37)%1;
        n.visible=braking>.26 && !calm;
        if(!n.visible)continue;
        n.position.x=(j<exhaust.length/2?-1:1)*(1.37+.39*u+.054*Math.sin(11*u));
        n.position.y=1.96+u*1.24;n.scale.x=n.scale.y=.091+.42*u;
        n.smokeOpacity=(braking-.26)*.64*(1-u);
      }
    };
    // Use the same time slices as construction. Upload each shared mesh
    // and its artwork once before the first walk, including hidden rooms.
    if(prepareGeometry){
      const stack=[root],seen=new Set(scenery);
      for(const g of scenery){prepareGeometry(g,true);yield;}
      while(stack.length){
        const node=stack.pop(),g=node.geometry;
        for(const child of node.children)stack.push(child);
        if(!g || seen.has(g))continue;
        seen.add(g);prepareGeometry(g,true);
        yield;
      }
    }
    return {root,draw,sight,reveal,regulator,exhibits,gauge,clock,echo,keeper,genesis,cord};
  };
  BL.pokerCarriages={build,chapters};
})();
