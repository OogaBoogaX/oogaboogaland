// The High Rollers floor is the treasury's own ice slab. All table placements are in hall metres.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const cream="#ffe4a1";
  // Two rows continue the hall's poker banks, with a blackjack dealer against the chapel side of each row.
  const {bounds,deck:{centerX,centerZ,pokerX,rowGap,blackjackX}}=BL.pokerTreasuryLayout;
  const places=[];
  const tablePlace=(kind,index,x,z,yaw)=>({kind,index,x,z,yaw,name:"hr-"+(kind==="poker"?"p":"b")+(index+1),
    label:(kind==="poker"?"Poker":"Blackjack")+" "+(index+1)});
  for(const row of [1,-1])for(const x of [-pokerX,pokerX])
    places.push(tablePlace("poker",places.length,x,centerZ+row*rowGap/2,0));
  const blackjackPlaces=[1,-1].map((row,i)=>tablePlace("blackjack",i,blackjackX,centerZ+row*rowGap/2,Math.PI/2));
  places.push(...blackjackPlaces);
  // Each table's rug (scene-poker.js plays a table's sounds to a visitor on it).
  const RUGS=BL.pokerTreasuryLayout.outline.rug;
  // The lift's band puts its gold line level with the glazing's transom on the wall behind it.
  const BAND=BL.pokerGlazing.TRANSOM_Y-.053,SEAM=BAND-.02;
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
    const canvas=document.createElement("canvas"),size=lite || BL.pokerMarble.compact()?512:1024;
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
    // Its alpha is the pile's height, which a rested picture's JPEG would lose: it never rests.
    let weave=null;
    if(textured)g.imageSurface={get canvas(){return weave ||= rugWeave(green,lite,lounge);},rect:[-a,-b,2*a,2*b],smooth:true,pile:true,version:1};
    g.castShadow=false;g.receiveProjection="matte";return g;
  };
  // Lay both surfaces in crosswise courses so the carpet follows the ice.
  const cabinFloor=blue=>{
    const {cabinEdge,thickness}=BL.pokerVault.LIFT,g=M.geometry();
    const dye=blue?BL.math.hexToRgb(blue):[255,251,242],finish={emissive:blue?.32:.22};
    const panel=(...ids)=>M.face(g,ids,dye,finish);
    let prev;
    for(const [x,z] of cabinEdge){
      const l=M.pushVert(g,-x,blue?0:-z,blue?z:0),r=M.pushVert(g,x,blue?0:-z,blue?z:0);
      if(prev)panel(prev.l,prev.r,r,l);
      if(!blue){prev={l,r};continue;}
      const a=M.pushVert(g,-x,-thickness,z),b=M.pushVert(g,x,-thickness,z);
      if(prev){
        panel(prev.b,prev.a,a,b);
        panel(prev.l,l,a,prev.a);panel(prev.r,prev.b,b,r);
      }else panel(a,b,r,l);
      prev={l,r,a,b};
    }
    if(blue)panel(prev.b,prev.a,prev.l,prev.r);
    return g;
  };
  // One woven field, including the operator's pedestal. Work in hall
  // proportions so the binding has the same width on both turns.
  const cabinWeave=lite=>{
    const {cabinEdge,corner,carHalf:a}=BL.pokerVault.LIFT,b=cabinEdge[0][1],loom=164;
    const canvas=document.createElement("canvas"),size=lite || BL.pokerMarble.compact()?512:1024,c=canvas.getContext("2d");
    canvas.width=canvas.height=size;c.translate(size/2,size/2);c.scale(size/(2*a*loom),size/(2*b*loom));
    const claret="#792f3d",navy="#2b3740",silk="#bea074",ochre="#9d7453",sage="#72867b";
    const rim=new Path2D();
    for(const [x,z] of cabinEdge)rim.lineTo(x*loom,z*loom);
    for(let i=cabinEdge.length-1;i>=0;i--)rim.lineTo(-cabinEdge[i][0]*loom,cabinEdge[i][1]*loom);
    rim.closePath();
    c.fillStyle=claret;c.fillRect(-a*loom,-b*loom,2*a*loom,2*b*loom);
    const sprig=new Path2D("M0 0 Q-16 -5 -19 -17 Q-5 -16 0 0 M0 0 Q16 -5 19 -17 Q5 -16 0 0 M0 -2 Q-7 -19 0 -26 Q7 -19 0 -2");
    const vine=new Path2D("M-24 0 Q-12 -15 0 0 T24 0"),bud=new Path2D("M0 -8 Q10 0 0 8 Q-10 0 0 -8");
    c.fillStyle="#89404b";
    for(let row=-9;row<=9;row++)for(let col=-8;col<=8;col++){
      c.save();c.translate(col*74+(row%2)*37,row*48);c.scale(.56,.56);c.fill(sprig);c.restore();
    }
    c.lineJoin="round";
    for(const [r,color] of [[66,navy],[62,silk],[59,claret],[52,ochre],[50,navy],[16,ochre],[14,claret],[7,silk],[4,navy]]){
      c.strokeStyle=color;c.lineWidth=2*r;c.stroke(rim);
    }
    // Carry the vine round all four corners at a steady stitch pitch.
    const X=cabinEdge[0][0],Z=cabinEdge[corner.length-1][1],at=33/loom,R=b-Z-at;
    const run=(length,point)=>{
      const n=Math.round(length*loom/48);
      for(let k=0;k<n;k++){
        const [x,z,angle]=point((k+.5)/n);
        c.save();c.translate(x*loom,z*loom);c.rotate(angle);c.scale(length*loom/(n*48),1);
        c.strokeStyle=ochre;c.lineWidth=2.3;c.stroke(vine);
        c.fillStyle=k%2?sage:silk;c.fill(bud);c.restore();
      }
    };
    for(const side of [-1,1]){
      run(2*X,t=>[side*X*(2*t-1),side*(b-at),side>0?0:Math.PI]);
      run(2*Z,t=>[side*(a-at),side*Z*(1-2*t),-side*Math.PI/2]);
      for(const sign of [-1,1])run(R*Math.PI/2,t=>{
        const angle=(sign>0?t:1-t)*Math.PI/2;
        return [side*sign*(X+R*Math.sin(angle)),side*(Z+R*Math.cos(angle)),(side>0?0:Math.PI)-sign*angle];
      });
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
      c.save();c.scale(i%2?-1:1,i<2?1:-1);c.translate(-365,-270);
      for(let k=0;k<8;k++){
        c.rotate(Math.PI/4);c.fillStyle=k%2?sage:silk;c.fill(sprig);
      }
      c.rotate(-Math.PI*.25);c.strokeStyle=ochre;c.lineWidth=3;
      c.stroke(new Path2D("M0 28 Q0 73 51 90 Q111 108 64 175 M0 28 Q0 73 -51 90 Q-111 108 -64 175"));
      c.restore();
    }
    brushedPile(c,640);
    const rand=BL.math.mulberry32(7351);
    for(let y=-480;y<480;y+=2){c.fillStyle="rgba(44,26,36,.09)";c.fillRect(-640,y,1280,.65);
      c.fillStyle="rgba(255,231,194,.07)";for(let k=0;k<16;k++)c.fillRect(rand()*1280-640,y,3+rand()*9,.85);}
    return canvas;
  };
  const cabinRug=M.variants(lite=>{
    const {cabinEdge,carHalf:a}=BL.pokerVault.LIFT,b=cabinEdge[0][1],g=cabinFloor();
    let weave=null;g.castShadow=false;
    g.receiveProjection="matte";g.imageSurface={get canvas(){return weave ||= cabinWeave(lite);},rect:[-a,-b,2*a,2*b],smooth:true,pile:true,rests:true,version:1};return g;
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
  // The walkable lid and the dealer standard scale with the shade.
  const lampSpan=1.48,lampRise=1.18,lampEnamel=["#732239","#125044"];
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
  // A stained-glass pendant in the colours of the table's carpet. The swept
  // arm reaches from behind the dealer on the open-air deck.
  const readingLamp=(lite,standZ,which)=>{
    const z=standZ/lampSpan,n=lite?16:32,parts=[],glass=M.geometry();
    const ink="#302828",brass="#bf8643",gold="#f2c675",patina="#174443";
    const enamel=lampEnamel[which];
    const gems=(which===1?["#12705d","#47c7a0","#93e7c5","#259d81"]:
      ["#81203b","#e45164","#ff9b89","#b12a50"]).map(BL.math.hexToRgb);
    const turn=(x,z,profile,color,e=.48)=>parts.push(M.moved(M.lathe({profile,color,segments:lite?8:16,emissive:e}),x,0,z));
    const beam=(a,b,w,color,e=.5)=>parts.push(M.beam(...a,...b,w,color,e));
    // The shaft necks down inside the two-sided number plate.
    turn(0,z,[[0,.015],[.31,.015],[.34,.053],[.34,.09],[.26,.13],[.17,.22],[.139,.32],
      [.09,.42],[.065,2.22],[.043,2.27],[.043,2.63],[.065,2.68],[.079,3.57],[.12,3.66],[.12,3.75],[0,3.79]],patina);
    for(const [y,r] of [[.075,.344],[.30,.16],[.41,.107],[2.21,.085],[2.65,.085],[3.61,.124],[3.73,.13]])
      turn(0,z,[[r*.65,y],[r,y],[r,y+.026],[r*.65,y+.046]],gold,.65);
    // Sweep in the x/y plane, then turn the arch towards the felt.
    const arch=(y,bend,r,color,e)=>parts.push(M.turnedY(M.tube({
      path:t=>({x:-z*(1-t*t),y:4.62-(4.62-y)*(1-t)**bend,z:0}),
      radius:t=>r*(1-.28*t),rings:lite?8:16,segments:lite?6:10,colorFn:()=>color,emissive:e
    }),Math.PI/2));
    arch(3.72,3,.082,ink,.4);
    arch(3.04,1.7,.038,gold,.67);
    for(const side of [-1,1]){
      const x=side*1.1;
      beam([0,4.62,0],[x,4.46,0],.081,brass);
      beam([0,4.52,0],[x,4.38,0],.032,gold,.7);
      turn(x,0,[[.095,4.10],[.095,4.13],[.034,4.18],[.025,4.34],[.062,4.39],[.062,4.49],[0,4.53]],gold,.62);
    }
    turn(0,0,[[0,4.43],[.073,4.51],[.079,4.65],[.044,4.70],[0,4.73]],gold,.66);

    const rim=(profile,color,e)=>parts.push(oval(1.68,.86,profile,color,n,e));
    rim([[.93,3.91],[.982,3.91],[1,3.946],[1,3.965]],gold,.72);
    rim([[1,3.965],[1,4],[.94,4.025]],patina,.44);
    rim([[.94,4.025],[.88,4.05]],brass,.65);
    rim([[.88,4.05],[.76,4.10],[0,4.10]],patina,.44);
    rim([[.73,3.43],[.86,3.43],[.90,3.47],[.90,3.52],[.86,3.54]],ink,.45);
    rim([[.88,3.455],[.909,3.47],[.909,3.493],[.90,3.50]],gold,.74);
    const point=(a,r,y)=>[1.68*r*Math.cos(a),y,.86*r*Math.sin(a)];
    const vertex=(a,r,y)=>M.pushVert(glass,...point(a,r,y));
    const rgb=BL.math.hexToRgb,honey=rgb("#ffc268"),opal=rgb("#ffe7b1"),lead=rgb(ink),gilt=rgb(gold);
    const pane=(ids,color,emissive)=>M.face(glass,ids,color,{emissive});
    // Each window is cut around a raised, gold-set jewel. The corners
    // meet the next window at a bronze upright, right through both rims.
    const step=2*Math.PI/n;
    for(let i=0;i<n;i+=2){
      const a=(i+1)*step;
      const cut=(w,h,r)=>[vertex(a,r-.04*h,3.72-.21*h),vertex(a-step*w,r,3.72),
        vertex(a,r+.04*h,3.72+.21*h),vertex(a+step*w,r,3.72)];
      const edge=cut(1,1,.92),border=cut(.67,.93,.936),bezel=cut(.55,.79,.954),stone=cut(.42,.64,.962);
      const tip=vertex(a,.998,3.72);
      for(let k=0;k<4;k++){
        const j=(k+1)%4,top=k===1 || k===2;
        const corner=vertex(a+(k<2?-step:step),top?.96:.88,top?3.93:3.51);
        pane([edge[k],corner,edge[j]],top?honey:opal,.91);
        pane([edge[k],edge[j],border[j],border[k]],opal,.98);
        pane([border[k],border[j],bezel[j],bezel[k]],lead,.42);
        pane([bezel[k],bezel[j],stone[j],stone[k]],gilt,.76);
        pane([stone[k],stone[j],tip],gems[k],.83);
      }
      beam(point(a-step,.88,3.50),point(a-step,.96,3.94),.034,brass);
    }
    // From a seat the lens shows the eight-point compass woven into the rugs.
    const lens=[],inlay=rgb(enamel);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,r=i%2?.31:.69,y=3.19+.19*r;
      lens.push([vertex(a,.11,3.19),vertex(a,r-.06,y-.012),vertex(a,r,y),vertex(a,.82,3.44)]);
      beam(point(a,r,y),point(a,.81,3.43),.018,brass);
    }
    for(let i=0;i<16;i++){
      const a=lens[i],b=lens[(i+1)%16];
      pane([a[0],a[1],b[1],b[0]],i%2?gilt:opal,.92);
      pane([a[1],a[2],b[2],b[1]],inlay,.56);
      pane([a[2],a[3],b[3],b[2]],i%2?opal:honey,.89);
    }
    rim([[0,3.12],[.068,3.139]],gold,.69);
    rim([[.068,3.139],[.10,3.15],[.115,3.166]],enamel,.64);
    rim([[.115,3.166],[.13,3.19],[.133,3.21]],gold,.69);
    parts.push(glass);
    return BL.pokerMarble.staticMesh(M.merge(...parts));
  };
  const build=(root,lite,prepare)=>{
    const steps=buildSteps(root,lite,prepare,null);
    let step;
    do { step=steps.next(); } while(!step.done);
    return step.value;
  };
  const buildSteps=function* (root,lite,prepare,slice){
    const PM=BL.pokerModels,kit=PM.geometry(),solids=[],parts=[],seats=[],dealers=[];
    const add=(parent,geometry,x=0,y=0,z=0,yaw=0)=>{
      const n=S.createNode({geometry,position:{x,y,z},rotation:{x:0,y:yaw,z:0}});
      S.addChild(parent,n);return n;
    };
    const box=(x,y,z,w,h,d,color,emissive=0)=>parts.push(M.box({w,h,d,color,emissive,offset:{x,y,z}}));
    const block=(x,z,w,d)=>solids.push({x:x-BL.pokerSalons.ROOMS[2].x,z:z-centerZ,w,d});
    const deck=add(root,null,0,BL.rollerMotion.height,0);
    deck.visible=false;
    const lampHeight=deck.position.y+3.16*lampRise;
    const lights=places.flatMap(q=>[q.x,lampHeight,q.z,9,2.12,1.71,1.23,0]);
    const base=tableBase(lite),pokerChair=clubChair("#774854","#905f68",lite),bjChair=clubChair("#395c55","#56766b",lite);
    const blackjack=BL.blackjackFloor.build(blackjackPlaces,{...kit,chair:bjChair,base},lite,false);
    const pokerTables=[];
    const rugs=[RUGS.poker,RUGS.blackjack].map((r,i)=>carpet(r.a,r.b,i===1,lite));
    const standZ=[PM.DEALER_Z-1.2,BL.blackjackFloor.DEALER_Z-1.2];
    const lamps=standZ.map((z,i)=>readingLamp(lite,z,i));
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
        const view=PM.buildTable(deck,q,BL.pokerRules.TABLES+index,kit,{rim:kit.rim,felt:kit.felt},pokerChair,base,true);
        view.highRoller=true;view.stand.visible=false;
        pokerTables.push(view);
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
      if(q.kind==="poker")pokerTables[index].lamp=lamp;
      const mx=x+Math.sin(yaw)*standZ[which],mz=z+Math.cos(yaw)*standZ[which];
      block(mx,mz,.34*lampSpan,.34*lampSpan);
      // The enamel number faces the players on the same axis as the dealer.
      box(mx,2.89,mz,poker?.90:.13,.42,poker?.13:.90,champagne,.56);
      box(mx,2.89,mz,poker?.84:.15,.36,poker?.15:.84,lampEnamel[which],.42);
      const plate=BL.pokerIce.line((poker?"P":"B")+(index+1),.044,cream,lite);
      for(const face of [-1,1])add(deck,plate.geometry,mx+face*.085*Math.sin(yaw),2.89,mz+face*.085*Math.cos(yaw),yaw+(face<0?Math.PI:0));
    }
    const {x:liftX,z:liftZ,half}=BL.pokerVault.LIFT;
    if(slice)yield* BL.buildTasks.pause(slice);
    const lampPosts=BL.highRollerIce.build(deck,lite);
    // Light the ice and carpet from the actual piers beside the car.
    const liftAt=BL.pokerVault.LIFT;
    for(const [x,z] of lampPosts)if(Math.abs(x-liftAt.x)<=liftAt.flat+liftAt.bend+.01 && z>liftAt.z)
      lights.push(x,deck.position.y+1.43,z,3.7,1.42,.81,.32,0);
    const bear=BL.pokerIceBear.build(deck,add,lite,centerZ);
    if(slice)yield* BL.buildTasks.pause(slice);
    const concert=BL.pokerConcert.build(deck,centerZ,lampPosts,lite,carpet(3.14,2.48,false,lite,true));
    if(slice)yield* BL.buildTasks.pause(slice);
    block(0,concert.stageZ,6.12,2.67);
    solids[solids.length-1].oval=true;
    const [bar,booth]=BL.pokerTreasuryLayout.outline.wings;
    block(bar.x,bar.z-.35,bar.w,1.42);
    for(const b of [booth.table,...BL.pokerTreasuryLayout.outline.loungeSolids]){
      const shape=b.turn || b;
      block(b.x,b.z,shape.w,shape.d);
      const solid=solids[solids.length-1];
      solid.oval=b.oval;solid.turn=b.turn;
    }
    for(const seat of concert.visitors){
      if(seat.couch)continue; // One solid covers the entire couch.
      const r=seat.x*bar.x>0?.45:.72;
      block(seat.x,seat.z,r,r);solids[solids.length-1].oval=true;
    }
    // The rear shaft wall supplies the rest of the sill, right up to the car floor.
    const rearZ=liftZ-half;
    box(liftX,-.06,(rearZ+bounds.z1)/2,4.5,.12,rearZ-bounds.z1,"#86b5c8");
    const floor=add(deck,BL.pokerMarble.staticMesh(M.merge(...parts)));
    // The tables stay live while the dealer models and concert staff are away.
    const tables=pokerTables.concat(blackjack);
    // Queue the static set before adding the shift. The deck itself stays
    // in the ordinary draw so a fast flyer always has a floor to land on.
    let renderer=null;
    const waiting=new Set();
    const queueDeck=target=>{
      if(lite)return;
      renderer=target;
    };
    function* buildStaff(slice){
      // The first deal fills the chip racks after construction. Take the
      // inventory when the approach starts, including shared texture owners
      // which bindCanvasSurface would otherwise upload on their first use.
      if(renderer){
        const gather=node=>{
          const g=node.geometry,owner=g?.imageSurface?.owner;
          if(owner && !renderer.geometryReady(owner))waiting.add(owner);
          if(g && g!==floor.geometry && !renderer.geometryReady(g))waiting.add(g);
          for(const child of node.children)gather(child);
        };
        gather(deck);
      }
      for(const geometry of waiting){
        yield* renderer.prepareGeometrySteps(geometry,slice);
        // The ice bear's distance atlas is slow to paint: paint it on the way up, not as the bear comes into view.
        if(geometry.imageSurface?.curve && geometry.imageSurface.atlasMin)geometry.imageSurface.canvas;
        waiting.delete(geometry);
        yield* BL.buildTasks.pause(slice);
      }
      const surfaces=new Set();
      const arrivals=[];
      const collect=node=>{
        arrivals.push(node);
        node.visible=false;
        gather(node);
      };
      const gather=node=>{
        if(lite || !prepare)return;
        if(node.geometry)surfaces.add(node.geometry);
        for(const child of node.children)gather(child);
      };
      for(const table of tables){
        const z=table.deal?PM.DEALER_Z:BL.blackjackFloor.DEALER_Z;
        const agent=table.agent=PM.dealerAgent(table.root,kit,z);
        (table.deal || table.dealer).setAgent(agent);
        if(table.deal)dealers.push(agent);
        collect(agent.root);
        yield* BL.buildTasks.pause(slice);
      }
      yield* concert.setup(slice,collect);
      for(const geometry of surfaces){
        if(renderer)yield* renderer.prepareGeometrySteps(geometry,slice);
        else prepare(geometry);
        yield* BL.buildTasks.pause(slice);
      }
      for(const node of arrivals)node.visible=true;
    }
    const staff=BL.doorReady.create({code:"poker",scope:"poker",steps:buildStaff});
    const dispose=()=>{
      staff.reset();
      waiting.clear();
      concert.dispose();
      for(const table of tables){
        if(!table.agent)continue;
        (table.deal || table.dealer).setAgent(null);
        table.agent.dispose();
        table.agent=null;
      }
      dealers.length=0;
    };
    let keepUntil=0;
    const showDeck=(visible,near,elapsed)=>{
      // The deck and tables stay usable while the next shift gets into place.
      // Keep a short return trip or a camera dipping below the ice from rebuilding.
      if(visible || near){
        keepUntil=elapsed+30;
        if(!staff.ready)staff.step(visible?4:2);
      }else if(staff.phase!=="idle" && elapsed>=keepUntil)dispose();
      deck.visible=visible;
    };
    const finishArrival=function* (slice){
      while(deck.visible && !staff.ready){
        yield* BL.buildTasks.pause(slice);
        staff.step(slice?Math.max(0,slice.until-performance.now()):Infinity);
      }
    };
    return {deck,bear,concert,seats,solids,poker:pokerTables,blackjack,dealers,lights:Float32Array.from(lights),queueDeck,waiting,showDeck,finishArrival,get staffed(){return staff.ready;},dispose};
  };
  // Front and rear faces run between the two rounded sides of the lift.
  const shaftSlab=(half,height,thickness,color,door)=>{
    const g=M.geometry(),rgb=BL.math.hexToRgb(color),finish={emissive:.32};
    const ring=depth=>{
      const {doorHalf,doorTop,joint}=BL.pokerVault.LIFT;
      const w=BL.pokerVault.LIFT.flat,z=door || depth?half-depth:-joint.at(-1)[1];
      const outline=door?[[-w,0],[-doorHalf,0],[-doorHalf,doorTop],[doorHalf,doorTop],[doorHalf,0],[w,0],[w,height],[-w,height]]:
        [[-w,0],[w,0],[w,height],[-w,height]];
      return outline.map(([x,y])=>M.pushVert(g,x,y,z));
    };
    const outer=ring(0),inner=ring(thickness),w=BL.pokerVault.LIFT.flat;
    // Replace the outer face above the opening with the two cut rows. Keep the
    // inside wall continuous and share the grain across the entire shaft.
    for(const panel of door?[[0,1,2,7],[2,3,6,7],[3,4,5,6]]:[[0,1,2,3]]){
      if(door && panel[0]===2){
        const a=M.pushVert(g,-w,SEAM,half),b=M.pushVert(g,w,SEAM,half);
        M.face(g,[a,b,outer[6],outer[7]],rgb,finish);
      }else if(door){
        const side=panel[0]===0?-1:1,h=BL.pokerVault.LIFT.doorTop;
        const a=M.pushVert(g,side*w,h,half);
        M.face(g,side<0?[outer[0],outer[1],outer[2],a]:[outer[4],outer[5],a,outer[3]],rgb,finish);
      }else M.face(g,panel.map(i=>outer[i]),rgb,finish);
      M.face(g,panel.map(i=>inner[i]).reverse(),rgb,finish);
    }
    for(let i=0;i<outer.length;i++){
      const j=(i+1)%outer.length;
      if(i===outer.length-1 || i===outer.length-3)continue; // sides meet the shaft walls
      M.face(g,[outer[j],outer[i],inner[i],inner[j]],rgb,finish);
    }
    return g;
  };
  // The shell, cap and moving platform share each inner wall vertex.
  const liftSides=(height,blue,lite)=>{
    const {half,flat,cabinEdge,corner,joint,doorHalf}=BL.pokerVault.LIFT;
    const g=M.geometry(),trim=M.geometry(),rgb=BL.math.hexToRgb;
    const outer=corner.concat(joint);
    const tone=rgb(blue),ice={emissive:.32},fringe=[];
    for(const side of [-1,1]){
      const panel=(...ids)=>M.face(g,side>0?ids:ids.reverse(),tone,ice);
      const cap=height+.015;
      // The inner and outer turns diverge at the deck. Fan the cap from
      // the foot of the straight side on the vault wall, clear of the car.
      const back=joint.at(-1)[1],hub=M.pushVert(g,side*joint[0][0],cap,back);
      let prev;
      for(let i=0;i<outer.length;i++){
        const [x,z]=outer[i],[ix,iz]=cabinEdge[i];
        const a=M.pushVert(g,side*x,0,z),b=M.pushVert(g,side*x,cap,z);
        const c=M.pushVert(g,side*ix,cap,iz),d=M.pushVert(g,side*ix,0,iz);
        if(prev){
          panel(prev.a,a,b,prev.b);
          panel(prev.c,c,d,prev.d);
          if(i<=corner.length){
            panel(prev.b,b,c,prev.c);
            if(i===corner.length)panel(b,hub,c);
          }else{
            panel(prev.b,b,hub);
            panel(prev.c,hub,c);
          }
        }
        prev={a,b,c,d};
      }
      panel(prev.c,hub,M.pushVert(g,side*flat,cap,back));
    }
    // The upper drip line wraps continuously around the two turns.
    for(let i=1;i<outer.length;i++){
      const [x,z,u,v]=outer[i-1],[xx,zz]=outer[i];
      for(const side of [-1,1])fringe.push(BL.pokerIce.icicles(
        [[side*(x+.02*u),height,z+.02*v],[side*(xx+.02*u),height,zz+.02*v]],
        i===corner.length?11:1,.48,812+side*i,lite));
    }
    const left=outer.map(([x,z,u,v])=>[-x,z,-u,v]).reverse();
    const course=(path,y,profile)=>{
      let prev;
      for(const [x,z,u,v] of path){
        // Taper the projecting lip flush as it turns onto the vault wall.
        const taper=Math.min(1,(joint.at(-1)[0]-Math.abs(x))/.48);
        const row=profile.map(([r,h])=>M.pushVert(trim,x+r*u*taper,y+h,z+r*v*taper));
        if(prev)for(let k=1;k<row.length;k++){
          const [,,color,e]=profile[k];
          M.face(trim,[prev[k-1],row[k-1],row[k],prev[k]],rgb(color),{emissive:e});
        }
        prev=row;
      }
    };
    const line=[...left,...outer],dark="#284a59",pale="#92c7d5",gold="#d7ae6c";
    const lip=[[0,0],[.07,.04,dark,.38],[.09,.066,gold,.55],[.09,.11,dark,.4],
      [.14,.16,pale,.5],[.14,.2,pale,.54],[.08,.24,pale,.46],[0,.25,dark,.4]];
    course(line,BAND,lip);course(line,height-.26,lip);
    for(const side of [-1,1]){
      const end=[side*(doorHalf+.18),half,0,1];
      course(side<0?[...left,end]:[end,...outer],0,[[0,0],[.09,0,dark,.36],
        [.09,.11,dark,.41],[.09,.139,gold,.54],[.06,.17,dark,.41],[0,.18,pale,.4]]);
    }
    return {ice:M.merge(g,...fringe),trim};
  };
  // Both banks use the guard's beveled button. Keep the cap and
  // illuminated mark separate for the press and arrival animations.
  const landingButton=(root,add,x,y,z,up=true,metal="#ab9675")=>{
    const callButton=add(root,M.bevelBox({w:.32,h:.45,d:.065,color:metal,bevel:.025,emissive:.32}),x,y,z);
    const push=add(callButton,M.bevelBox({w:.24,h:.32,d:.045,color:"#263640",bevel:.024,emissive:.32}),0,0,.048);
    const dir=up?1:-1;
    const chevron=(color,glow)=>M.merge(...[-1,1].map(side=>M.beam(side*.069,-.014*dir,0,0,.062*dir,0,.025,color,glow)));
    add(push,chevron("#aec6c8",.42),0,0,.025);
    const lit=add(push,chevron("#c5ffff",1),0,0,.029);
    lit.visible=false;
    return {callButton,push,lit};
  };
  const lift=(root,add,lite)=>{
    const {x,z,half,flat,cabinHalfAt,thickness,doorHalf,buttonX}=BL.pokerVault.LIFT,height=BL.rollerMotion.height;
    const blue="#81aeba",metal="#ab9675";
    const cut=(w,h,d,color,x,y,z,bevel=.035,e=.32)=>M.bevelBox({w,h,d,color,bevel,emissive:e,offset:{x,y,z}});
    const solidIce=g=>{
      const ice=BL.pokerMarble.staticMesh(BL.pokerIce.frosted(BL.pokerIce.material(g,lite)));
      ice.reflectAtlas=true;return ice;
    };
    const car=add(root,solidIce(cabinFloor(blue)),x,0,z);
    const rug=add(car,cabinRug(lite?1:0),0,.014,0);
    rug.rotation.x=-Math.PI/2;
    // A swinging toe can dip below its ankle. Only count vertices over the car.
    const soleLift=node=>{
      if(!node.visible)return 0;
      let lift=0;
      if(node.geometry){
        const m=node.world,v=node.geometry.verts;
        for(let i=0;i<v.length;i+=3){
          const vx=v[i],vy=v[i+1],vz=v[i+2],y=m[1]*vx+m[5]*vy+m[9]*vz+m[13]-car.position.y;
          if(y>=rug.position.y-lift)continue;
          const dx=m[0]*vx+m[4]*vy+m[8]*vz+m[12]-x;
          const dz=m[2]*vx+m[6]*vy+m[10]*vz+m[14]-z;
          if(Math.abs(dz)<=half-thickness && Math.abs(dx)<=cabinHalfAt(dz))lift=rug.position.y-y;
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
    // The casino landing owns the gate. Its bays stack inside the right reveal, flush with the front face of the ice.
    const gate=add(root,null,x,0,z+half-.11),bays=BL.rollerMotion.gateBays,pocket=doorHalf-.05,latch=-doorHalf;
    const steel="#24353e",brass="#bc8546",gold="#f0c986",enamel="#11353d",strapLength=1.06;
    const inset=(w,h,d,color,x,y,z,e=.45)=>M.box({w,h,d,color,emissive:e,offset:{x,y,z}});
    const diamond=(w,h,d,color,y,z,e)=>M.moved(M.prism([[0,-h],[w,0],[0,h],[-w,0]],d,color,e),0,y,z);
    // Keep the hinge pitch. The ends run under the guides so adjacent
    // courses cannot overlap when the straps fold almost vertical.
    const strap=M.merge(cut(.049,.964,.024,steel,0,0,0,.006,.48),
      inset(.013,.916,.028,champagne,0,0,0,.6));
    const guides=[cut(.041,2.92,.038,steel,0,1.50,-.044,.008,.48),
      inset(.012,2.87,.042,brass,0,1.50,-.044)];
    const guideRows=[.074,1.015,1.985,2.926];
    for(const y of guideRows){
      guides.push(inset(.028,.072,.074,steel,0,y,.009),
        cut(.057,.137,.021,brass,0,y,.054,.008,.48),
        inset(.035,.085,.006,steel,0,y,.067),
        inset(.057,.137,.014,brass,0,y,-.069),
        inset(.035,.085,.006,steel,0,y,-.078));
    }
    const picket=M.merge(...guides);
    // A spade set in enamel on the middle upright. The face clears the
    // moving pins and fits between the handle and jamb when parked.
    const crest=[diamond(.185,.327,.026,brass,1.5,.096,.53),diamond(.166,.298,.011,gold,1.5,.111,.68),
      diamond(.15,.272,.009,enamel,1.5,.12,.48)];
    const lobe=[[0,-.032],[.035,-.056],[.068,-.053],[.089,-.027],[.087,.008],[.068,.039],[0,.113]];
    for(const side of [-1,1]){
      const points=lobe.map(([u,v])=>[u*side,v]);
      crest.push(M.moved(M.prism(side>0?points:points.reverse(),.009,gold,.8),0,1.5,.129),
        diamond(.018,.036,.006,cream,1.5+side*.177,.129,.77));
    }
    crest.push(M.moved(M.prism([[-.041,-.11],[.041,-.11],[.014,-.0416],[0,-.032],[-.014,-.0416]],.009,gold,.8),0,1.5,.129));
    const badge=M.merge(...crest);
    const centre=M.merge(picket,inset(.035,.24,.18,steel,0,1.5,0),
      badge,M.turnedY(M.merge(badge),Math.PI));
    // The porter's hand meets the leather at the same height and reach as before.
    const pull=[cut(.046,2.92,.041,steel,0,1.50,-.044,.008),
      cut(.076,2.94,.027,steel,0,1.50,.096,.009),
      inset(.023,2.89,.006,brass,0,1.5,.111),
      cut(.061,.78,.064,"#713431",0,1.08,.17,.014,.49)];
    for(const y of guideRows)pull.push(inset(.036,.137,.117,steel,0,y,.031));
    for(const y of [.68,1.48]){
      pull.push(cut(.072,.105,.089,brass,0,y,.146,.012,.54),
        cut(.076,.052,.086,gold,0,y,.17,.009,.61));
      for(const offset of [.077,.105])pull.push(inset(.067,.012,.070,brass,0,y+Math.sign(1.08-y)*offset,.17));
    }
    const stile=add(gate,M.merge(...pull));
    const track=[cut(2*doorHalf+.1,.085,.15,steel,0,2.981,0,.012),
      cut(2*doorHalf+.1,.028,.15,steel,0,.014,0,.006),
      inset(2*doorHalf,.019,.013,gold,0,2.969,.079,.64),
      inset(2*doorHalf,.013,.017,brass,0,.019,.079)];
    for(const side of [-1,1]){
      const j=side*(doorHalf+.106);
      track.push(cut(.123,2.99,.065,steel,j,1.50,.117,.012),
        inset(.029,2.9,.008,champagne,j,1.5,.152,.56));
      for(const y of [.108,2.89])track.push(cut(.149,.183,.085,brass,j,y,.121,.013,.49),
        inset(.15,.036,.01,gold,j,y,.165,.62));
    }
    add(gate,M.merge(...track));
    const pinRows=[.53,1.50,2.47];
    const pins=[];
    for(const y of pinRows){
      pins.push(inset(.026,.026,.084,brass,0,y,0));
      for(const side of [-1,1]){
        pins.push(diamond(.029,.068,.028,brass,y,side*.052,.52),
          diamond(.022,.041,.009,gold,y,side*.07,.72));
        if(!lite)pins.push(diamond(.011,.018,.005,enamel,y,side*.076,.45));
      }
    }
    const pivots=M.merge(...pins);
    const links=[];
    for(let i=0;i<bays;i++){
      const bay=add(gate,pivots),bars=[];
      for(const y of pinRows)bars.push([add(bay,strap,0,y,.029),add(bay,strap,0,y,-.004)]);
      links.push({bay,bars,post:add(gate,i===bays/2?centre:picket)});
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
    const fringe=kit.icicles([[-flat,height,half+.026],[flat,height,half+.026]],20,.54,148,lite);
    const sides=liftSides(height,blue,lite);
    add(root,sides.trim,x,0,z);
    add(root,solidIce(M.merge(shaftSlab(half,height,thickness,blue,false),fringe)),x,0,z).rotation.y=Math.PI;
    // Centre the two lines' letters (3.141 to 4.063 m as drawn at rise 0) between the doorway and the band.
    const doorTop=BL.pokerVault.LIFT.doorTop,rise=(doorTop+SEAM-3.141-4.063)/2;
    const title=kit.chiseled("HIGH ROLLERS",4.4,2*flat,3.51+rise,SEAM,3.83+rise,blue);
    const minimum=kit.chiseled("MINIMUM 100K CHIPS",4.02,2*flat,doorTop,3.51+rise,3.29+rise,blue);
    const portal=add(root,null,x,0,z),slab=solidIce(M.merge(sides.ice,shaftSlab(half,height,thickness,blue,true),fringe,
      M.moved(M.merge(title.surface,minimum.surface),0,0,half),
      kit.liftRime(BL.pokerVault.LIFT,lite)));
    const lettering=M.moved(M.merge(title.geometry,minimum.geometry),0,0,half);
    kit.shadeCuts(lettering,slab);
    const frontIce=add(portal,slab);
    add(frontIce,lettering);
    const reveal=[cut(2*doorHalf,.055,.16,"#f1dcb3",0,3.025,half-.12,.012,.88)];
    for(const side of [-1,1])reveal.push(cut(.055,3.05,.22,metal,side*(doorHalf-.01),1.52,half-.14,.014));
    add(portal,M.merge(...reveal));
    add(portal,solidIce(M.box({w:2*doorHalf,h:thickness,d:thickness,color:blue,emissive:.32,
      offset:{y:-thickness/2,z:half-thickness/2}})));
    const staff=BL.pokerCrowdModels.houseAgent;
    // Turned brass, green enamel and a double collar at the velvet rope.
    const rail=BL.rollerMotion.stanchion,{west,middle,east,eye,hook,park}=rail;
    const mill=(color,profile,e=.56)=>M.lathe({segments:lite?12:24,color,profile,emissive:e});
    const post=M.merge(
      mill(brass,[[0,.003],[.208,.003],[.208,.035],[.184,.052],[.151,.06],[.084,.104],[.056,.17],
        [.042,.2],[.042,.89],[.066,.95],[.065,1.09],[.043,1.12],[.043,1.16],[0,1.16]]),
      mill(enamel,[[.19,.038],[.181,.053],[.155,.061],[.098,.095],[.079,.108]]),
      mill(enamel,[[.051,.21],[.046,.26],[.038,.82],[.047,.9]]),
      mill("#dba65a",[[0,1.122],[.052,1.138],[.092,1.18],[.099,1.222],[.084,1.275],[.05,1.304],[0,1.317]],.52),
      ...[[.192,.028,.011],[.075,.13,.013],[.054,.19,.013],[.046,.25,.006],
        [.044,.84,.006],[.05,.90,.011],[.065,.98,.012],[.066,1.103,.012]].map(([r,y,d])=>
        M.moved(M.torus(r,d,gold,.72,lite?10:18,5),0,y,0)));
    post.chrome=.16;
    const rope=add(root,null,x,height+hook,z+rail.z);
    for(const px of [west,middle,east])add(rope,post,px,-hook);
    const ring=M.turnedX(M.torus(.047,.012,gold,.8,14,6),Math.PI/2);
    for(const px of [west,middle,east])for(const side of [-1,1]){
      if(px===east && side>0 || px===west && side<0)continue;
      add(rope,ring,px+side*.096);
    }
    const snap=M.merge(mill(brass,[[0,-.011],[.043,-.011],[.054,.002],[.055,.05],[.061,.091],[.061,.191],[0,.191]]),
      mill(gold,[[.056,.043],[.067,.078],[.067,.104],[.061,.11]],.77),
      mill(enamel,[[.062,.111],[.062,.163]]),
      mill(gold,[[.062,.162],[.068,.171],[.067,.191],[.052,.203]],.75));
    const velvet="#951837",cordRadius=.05;
    // A fixed east span. Match its end fittings to the slope of the drape.
    const fixed=east-middle-2*eye,drop=.235;
    const drape=M.tube({path:t=>({x:middle+eye+t*fixed,y:-4*drop*t*(1-t),z:0}),radius:()=>cordRadius,
      segments:lite?7:12,rings:lite?14:28,colorFn:()=>velvet,emissive:.51});
    add(rope,M.merge(drape,...[1,-1].map(side=>M.along(M.merge(snap),side>0?middle+eye:east-eye,0,0,side*fixed,-4*drop,0))));
    // The loose end parks beside the fixed one on a small brass return.
    const startX=west+eye,parkX=startX+park,span=middle-eye-startX,cordSpan=span-park;
    add(rope,cut(eye+park,.035,.056,brass,0,0,0,.012,.6),west+(eye+park)/2,-.035,-.058);
    add(rope,ring,parkX,-.008,-.035);
    const linksN=lite?26:46;
    const cordLink=M.lathe({segments:lite?7:12,color:velvet,emissive:.51,profile:[[cordRadius,-.5],[cordRadius,.5]]});
    const chain=Array.from({length:linksN},()=>add(rope,cordLink));
    const anchor=add(rope,snap,startX),clip=add(rope,snap);
    const clasp=add(rope,M.merge(cut(.27,.05,.056,brass,0,0,0,.012,.67),
      cut(.184,.062,.064,"#642035",0,0,0,.009,.5),
      ...[-1,1].map(side=>cut(.024,.078,.078,gold,side*.1,0,0,.009,.76))));
    // One continuous drape. Keep the length of the closed cord as the
    // hand moves. Once the belly reaches the ice, lay the excess along it.
    const floor=hook-cordRadius-.006,curve=new Float64Array((linksN+1)*3);
    const sine=Float64Array.from(chain,(_,i)=>Math.sin(Math.PI*(i+1)/linksN));
    const drapeLength=(width,pull,sag,sway)=>{
      let ax=startX,ay=0,az=0,length=0;
      for(let i=0;i<linksN;i++){
        const t=(i+1)/linksN,h=4*t*(1-t),k=sine[i];
        const down=sag*(h+(k-h)*Math.min(1,sag));
        // A rounded bend onto the floor, with a little sideways spread
        // so the two legs of the loop stay apart on the way back up.
        const excess=down-floor;
        const lay=excess<-.16?0:excess>.16?excess:(excess+.16)**2/.64;
        // The middle follows the hand late. Keep both ends pinned and let
        // friction damp the sway wherever the slack rests on the ice.
        const bx=startX+width*t+lay*(t-.5)*1.6,by=lay-down,bz=pull*t+.96*lay+k*sway/(1+8*lay);
        length+=Math.sqrt((bx-ax)**2+(by-ay)**2+(bz-az)**2);
        curve[3*i]=ax=bx;curve[3*i+1]=ay=by;curve[3*i+2]=az=bz;
      }
      return length;
    };
    const fullLength=drapeLength(span,0,.41,0);
    let lastClosed=-1,lastCarryZ=0,lastSway=0;
    const hangRope=(closed,carryZ=0,sway=0)=>{
      if(closed===lastClosed && carryZ===lastCarryZ && sway===lastSway)return;
      lastClosed=closed;lastCarryZ=carryZ;lastSway=sway;
      const endX=parkX+cordSpan*closed;
      clip.position.x=clasp.position.x=endX;
      clip.position.z=clasp.position.z=carryZ;
      let lo=0,hi=2.3;
      for(let k=0;k<12;k++){
        const sag=(lo+hi)/2;
        if(drapeLength(endX-startX,carryZ,sag,sway)<fullLength)lo=sag;else hi=sag;
      }
      let ax=startX,ay=0,az=0;
      for(let i=0;i<linksN;i++){
        const bx=curve[3*i],by=curve[3*i+1],bz=curve[3*i+2];
        const dx=bx-ax,dy=by-ay,dz=bz-az,n=chain[i];
        n.position.x=(ax+bx)/2;n.position.y=(ay+by)/2;n.position.z=(az+bz)/2;
        n.rotation.x=Math.atan2(dz,dy);n.rotation.z=-Math.atan2(dx,Math.hypot(dy,dz));
        n.scale.y=Math.hypot(dx,dy,dz)+.014;
        if(i===0){anchor.rotation.x=n.rotation.x;anchor.rotation.z=n.rotation.z;}
        if(i===linksN-1){clip.rotation.x=Math.atan2(-dz,-dy);clip.rotation.z=-Math.atan2(-dx,Math.hypot(dy,dz));}
        ax=bx;ay=by;az=bz;
      }
    };
    hangRope(1);
    const operatorAt=BL.rollerMotion.operator,facing=-Math.PI/2,operator=staff(car,operatorAt.x,operatorAt.z,facing);
    const homeZ=z+rail.z-.68,cornerX=x+west-.88,eastX=x+middle+.96;
    const postX=doorHalf+1;
    const porters=[staff(root,x+postX,z+half+.75,-.48,true),staff(root,eastX,homeZ-.30,Math.PI,true)];
    const [lower,upper]=porters;
    upper.root.position.y=height;
    const gateHand=lower.wear.hold("R",null,"tool",{position:{x:0,y:-1.08,z:.10}});
    const ropeHands=["R","L"].map(side=>upper.wear.hold(side,null,"tool",{position:{x:0,y:-1.08,z:.10}}));
    let lastX=eastX,lastGrip=0,lastYaw=Math.PI,wasWalking=false;
    const easePress=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    const glance={headYaw:0,headPitch:0,walkPhase:0};
    const terraceDoor=(dt,grab,closed,walk,yaw,pose)=>{
      const dir=yaw>0?1:-1,corner=Math.max(0,-walk),stand=Math.max(0,walk-1);
      const roll=pose?.ropeRoll??0,sway=pose?.ropeSway??0;
      const reachX=x+parkX+cordSpan*closed-dir*.72;
      const px=reachX+(cornerX-reachX)*corner+(eastX-reachX)*stand;
      if(px===lastX && yaw===lastYaw && !wasWalking && grab===lastGrip && closed===lastClosed && sway===lastSway)return;
      const stride=px-lastX,turn=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw));
      wasWalking=px!==lastX || yaw!==lastYaw;
      lastX=px;lastGrip=grab;lastYaw=yaw;
      // The hand nearest the rail carries the clasp, right going east and left going west.
      const carry=Math.sin(Math.PI*closed),step=Math.max(Math.abs(stride),.13*Math.abs(turn));
      const free=easePress(carry*4);
      // Count steps along the rail. Plant both feet during the reach and
      // release, so a turn of the wrist never drags the body with it.
      glance.walkPhase=(dir>0?px-cornerX:eastX-px)/1.15;
      const pace=Math.min(2.6,step/Math.max(dt,.001));
      glance.headYaw=-dir*.43*grab+Math.max(-.32,Math.min(.32,turn*.06/Math.max(dt,.001)));
      glance.headPitch=-.46*grab;
      upper.wear.bend(dir>0?"L":"R",0);
      upper.wear.bend(dir>0?"R":"L",-.66*grab,dir*(.18*grab*carry+roll),-.21*grab);
      upper.poseManaged(dt,px,height,z+rail.z-.59-.39*(corner+stand)-.18*free,yaw,pace,false,true,"",glance);
      if(!upper.wear.fitted)upper.parts[dir>0?"armR":"armL"].rotation.x=-.94*grab;
      clasp.rotation.x=dir*roll;
      hangRope(closed,-.18*free,sway);
      if(!grab || !upper.root.visible)return;
      S.updateWorld(upper.root);
      const hand=ropeHands[dir>0?0:1].world;
      // Counter the walking swing at the shoulder. Keep the fist level with
      // both rings while leaving the gait and the free arm alone.
      const grip=easePress((grab-.65)/.35);
      if(grip){
        const carryingArm=upper.drawn(dir>0?"armR":"armL");
        // The chest rolls with each step. Project the reach onto the plane
        // perpendicular to its local X axis before solving the pitch.
        const shoulder=carryingArm.world,chest=carryingArm.parent.world;
        const dx=hand[12]-shoulder[12],dy=hand[13]-shoulder[13],dz=hand[14]-shoulder[14];
        const scale=Math.hypot(chest[0],chest[1],chest[2]);
        const ax=chest[0]/scale,ay=chest[1]/scale,az=chest[2]/scale;
        const offset=ay*(ax*dx+ay*dy+az*dz),forward=ax*dz-az*dx,rise=dy-offset;
        const level=(height+hook-shoulder[13]-offset)/Math.max(.001,Math.hypot(forward,rise));
        const angle=grip*(Math.atan2(rise,forward)-Math.asin(Math.max(-1,Math.min(1,level))));
        const q=carryingArm.quaternion;
        if(q){
          const c=Math.cos(angle/2),s=Math.sin(angle/2),qx=q[0],qy=q[1];
          q[0]=c*qx+s*q[3];q[1]=c*qy-s*q[2];
          q[2]=c*q[2]+s*qy;q[3]=c*q[3]-s*qx;
        }else carryingArm.rotation.x+=angle;
        S.updateWorld(carryingArm,chest);
      }
      upper.root.position.x+=(x+clasp.position.x-hand[12])*grip*free;
      upper.root.position.z+=(z+rail.z+clasp.position.z-hand[14])*grab*free;
    };
    // Set the lower landing plate at the guard's knuckle height in his pressing pose.
    const pressYaw=Math.PI,pressBend=-1.30;
    lower.wear.bend("R",pressBend);
    lower.poseManaged(1,x,0,z,pressYaw,0,false,true);
    if(!lower.wear.fitted)lower.parts.armR.rotation.x=pressBend;
    S.updateWorld(lower.root);
    const {callButton,push,lit}=landingButton(root,add,x-buttonX,gateHand.world[13],z+half+.037);
    lower.wear.bend("R",0);lower.poseManaged(1,x+postX,0,z+half+.75,-.48,0,false,true);
    // `intercept` runs 0 (at his post) to 1 (across the door) at INTERCEPT_RATE a second, eased in and out, and `guardX`
    // follows the visitor along the door at no more than SIDESTEP m/s, so he steps across rather than lunging.
    const INTERCEPT_RATE=.8,SIDESTEP=1.6;
    let intercept=0,guardX=NaN,lastGrab=0,lastPress=0,returnAt=null;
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
    const guardDoor=(dt,index,block,visitorX,visitor,feet,grab=0,gateOpen=1,ropeClosed=1,ropeWalk=2,callTime=-1,shaft,now,pose)=>{
      if(index===1){terraceDoor(dt,grab,ropeClosed,ropeWalk,pose?.ropeYaw??Math.PI,pose);return;}
      const press=callTime<0?0:easePress(callTime/.70)*(1-easePress((callTime-.92)/.78));
      lit.visible=callTime>=.70;
      push.position.z=.048-.014*(press===1?1:0);
      const prevK=intercept,nextK=prevK+Math.sign(Number(block)-prevK)*Math.min(Math.abs(Number(block)-prevK),dt*INTERCEPT_RATE);
      intercept=nextK;
      const prev=prevK*prevK*(3-2*prevK),next=nextK*nextK*(3-2*nextK);
      const wantX=Math.max(.7-doorHalf,Math.min(doorHalf-.7,visitorX-x));
      guardX=Number.isFinite(guardX)?guardX+Math.sign(wantX-guardX)*Math.min(Math.abs(wantX-guardX),dt*SIDESTEP):wantX;
      const stopX=guardX,px=x+postX+(stopX-postX)*next,pz=z+half+.75-.42*next;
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
    return {car,rugHeight:rug.position.y,liftPose,plantFeet,guardDoor,callButton,porters,guards,showStaff,disposeStaff};
  };
  BL.highRollers={build,buildSteps,lift,landingButton,near,places,RUGS,tableTop,furnitureTop};
})();
