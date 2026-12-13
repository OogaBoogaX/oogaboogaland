// The High Rollers floor is the treasury's own ice slab. All table placements are in hall metres.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const cream="#ffe4a1",green="#154438";
  // Two rows continue the hall's poker banks, with a blackjack dealer against the chapel side of each row.
  const {bounds,deck:{centerX,centerZ,pokerX,rowGap,blackjackX}}=BL.pokerTreasuryLayout;
  const places=[];
  const tablePlace=(kind,index,x,z,yaw)=>({kind,index,x,z,yaw,name:"hr-"+(kind==="poker"?"p":"b")+(index+1),
    label:(kind==="poker"?"Poker":"Blackjack")+" "+(index+1)});
  for(const row of [1,-1])for(const x of [-pokerX,pokerX])
    places.push(tablePlace("poker",places.length,x,centerZ+row*rowGap/2,0));
  const blackjackPlaces=[1,-1].map((row,i)=>tablePlace("blackjack",i,blackjackX,centerZ+row*rowGap/2,Math.PI/2));
  places.push(...blackjackPlaces);
  const near=(x,z)=>places.find(q=>Math.abs(q.x-x)<(q.yaw?3.65:4.25) && Math.abs(q.z-z)<(q.yaw?4.25:3.65));
  const bronze="#4e403c",champagne="#c2a778",walnut="#543c36";
  const oval=(a,b,profile,color,segments,emissive=0)=>{
    const g=M.lathe({profile,segments,color,emissive});
    for(let i=0;i<g.verts.length;i+=3){g.verts[i]*=a;g.verts[i+2]*=b;}
    return g;
  };
  // A broad change of nap across the loom gives the short yarn strokes a soft undercoat.
  const brushedPile=(c,half)=>{
    const wash=c.createLinearGradient(-half,-half*.28,half,half*.28);
    for(const [at,tone] of [[0,"rgba(38,22,41,.12)"],[.24,"rgba(250,222,203,.018)"],
      [.51,"rgba(54,28,44,.055)"],[.77,"rgba(255,234,212,.025)"],[1,"rgba(38,22,41,.08)"]])wash.addColorStop(at,tone);
    c.fillStyle=wash;c.fillRect(-half,-half,half*2,half*2);
  };
  // Draw the jacquard in a round loom space. Mapping that circle onto the carpet
  // follows the oval through every border, including the small counterturned vines.
  const rugWeave=(green,lite,lounge)=>{
    const canvas=document.createElement("canvas"),size=lite?512:1024;
    canvas.width=canvas.height=size;
    const c=canvas.getContext("2d"),tau=Math.PI*2,rand=BL.math.mulberry32(green?191:392);
    const ground=green?"#214b3d":"#692c42",ink=green?"#132e29":"#342033";
    const leaf=green?"#69856c":"#a47276",silk=green?"#b29c71":"#b29673",shade=green?"#365c49":"#793c50";
    c.scale(size/1024,size/1024);c.translate(512,512);
    const disc=(r,color)=>{c.beginPath();c.arc(0,0,r,0,tau);c.fillStyle=color;c.fill();};
    for(const [r,color] of [[513,ink],[506,silk],[502,ground],[496,leaf],[492,ink],[432,silk],[428,ground],
      [422,leaf],[419,ink],[411,shade],[404,ground]])disc(r,color);
    const motifs=new Map();
    const path=(d,color,width)=>{
      let p=motifs.get(d);
      if(!p){p=new Path2D(d);motifs.set(d,p);}
      if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke(p);}
      else{c.fillStyle=color;c.fill(p);}
    };
    c.lineCap="round";c.lineJoin="round";
    // A floral damask in the field is most visible where the chairs part.
    c.save();c.beginPath();c.arc(0,0,404,0,tau);c.clip();
    for(let row=-5;row<=5;row++)for(let col=-5;col<=5;col++){
      c.save();c.translate(col*87+(row%2)*43.5,row*53);
      path("M0 -17 Q9 -7 0 0 Q-9 -7 0 -17 M-16 -5 Q-5 -7 -1 5 Q-12 5 -16 -5 M16 -5 Q5 -7 1 5 Q12 5 16 -5",shade);
      path("M-20 9 Q0 25 20 9",shade,1.6);c.restore();
    }
    c.restore();
    for(let i=0;i<32;i++){
      c.save();c.rotate(tau*i/32);c.translate(0,-464);
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        if(green){
          path("M0 16 L10 7 L10 0 L19 0 L19 -8 L29 -8 L29 -15 L44 -15",silk,2.7);
          path("M8 16 L18 8 L25 8 L25 1 L35 1 L35 -6 L45 -6",leaf,2);
        }else{
          path("M0 18 C9 9 12 -9 26 -12 C37 -15 42 -7 39 -2 C36 3 29 2 30 -3",silk,2.7);
          path("M11 5 Q13 -15 22 -18 Q22 -5 11 5 M20 -9 Q28 -7 32 -12 Q23 -14 20 -9",leaf);
        }
        c.restore();
      }
      path(green?"M0 -22 L6 -12 L0 2 L-6 -12 Z":"M0 -21 C8 -12 9 -5 0 6 C-9 -5 -8 -12 0 -21",i%2?silk:leaf);
      path("M0 -15 L0 -2",ink,1.6);c.restore();
    }
    // A continuous braid, then eight inward sprays of contrasting silk.
    for(let i=0;i<64;i++){
      c.save();c.rotate(tau*i/64);c.translate(0,-415);
      path("M-21 0 Q-10 -9 0 0 T21 0",i%2?leaf:silk,2.8);
      path("M-21 0 Q-10 9 0 0 T21 0",i%2?silk:leaf,2.1);
      c.restore();
    }
    // Eight scalloped cartouches sit just inside the principal border.
    for(let i=0;i<8;i++){
      c.save();c.rotate(tau*i/8);c.translate(0,-405);
      path("M-65 0 C-38 7 -38 22 -18 26 Q-5 28 0 42 Q5 28 18 26 C38 22 38 7 65 0",ink);
      path("M-61 1 C-36 10 -38 23 -15 26 Q-5 28 0 38 Q5 28 15 26 C38 23 36 10 61 1",silk,2.4);
      path("M0 27 C-9 18 -8 10 0 5 C8 10 9 18 0 27 M-8 20 Q-23 18 -28 9 Q-14 9 -8 20 M8 20 Q23 18 28 9 Q14 9 8 20",leaf);
      c.restore();
    }
    // The sprays frame an eight-pointed compass. Keep the
    // lounge field open enough to read the rosette between shoes and table.
    const jade=green?"#602b3e":"#123a37",thread="#e6bf83";
    for(let i=0;i<8;i++){
      c.save();c.rotate(tau*(i+.5)/8);c.translate(0,-382);
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);
        path("M0 12 Q14 24 48 5 Q90 -15 121 16 M46 6 Q65 9 75 31",silk,3);
        path("M58 0 Q72 -19 95 -7 Q80 2 58 0 M70 19 Q99 14 104 32 Q83 31 70 19",leaf);
        c.restore();
      }
      path("M0 -16 Q24 0 0 33 Q-24 0 0 -16",jade);
      path("M0 -8 L7 6 L0 22 L-7 6Z",thread);
      c.restore();
    }
    if(lounge){
      for(const [r,dye] of [[194,ink],[189,silk],[185,jade],[171,leaf],[166,jade]])disc(r,dye);
      for(let i=0;i<16;i++){
        c.save();c.rotate(tau*i/16);
        path("M-35 -185 Q-18 -205 0 -258 Q18 -205 35 -185 Q0 -202 -35 -185Z",ink);
        path("M-24 -194 Q-10 -206 0 -238 Q10 -206 24 -194",i%2?leaf:silk);
        path("M0 -202 L-7 -224 L0 -244 L7 -224Z",jade);
        c.scale(1,i%2?.71:1);
        path("M0 -156 L-21 -63 L0 -32Z",silk);
        path("M0 -156 L21 -63 L0 -32Z",thread);
        c.restore();
      }
      disc(46,silk);disc(40,ink);disc(28,thread);disc(17,jade);
    }
    brushedPile(c,512);
    // Short yarn slubs break the flat dye without introducing a noisy distant pattern.
    for(let y=-510;y<511;y+=2.6){
      c.fillStyle=y%5<2.5?"rgba(243,225,190,.035)":"rgba(29,22,30,.08)";
      c.fillRect(-512,y,1024,.65);
      for(let k=0;k<14;k++)c.fillRect(rand()*1024-512,y+.9,3+rand()*11,.85);
    }
    return canvas;
  };
  const carpet=(a,b,green,lite,lounge=false)=>{
    const g=M.geometry(),n=lite?48:80,textured=typeof CanvasRenderingContext2D!=="undefined";
    let last;
    for(const [r,color] of [[1,"#40323b"],[.985,"#bcab88"],[.965,"#574949"],[.86,green?"#214b3d":"#692c42"],[.84,"#baa588"],[.81,green?"#214b3d":"#692c42"]]){
      const ring=[];
      for(let i=0;i<n;i++){
        const t=2*Math.PI*i/n;ring.push(M.pushVert(g,a*r*Math.cos(t),b*r*Math.sin(t),0));
      }
      const dye=BL.math.hexToRgb(textured?"#fffdf8":color);
      if(last)for(let i=0;i<n;i++){const j=(i+1)%n;M.face(g,[last[i],last[j],ring[j],ring[i]],dye);}
      last=ring;
    }
    const center=M.pushVert(g,0,0,0),dye=BL.math.hexToRgb(textured?"#fffdf8":green?"#214b3d":"#692c42");
    for(let i=0;i<n;i++)M.face(g,[last[i],last[(i+1)%n],center],dye);
    if(textured)g.imageSurface={canvas:rugWeave(green,lite,lounge),rect:[-a,-b,2*a,2*b],smooth:true,pile:true,version:1};
    g.castShadow=false;g.receiveProjection="matte";return g;
  };
  // The cabin carpet has four folded corner borders and an exposed central medallion.
  const cabinRug=M.variants(lite=>{
    const canvas=document.createElement("canvas"),size=lite?512:1024,c=canvas.getContext("2d");
    canvas.width=canvas.height=size;c.scale(size/768,size/768);c.translate(384,384);
    const claret="#792f3d",navy="#2b3740",silk="#bea074",ochre="#9d7453",sage="#72867b";
    for(const [r,color] of [[384,navy],[380,silk],[377,claret],[370,ochre],[368,navy],[334,ochre],[331,claret],
      [324,silk],[322,navy],[318,claret]]){
      c.fillStyle=color;c.fillRect(-r,-r,2*r,2*r);
    }
    const sprig=new Path2D("M0 0 Q-16 -5 -19 -17 Q-5 -16 0 0 M0 0 Q16 -5 19 -17 Q5 -16 0 0 M0 -2 Q-7 -19 0 -26 Q7 -19 0 -2");
    const vine=new Path2D("M-24 0 Q-12 -15 0 0 T24 0"),bud=new Path2D("M0 -8 Q10 0 0 8 Q-10 0 0 -8");
    c.save();c.beginPath();c.rect(-318,-318,636,636);c.clip();
    c.fillStyle="#89404b";
    for(let row=-5;row<=5;row++)for(let col=-5;col<=5;col++){
      c.save();c.translate(col*74+(row%2)*37,row*48);c.scale(.56,.56);c.fill(sprig);c.restore();
    }
    c.restore();
    for(let i=0;i<4;i++){
      c.save();c.rotate(i*Math.PI/2);
      for(let k=-7;k<=7;k++){
        c.save();c.translate(k*46,-351);c.strokeStyle=ochre;c.lineWidth=2.3;c.stroke(vine);
        c.fillStyle=k%2?sage:silk;c.fill(bud);c.restore();
      }
      c.fillStyle=navy;c.fill(new Path2D("M-318 -318 L-188 -318 Q-204 -301 -242 -291 Q-243 -262 -260 -260 Q-261 -243 -291 -242 Q-301 -204 -318 -188 Z"));
      c.save();c.translate(-287,-287);c.rotate(Math.PI*3/4);c.fillStyle=silk;c.fill(sprig);c.restore();c.restore();
    }
    const flower=new Path2D("M0 -119 C34 -95 13 -81 53 -75 Q62 -39 94 -37 Q92 -14 119 0 Q92 14 94 37 Q62 39 53 75 C13 81 34 95 0 119 C-34 95 -13 81 -53 75 Q-62 39 -94 37 Q-92 14 -119 0 Q-92 -14 -94 -37 Q-62 -39 -53 -75 C-13 -81 -34 -95 0 -119Z");
    for(const [scale,color] of [[1.18,silk],[1.15,navy],[1.07,ochre],[1.04,navy]]){
      c.save();c.scale(scale,scale);c.fillStyle=color;c.fill(flower);c.restore();
    }
    for(let i=0;i<8;i++){
      c.save();c.rotate(i*Math.PI/4);c.translate(0,-46);c.fillStyle=i%2?sage:silk;c.fill(sprig);c.restore();
    }
    c.save();c.scale(.23,.23);c.fillStyle=ochre;c.fill(flower);c.restore();
    // The lift repeats the compass on the lounge rugs in each corner.
    for(let i=0;i<4;i++){
      c.save();c.rotate(i*Math.PI/2);c.translate(-223,-223);
      for(let k=0;k<8;k++){
        c.rotate(Math.PI/4);c.fillStyle=k%2?sage:silk;c.fill(sprig);
      }
      c.rotate(-Math.PI*.25);c.strokeStyle=ochre;c.lineWidth=3;
      c.stroke(new Path2D("M0 28 Q0 73 51 90 Q111 108 64 175 M0 28 Q0 73 -51 90 Q-111 108 -64 175"));
      c.restore();
    }
    brushedPile(c,384);
    const rand=BL.math.mulberry32(7351);
    for(let y=-384;y<384;y+=2){c.fillStyle="rgba(44,26,36,.09)";c.fillRect(-384,y,768,.65);
      c.fillStyle="rgba(255,231,194,.07)";for(let k=0;k<10;k++)c.fillRect(rand()*768-384,y,3+rand()*9,.85);}
    const g=M.geometry();
    for(const [x,y] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]])M.pushVert(g,x,y,0);
    M.face(g,[0,1,2,3],[255,251,242],{emissive:.22});g.castShadow=false;
    g.receiveProjection="matte";g.imageSurface={canvas,rect:[-.5,-.5,1,1],smooth:true,pile:true,version:1};return g;
  });
  const clubChair=(leather,light,lite)=>{
    const pieces=[],back=M.geometry(),steps=lite?16:32,end=1.94;
    const point=(angle,y,r)=>{
      const flare=(y-.43)*.063;
      return [(.365+flare+r)*Math.sin(angle),y,-.020-(.285+flare+r)*Math.cos(angle)];
    };
    const crown=a=>1.16-.48*(Math.abs(a)/end)**2.25;
    // The rolled crest drops into the arms. The outer leather panel sits in a
    // continuous walnut frame, while the vertical channels face the player.
    let previous;
    for(let i=0;i<=steps;i++){
      const a=end*(2*i/steps-1),h=crown(a),channel=(i%2)*.021,row=[];
      const profile=[[.39,0,walnut],[.47,.017,walnut],[.506,.021,champagne],[.523,.017,leather],
        [h-.075,.019,leather],[h-.055,.026,walnut],[h-.024,.032,walnut],[h-.016,.030,champagne],
        [h,.013,light],[h-.014,-.023,leather],[h-.056,-.055-channel,light],
        [.51,-.071-channel,leather],[.415,-.050,walnut]];
      for(const [y,r] of profile)row.push(M.pushVert(back,...point(a,y,r)));
      if(previous)for(let k=0;k<row.length;k++){
        const j=(k+1)%row.length;
        M.face(back,[previous[k],previous[j],row[j],row[k]],BL.math.hexToRgb(profile[k][2]));
      }
      if(!i)M.face(back,row.slice().reverse(),BL.math.hexToRgb(walnut));
      if(i===steps)M.face(back,row,BL.math.hexToRgb(walnut));
      previous=row;
    }
    // Individual raised diamonds on the aisle side. The staggered courses
    // meet at recessed seams and follow the curvature of the shell.
    const panels=lite?8:12,half=1.73/panels,tones=[leather,light,light,leather].map(BL.math.hexToRgb);
    const quilt=(a,v,relief)=>M.pushVert(back,...point(a,.528+(crown(a)-.612)*v,.021+relief));
    for(let row=0;row<3;row++)for(let j=0;j<panels-(row%2);j++){
      const a=-1.73+(2*j+1+row%2)*half,v=(row+1)/4;
      const q=[quilt(a-half,v,0),quilt(a,v+.246,0),quilt(a+half,v,0),quilt(a,v-.246,0)];
      const tuft=quilt(a,v,.020);
      for(let k=0;k<4;k++)M.face(back,[q[k],q[(k+1)%4],tuft],tones[k]);
    }
    const cushion=[[0,.372],[.87,.372],[.98,.392],[.99,.419],[1.008,.425],[1.008,.436],
      [.994,.441],[.989,.461],[.935,.482],[.70,.498],[0,.503]];
    const seat=oval(.395,.320,cushion,t=>t>=.30 && t<.60?light:leather,lite?16:32);
    // Broaden the cushion's shoulders while keeping its corners soft.
    for(let i=0;i<seat.verts.length;i+=3)for(const [axis,r] of [[0,.395],[2,.320]]){
      const t=seat.verts[i+axis]/r;seat.verts[i+axis]=r*Math.sign(t)*Math.abs(t)**.72;
    }
    pieces.push(back,seat);
    for(const x of [-1,1])for(const z of [-1,1]){
      const leg=(profile,color)=>{
        const g=M.lathe({segments:8,profile,color});
        for(let i=0;i<g.verts.length;i+=3){
          const t=g.verts[i+1]/.40;
          g.verts[i]+=x*(.306-.047*t);g.verts[i+2]+=z*(.246-.048*t);
        }
        return g;
      };
      pieces.push(leg([[.035,.028],[.035,.12],[.041,.23],[.059,.38],[.056,.41]],walnut),
        leg([[.031,.012],[.036,.024],[.037,.087],[.036,.096]],champagne));
    }
    return BL.pokerMarble.staticMesh(M.merge(...pieces));
  };
  const tableBase=(lite)=>{
    const n=lite?12:32;
    return M.merge(oval(1.44,.72,[[0,.04],[1,.04],[1,.09],[.94,.12]],bronze,n),
      oval(1.44,.72,[[.94,.12],[.95,.145],[.92,.16]],champagne,n),
      oval(1.44,.72,[[.92,.16],[.73,.23],[.63,.42],[.82,.54],[0,.54]],walnut,n));
  };
  // A double cantilever carries the oval lantern from the numbered dealer standard.
  // Two ranks of cut-glass prisms surround the opal lens, with a bronze gallery above.
  const lampSpan=1.48,lampRise=1.18;
  // Footprints follow the mesh in table-local coordinates, including the flat dealer edge of blackjack.
  const tableTop=(q,x,z)=>{
    const PM=BL.pokerModels,dx=x-q.x,dz=z-q.z;
    if(q.kind==="blackjack"){
      const depth=dx+.70;
      if(depth<0 || (dz/3.05)**2+(depth/2.75)**2>1)return -Infinity;
      return (dz/2.89)**2+(depth/2.59)**2<=1?BL.blackjackFloor.FELT_Y:.89;
    }
    if((dx/PM.TOP_A)**2+(dz/PM.TOP_B)**2>1)return -Infinity;
    return (dx/PM.FELT_A)**2+(dz/PM.FELT_B)**2<=1?PM.FELT_Y:PM.RAIL_TOP;
  };
  const furnitureTop=(x,z,feet)=>{
    const q=near(x,z);
    if(!q)return -Infinity;
    const base=BL.rollerMotion.height,limit=feet-base+BL.pilot.WALK.step;
    const dx=x-q.x,dz=z-q.z,a=q.yaw?dz:dx,b=q.yaw?dx:dz;
    const radius=(a/(1.68*lampSpan))**2+(b/(.86*lampSpan))**2;
    if(radius<=1){
      const top=(4.1-.10*Math.max(0,(Math.sqrt(radius)-.76)/.24))*lampRise;
      if(top<=limit)return base+top;
    }
    const top=tableTop(q,x,z);
    return top<=limit?base+top:-Infinity;
  };
  const readingLamp=(lite,standZ)=>{
    const z=standZ/lampSpan,n=lite?24:48,parts=[];
    const frame="#544842",edge="#bfaa83",opal="#f9e6bd",recess="#3c3431";
    const turned=(profile,color,glow=0)=>oval(1,1,profile,color,n,glow);
    const ring=(a,b,profile,color,glow=0)=>parts.push(oval(a,b,profile,color,n,glow));
    const beam=(a,b,w,tone)=>parts.push(M.beam(...a,...b,w,tone));
    const standard=turned([[0,.015],[.31,.015],[.34,.065],[.32,.115],[.24,.15],[.18,.25],
      [.15,.30],[.15,.38],[.10,.44],[.095,3.54],[.14,3.60],[.14,3.74],[.095,3.80]],frame);
    parts.push(M.moved(standard,0,0,z));
    for(const y of [.12,.31,2.86,3.58,3.72])parts.push(M.moved(turned([[.15,y],[.158,y+.016],[.15,y+.038]],edge),0,0,z));
    const point=(t,y)=>[0,y,z*(1-t)];
    const crown=point(1,4.62);
    const upper=[point(0,3.73),point(.08,4.12),point(.19,4.40),point(.34,4.56),point(.52,4.62),crown];
    for(let i=1;i<upper.length;i++)beam(upper[i-1],upper[i],.103,frame);
    const brace=[point(0,3.02),point(.08,3.39),point(.22,3.84),point(.43,4.18),point(.66,4.45),point(.84,4.62)];
    for(let i=1;i<brace.length;i++)beam(brace[i-1],brace[i],.048,edge);
    for(const side of [-1,1]){
      const end=[side*1.12,4.48,0];
      beam(crown,end,.072,frame);
      beam(end,[side*1.12,4.12,0],.043,edge);
      parts.push(M.moved(turned([[.055,4.09],[.075,4.12],[.065,4.17],[.04,4.19]],edge),end[0],0,0));
    }
    // Each baguette has its own bevel, a long face and a sloped toe. Recessed
    // joints divide the glass even when the lamp is seen from the far railing.
    const prisms=M.geometry(),count=lite?24:40;
    const tier=(rx,rz,top,bottom)=>{
      const glass=["#b8bfaf","#f8e5bd","#e4cc9f","#fff2d3"].map(BL.math.hexToRgb);
      for(let i=0;i<count;i++){
        const t=2*Math.PI*i/count,half=Math.PI/count;
        const rows=[];
        for(const [fraction,y] of [[.974,top],[1,top-.052],[1,bottom+.063],[.956,bottom]]){
          const row=[];
          for(const [offset,ridge] of [[-.96,0],[-.70,.012],[.22,.043],[.88,0]]){
            const angle=t+offset*half;
            row.push(M.pushVert(prisms,rx*(fraction+ridge)*Math.cos(angle),y,rz*(fraction+ridge)*Math.sin(angle)));
          }
          rows.push(row);
        }
        for(let j=0;j<3;j++)for(let k=0;k<3;k++)
          M.face(prisms,[rows[j][k],rows[j][k+1],rows[j+1][k+1],rows[j+1][k]],glass[j===1?k:(j+k)%4],{emissive:j===1?.48:.34});
      }
    };
    ring(1.68,.86,[[.96,3.93],[1,3.95],[1,4.00],[.91,4.06],[.76,4.10],[0,4.10]],frame);
    ring(1.68,.86,[[.92,4.065],[.94,4.067],[.94,4.09],[.90,4.09]],edge);
    ring(1.68,.86,[[.99,3.95],[1.01,3.956],[1.01,3.977],[.99,3.982]],edge);
    tier(1.64,.84,3.94,3.59);
    ring(1.64,.84,[[.88,3.52],[.99,3.54],[.99,3.57],[.97,3.59]],edge);
    tier(1.40,.68,3.55,3.33);
    ring(1.42,.69,[[.84,3.28],[.97,3.29],[1,3.315],[.99,3.34]],frame);
    ring(1.40,.67,[[0,3.19],[.50,3.20],[.83,3.24],[.93,3.29],[.94,3.33]],opal,.68);
    // Reticulated fan ribs catch the light below the lens; the dark rail gives
    // each casting a crisp outline against the illuminated glass.
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,c=Math.cos(a),s=Math.sin(a);
      beam([.20*c,3.178,.098*s],[1.10*c,3.226,.53*s],.023,edge);
      beam([1.10*c,3.226,.53*s],[1.38*c,3.313,.67*s],.024,frame);
      beam([1.60*c,3.57,.82*s],[1.65*c,3.95,.85*s],.031,recess);
    }
    parts.push(turned([[0,3.12],[.083,3.14],[.15,3.18],[.13,3.20],[0,3.21]],edge),prisms);
    return BL.pokerMarble.staticMesh(M.merge(...parts));
  };
  const build=(root,lite)=>{
    const PM=BL.pokerModels,kit=PM.geometry(),solids=[],parts=[],seats=[],dealers=[];
    const add=(parent,geometry,x=0,y=0,z=0,yaw=0)=>{
      const n=S.createNode({geometry,position:{x,y,z},rotation:{x:0,y:yaw,z:0}});
      S.addChild(parent,n);return n;
    };
    const box=(x,y,z,w,h,d,color,emissive=0)=>parts.push(M.box({w,h,d,color,emissive,offset:{x,y,z}}));
    const block=(x,z,w,d)=>solids.push({x:x-BL.pokerSalons.ROOMS[2].x,z:z-centerZ,w,d});
    const deck=add(root,null,0,BL.rollerMotion.height,0);
    const lampHeight=deck.position.y+3.16*lampRise;
    const lights=places.flatMap(q=>[q.x,lampHeight,q.z,9,2.12,1.71,1.23,0]);
    const base=tableBase(lite),pokerChair=clubChair("#774854","#905f68",lite),bjChair=clubChair("#395c55","#56766b",lite);
    const blackjack=BL.blackjackFloor.build(blackjackPlaces,{...kit,chair:bjChair,base},lite,false);
    const pokerTables=[];
    const rugs=[1.5,1.25].map((scale,i)=>carpet(4.56*scale,3.51*scale,i===1,lite));
    const standZ=[PM.DEALER_Z-1.2,BL.blackjackFloor.DEALER_Z-1.2];
    const lamps=standZ.map(z=>readingLamp(lite,z));
    const apron=oval(PM.TOP_A,PM.TOP_B,[[.984,.686],[1.002,.69],[1.002,.716],[.986,.724]],champagne,lite?24:48);
    const bjApron=[];
    for(let i=0,n=lite?18:36;i<n;i++){
      const a=Math.PI*(i/n-.5),b=a+Math.PI/n;
      bjApron.push(M.beam(3.058*Math.sin(a),.68,-.7+2.759*Math.cos(a),3.058*Math.sin(b),.68,-.7+2.759*Math.cos(b),.036,champagne));
    }
    const blackjackBand=M.merge(...bjApron);
    for(const q of places){
      const {x,z,yaw,index}=q,firstBlock=solids.length;
      if(q.kind==="blackjack"){
        const table=blackjack[index];
        S.addChild(deck,table.root);
        seats.push(...table.chairs);
        add(table.root,blackjackBand);
        for(const b of BL.blackjackFloor.blocks([q]))block(b.x,b.z,b.hx,b.hz);
      }else{
        const view=PM.buildTable(deck,q,BL.pokerRules.TABLES+index,kit,{rim:kit.rim,felt:kit.felt},pokerChair,base);
        view.highRoller=true;view.stand.visible=false;
        pokerTables.push(view);dealers.push(view.agent);
        add(view.root,apron);
        block(x,z+PM.DEALER_Z,.45,.46);
        block(x,z,PM.WALK_A,PM.WALK_B);
        solids[solids.length-1].oval=true;
        for(const chair of view.chairs){
          seats.push(chair);block(x,z,PM.CHAIR_RADIUS,PM.CHAIR_RADIUS);
          const solid=solids[solids.length-1];solid.oval=true;solid.chair=chair;
        }
      }
      for(let i=firstBlock;i<solids.length;i++)solids[i].top=.89;
      const poker=q.kind==="poker",which=poker?0:1;
      add(deck,rugs[which],x,.030,z,yaw).rotation.x=-Math.PI/2;
      const lamp=add(deck,lamps[which],x,0,z,yaw);
      lamp.scale.x=lamp.scale.z=lampSpan;lamp.scale.y=lampRise;
      const mx=x+Math.sin(yaw)*standZ[which],mz=z+Math.cos(yaw)*standZ[which];
      block(mx,mz,.34*lampSpan,.34*lampSpan);
      // The enamel number faces the players on the same axis as the dealer.
      box(mx,2.89,mz,poker?.90:.13,.42,poker?.13:.90,champagne);
      box(mx,2.89,mz,poker?.84:.15,.36,poker?.15:.84,green);
      const plate=BL.pokerIce.line((poker?"P":"B")+(index+1),.044,cream,lite);
      for(const face of [-1,1])add(deck,plate.geometry,mx+face*.085*Math.sin(yaw),2.89,mz+face*.085*Math.cos(yaw),yaw+(face<0?Math.PI:0));
    }
    const {x:liftX,z:liftZ,half}=BL.pokerVault.LIFT;
    const lampPosts=BL.highRollerIce.build(deck,lite);
    const bear=BL.pokerIceBear.build(deck,add,lite,centerZ);
    const concert=BL.pokerConcert.build(deck,centerZ,lampPosts,lite,carpet(3.14,2.48,false,lite,true));
    block(0,concert.stageZ,6.12,2.67);
    solids[solids.length-1].oval=true;
    const [bar,booth]=BL.pokerTreasuryLayout.outline.wings;
    block(bar.x,bar.z-.35,bar.w,1.42);
    block(booth.x,booth.z+booth.tableZ,booth.tableW,booth.tableD);solids[solids.length-1].oval=true;
    for(const side of [-1,1])block(booth.x+side*booth.lampX,booth.z+booth.lampZ,.34,.34);
    for(const b of BL.pokerTreasuryLayout.outline.loungeSolids){
      block(b.x,b.z,b.w,b.d);
      if(b.oval)solids[solids.length-1].oval=true;
    }
    for(const seat of concert.visitors){
      if(seat.couch)continue; // One solid covers the entire couch.
      const r=seat.x*bar.x>0?.45:.72;
      block(seat.x,seat.z,r,r);solids[solids.length-1].oval=true;
    }
    // The rear shaft wall supplies the rest of the sill, right up to the car floor.
    const rearZ=liftZ-half;
    box(liftX,-.06,(rearZ+bounds.z1)/2,4.5,.12,rearZ-bounds.z1,"#86b5c8");
    add(deck,BL.pokerMarble.staticMesh(M.merge(...parts)));
    return {deck,bear,concert,seats,solids,poker:pokerTables,blackjack,dealers,lights:Float32Array.from(lights)};
  };
  // One closed slab. Its end cuts run from the outside corners to the inset inside corners.
  const shaftSlab=(half,height,thickness,color,door)=>{
    const g=M.geometry(),rgb=BL.math.hexToRgb(color),finish={emissive:.32};
    const ring=depth=>{
      const w=half-depth;
      const {doorHalf,doorTop}=BL.pokerVault.LIFT;
      const outline=door?[[-w,0],[-doorHalf,0],[-doorHalf,doorTop],[doorHalf,doorTop],[doorHalf,0],[w,0],[w,height],[-w,height]]:
        [[-w,0],[w,0],[w,height],[-w,height]];
      return outline.map(([x,y])=>M.pushVert(g,x,y,w));
    };
    const outer=ring(0),inner=ring(thickness);
    // Replace the outer face above the opening with the two cut rows. Keep the
    // inside wall continuous and share the grain across the entire shaft.
    for(const panel of door?[[0,1,2,7],[2,3,6,7],[3,4,5,6]]:[[0,1,2,3]]){
      if(door && panel[0]===2){
        const a=M.pushVert(g,-half,4.28,half),b=M.pushVert(g,half,4.28,half);
        M.face(g,[a,b,outer[6],outer[7]],rgb,finish);
      }else if(door){
        const side=panel[0]===0?-1:1,h=BL.pokerVault.LIFT.doorTop;
        const a=M.pushVert(g,side*half,h,half);
        M.face(g,side<0?[outer[0],outer[1],outer[2],a]:[outer[4],outer[5],a,outer[3]],rgb,finish);
      }else M.face(g,panel.map(i=>outer[i]),rgb,finish);
      M.face(g,panel.map(i=>inner[i]).reverse(),rgb,finish);
    }
    for(let i=0;i<outer.length;i++){
      const j=(i+1)%outer.length;
      M.face(g,[outer[j],outer[i],inner[i],inner[j]],rgb,finish);
    }
    return g;
  };
  const lift=(root,add,lite)=>{
    const {x,z,half,thickness}=BL.pokerVault.LIFT,height=BL.rollerMotion.height;
    const blue="#81aeba",metal="#ab9675";
    const cut=(w,h,d,color,x,y,z,bevel=.035,e=.32)=>M.bevelBox({w,h,d,color,bevel,emissive:e,offset:{x,y,z}});
    const solidIce=g=>{
      const ice=BL.pokerMarble.staticMesh(BL.pokerIce.frosted(BL.pokerIce.material(g,lite)));
      ice.reflectAtlas=true;return ice;
    };
    const width=2*(half-thickness);
    const iceFloor=solidIce(M.box({w:width,h:thickness,d:width,color:blue,emissive:.32,offset:{y:-thickness/2}}));
    const car=add(root,iceFloor,x,0,z);
    const rug=add(car,cabinRug(lite?1:0),0,.014,0);
    rug.scale.x=rug.scale.y=width-.40;rug.rotation.x=-Math.PI/2;
    // Test the posed leg vertices against the surface directly under each one. Shoes
    // can straddle the edge of the pile, and a swinging toe can dip below its ankle.
    const floorHalf=width/2,rugHalf=rug.scale.x/2;
    const soleLift=node=>{
      if(!node.visible)return 0;
      let lift=0;
      if(node.geometry){
        const m=node.world,v=node.geometry.verts;
        for(let i=0;i<v.length;i+=3){
          const vx=v[i],vy=v[i+1],vz=v[i+2],y=m[1]*vx+m[5]*vy+m[9]*vz+m[13]-car.position.y;
          if(y>=rug.position.y-lift)continue;
          const dx=Math.abs(m[0]*vx+m[4]*vy+m[8]*vz+m[12]-x);
          const dz=Math.abs(m[2]*vx+m[6]*vy+m[10]*vz+m[14]-z);
          const reach=Math.max(dx,dz);
          if(reach<=floorHalf)lift=Math.max(lift,(reach<=rugHalf?rug.position.y:0)-y);
        }
      }
      for(const child of node.children)lift=Math.max(lift,soleLift(child));
      return lift;
    };
    const plantFeet=body=>{
      // Both leg pivots are children of the body root. Only their subtrees need
      // fresh matrices between posing the rider and rendering the car.
      const root=body.root;
      S.updateLocal(root);
      BL.math.mat4.multiply(root.world,root.parent.world,root.local);
      const {legL,legR}=body.parts;
      S.updateWorld(legL,root.world);S.updateWorld(legR,root.world);
      root.position.y+=Math.max(soleLift(legL),soleLift(legR));
    };
    // The casino landing owns the gate. Its eight bays stack inside the right reveal, flush with the front face of the ice.
    const gate=add(root,null,x,0,z+half-.11),bays=8,pocket=1.60,latch=-1.65;
    const steel="#6a7578",brass="#b6a17d",strapLength=1.06;
    const strap=cut(.040,strapLength,.025,steel,0,0,0,.008,.46);
    const picket=cut(.045,2.92,.041,steel,0,1.50,0,.009,.44);
    const stile=add(gate,M.merge(cut(.072,2.94,.075,steel,0,1.50,0,.015),
      cut(.060,.84,.085,brass,0,1.08,.17,.023,.50),
      cut(.060,.055,.16,steel,0,.68,.098,.012),cut(.060,.055,.16,steel,0,1.48,.098,.012)));
    add(gate,M.merge(cut(3.40,.073,.13,steel,0,2.988,0,.014),
      cut(3.40,.024,.12,steel,0,.014,0,.007),
      cut(.074,2.97,.084,steel,latch-.025,1.50,0,.010)));
    const pinRows=[.53,1.50,2.47];
    const pivots=M.merge(...pinRows.map(y=>cut(.063,.063,.032,brass,0,y,.054,.018,.60)));
    const links=[];
    for(let i=0;i<bays;i++){
      const bay=add(gate,pivots),bars=[];
      for(const y of pinRows)bars.push([add(bay,strap,0,y,.029),add(bay,strap,0,y,-.004)]);
      links.push({bay,bars,post:add(gate,picket)});
    }
    let lastOpen=-1;
    const foldGate=open=>{
      if(open===lastOpen)return;
      lastOpen=open;
      const pitch=(pocket-latch)/bays*(1-open)+(pocket-BL.rollerMotion.gateEdge)/bays*open,angle=Math.asin(pitch/strapLength);
      stile.position.x=pocket-bays*pitch;
      for(let i=0;i<bays;i++){
        const {bay,bars,post}=links[i];
        post.position.x=pocket-i*pitch;
        bay.position.x=post.position.x-.5*pitch;
        for(const [a,b] of bars){a.rotation.z=angle;b.rotation.z=-angle;}
      }
    };
    const kit=BL.pokerIce;
    const fringe=kit.icicles([[-half,height,half+.026],[half,height,half+.026]],20,.54,148,lite);
    const wall=solidIce(M.merge(shaftSlab(half,height,thickness,blue,false),fringe));
    for(const yaw of [-Math.PI/2,Math.PI/2,Math.PI])add(root,wall,x,0,z).rotation.y=yaw;
    const title=kit.inscription("HIGH ROLLERS",3.86,2*half,3.51,4.28,3.83,blue);
    const minimum=kit.inscription("MINIMUM 100K CHIPS",3.56,2*half,BL.pokerVault.LIFT.doorTop,3.51,3.29,blue);
    const portal=add(root,null,x,0,z),slab=solidIce(M.merge(shaftSlab(half,height,thickness,blue,true),fringe,
      M.moved(M.merge(title.surface,minimum.surface),0,0,half),
      kit.icicles([[-1.6,3.04,half+.016],[1.6,3.04,half+.016]],17,.32,323,lite)));
    const lettering=M.moved(M.merge(title.geometry,minimum.geometry),0,0,half);
    kit.shadeCuts(lettering,slab);
    const frontIce=add(portal,slab);
    add(frontIce,lettering);
    const reveal=[cut(3.30,.055,.16,"#f1dcb3",0,3.025,2.38,.012,.88)];
    for(const side of [-1,1])reveal.push(cut(.055,3.05,.22,metal,side*1.64,1.52,2.36,.014));
    add(portal,M.merge(...reveal));
    add(portal,solidIce(M.box({w:3.30,h:thickness,d:thickness,color:blue,emissive:.32,
      offset:{y:-thickness/2,z:half-thickness/2}})));
    const staff=BL.pokerCrowdModels.houseAgent;
    // A pair of snap hooks share the parking post. A keeper under its finial takes the middle fold.
    const rail=BL.rollerMotion.stanchion,cordSpan=rail.span;
    const post=M.lathe({segments:lite?12:24,color:metal,emissive:.36,profile:[[0,.004],[.168,.004],[.172,.024],
      [.157,.043],[.082,.068],[.047,.093],[.035,.14],[.031,.96],[.048,1.01],[.060,1.032],[.062,1.061],[.049,1.09],[0,1.113]]});
    post.chrome=.12;
    const ropeBase=add(root,null,x+rail.x,height,z+rail.z);
    add(ropeBase,post);add(ropeBase,post,-cordSpan);
    add(ropeBase,M.merge(cut(.32,.028,.074,metal,.055,rail.hook-.035,0,.012),
      cut(.13,.028,.074,metal,-cordSpan+.049,rail.hook-.035,0,.012)));
    const rope=add(ropeBase,null,0,rail.hook,0),linksN=lite?24:40;
    const cordLink=M.lathe({segments:lite?6:10,color:"#752b3e",emissive:.36,profile:[[.034,-.5],[.034,.5]]});
    const chain=Array.from({length:linksN},()=>add(rope,cordLink));
    const snap=M.lathe({segments:12,color:champagne,emissive:.42,profile:[[0,-.008],[.016,-.008],[.023,.010],
      [.019,.035],[.037,.058],[.039,.098],[.034,.107],[0,.107]]});
    const anchor=add(rope,snap,-.072),clip=add(rope,snap);
    let lastClosed=-1,lastLift=-1,lastCarryZ=0;
    const hangRope=(closed,lift,carryZ=0)=>{
      if(closed===lastClosed && lift===lastLift && carryZ===lastCarryZ)return;
      lastClosed=closed;lastLift=lift;lastCarryZ=carryZ;
      const slack=1-closed,endX=.072-(cordSpan)*closed,endZ=-.035*slack+carryZ;
      clip.position.x=endX;clip.position.y=lift;clip.position.z=endZ;
      let ax=-.072,ay=0,az=0;
      for(let i=0;i<linksN;i++){
        const t=(i+1)/linksN;
        let bx,by,bz;
        if(t<=slack){
          const u=t/slack,loop=Math.sin(2*Math.PI*u);
          bx=-.072+slack*(.144*u+.14*Math.sin(Math.PI*u)+.044*loop);
          by=-slack*.96*Math.abs(loop)+lift*(closed?0:u);
          bz=slack*(-.035*u+.15*loop);
        }else{
          const u=(t-slack)/closed;
          bx=-.072+.144*slack+(endX+.072-.144*slack)*u;
          by=lift*u-1.52*closed*u*(1-u);bz=-.035*slack+carryZ*u;
        }
        const dx=bx-ax,dy=by-ay,dz=bz-az,n=chain[i];
        n.position.x=(ax+bx)/2;n.position.y=(ay+by)/2;n.position.z=(az+bz)/2;
        n.rotation.x=Math.atan2(dz,dy);n.rotation.z=-Math.atan2(dx,Math.hypot(dy,dz));
        n.scale.y=Math.hypot(dx,dy,dz)+.012;
        if(i===0){anchor.rotation.x=n.rotation.x;anchor.rotation.z=n.rotation.z;}
        if(i===linksN-1){clip.rotation.x=Math.atan2(-dz,-dy);clip.rotation.z=-Math.atan2(-dx,Math.hypot(dy,dz));}
        ax=bx;ay=by;az=bz;
      }
    };
    hangRope(1,0);
    const operatorAt=BL.rollerMotion.operator,facing=-Math.PI/2,operator=staff(car,operatorAt.x,operatorAt.z,facing);
    const homeX=x+rail.x+.69,homeZ=z+rail.z-.62;
    const porters=[staff(root,x+2.65,z+3.25,-.48,true),staff(root,homeX,homeZ,Math.PI,true)];
    const [lower,upper]=porters;
    upper.root.position.y=height;
    const gateHand=lower.wear.hold("R",null,"tool",{position:{x:0,y:-1.08,z:.10}});
    const ropeHand=upper.wear.hold("L",null,"tool",{position:{x:0,y:-1.08,z:.10}});
    let lastWalk=0,lastGrip=0,wasWalking=false;
    const terraceDoor=(dt,grab,closed,walk)=>{
      const stride=Math.abs(walk-lastWalk)*cordSpan;
      if(!stride && !wasWalking && grab===lastGrip && closed===lastClosed)return;
      lastWalk=walk;lastGrip=grab;wasWalking=stride>0;
      // Stay on the terrace side. Reach behind the left hip without turning away from the visitor.
      // Lift the clip off each hook, then let the arm hang by the hip during the crossing.
      const carry=Math.sin(Math.PI*closed);
      upper.wear.bend("L",(-.48+.16*carry)*grab,0,(1.02-.83*carry)*grab);
      upper.poseManaged(dt,homeX-cordSpan*walk,height,homeZ,Math.PI,Math.min(.9,stride/Math.max(dt,.001)),false,true);
      if(!upper.wear.fitted)upper.parts.armL.rotation.x=(.70-.54*carry)*grab;
      if(!grab){hangRope(closed,0);return;}
      S.updateWorld(upper.root);
      const hand=ropeHand.world;
      const carryZ=grab*carry*(hand[14]-(z+rail.z-.035*(1-closed)));
      hangRope(closed,grab*(hand[13]-height-rail.hook),carryZ);
      upper.root.position.x+=(x+rail.x+clip.position.x-hand[12])*grab;
      upper.root.position.z+=(z+rail.z+clip.position.z-hand[14])*grab;
    };
    // Set the lower landing plate at the guard's knuckle height in his pressing pose.
    const pressYaw=Math.PI,pressBend=-1.30;
    lower.wear.bend("R",pressBend);
    lower.poseManaged(1,x,0,z,pressYaw,0,false,true);
    if(!lower.wear.fitted)lower.parts.armR.rotation.x=pressBend;
    S.updateWorld(lower.root);
    const buttonY=gateHand.world[13],callButton=add(root,cut(.32,.45,.065,metal,0,0,0,.025),x-2.04,buttonY,z+half+.037);
    const push=add(callButton,cut(.24,.32,.045,"#263640",0,0,0,.024),0,0,.048);
    const chevron=(color,glow)=>M.merge(...[-1,1].map(side=>M.beam(side*.069,-.014,0,0,.062,0,.025,color,glow)));
    add(push,chevron("#aec6c8",.42),0,0,.025);
    const lit=add(push,chevron("#c5ffff",1),0,0,.029);
    lit.visible=false;
    lower.wear.bend("R",0);lower.poseManaged(1,x+2.65,0,z+3.25,-.48,0,false,true);
    const easePress=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    let intercept=0,lastGrab=0,lastPress=0,returnAt=null;
    const look={headYaw:0};
    // Face the destination before stepping. If another visitor approaches, steer to the
    // doorway from the guard's current position. Finish the turn in place at the post.
    const walkBack=(dt,px,pz,yaw)=>{
      const pos=lower.root.position,facing=lower.root.rotation.y;
      const dx=px-pos.x,dz=pz-pos.z,distance=Math.hypot(dx,dz);
      const target=distance>.001?Math.atan2(dx,dz):yaw;
      const turn=Math.atan2(Math.sin(target-facing),Math.cos(target-facing));
      const angle=facing+Math.sign(turn)*Math.min(Math.abs(turn),dt*5);
      const pace=1.65*easePress(1-Math.abs(turn)/.5);
      const step=Math.min(distance,dt*pace,dt*Math.sqrt(12*distance));
      const k=distance>.001?step/distance:1;
      lower.wear.bend("R",0);
      const stride=Math.max(step/Math.max(dt,.001),.55*easePress(Math.abs(turn)/.5));
      lower.poseManaged(dt,pos.x+dx*k,0,pos.z+dz*k,angle,stride,false,true);
      return distance>.001 || Math.abs(turn)>.001;
    };
    const guardDoor=(dt,index,block,visitorX,visitor,feet,grab=0,gateOpen=1,ropeClosed=1,ropeWalk=0,callTime=-1,shaft,now)=>{
      if(index===1){terraceDoor(dt,grab,ropeClosed,ropeWalk);return;}
      const press=callTime<0?0:easePress(callTime/.70)*(1-easePress((callTime-.92)/.78));
      lit.visible=callTime>=.70;
      push.position.z=.048-.014*(press===1?1:0);
      const prev=intercept,next=prev+Math.sign(Number(block)-prev)*Math.min(Math.abs(Number(block)-prev),dt*2.4);
      intercept=next;
      const stopX=Math.max(-.95,Math.min(.95,visitorX-x)),px=x+2.65+(stopX-2.65)*next,pz=z+3.25-.42*next;
      const dx=visitor.x-px,dz=visitor.z-pz,d2=dx*dx+dz*dz,yaw=-.48*(1-next);
      if(shaft && now<shaft.release)returnAt=shaft.release;
      if(grab || press || !shaft && returnAt!==null && now<returnAt)returnAt=null;
      if(returnAt!==null && now>=returnAt){
        if(walkBack(dt,px,pz,yaw))return;
        returnAt=null;
      }
      const ahead=dz>=0 && visitor.z-z>half && Math.abs(visitor.x-x)<4.0;
      const watch=ahead && Math.abs(feet)<1.45 && d2>.04 && d2<4.8**2;
      const angle=watch?Math.atan2(dx,dz)-yaw:0;
      const target=Math.max(-.60,Math.min(.60,Math.atan2(Math.sin(angle),Math.cos(angle))));
      const delta=target-look.headYaw;
      if(next===prev && Math.abs(px-lower.root.position.x)<.004 && !delta && !grab && !lastGrab && !press && !lastPress)return;
      look.headYaw=Math.abs(delta)<.002?target:look.headYaw+delta*(1-Math.exp(-7*dt));
      lower.wear.bend("R",press?pressBend*press:-1.05*grab);
      lower.poseManaged(dt,px,0,pz,press?yaw+(pressYaw-yaw)*press:yaw+(-2.40-yaw)*grab,press?Math.abs(press-lastPress)/Math.max(dt,.001):grab?1.15*grab:Math.abs(next-prev)/Math.max(dt,.001),false,true,"",look);
      lastGrab=grab;lastPress=press;
      if(press){
        if(!lower.wear.fitted)lower.parts.armR.rotation.x=pressBend*press;
        S.updateWorld(lower.root);
        const hand=gateHand.world,button=callButton.position;
        lower.root.position.x+=(button.x-hand[12])*press;
        lower.root.position.z+=(button.z+push.position.z+.029-hand[14])*press;
      }else if(grab){
        if(!lower.wear.fitted)lower.parts.armR.rotation.x=-.95*grab;
        S.updateWorld(lower.root);
        const hand=gateHand.world;
        foldGate(gateOpen);
        lower.root.position.x+=(x+stile.position.x-hand[12])*grab;
        lower.root.position.z+=(z+half+.06-hand[14])*grab;
      }
      if(!lower.wear.fitted)lower.parts.head.rotation.y=look.headYaw;
    };
    const guards=[staff(root,centerX,centerZ+4.75,0,true),staff(root,centerX,centerZ-8.25,Math.PI,true),staff(root,BL.pokerTreasuryLayout.deck.lanes[4],centerZ,0,true)];
    for(const g of guards)g.root.position.y=height;
    // A leather perch on a bronze pedestal; the operator's right fist rides the brass controller.
    const ox=operatorAt.x,oz=operatorAt.z;
    const turned=(profile,color,glow=.38)=>M.lathe({profile,color,segments:lite?12:24,emissive:glow});
    const leather="#693d38",piping="#935e4c";
    const seat=add(car,M.merge(
      turned([[.37,.012],[.40,.028],[.38,.070],[.24,.10],[.21,.14],[.14,.17],[.115,.32],[.18,.39],[.32,.42]],bronze),
      turned([[.37,.058],[.38,.066],[.37,.077]],champagne),
      turned([[.123,.19],[.14,.202],[.13,.225],[.118,.235]],metal),
      M.beam(-.085,.22,.04,-.34,.307,.46,.039,bronze),M.beam(.085,.22,.04,.34,.307,.46,.039,bronze),
      M.beam(-.38,.307,.46,.38,.307,.46,.064,champagne),
      oval(.53,.43,[[.65,.39],[.94,.414],[1,.448],[.99,.47]],walnut,24),
      oval(.53,.43,[[.98,.465],[1,.485],[1,.514],[.97,.554],[.85,.585],[0,.601]],leather,24),
      oval(.53,.43,[[.992,.482],[1.008,.49],[.997,.5]],piping,24)),ox,0,oz);
    seat.rotation.y=facing;
    const stoolPose={stool:true};
    operator.poseManaged(1,ox,.58,oz,facing,0,false,false,"sit",stoolPose);
    const grip=operator.wear.hold("R",null,"tool",{position:{x:0,y:-1.08,z:.10}});
    const restBend=-.63,throwAngle=.32;
    const poseArm=drive=>{
      operator.wear.bend("R",restBend-drive*throwAngle/2,1.16);
      operator.poseManaged(.03,ox,.58,oz,facing,0,false,false,"sit",stoolPose);
      if(!operator.wear.fitted)operator.parts.armR.rotation.x=-.66-drive*.12;
    };
    poseArm(0);S.updateWorld(operator.root);
    // The spindle is beside the elbow. The crank and its cross-grip turn together as one rigid piece.
    const px=operatorAt.controlX,pz=operatorAt.controlZ,hx=grip.world[12],hy=grip.world[13]-.025,hz=grip.world[14];
    const py=hy+.086,length=Math.hypot(hx-px,hy-py),restAngle=Math.atan2(px-hx,hy-py);
    const gunmetal="#474344",nickel="#b5aaa0",wood="#58372c";
    const spindle=add(car,null,px,py,pz);
    const axial=(profile,color)=>M.turnedX(turned(profile,color,.29),Math.PI/2);
    const body=M.merge(axial([[0,-.083],[.094,-.083],[.113,-.065],[.116,-.045],[.116,.036],[.099,.053],[0,.053]],gunmetal),
      axial([[.080,-.084],[.083,-.089],[.085,-.082]],nickel),
      M.tube({path:t=>({x:.19*(1-t)*(1-t),y:(.43-py)*(1-t),z:.48*(1-t)*(1-t)}),
        radius:t=>.045+.024*(1-t),rings:12,segments:12,colorFn:()=>gunmetal,emissive:.32}));
    body.chrome=.13;add(spindle,body);
    const arm=turned([[.049,0],[.051,.025],[.038,.067],[.025,length*.66],[.026,length-.034],[.037,length-.02],[.037,length]],nickel,.26);
    arm.chrome=.18;
    const crank=add(spindle,arm),gripZ=hz-pz;
    add(crank,M.merge(axial([[0,-.036],[.035,-.036],[.043,-.020],[.043,.042],[.036,.052]],gunmetal),
      axial([[.032,.047],[.038,.055],[.039,.068]],nickel),
      axial([[.033,.064],[.045,.082],[.048,gripZ],[.041,gripZ+.109],[.023,gripZ+.121],[0,gripZ+.123]],wood)),0,length);
    let lastDrive=0;
    crank.rotation.z=restAngle;
    const setLever=drive=>{
      if(drive===lastDrive)return;
      lastDrive=drive;crank.rotation.z=restAngle-drive*throwAngle;poseArm(drive);
    };
    const liftPose=(y,open,drive=0,landingOpen=open,rescueOpen=0)=>{
      car.position.y=y;foldGate(Math.max(rescueOpen,y===0?landingOpen:0));setLever(drive);
    };
    liftPose(0,1);
    const disposeStaff=()=>{operator.dispose();for(const porter of porters)porter.dispose();for(const guard of guards)guard.dispose();};
    const showStaff=on=>{operator.root.visible=on;for(const porter of porters)porter.root.visible=on;};
    return {car,liftPose,plantFeet,guardDoor,callButton,porters,guards,showStaff,disposeStaff};
  };
  BL.highRollers={build,lift,near,places,tableTop,furnitureTop};
})();
