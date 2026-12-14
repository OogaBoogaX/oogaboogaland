// The open east loggia and the three custom-built bars. All dimensions are in hall metres.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene, K = BL.pokerMarble;
  const brass = "#b78b4e", edge = "#e4c594", dark = "#302223", copper = "#b9704a", leather = "#713536", opal = "#ffe5ae";
  // Preserve the 8.5 m throat at the east bay. Scale the chamfered deck to ten times
  // the old walk polygon's area, including that unchanged throat (floor plan in metres).
  const inner=25, halfSpan=7*Math.sqrt(10), flatSpan=3*Math.sqrt(10);
  const throatArea=(inner-23)*2*BL.pokerGlazing.OPEN;
  const formerArea=throatArea+14*(32.2-inner)-4;
  const far=inner+(10*formerArea-throatArea+.25*(halfSpan-flatSpan)**2)/(2*halfSpan);
  const outer=z=>far-.25*Math.max(0,Math.abs(z)-flatSpan);
  const contains=(x,z)=>x>=inner && Math.abs(z)<=halfSpan && x<=outer(z);
  const station=Object.freeze({x:far-2.5,y:1.62,z:-.6});
  const box = (x,y,z,w,h,d,color,emissive=0) => M.box({ w,h,d,color,emissive,offset:{x,y,z} });
  const turned = (x,y,z,profile,color,n=10,emissive=0) => M.moved(M.lathe({profile,color,segments:n,emissive}),x,y,z);
  const beam = M.beam, tau = 2*Math.PI;
  // Height, radius and shoulder are independent so the short decanters stay broad.
  // Each shoulder starts at the top of the straight wall and ends at the neck.
  const spirits = [
    {name:"GENESIS",kind:"SINGLE MALT",age:"18",h:.455,r:.129,wall:.59,neck:.34,shoulder:[[.94,.66],[.45,.71],[.34,.76]],
      tint:"#b8cfb0",liquid:"#87380c",paper:"#181f24",ink:"#f6d994",cap:"#45251c"},
    {name:"FJORD",kind:"DRY GIN",age:"N° 9",h:.54,r:.103,wall:.54,neck:.3,shoulder:[[.94,.61],[.67,.67],[.32,.71],[.3,.76]],
      tint:"#36aba7",liquid:"#337975",paper:"#e0ebdb",ink:"#103e40",cap:"#173237"},
    {name:"AURUM",kind:"COGNAC",age:"X.O",h:.412,r:.14,wall:.5,neck:.26,shoulder:[[.93,.55],[.68,.64],[.34,.72],[.26,.78]],
      tint:"#f0c085",liquid:"#823009",paper:"#752624",ink:"#ffe0a0",cap:"#c99753"},
    {name:"HALO",kind:"BRUT",age:"2009",h:.63,r:.098,wall:.45,neck:.31,shoulder:[[.97,.52],[.83,.59],[.55,.66],[.34,.74],[.31,.8]],
      tint:"#397656",liquid:"#243917",paper:"#e9d4a0",ink:"#252d22",cap:"#dfb76a"},
    {name:"POLAR",kind:"ICE VODKA",age:"01",h:.59,r:.087,wall:.65,neck:.39,shoulder:[[.97,.7],[.48,.735],[.39,.77]],
      tint:"#89c7e8",liquid:"#6e94a9",paper:"#1d354d",ink:"#e4f3f7",cap:"#a8b8bf"},
    {name:"EMBER",kind:"DARK RUM",age:"12",h:.49,r:.116,wall:.56,neck:.33,shoulder:[[1.05,.61],[.99,.67],[.43,.71],[.33,.75]],
      tint:"#d49457",liquid:"#571c0d",paper:"#f1dbb3",ink:"#552015",cap:"#812723"}
  ];
  // One projected sheet per bank of labels, printed once when the bar is built.
  const labelSheet = (left,bottom,width,height,lite,printable=true) => {
    const g=M.geometry(), textured=printable && typeof CanvasRenderingContext2D!=="undefined";
    let c;
    if(textured){
      const canvas=document.createElement("canvas"), scale=Math.min(lite?180:416,(lite?1024:2048)/width);
      canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
      c=canvas.getContext("2d");
      c.scale(canvas.width/width,canvas.height/height);
      g.imageSurface={canvas,rect:[left,bottom,width,height],version:1,smooth:true};
    }
    g.castShadow=false;
    const print=(x,y,z,r,h,n,s)=>{
      const angle=tau/n, span=Math.round(n/6), half=r*Math.sin(angle*span);
      const paper=BL.math.hexToRgb(c?"#ffffff":s.paper);
      for(let i=-span;i<=span;i++){
        const dx=r*Math.sin(i*angle), dz=r*Math.cos(i*angle);
        const v=M.pushVert(g,x+dx,y,z+dz);
        M.pushVert(g,x+dx,y+h,z+dz);
        if(i>-span)M.face(g,[v-2,v,v+1,v-1],paper,{emissive:.56});
      }
      if(!c)return;
      c.save();c.translate(x-left,bottom+height-y-h);c.scale(half/60,h/100);
      c.fillStyle=s.paper;c.fillRect(-66,-6,132,112);
      c.strokeStyle="#c79d55";c.lineWidth=3;
      if(s.kind==="COGNAC" || s.kind==="BRUT"){
        c.beginPath();c.ellipse(0,50,55,46,0,0,tau);c.stroke();
      }else c.strokeRect(-55,5,110,90);
      c.textAlign="center";c.textBaseline="middle";c.fillStyle=s.ink;
      if(s.kind==="COGNAC"){
        c.font="bold 38px serif";c.fillText(s.name,0,40,96);
        c.font="bold 22px serif";c.fillText(s.age,0,70);
      }else{
        c.font="bold 17px serif";c.fillText(s.age,0,23);
        c.font="bold 25px serif";c.fillText(s.name,0,48,98);
        c.font="bold 12px sans-serif";c.fillText(s.kind,0,75,82);
        c.fillStyle="#c79d55";c.fillRect(-21,62,42,2);
      }
      c.restore();
    };
    return {g,print};
  };
  const bottle = (p,glass,labels,x,y,z,s,limit,lite,open=false) => {
    const h=Math.min(limit,s.h), r=s.r*h/s.h, n=lite?8:12;
    const turn=(profile,color,glow)=>turned(x,y,z,profile.map(([a,b])=>[a*r,b*h]),color,n,glow);
    const neck=s.neck, cognac=s.kind==="COGNAC", stopper=cognac || s.kind==="SINGLE MALT";
    const foot=cognac?.68:.91, heel=cognac?.16:.09;
    const outline=[[foot,0],[.97,heel*.65],[1,heel],[1,s.wall],...s.shoulder,[neck,.9]];
    glass.push(turn(outline,s.tint,.42));
    // Leave the upper shoulder and neck empty. A thick heel and meniscus catch the shelf light.
    const [shoulder,level]=s.shoulder[0], fill=(s.wall+level)/2;
    const top=(1+shoulder)*.46, collar=neck*1.28;
    p.push(turn([[0,.047],[foot*.92,.047],[.91,heel+.015],[.925,s.wall],[top,fill],[top*.94,fill-.009],[0,fill-.009]],
      t=>t<.2?"#40251a":t>.64 && t<.8?s.tint:s.liquid,.4),
      turn([[foot,0],[foot+.035,.033],[foot,.046]],s.tint,.48),
      open?turn([[neck,.87],[collar,.88],[collar,.90],[neck*.8,.90],[neck*.8,.88]],s.tint,.54):
      turn([[neck*1.1,.85],[neck*1.1,.9],[collar,.91],...(stopper?[[.57,.935],[.57,.987],[.48,1]]:[[collar,.979],[neck,1]]),[0,1]],s.cap,.43),
      turn([[neck*1.14,.857],[neck*1.14,.88]],edge,.56));
    if(s.kind==="BRUT")p.push(turn([[.58,.659],[.37,.74],[.34,.81],[.36,.91]],s.cap,.46));
    if(stopper && !open)p.push(turn([[.573,.938],[.573,.949]],edge,.55));
    const low=heel+.042;
    labels.print(x,y+h*low,z,r+.002,h*(s.wall-low-(cognac?.015:.062)),n,s);
    if(!lite){
      // The narrow white reflection bends with the shoulder, along a single glass facet.
      const a=tau*Math.round(n/6)/n;
      const glint=M.geometry(), shine=BL.math.hexToRgb("#e3eee2");
      for(const [radius,t] of outline.slice(2)){
        const u=(radius*r+.001)*Math.sin(a), v=(radius*r+.001)*Math.cos(a);
        const k=M.pushVert(glint,x-u,y+t*h,z+v);
        M.pushVert(glint,x-u+.004,y+t*h,z+v+.006);
        if(k)M.face(glint,[k-2,k-1,k+1,k],shine,{emissive:.75});
      }
      glass.push(glint);
    }
  };
  const goblet = (x,y,z,n) => turned(x,y,z,[[0,0],[.08,0],[.07,.018],[.016,.028],[.016,.14],[.075,.20],[.089,.29],[.079,.29],[.06,.225]],"#bbe2dc",n,.38);
  // A stepped brass casting, with compass roses on the end bosses.
  // Both faces clear the transom behind them.
  const entranceFrame=M.cached(()=>{
    const p=[];
    const band=(x,y,cut,d,col,glow)=>p.push(M.prism([[-x+cut,-y],[x-cut,-y],[x,cut-y],[x,y-cut],
      [x-cut,y],[cut-x,y],[-x,y-cut],[-x,cut-y]],d,col,glow));
    band(2.19,.32,.156,.23,"#533527",.35);
    band(2.17,.307,.151,.253,brass,.54);
    band(2.15,.29,.144,.267,"#ffdb88",.7);
    band(2.126,.268,.132,.279,"#123338",.49);
    for(const s of [-1,1]){
      for(let j=-2;j<=2;j++){
        const w=.18-.048*Math.abs(j);
        p.push(box(s*(2.14+w/2),j*.076,0,w+.1,.052,.173,j%2?brass:edge,.57));
      }
      for(const face of [-1,1]){
        const x=s*1.85;
        p.push(M.moved(M.turnedX(M.torus(.18,.014,edge,.67,24,5),Math.PI/2),x,0,face*.15));
        for(let j=0;j<8;j++){
          const h=j%2?.101:.158;
          const ray=M.prism([[-.034,.027],[.034,.027],[0,h]],.02,j%2?brass:opal,.79);
          p.push(M.moved(M.turnedZ(ray,j*tau/8),x,0,face*.152));
        }
        p.push(M.moved(M.turnedZ(box(0,0,0,.073,.073,.04,"#5ce2ce",.86),Math.PI/4),x,0,face*.159));
      }
    }
    const g=M.merge(...p);g.tintedMetal=.46;g.castShadow=false;
    return K.staticMesh(g);
  });
  const entranceFace=words=>{
    if(typeof CanvasRenderingContext2D==="undefined"){
      const ins=BL.poolModels.carve(words,{joined:true,cell:.078,color:opal,emissive:.76});
      return M.moved(ins.geometry,-ins.width/2,.156,0);
    }
    const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=164;
    const c=canvas.getContext("2d");
    const enamel=c.createLinearGradient(0,0,0,164);
    enamel.addColorStop(0,"#123338");enamel.addColorStop(.32,"#204a48");
    enamel.addColorStop(.77,"#071c21");enamel.addColorStop(1,"#123338");
    c.fillStyle=enamel;c.fillRect(0,0,1024,164);
    for(const s of [1,-1]){
      c.save();c.translate(512,82);c.scale(s,1);
      c.strokeStyle="#dfb56c";c.lineWidth=3;
      c.beginPath();c.moveTo(0,-74);c.lineTo(456,-74);c.lineTo(498,-32);
      c.lineTo(498,32);c.lineTo(456,74);c.lineTo(0,74);c.stroke();
      c.fillStyle="#ffe1a1";
      c.beginPath();c.moveTo(470,0);c.lineTo(481,-17);c.lineTo(492,0);c.lineTo(481,17);c.fill();
      c.restore();
    }
    const gilt=c.createLinearGradient(0,20,0,143);
    gilt.addColorStop(0,"#fff9d9");gilt.addColorStop(.46,"#ffe2a0");
    gilt.addColorStop(.52,"#e7ad54");gilt.addColorStop(1,"#ffdc8a");
    c.font="bold 148px Georgia,serif";c.textAlign="center";c.textBaseline="alphabetic";
    const gap=17,widths=Array.from(words,ch=>c.measureText(ch).width);
    const total=widths.reduce((a,b)=>a+b)+gap*(words.length-1);
    c.translate(512,82+c.measureText(words).actualBoundingBoxAscent/2);c.scale(847/total,1);
    let x=-total/2;
    for(let i=0;i<words.length;i++){
      const ch=words[i],w=widths[i];
      c.fillStyle="#040e10";c.fillText(ch,x+w/2,6);
      c.fillStyle=gilt;c.fillText(ch,x+w/2,0);x+=w+gap;
    }
    const g=M.panel({w:3.28,h:.525,tilesX:1,tilesY:1,color:"#ffffff",emissive:.93});
    g.imageSurface={canvas,rect:[-1.64,-.2625,3.28,.525],smooth:true,version:1};
    g.castShadow=false;g.fogPierce=1;
    return g;
  };
  const cashierFace=M.cached(()=>entranceFace("CASHIER"));
  const entranceSign=(words,back)=>{
    const root=S.createNode({geometry:entranceFrame()});
    const face=S.createNode({geometry:words==="CASHIER"?cashierFace():entranceFace(words),position:{x:0,y:0,z:.144}});
    face.depthBias=-1.4;
    S.addChild(root,face);
    if(back)S.addChild(root,S.createNode({geometry:entranceFace(back),position:{x:0,y:0,z:-.144},rotation:{x:0,y:Math.PI,z:0}}));
    return root;
  };
  const lamp = (x,y,z,h) => M.merge(turned(x,y,z,[[0,0],[.19,0],[.16,.05],[.042,.1],[.034,h*.69],[.2,h*.72]],brass),
    turned(x,y,z,[[.23,h*.72],[.21,h*.86],[.13,h],[0,h]],opal,10,.92));
  const ring = (x,y,z,r,wire,color=brass) => M.moved(M.torus(r,wire,color,.24,20,5),x,y,z);
  const terraceLamp = (x,y,z) => {
    const p=[turned(x,y,z,[[0,0],[.17,0],[.17,.08],[.12,.11],[.15,.16],[.15,.43],[.19,.46],[.19,.50],[.08,.59],[0,.61]],dark,8,.26),
      turned(x,y,z,[[.152,.17],[.152,.42]],opal,8,.95)];
    for(let i=0;i<6;i++){const a=i*tau/6,dx=.16*Math.cos(a),dz=.16*Math.sin(a);p.push(beam(x+dx,y+.14,z+dz,x+dx,y+.45,z+dz,.034,brass));}
    return M.merge(...p);
  };
  // Set out the marble from the clear face of the right ice jamb to the vault-side end.
  const door=BL.pokerGlazing.barDoor, jamb=door.x+door.crown[door.crown.length-1][0];
  const barStart=jamb-.36, barEnd=-2.5, westSpan=barEnd-barStart;
  const westBar=Object.freeze({kind:"bar",x:(barStart+barEnd)/2,z:-34.55,hx:westSpan/2+.5,hz:1.85,
    solid:true,stools:Object.freeze([-westSpan*.29,0,westSpan*.29])});
  const counterZ = cz => cz + 1.29 - .22;
  // Each bay has a recessed, reeded face under a continuous marble lip.
  const greenBarFront = (p,cx,front,width,lite) => {
    const face=front+.14, bays=8, pitch=width/bays, reeds=lite?7:13;
    p.push(box(cx,.46,face,width,.78,.025,"#102424"),
      box(cx,.092,face,width,.14,.11,"#191d20"),
      box(cx,.163,face+.045,width,.026,.055,brass,.28),
      box(cx,.84,face+.02,width,.09,.095,"#503e2e"),
      box(cx,.845,face+.072,width,.044,.018,opal,.94),
      box(cx,.894,face+.051,width+.19,.038,.15,brass,.28),
      box(cx,.964,front+.292,width+.28,.014,.009,edge,.32));
    for(let i=0;i<bays;i++){
      const start=cx-width/2+i*pitch, step=(pitch-.12)/reeds;
      for(let j=0;j<reeds;j++){
        const x=start+.06+(j+.5)*step;
        p.push(turned(x,.173,face+.044-step*.47,[[step*.47,0],[step*.47,.63]],j%2?"#2e5a56":"#35615a",lite?5:8,.12));
      }
    }
    for(let i=0;i<=bays;i++){
      const x=cx-width/2+i*pitch;
      p.push(box(x,.483,face+.038,.108,.64,.087,"#1c3635"),
        box(x,.483,face+.085,.024,.64,.012,edge,.32));
      for(const y of [.194,.77])p.push(box(x,y,face+.05,.135,.047,.091,brass,.29));
      if(i%2===0)p.push(beam(x,.21,face+.09,x,.19,front+.41,.045,brass),
        M.moved(M.turnedZ(turned(0,0,0,[[.041,-.04],[.041,.04]],edge,10,.29),Math.PI/2),x,.19,front+.41));
    }
  };
  // Keep the rims, stems and bevels crisp. All clear crystal shares one glass pass.
  const fluteX=4.23, fluteGap=.128;
  const barSettings = (p,cx,z,lite,compactSpan=0) => {
    const glass=[], n=lite?8:14, crystal="#c8e4e4", darkGreen="#112727";
    for(const side of [-1,1]){
      const lampX=cx+side*3.08;
      if(!compactSpan)p.push(turned(lampX,1.02,z,[[0,0],[.21,0],[.21,.026],[.17,.05],[.09,.075],[.047,.13],[.034,.4],[.12,.48]],brass,n,.37),
        turned(lampX,1.02,z,[[.13,.065],[.084,.12],[.062,.26],[.086,.31],[.048,.35]],darkGreen,n,.22),
        turned(lampX,1.02,z,[[0,.42],[.24,.425],[.238,.49],[.205,.635],[.14,.707],[0,.71]],opal,n,.8),
        turned(lampX,1.02,z,[[.048,.327],[.075,.355],[.075,.385],[.13,.411],[.246,.42],[.246,.443],[.236,.45]],brass,n,.46),
        turned(lampX,1.02,z,[[.146,.699],[.148,.72],[.064,.73],[.035,.77],[0,.77]],edge,n,.4));
      if(!compactSpan && !lite)for(let j=0;j<n;j++){
        const a=j*tau/n, u=Math.cos(a), v=Math.sin(a);
        p.push(beam(lampX+.24*u,1.473,z+.24*v,lampX+.206*u,1.656,z+.206*v,.009,"#cfad7e",.64));
      }
      for(const outer of [false,true]){
        if(compactSpan && outer!==(side>0))continue;
        const x=cx+side*(compactSpan || (outer?5.59:fluteX)), r=outer?.455:.41;
        p.push(turned(x,1.02,z,[[0,0],[r-.04,0],[r,.039],[r,.061],[r-.02,.061],[r-.04,.035],[0,.035]],brass,n+4,.33),
          turned(x,1.02,z,[[r-.043,.036],[0,.036]],darkGreen,n+4,.14));
        for(const end of [-1,1]){
          const hx=x+end*(r-.004);
          for(const dz of [-.105,.105])p.push(beam(hx-end*.023,1.072,z+dz,hx,1.127,z+dz,.018,brass,.35));
          p.push(beam(hx,1.127,z-.115,hx,1.127,z+.115,.021,edge,.38));
        }
        if(outer){
          // A faceted whisky decanter with a stepped crystal stopper and gold neck.
          const dx=x+side*.13;
          glass.push(turned(dx,1.056,z,[[.142,0],[.165,.07],[.165,.32],[.062,.404],[.062,.46]],crystal,8,.37));
          p.push(turned(dx,1.056,z,[[0,.026],[.145,.046],[.151,.257],[0,.257]],t=>t<.33?"#693114":t<.66?"#994416":"#cf782d",8,.47),
            turned(dx,1.056,z,[[.138,0],[.158,.022],[.158,.048]],crystal,8,.54),
            turned(dx,1.056,z,[[.069,.401],[.069,.455],[.05,.465]],edge,10,.52),
            turned(dx,1.056,z,[[.046,.46],[.099,.519],[.075,.58],[0,.58]],crystal,8,.56));
          // Catch the light along the cuts of the crystal, leaving the amber visible between them.
          if(!lite)for(let j=0;j<8;j++){
            const a=j*tau/8, b=a+tau/8;
            const ax=dx+.165*Math.cos(a), az=z+.165*Math.sin(a), bx=dx+.165*Math.cos(b), bz=z+.165*Math.sin(b);
            p.push(beam(ax,1.123,az,bx,1.29,bz,.007,"#efd5a5",.46),
              beam(ax,1.29,az,bx,1.123,bz,.007,"#efd5a5",.46));
            p.push(beam(ax,1.38,az,dx+.062*Math.cos(a),1.46,z+.062*Math.sin(a),.008,crystal,.51));
          }
          for(const dz of [-.124,.124]){
            const tx=x-side*.175;
            glass.push(turned(tx,1.056,z+dz,[[.087,.029],[.101,.19]],crystal,10,.38));
            p.push(turned(tx,1.056,z+dz,[[0,0],[.087,0],[.088,.032],[0,.032]],crystal,10,.43),
              turned(tx,1.056,z+dz,[[.103,.178],[.103,.194],[.096,.194]],edge,10,.47));
          }
        }else{
          for(const dx of [-fluteGap,fluteGap])for(const dz of [-fluteGap,fluteGap]){
            const gx=x+dx, gz=z+dz;
            p.push(turned(gx,1.056,gz,[[0,0],[.086,0],[.08,.016],[.014,.031],[.012,.179],[.056,.201]],crystal,n,.52),
              turned(gx,1.056,gz,[[.08,.387],[.08,.399],[.073,.399]],edge,n,.57));
            if(!compactSpan)p.push(turned(gx,1.056,gz,[[.042,.201],[.089,.252],[.08,.33],[0,.33]],
              t=>t<.65?"#be7421":"#ffd47a",lite?6:10,.46));
            glass.push(turned(gx,1.056,gz,[[.05,.197],[.096,.252],[.079,.39]],crystal,n,.42));
          }
        }
      }
    }
    const shell=M.merge(...glass);
    shell.glassOpacity=.26; shell.glassGrazing=.62; shell.castShadow=false;
    return K.staticMesh(shell);
  };
  // Two rows in the Minuet cabinet. Its Canvas layer shades solid faces only,
  // so use the label paper colours there instead of a white texture backing.
  const minuetStock=(root,add,lite,span,z)=>{
    const p=[], glass=[], labels=labelSheet(-2.3,.94,4.6,1.42,lite,!lite);
    const count=lite?2:3;
    for(let row=0;row<2;row++)for(let bay=0;bay<4;bay++)for(let j=0;j<count;j++){
      const x=(bay-1.5)*1.15+(j-(count-1)/2)*.35;
      const style=spirits[(bay*count+j+row*3)%spirits.length];
      bottle(p,glass,labels,x,.946+.75*row,-1.176,style,.62,lite);
    }
    add(root,K.staticMesh(M.merge(...p)));
    add(root,K.staticMesh(labels.g));
    const shells=M.merge(...glass);
    shells.glassOpacity=.36;shells.glassGrazing=1;shells.castShadow=false;
    add(root,K.staticMesh(shells));
    const trays=[];
    add(root,barSettings(trays,0,z,lite,span),0,.33,0);
    add(root,K.staticMesh(M.merge(...trays)),0,.33,0);
  };
  const bar = (cx,cz,lite,sectionsOnly=false,width=cx<0?westSpan:15) => {
    const sections=[], glassware=[];
    const west = cx<0;
    const p=[], z=cz-1.27, front=cz+1.29, n=lite?5:9;
    const glow = west ? "#ffb660" : "#78e7ce";
    const wood = west ? "#53362c" : "#183634", inset = west ? "#32242b" : "#223b40";
    p.push(box(cx,.46,counterZ(cz),width,.92,.7,wood),K.slab({w:width+.30,h:.12,d:1.02,color:west?"#342a2a":"#29504b",seed:103,veins:west?12:6,on:"top",offset:{x:cx,y:.96,z:counterZ(cz)}}));
    p.push(beam(cx-width/2+.06,.19,front+.41,cx+width/2-.06,.19,front+.41,.054,brass,west?0:.27));
    // Recess the light under the stone overhang. The darker rail masks its
    // top edge, so the glow reads along the whole counter from a stool.
    p.push(box(cx,.875,front+.207,width-.08,.039,.045,glow,.92),
      box(cx,.924,front+.212,width-.025,.024,.058,brass,.42));
    if(!west)greenBarFront(p,cx,front,width,lite);
    else{
      for(const y of [.12,.82,.94]) p.push(box(cx,y,front+.16,width+.15,.035,.045,y===.82?opal:brass,y===.82?.88:.28));
      const panels=Math.round(width),pitch=width/panels;
      for(let i=0;i<panels;i++){
        const x=cx-width/2+(i+.5)*pitch, grain=Math.min(i,panels-1-i);
        const veneer=["#6c4432","#593829","#704b38"];
        p.push(box(x,.47,front+.137,pitch-.04,.68,.023,veneer[grain%3]));
        for(let g=0;g<(lite?3:8);g++){
          const y=.21+g*(lite?.19:.073), rise=.026+.024*Math.sin(grain*3+g);
          for(const side of [-1,1]) p.push(beam(x+side*.46,y+rise,front+.155,x+side*.025,y,front+.155,.012,g%3?wood:edge));
        }
        p.push(box(x,.47,front+.146,.89,.55,.012,inset));
        for(const dx of [-.4,-.2,0,.2,.4]) p.push(box(x+dx,.47,front+.174,.025,.52,.03,wood));
        if(grain%3===0) p.push(beam(x,.2,front+.15,x,.19,front+.41,.04,brass));
      }
      // The short leg of the L seats into the ice. Its marble meets the back edge of
      // the main slab in a brass joint; the rails turn the aisle-facing corner.
      const end=cx-width/2, back=BL.pokerGlazing.barGlass.z-.14, seam=front-.73;
      const depth=seam-back, mid=(seam+back)/2;
      const bodyBack=front-.57;
      p.push(box(end+.43,.46,(bodyBack+back)/2,.86,.92,bodyBack-back,wood),
        K.slab({w:1.16,h:.12,d:depth-.024,color:"#342a2a",seed:104,veins:4,on:"top",
          offset:{x:end+.43,y:.96,z:mid-.012}}),
        box(end+.43,.962,seam-.012,1.16,.116,.024,brass));
      for(const y of [.12,.82,.94]){
        p.push(beam(end-.021,y,back,end-.021,y,front+.16,.04,brass));
      }
      p.push(beam(end+.06,.19,front+.41,end-.22,.19,front+.13,.054,brass),
        beam(end-.22,.19,front+.13,end-.22,.19,back+.18,.054,brass));
      for(let i=0;i<3;i++){
        const zz=back+(i+.5)*depth/3;
        p.push(box(end-.008,.47,zz,.026,.55,depth/3-.065,inset));
      }
    }
    // Keep the long counter separate from the dense bottle alcoves so a side view
    // can cull each bank of glassware at its own bounds.
    sections.push(K.staticMesh(M.merge(...p)));p.length=0;
    const bays=west?[-width/4,width/4]:[-6.65,6.65], rad=west?width/4-.24:.76;
    if(west){
      // The two equal arches spring from one cornice. Brass collars register
      // the end posts and central pier against both the coping and the toe rail.
      for(const [y,h,d,col] of [[.25,.15,.32,wood],[4.49,.18,.36,wood],[4.40,.035,.39,brass]]){
        p.push(box(cx,y,z+.01,width,h,d,col));
      }
      for(const offset of bays)for(const side of [-1,1]){
        const xx=cx+offset+side*rad;
        for(const y of [.36,3.43])p.push(box(xx,y,z+.05,.27,.085,.37,edge));
      }
      sections.push(K.staticMesh(M.merge(...p)));p.length=0;
    }
    sections.push(K.staticMesh(BL.pokerIce.shelfIce(cx,bays,rad,z,lite,width)));
    for(const offset of bays){
      const x=cx+offset;
      if(!west)p.push(box(x,2.3,z-.19,rad*2+.18,4.55,.38,inset));
      for(const side of [-1,1]){
        const dx=x+side*rad;
        p.push(box(dx,1.82,z+.04,.15,3.64,.33,brass),box(dx,2.39,z+.218,.035,2.37,.02,opal,.9));
        for(const shift of [-.09,.09]) p.push(box(dx+shift,1.83,z+.1,.045,3.55,.25,wood));
      }
      for(let j=0;j<12;j++){
        const a=j*Math.PI/12,b=(j+1)*Math.PI/12;
        p.push(beam(x+rad*Math.cos(a),3.46+.96*Math.sin(a),z+.12,x+rad*Math.cos(b),3.46+.96*Math.sin(b),z+.12,.09,edge,.76));
      }
      const labels=labelSheet(x-rad,1.46,2*rad,1.96,lite);
      for(let row=0;row<3;row++){
        const y=1.46+row*.78, qty=west?(lite?4:8):(lite?2:3);
        p.push(box(x,y-.065,z+.12,rad*1.93,.12,.40,wood),
          box(x,y-.04,z+.33,rad*1.93,.045,.025,opal,.93),
          box(x,y+.17,z+.012,rad*1.84,.34,.018,glow,.68));
        if(!lite) for(let slot=0;slot<qty;slot++){
          const bx=x+((slot+.5)/qty-.5)*rad*1.84;
          p.push(box(bx,y+.26,z+.041,.046,.50,.024,opal,.95));
        }
        for(let i=0;i<qty;i++){
          const slot=offset>0?qty-1-i:i;
          const bx=x+((i+.5)/qty-.5)*rad*1.84;
          bottle(p,glassware,labels,bx,y-.005,z+.17,spirits[(slot*5+row*2+3)%spirits.length],row===2?.505:.635,lite);
        }
      }
      sections.push(K.staticMesh(labels.g));
      if(west) for(let i=-3;i<=3;i++){
        const glass=M.turnedZ(goblet(0,0,0,n),Math.PI);
        p.push(M.moved(glass,x+i*.32,3.78,z+.24));
      }
      sections.push(K.staticMesh(M.merge(...p)));p.length=0;
    }
    if(!west){
      // A brass fan bridges the two cabinets. Keep the ice and sky visible
      // through the centre, with inverted stemware just under each wing.
      const half=6.65-rad;
      p.push(box(cx,3.52,z+.24,2*half,.14,.32,brass,.44),
        box(cx,3.506,z+.412,2*half,.055,.025,opal,.96));
      const fan=M.geometry(), rays=lite?6:10;
      const crown=t=>3.73+1.63*(1-t*t);
      for(let j=-rays;j<=rays;j++){
        const t=j/rays, foot=cx+t*half*.64, x=cx+t*half, y=crown(t);
        p.push(beam(foot,3.59,z+.23,x,y,z+.23,.075,brass,.68));
        const v=M.pushVert(fan,foot,3.59,z+.18);
        M.pushVert(fan,x,y,z+.18);
        if(j===-rays)continue;
        const prev=(j-1)/rays;
        p.push(beam(cx+prev*half,crown(prev),z+.23,x,y,z+.23,.095,opal,.91));
        M.face(fan,[v-2,v,v+1,v-1],BL.math.hexToRgb(j%2?"#0b4146":"#137266"),{emissive:.46});
      }
      p.push(fan);
      for(const side of [-1,1])for(let i=0;i<(lite?4:8);i++){
        const x=cx+side*(half-.29-i*(lite?.54:.27));
        p.push(M.moved(M.turnedZ(goblet(0,0,0,lite?4:6),Math.PI),x,3.45,z+.25));
      }
      // A continuous low bottle rail between the two tall cabinets, behind the bartender's lane.
      const span=2*half, y=.99;
      p.push(box(cx,y-.07,z+.11,span,.14,.46,wood),box(cx,y-.047,z+.348,span,.037,.029,brass));
      for(const dx of [-5.3,-2.65,0,2.65,5.3]){
        p.push(box(cx+dx,y*.45,z+.06,.11,y*.90,.18,inset),
          beam(cx+dx,.64,z-.04,cx+dx,y-.08,z+.28,.055,brass));
      }
      // Step the two wings down towards the centre to keep the view behind the candles open.
      for(const side of [-1,1]){
        const labels=labelSheet(cx+side*3.38-2.46,y+.1,4.92,.72,lite);
        for(let tier=0;tier<3;tier++){
          const mid=cx+side*(1.74+tier*1.64), rise=.1+tier*.16, row=lite?3:5;
          p.push(box(mid,y+rise/2,z+.11,1.64,rise,.45,inset),
            box(mid,y+rise-.044,z+.34,1.64,.068,.025,brass,.34),
            box(mid,y+rise-.037,z+.356,1.58,.032,.012,opal,.96),
            box(mid,y+rise+.125,z-.05,1.62,.25,.019,glow,.72));
          for(let i=0;i<row;i++){
            const x=mid+side*((i+.5)/row-.5)*1.58;
            bottle(p,glassware,labels,x,y+rise,z+.12,spirits[(i+tier*3)%spirits.length],.64,lite);
          }
        }
        sections.push(K.staticMesh(labels.g));
      }
      sections.push(K.staticMesh(M.merge(...p)));p.length=0;
    }
    const shells=M.merge(...glassware);
    shells.glassOpacity=.36;shells.glassGrazing=1;shells.castShadow=false;
    sections.push(K.staticMesh(shells));
    for(const dx of bays){
      const x=cx+dx;
      if(west){
        p.push(box(x,3.83,z+.23,2.45,.055,.21,brass));
      }else{
        p.push(box(x,3.586,z+.19,1.44,.082,.49,wood),box(x,3.56,z+.44,1.43,.019,.022,opal,.76));
        for(let j=-4;j<=4;j++){
          const a=j*.315;
          p.push(beam(x+.18*Math.sin(a),3.62+.15*Math.cos(a),z+.16,
            x+.66*Math.sin(a),3.62+.69*Math.cos(a),z+.16,.024,edge,.33));
        }
        p.push(terraceLamp(x,3.627,z+.263));
      }
    }
    if(west){
      for(const side of [-1,1]){
        const x=cx+side*3.15;
        for(let i=0;i<(lite?3:6);i++) p.push(goblet(x-side*i*.21,1.034,front-.02-(i%2)*.14,n));
        p.push(ring(x+side,1.06,front-.06,.20,.018),lamp(cx+side*(width/2-.7),1.025,front-.38,.64));
      }
      for(const dx of bays){
        const x=cx+dx;
        p.push(box(x,1.035,front-.18,.80,.024,.39,brass),goblet(x-.18,1.05,front-.15,n),
          turned(x+.14,1.05,front-.22,[[0,0],[.10,0],[.145,.30],[.085,.335],[.06,.42],[0,.43]],"#c1b6a2",n,.23));
      }
    }else sections.push(barSettings(p,cx,counterZ(cz),lite));
    sections.push(K.staticMesh(M.merge(...p)));
    return sectionsOnly ? sections : M.merge(...sections);
  };
  const serviceX=13.35;
  // Slice through the rind, pith and individual segments on both faces of the wheel.
  const bloodOrange=()=>{
    const slice=[turned(0,0,0,[[.059,-.009],[.068,-.008],[.068,.008],[.059,.009]],"#fb811b",24,.53),
      turned(0,0,0,[[0,-.009],[.06,-.009],[.06,.009],[0,.009]],"#ffdc94",24,.52)];
    for(let i=0;i<10;i++){
      const a=i*tau/10;
      const points=[[.007,0],[.051,-.015],[.055,0],[.051,.015]];
      slice.push(M.turnedY(M.turnedX(M.prism(points,.019,i%3?"#e34b1b":"#c52c1b",.64),Math.PI/2),a));
    }
    return M.moved(M.turnedY(M.turnedX(M.merge(...slice),1.32),-.42),-.067,.238,.055);
  };
  // Stemmed Burgundy bowl and a chilled pilsner flute. Condensation stays
  // on the outside of the flute while the foam rides up with the beer.
  const tableGlass=beer=>{
    const lathe=(profile,color,glow)=>turned(0,0,0,profile,color,20,glow);
    const rim=beer?.403:.437, r=beer?.101:.09;
    const drink=M.merge(
      lathe(beer?[[0,0],[.081,0],[.085,.013],[.077,.03],[0,.03]]:
        [[0,0],[.083,0],[.085,.006],[.074,.012],[.016,.02],[.009,.042],[.009,.151],[.022,.174],[.046,.187]],"#b7dce5",.41),
      lathe([[r,rim-.005],[r+.001,rim],[r-.004,rim]],beer?"#efffff":"#edc886",.69));
    const shell=[lathe(beer?[[.077,.021],[.075,.07],[.094,.285],[r,rim]]:
      [[.02,.174],[.066,.193],[.096,.223],[.112,.264],[.113,.31],[.106,.377],[r,rim]],"#bfebfb",.42)];
    if(beer){
      const drops=M.geometry(), color=BL.math.hexToRgb("#d6f9ff");
      for(let i=0;i<58;i++){
        const a=i*2.4, y=.055+.296*((i*37)%59)/59, d=.076+.024*(y-.055)/.31;
        const x=Math.sin(a)*d, z=Math.cos(a)*d, w=.0018+.001*(i%4);
        const v=M.pushVert(drops,x,y+w*1.6,z);
        M.pushVert(drops,x-w*Math.cos(a),y-w,z+w*Math.sin(a));
        M.pushVert(drops,x+w*Math.cos(a),y-w,z-w*Math.sin(a));
        M.face(drops,[v,v+1,v+2],color,{emissive:.78});
      }
      shell.push(drops);
      drink.top=lathe([[0,-.003],[.094,-.003],[.097,.012],[.096,.041],[.09,.05],[.068,.053],[.047,.05],[.025,.054],[0,.052]],"#fff3cf",.64);
    }
    drink.fluid=beer?lathe([[0,.032],[.069,.032],[.071,.073],[.089,.285],[.094,.349],[0,.349]],
      t=>t<.23?"#ad4603":t>.75?"#ffcf44":"#f0900f",.61):
      lathe([[0,.186],[.04,.186],[.06,.198],[.089,.225],[.106,.268],[.107,.302],[.102,.304],[0,.303]],
        t=>t>.74?"#cb2444":"#660c25",.46);
    drink.glassShell=M.merge(...shell);
    drink.glassShell.glassOpacity=beer?.29:.19;drink.glassShell.glassGrazing=1;drink.glassShell.castShadow=false;
    return drink;
  };
  const cocktail=M.variants(kind=>{
    if(kind>=2)return tableGlass(kind===3);
    const rye=kind===1, n=rye?16:20, r=rye?.108:.111, foot=rye?.099:.084;
    const rim=rye?.214:.235, fill=rye?.164:.183;
    const cut="#c3e2e6", gold="#ebc17a", tint=rye?"#8b3b0b":"#9a1514";
    const base=rye?"#562506":"#621323", surface=rye?"#d27b18":"#dd3418";
    const fluid=turned(0,0,0,[[0,.026],[foot-.01,.026],[foot-.006,.045],[r-.012,fill-.007],[r-.011,fill],[r-.017,fill-.002],[0,fill-.002]],
      t=>t<.3?base:t>.73?surface:tint,n,.46);
    const p=[turned(0,0,0,[[0,0],[foot-.01,0],[foot,.008],[foot,.016],[foot-.004,.021],[0,.021]],"#97b9bc",n,.34),
      turned(0,0,0,[[foot,.01],[foot+.001,.015]],gold,n,.54),
      turned(0,0,0,[[r,rim-.006],[r+.001,rim-.002],[r-.001,rim],[r-.005,rim],[r-.005,rim-.005]],gold,n,.58)];
    const glass=[turned(0,0,0,[[foot-.004,.018],[foot,.028],[r,rim-.004]],cut,n,.4)];
    // The lower facets run straight on the Negroni and cross on the rocks glass.
    for(let i=0;i<n;i++){
      const a=tau*i/n, b=rye?a+tau/n:a, top=rye?.078:.065, radius=foot+(r-foot)*(top-.028)/(rim-.028);
      const x=foot*Math.cos(a),z=foot*Math.sin(a),u=radius*Math.cos(b),v=radius*Math.sin(b);
      glass.push(beam(x,.026,z,u,top,v,.0035,cut,.68));
      if(rye)glass.push(beam(foot*Math.cos(b),.026,foot*Math.sin(b),radius*Math.cos(a),top,radius*Math.sin(a),.0035,cut,.68));
    }
    // Condensation stays on the outside of the tumbler as it tilts.
    for(let i=0;i<13;i++){
      const a=i*2.4,h=.092+(i*7%13)*.006, radius=foot+(r-foot)*(h-.028)/(rim-.028);
      const s=i%3===0?.004:.0025;
      glass.push(turned(radius*Math.cos(a),h,radius*Math.sin(a),[[0,-s*1.6],[s,0],[0,s]],"#eeffff",4,.77));
    }
    let ice,glint;
    if(rye){
      // A round ice ball, a dark cherry on a gold pick and a curled ribbon of citrus.
      ice=turned(-.016,.166,.009,[[0,-.067],[.047,-.047],[.067,0],[.061,.028],[.047,.047],[.026,.062],[0,.067]],"#d3edf2",14,.63);
      glint=turned(-.032,.223,.039,[[0,-.005],[.006,0],[0,.005]],"#fcfbee",6,.79);
      p.push(beam(-.089,.216,-.075,.116,.216,.021,.005,gold,.64),
        turned(.116,.216,.021,[[0,-.009],[.009,-.004],[.009,.004],[0,.009]],gold,8,.63),
        turned(.058,.224,-.006,[[0,-.033],[.024,-.025],[.034,-.008],[.033,.013],[.021,.029],[.006,.027],[0,.022]],"#770e24",12,.51),
        turned(.068,.237,.021,[[0,-.005],[.005,0],[0,.005]],"#ffc8a4",6,.7));
      const peel=M.geometry(), rind=BL.math.hexToRgb("#ff8d19");
      for(let j=0;j<=16;j++){
        const t=j/16, a=t*4.9-1.45, x=.082*Math.cos(a), z=.082*Math.sin(a), y=.158+.083*t;
        const k=M.pushVert(peel,x,y,z);
        M.pushVert(peel,x+.009*Math.cos(a),y+.022,z+.009*Math.sin(a));
        if(j)M.face(peel,[k-2,k-1,k+1,k],rind,{emissive:.58});
      }
      p.push(peel);
    }else{
      const cube=M.bevelBox({w:.113,h:.107,d:.113,bevel:.014,color:"#d2f4fa",emissive:.63});
      const inGlass=g=>M.moved(M.turnedY(M.turnedX(g,.24),.39),.012,.183,-.009);
      ice=inGlass(cube);
      glint=inGlass(beam(-.04,.054,.042,.031,.054,.042,.0035,"#e8f9f5",.72));
      p.push(bloodOrange());
      for(const side of [-1,1]){
        const leaf=M.prism([[0,0],[.022,.034],[.016,.06],[0,.086],[-.02,.053],[-.021,.029]],.004,side<0?"#328649":"#67a642",.51);
        const vein=beam(0,0,.002,0,.073,.002,.003,"#a7c85b",.5);
        p.push(M.moved(M.turnedZ(M.turnedX(M.merge(leaf,vein),side*.38),side*.53),.052,.202,-.041));
      }
    }
    const drink=M.merge(...p), shell=M.merge(...glass);
    shell.glassOpacity=.23;shell.glassGrazing=1;shell.castShadow=false;
    ice.glassOpacity=.23;ice.glassGrazing=1;ice.castShadow=false;
    drink.glassShell=shell;drink.fluid=fluid;drink.top=ice;drink.glint=glint;
    return drink;
  });
  // Only the empty slots returned from a tray are re-dressed for the next order.
  const setDrink=(glass,kind,geometry)=>{
    glass.kind=kind;glass.geometry=geometry;
    glass.shell.geometry=geometry.glassShell;
    glass.fluid.geometry=geometry.fluid;
    glass.top.geometry=geometry.top || null;
    glass.glint.geometry=geometry.glint || null;
    glass.top.scale.x=glass.top.scale.y=glass.top.scale.z=1;glass.top.position.y=0;
  };
  const makeCocktail=(kind,position)=>{
    const glass=S.createNode({position});
    glass.shell=S.createNode();glass.fluid=S.createNode();glass.top=S.createNode();glass.glint=S.createNode();
    S.addChild(glass.top,glass.glint);
    S.addChild(glass,glass.shell,glass.fluid,glass.top);
    setDrink(glass,kind,cocktail(kind));
    fillGlass(glass,1);
    return glass;
  };
  const fillGlass=(glass,level)=>{
    const fluid=glass.fluid, kind=glass.kind, beer=kind===3, wine=kind===2;
    const bottom=wine?.186:beer?.032:.026, depth=wine?.118:beer?.317:kind?.138:.157;
    const height=bottom+level*depth;
    fluid.visible=level>0;
    fluid.scale.y=level;
    fluid.position.y=bottom*(1-level);
    fluid.scale.x=fluid.scale.z=wine?Math.sqrt(1-.84*(1-level)**2):1-(kind===1?.075:.22)*(1-level);
    glass.top.visible=!wine && (!beer || level>0);
    if(beer){
      glass.top.position.y=height;
      glass.top.scale.y=level*level;
      glass.top.scale.x=glass.top.scale.z=fluid.scale.x;
    }else if(!wine)glass.top.position.y=-(kind?.071:.087)*Math.min(1,(1-level)*1.8);
    return 1.034+height+(beer?.052*level*level:0);
  };
  const readyAt=bottled=>bottled?10.56:21.96;
  const setupTime=1.6, passTime=2.94;
  // All work positions are metres from the centre of the bartender's station,
  // with z=0 through the two glasses. The rig bends its elbows to the driver hands.
  const barMotion=(station,add,agent,lipZ,glasses,serviceX)=>{
    const silver="#bcc8cc", nickel="#637682", gold="#dbb271";
    const metal=(profile,color)=>turned(0,0,0,profile,color,20,.37);
    const tin=M.merge(
      metal([[0,-.195],[.081,-.195],[.093,-.184],[.118,.112],[.116,.129],[.085,.18],[.052,.209],[.052,.274],[.044,.28],[0,.28]],silver),
      metal([[.092,-.18],[.095,-.168],[.097,-.157]],nickel),
      metal([[.117,.09],[.121,.093],[.121,.111],[.118,.116]],gold),
      metal([[.115,.131],[.104,.152],[.086,.18]],nickel),
      metal([[.053,.21],[.057,.218],[.057,.237],[.053,.24]],gold),
      metal([[.053,.268],[.057,.278],[.049,.285],[.026,.285],[.026,.275]],nickel));
    tin.chrome=.43;
    const shaker=add(station,tin);
    const pour=color=>turned(0,0,0,[[.009,0],[.006,.45],[.011,1]],color,8,.67);
    const streams=["#e45025","#efa53c","#a41435","#ffc53a"].map(pour), stream=add(station,streams[0]);
    const ripple=add(station,ring(0,0,0,.027,.002,"#ffa568"),-.30,1.218,.028);
    const spoon=add(station,M.merge(
      turned(0,0,0,[[0,-.021],[.014,-.009],[.012,.011],[.005,.035],[.005,.556],[.017,.575],[0,.595]],silver,8,.54),
      turned(0,0,0,[[.006,.49],[.009,.554],[.018,.574],[.011,.587],[0,.596]],gold,10,.49)));
    // The three open bottles have the same glass and labels as the back bar.
    // Their pivots are at the grip and each has its own measured lip.
    const openBottle=(style,x,z)=>{
      const body=[], glass=[], labels=labelSheet(-.16,-.22,.32,.46,false);
      bottle(body,glass,labels,0,-.20,0,style,style.h,false,true);
      const model=M.merge(...body), shell=M.merge(...glass);
      shell.glassOpacity=.31;shell.glassGrazing=1;shell.castShadow=false;
      model.glassShell=shell;
      const node=M.attachGlassShell(add(station,model,x,1.22,z));
      const label=add(node,labels.g);
      // A pour reaches the lip through the clear neck as the bottle rolls over.
      const start=style.h*style.wall-.20, lip=style.h*.90-.20, r=style.r*style.neck*.73;
      const neck=add(node,turned(0,0,0,[[r*1.6,0],[r,(lip-start)*.48],[r,lip-start],[0,lip-start]],style.liquid,10,.52),0,start,0);
      neck.visible=false;
      return {node,x,z,lip,neck,label};
    };
    const whiskey=openBottle(spirits[0],.69,-.30);
    const wine=openBottle({...spirits[3],name:"VINTAGE",kind:"PINOT NOIR",age:"2016",liquid:"#500c23",paper:"#f2dec0",ink:"#62132a"},-.99,-.48);
    // An uncapped amber longneck, with a second glass bead under the crown
    // and a green foil neck band edged in gold.
    const beer=openBottle({name:"FROST",kind:"LAGER",age:"ICE",h:.565,r:.077,wall:.475,neck:.36,
      shoulder:[[.98,.50],[.91,.525],[.73,.55],[.53,.58],[.43,.62],[.37,.76],[.36,.84]],
      tint:"#9f4d0b",paper:"#104d36",ink:"#fff3c0",liquid:"#8b3905"},.965,-.53);
    add(beer.node,M.merge(
      metal([[.028,.269],[.034,.272],[.034,.28],[.028,.282]],"#74360c"),
      metal([[.034,.155],[.030,.232]],"#105137"),
      metal([[.035,.155],[.035,.162],[.034,.164]],gold),
      metal([[.031,.224],[.031,.232]],gold)));
    const p=agent.parts, reach=-S.boundsOf(p.armR.geometry).min[1]-.08;
    const armTo=(arm,x,y,z)=>{
      // Undo the lean at the hips. The invisible driver supplies a grip distance,
      // while the drawn upper arm and forearm keep their original lengths.
      const lean=agent.chest.rotation.x, c=Math.cos(lean), s=Math.sin(lean), scale=agent.root.scale.y;
      const dy=y/scale-agent.hips.position.y, dz=(lipZ+z-agent.root.position.z)/scale;
      const u=x/scale-arm.position.x, v=dy*c+dz*s-arm.position.y, w=dz*c-dy*s-arm.position.z;
      arm.rotation.x=Math.atan2(-Math.hypot(u,w),-v);
      arm.rotation.y=Math.atan2(u,w);
      arm.rotation.z=0;
      arm.scale.y=Math.hypot(u,v,w)/reach;
    };
    const ease=(t,a,b)=>{
      const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
      return u*u*(3-2*u);
    };
    const mix=(a,b,k)=>a+(b-a)*k;
    // The waiter holds the tray level. Follow the two actual landing spots,
    // including the small offset where the walk stopped and the wrist's scale.
    const target=new Float64Array(3);
    const pass=(kind,waiter,h,arm,restX,returns)=>{
      const glass=(returns || glasses)[kind], slot=waiter.drinks[kind].position, tray=waiter.drinks[kind].parent.world;
      BL.math.mat4.transformPoint(target,tray,slot.x,slot.y,slot.z);
      const grip=ease(h,0,.55)-ease(h,1.49,2.03), move=ease(h,.58,1.46);
      // On the return, lift clear of the fresh pair on the mat and lower
      // the used glasses into the well behind it.
      const side=kind?1:-1, away=returns?1-move:0;
      const x=mix(serviceX+(kind?.12:-.30),target[0],move)+side*.16*Math.sin(Math.PI*away);
      const y=mix(1.034,target[1],move)+.157*Math.sin(Math.PI*move)
        +(returns?.42*(ease(away,0,.28)-ease(away,.73,1))-.43*ease(away,.87,1):0);
      const z=returns?mix(target[2],lipZ-.81,ease(away,.19,.88)):mix(lipZ,target[2],move);
      if(returns)glass.visible=move>.01;
      const size=mix(1,Math.hypot(tray[0],tray[1],tray[2]),move);
      glass.scale.x=glass.scale.y=glass.scale.z=size;
      glass.position.x=x;glass.position.y=y;glass.position.z=z;
      const gripY=glass.kind===2?.135:glass.kind===3?.19:.102;
      armTo(arm,mix(restX,x-serviceX+side*.138,grip),mix(kind?1.164:1.167,y+gripY,grip)+.085*Math.sin(grip*Math.PI),
        mix(kind?-.485:-.48,z-lipZ-.083,grip));
    };
    // Each bottle leaves its own spot, rolls towards the glass, then returns
    // upright before the hand releases it. Keep the lip above the same point.
    const tipBottle=(source,side,time,arm)=>{
      const {node,x,z,lip}=source;
      const grip=ease(time,-1.78,-1.21)-ease(time,3.36,3.94);
      const lift=ease(time,-1.2,-.08)-ease(time,2.22,3.35);
      const tip=ease(time,-.68,.15)-ease(time,2.03,2.78);
      const pitch=2.17*tip, roll=.83*tip*side;
      const ax=-Math.sin(roll),ay=Math.cos(roll)*Math.cos(pitch),az=Math.cos(roll)*Math.sin(pitch);
      const aim=ease(time,-.98,0)-ease(time,2.15,3.03);
      const pos=node.position;
      pos.x=mix(x,side<0?-.30:.155,aim)-ax*lip;
      pos.y=1.22+.53*lift+.07*(ease(time,.08,.84)-ease(time,1.18,2.06));
      pos.z=mix(z,.028,aim)-az*lip;
      node.rotation.x=pitch;node.rotation.z=roll;
      // Roll the wrist so the front label stays in view as the bottle tips.
      source.label.rotation.y=side*2.32*tip;
      source.neck.scale.y=ease(tip,.46,.86);
      source.neck.visible=source.neck.scale.y>0;
      if(grip>0)armTo(arm,mix(side<0?-.47:.565,pos.x+side*.074,grip),
        mix(side<0?1.167:1.164,pos.y,grip)+.07*Math.sin(grip*Math.PI),mix(side<0?-.48:-.485,pos.z-.115,grip));
      return pos.y+ay*lip;
    };
    return (t,calm,waiter,h,bottled,returns=null)=>{
      // The bottled round skips the shake and the stir.
      const clock=t, first=t-(bottled?1.78:6.78), second=first-4.84;
      if(bottled)t=0;
      const hold=ease(t,0,.75)-ease(t,10.71,11.35);
      const lift=ease(t,.78,1.94)-ease(t,9.68,10.68);
      const brace=ease(t,1,1.95)-ease(t,5.05,5.72);
      const across=ease(t,1.68,2.32)-ease(t,4.86,5.65);
      const beat=calm?0:(ease(t,2,2.6)-ease(t,3.15,3.55))+.89*(ease(t,3.45,3.94)-ease(t,4.48,5));
      const phase=14.8*(t-2)+.23*Math.sin(4*t), stroke=beat*Math.sin(phase), follow=beat*Math.cos(phase);
      const present=ease(t,5.68,6.73)-ease(t,8.93,9.68);
      const tip=ease(t,6,6.94)-ease(t,8.75,9.52);
      const high=ease(t,7.05,7.77)-ease(t,7.87,8.68);
      const grab=ease(t,15.56,16.59)-ease(t,21.21,21.96);
      const dip=ease(t,16.61,17.59)-ease(t,20.26,21.2);
      const stir=calm?0:ease(t,17.59,17.98)-ease(t,19.77,20.26);
      const offer=ease(h,0,.65)-ease(h,2.32,passTime);
      const look=ease(second,-1.78,-.75)-ease(second,3.42,3.94);
      const wineLook=bottled?ease(first,-1.78,-.75)-ease(first,3.1,3.94):0;
      const breathe=calm?0:.014*Math.sin(clock*tau*4/21.96);
      agent.chest.rotation.x=.16+.12*hold-.12*lift+.115*present+.17*grab+.025*follow+.44*offer+.095*(look+wineLook)+breathe;
      p.head.rotation.x=.095+.115*hold-.27*lift+.13*present+.025*stroke-.18*offer;
      p.head.rotation.y=-.43*hold+.16*lift+.24*grab+.05*stroke+.32*(look-wineLook)+.14*offer;
      // Cradle the tin diagonally, pour the Negroni and put it back.
      const roll=-1.18*across-.075*follow, pitch=.19*lift+.13*stroke+2.02*tip;
      const ax=-Math.sin(roll),ay=Math.cos(roll)*Math.cos(pitch),az=Math.cos(roll)*Math.sin(pitch);
      const x=mix(mix(-.715,-.165,lift)-.18*across+.116*stroke,-.30,present);
      const y=1.215+.31*lift+.093*across+.085*stroke+.17*present+.145*high;
      const z=mix(-.303,-.508,lift)+.055*follow+present*(.536-.285*az);
      shaker.position.x=x;shaker.position.y=y;shaker.position.z=z;
      shaker.rotation.x=pitch;shaker.rotation.z=roll;
      shaker.glow=calm?1:1+beat*.34*Math.max(0,stroke);
      armTo(p.armR,mix(-.47,x-.066*ax,hold),mix(1.167,y-.066*ay,hold)+.055*Math.sin(Math.PI*hold),
        mix(-.48,z-.066*az-.088,hold));
      // Lift the spoon clear of the rim on the way in and out. It rests on
      // the worktop alongside the drinks while the waiter collects them.
      const angle=5.6*(t-17.46), co=stir*Math.cos(angle), sn=stir*Math.sin(angle);
      const bx=mix(.43,.12+.072*co+.062*(1-stir),dip), bz=mix(-.135,.073*sn-.046*(1-stir),dip);
      const up=.26*Math.sin(Math.PI*dip);
      spoon.position.x=bx;spoon.position.y=mix(1.049,1.157+.016*stir,dip)+up;spoon.position.z=bz;
      const dx=mix(.02,.247+.049*co-bx,dip),dz=mix(-.49,-.194+.043*sn-bz,dip);
      const dy=Math.sqrt(Math.max(0,.49*.49-dx*dx-dz*dz));
      spoon.rotation.x=Math.atan2(dz,dy);spoon.rotation.z=-Math.atan2(dx,Math.hypot(dy,dz));
      armTo(p.armL,mix(mix(.565,x+.225*ax,brace),bx+dx,grab),
        mix(mix(1.164,y+.225*ay,brace),spoon.position.y+dy+.072,grab)+.12*Math.sin(Math.PI*grab),
        mix(mix(-.485,z+.225*az-.072,brace),bz+dz,grab));
      const firstLip=bottled?tipBottle(wine,-1,first,p.armR):y+.285*ay;
      const secondLip=tipBottle(bottled?beer:whiskey,1,second,p.armL);
      // Both streams follow the mouth of the active vessel and its rising liquid.
      const firstY=fillGlass(glasses[0],ease(first,0,2.15));
      const secondY=fillGlass(glasses[1],ease(second,0,2.15));
      const next=second>=0, u=next?second:first, flow=ease(u,0,.23)-ease(u,1.84,2.15);
      stream.visible=ripple.visible=flow>0;
      if(stream.visible){
        const surface=next?secondY:firstY;
        stream.geometry=streams[glasses[next?1:0].kind];
        ripple.position.x=stream.position.x=next?.155:-.30;
        ripple.position.y=surface+.002;
        ripple.scale.x=ripple.scale.z=flow*(.76+.23*Math.sin(clock*19));
        stream.position.y=surface;stream.position.z=.028;
        stream.scale.x=stream.scale.z=flow*(1+.045*Math.sin(clock*24));
        stream.scale.y=(next?secondLip:firstLip)-surface;
      }
      if(clock<0){
        // Bring the next pair forward from behind the bar under the bartender's hands.
        const reach=ease(clock,-setupTime,-1.12)-ease(clock,-.49,0), slide=ease(clock,-1.12,-.49);
        agent.chest.rotation.x+=.15*reach;
        for(let i=0;i<2;i++){
          const glass=glasses[i];
          glass.visible=clock> -1.32;
          glass.position.z=lipZ-.68*(1-slide);
          glass.position.y=1.034+.068*Math.sin(slide*Math.PI);
          armTo(i?p.armL:p.armR,mix(i?.565:-.47,glass.position.x-serviceX+(i?.145:-.145),reach),
            mix(i?1.164:1.167,glass.position.y+.118,reach),mix(i?-.485:-.48,glass.position.z-lipZ-.08,reach));
        }
      }else if(waiter){
        S.updateWorld(waiter.root);
        pass(0,waiter,h,p.armR,-.47,returns);
        pass(1,waiter,h-.91,p.armL,.565,returns);
      }
    };
  };
  // Both bars use the same apron, driver arms, tools and pour positions.
  const bartender=(root,add,serviceX,lipZ,mirrorX=null)=>{
    const z=lipZ-1.22, agent=BL.agent.create({groundAt:()=>0,x:serviceX,z,managed:true,scale:.96});
    agent.poseManaged(1,serviceX,0,z,0,0,false,true);
    const p=agent.parts, d=BL.pokerCrowdModels.staffDress("waiter");
    // (the new body's jacket and sleeves painted on, the apron wrapped onto its torso: clanker-dress.js)
    const W=agent.wear, apron=M.merge(box(0,.32,.36,.65,.36,.058,"#925735",.23),
      box(0,.53,.37,.68,.064,.065,brass,.33),beam(-.28,.91,.36,.14,.56,.38,.056,copper));
    if(W.fitted){ W.outfit("waiter"); W.vest(apron); }
    else { add(p.torso,d.torso); add(p.torso,apron); add(p.armL,d.sleeve); add(p.armR,d.sleeve); }
    BL.pokerHoliday.santa(agent);
    S.addChild(root,agent.root);
    const glasses=[], animate=barMotion(add(root,null,serviceX,0,lipZ),add,agent,lipZ,glasses,serviceX);
    // Only the long casino bar mirrors the working pair at the other end of the runner.
    const counter=[], signs=[], models=[0,1,2,3].map(kind=>cocktail(kind));
    const captions=["PIZZA DAY NEGRONI","HODL OLD FASHIONED","PINOT NOIR","FROST LAGER"].map(name=>{
      const t=BL.poolModels.carve(name,{joined:true,cell:.0052,color:"#ffe1a2",emissive:.58});
      for(let i=2;i<t.geometry.verts.length;i+=3)t.geometry.verts[i]*=.035;
      return M.turnedX(M.merge(box(0,0,0,.406,.073,.016,brass,.32),
        box(0,0,.009,.392,.059,.004,dark),M.moved(t.geometry,-t.width/2,.01,.013)),-.91);
    });
    for(const side of [-1,1]){
      if(side<0 && mirrorX===null)continue;
      const x=side>0?serviceX:mirrorX, tx=x-side*.09;
      counter.push(box(tx,1.026,lipZ,1.18,.012,.46,brass,.28),
        box(tx,1.033,lipZ,1.135,.002,.425,"#192322"));
      // Keep each caption beneath its own glass when the pair is mirrored.
      for(const kind of [0,1]){
        const gx=kind?x+side*.12:x-side*.30;
        const glass=makeCocktail(kind,{x:gx,y:1.034,z:lipZ});
        S.addChild(root,glass);
        if(side>0)glasses.push(glass);
        const sign=add(root,captions[kind],gx,1.062,lipZ+.26);
        if(side>0)signs.push(sign);
        counter.push(box(gx,1.037,lipZ+.241,.385,.028,.047,dark));
      }
    }
    add(root,M.merge(...counter));
    const reset=(glass,i)=>{
      glass.position.x=serviceX+(i?.12:-.30);glass.position.y=1.034;glass.position.z=lipZ;
      glass.scale.x=glass.scale.y=glass.scale.z=1;
      glass.rotation.y=0;
    };
    const order=(i,bottled)=>{
      const kind=(bottled?2:0)+i;
      signs[i].geometry=captions[kind];
      setDrink(glasses[i],kind,models[kind]);
    };
    return {agent,glasses,animate,reset,order};
  };
  // While the waiter visits the lounges, hold the next pair at the bar.
  // Both recipes use the same exchange once the empties are back.
  const minuetService=(root,add,lipZ,waiter)=>{
    const {agent,glasses,animate,reset,order}=bartender(root,add,0,lipZ);
    const mixed=glasses.slice(), bottled=waiter.drinks.slice();
    // Keep all four glasses in the station frame from the pour to the last sip.
    // Only the two landing points are fixed to the moving tray.
    for(let i=0;i<2;i++){
      const glass=bottled[i], tray=glass.parent;
      waiter.drinks[i]={parent:tray,position:glass.position};
      glass.position={x:0,y:0,z:0};
      S.removeChild(tray,glass);S.addChild(root,glass);
      setDrink(glass,2+i,cocktail(2+i));
    }
    const sample=(t,wine,ready,calm)=>{
      const incoming=wine?bottled:mixed;
      for(let i=0;i<2;i++){
        const glass=incoming[i];
        if(glasses[i]!==glass){glasses[i]=glass;order(i,wine);}
        reset(glass,i);glass.rotation.x=0;glass.visible=true;
      }
      const round=wine?mixed:bottled, elapsed=t-ready;
      const clearing=elapsed>=0 && elapsed<passTime;
      if(elapsed>=0)for(let i=0;i<2;i++){
        const glass=round[i];
        glass.rotation.x=glass.rotation.y=0;
        glass.visible=clearing;
      }
      const h=elapsed<0?0:Math.abs(elapsed-passTime);
      animate(Math.min(t-setupTime,readyAt(wine)),calm,elapsed>=0?waiter:null,h,wine,clearing?round:null);
      if(elapsed<0)S.updateWorld(waiter.root);
      return round;
    };
    return {agent,ready:readyAt(false)+setupTime,exchange:2*passTime,sample};
  };
  // Three staggered streams share one mesh per tray. A bright sliver moves
  // along the outside of each bowl as the bubbles climb inside the glass.
  const champagne=(root,add,x,z)=>{
    const parts=[], streams=[], glints=[];
    for(const dx of [-fluteGap,fluteGap])for(const dz of [-fluteGap,fluteGap]){
      for(let k=0;k<3;k++){
        const a=.77*k+2*dx+dz-.77, r=.088, size=.004+.002*(k%2);
        parts.push(box(dx+r*Math.sin(a),.008*(k===1?2:k/2),dz+r*Math.cos(a),size,size,size,"#ffedd4",.7));
      }
    }
    const fizz=M.merge(...parts);fizz.castShadow=false;
    const flash=beam(-.032,0,.087,-.022,.079,.081,.009,"#fffded",.97);
    flash.castShadow=false;
    for(const side of [-1,1]){
      const mid=x+side*fluteX;
      for(let k=0;k<3;k++)streams.push(add(root,fizz,mid,1.31,z));
      for(const dx of [-fluteGap,fluteGap])for(const dz of [-fluteGap,fluteGap])
        glints.push(add(root,flash,mid+dx,1.33,z+dz));
    }
    return (t,calm,eye)=>{
      const near=!calm && eye && (eye.x-x)**2+(eye.z-z)**2<13**2;
      for(let i=0;i<streams.length;i++){
        const n=streams[i];n.visible=!!near;
        if(!near)continue;
        const u=(t*.83+i*.35)%1;
        n.position.y=1.308+.073*u;
        n.scale.y=.15+.85*Math.sin(Math.PI*u);
      }
      for(let i=0;i<glints.length;i++){
        const n=glints[i];n.visible=!!near;
        if(near)n.rotation.y=.69*Math.sin(t*.93+i*1.47);
      }
    };
  };
  const service=(root,add,lite)=>{
    const bar=BL.pokerModels.FURNITURE.find(f=>f.kind==="bar"), lipZ=counterZ(bar.z)+.165;
    const fizz=lite?null:champagne(root,add,bar.x,counterZ(bar.z));
    const {glasses,animate,reset,order}=bartender(root,add,serviceX,lipZ,2*bar.x-serviceX);
    // A finished round waits on the counter. Exchange the actual glasses for the
    // tray's empty slots once both glasses have landed.
    let t=0, handoff=0, bottled=false;
    const update=(dt,calm,waiter)=>{
      t=Math.min(readyAt(bottled),t+dt);
      if(handoff && !waiter){
        for(let i=0;i<2;i++)reset(glasses[i],i);
        handoff=0;
      }
      if(t>=0 && !handoff)for(let i=0;i<2;i++){
        glasses[i].visible=true;reset(glasses[i],i);
      }
      if(waiter && t>=readyAt(bottled))handoff+=dt;
      animate(t,calm,handoff?waiter:null,handoff,bottled);
      if(handoff<passTime)return;
      bottled=!bottled;
      for(let i=0;i<2;i++){
        const glass=glasses[i], slot=waiter.drinks[i], tray=slot.parent;
        S.removeChild(root,glass);S.removeChild(tray,slot);
        S.addChild(tray,glass);S.addChild(root,slot);
        const position=glass.position;
        glass.position=slot.position;slot.position=position;
        glass.scale.x=glass.scale.y=glass.scale.z=1;
        glass.rotation.y=Math.PI;
        waiter.drinks[i]=glass;glasses[i]=slot;
        reset(slot,i);order(i,bottled);fillGlass(slot,0);
      }
      handoff=0;t=-setupTime;
    };
    update(0,true,null);
    // Leave the sightline to both pours open until the last bottle is going down.
    return {update,fizz,get callWaiter(){return t>=(bottled?8.77:16.8);}};
  };
  // Five steam-driven mining engines share castings. The rotor, eccentric and slider of
  // each engine follow one crank angle. The same exhaust strokes feed its stack.
  const pressureRamp=value=>{
    const u=Math.max(0,Math.min(1,value));
    return u*u*(3-2*u);
  };
  const valveOpens=5.5, valveSeconds=4.2;
  const ventLevel=age=>pressureRamp((age-valveOpens)/.45)*(1-pressureRamp((age-valveOpens-valveSeconds+.8)/.8));
  const miningShelf=(parent,add,lite)=>{
    const iron="#233239", steel="#758886", bronze="#966435", gold="#d7a75e", soot="#181d23";
    const pack=g=>{g.fogPierce=.83;g.castShadow=false;return K.staticMesh(g);};
    const mount=(g,x,y,z)=>add(bank,pack(g),x,y,z);
    const plate=(x,y,z,r,thick,color)=>M.moved(M.turnedX(turned(0,0,0,
      [[0,0],[r,0],[r,thick],[0,thick]],color,lite?10:18,.65),Math.PI/2),x,y,z);
    const hoop=(x,y,z,r,thick,color)=>M.moved(M.turnedX(M.torus(r,thick,color,.64,lite?14:24,5),Math.PI/2),x,y,z);
    const bank=add(parent,null,far+40,1.7,16);bank.rotation.y=-Math.PI/2;
    mount(BL.pokerIce.floe(lite),0,0,0);
    const deck=[box(0,-1.84,.6,31.9,.28,5.05,iron,.47)];
    for(let x=-15;x<=15;x+=2.5){
      deck.push(beam(x,-2.9,-.3,x,-1.99,2.66,.17,bronze),
        box(x,-1.14,2.94,.07,1.15,.07,bronze,.58));
    }
    for(const y of [-1.05,-.62])deck.push(beam(-15,y,2.94,15,y,2.94,.075,gold));
    // The common receiver feeds all five boilers. Its level tube is on the terrace face,
    // where the enamel backing, gauge marks and meniscus read against the dark casings.
    const glassX=-3.14,glassY=.30,glassZ=2.44,travel=2.22;
    deck.push(beam(-14,-.24,glassZ,14,-.24,glassZ,.17,copper),
      beam(glassX,-.24,glassZ,glassX,glassY,glassZ,.19,bronze),
      box(glassX,glassY+travel/2,glassZ,.66,travel,.16,"#213c41",.44));
    for(const side of [-1,1])deck.push(beam(glassX+side*.32,glassY,glassZ+.09,glassX+side*.32,glassY+travel,glassZ+.09,.07,gold));
    for(let k=1;k<10;k++)deck.push(box(glassX+.20,glassY+k*travel/10,glassZ+.125,k%2?.08:.15,.027,.032,gold,.84));
    for(const y of [glassY,glassY+travel])deck.push(turned(glassX,y-.085,glassZ+.10,[[.29,0],[.34,.045],[.34,.14],[.27,.19]],bronze,12,.64));
    mount(M.merge(...deck),0,0,0);
    const liquid=mount(turned(0,0,0,[[.155,0],[.155,1],[0,1]],"#54c7bd",12,.89),glassX,glassY,glassZ+.12);
    const meniscus=mount(turned(0,0,0,[[.156,0],[.16,.047],[.13,.063],[0,.063]],"#c6fff0",12,1),glassX,glassY,glassZ+.12);
    const wheel=[hoop(0,0,.09,.70,.092,gold),hoop(0,0,.035,.59,.039,copper),
      plate(0,0,.09,.19,.15,bronze),plate(.42,0,.23,.10,.07,steel)];
    for(let i=0;i<8;i++){
      const a=i*tau/8,dx=Math.cos(a),dy=Math.sin(a);
      wheel.push(beam(.15*dx,.15*dy,.12,.64*dx-.095*dy,.64*dy+.095*dx,.12,.10,bronze));
    }
    const flywheel=pack(M.merge(...wheel)), blades=[plate(0,0,0,.16,.11,gold)];
    for(let i=0;i<6;i++){
      const blade=M.turnedZ(box(.10,.29,.02,.21,.46,.09,steel,.64),-.47);
      blades.push(M.turnedZ(blade,i*tau/6));
    }
    const fan=pack(M.merge(...blades)),rod=pack(M.merge(box(0,0,0,1.27,.085,.09,gold,.64),
      plate(-.635,0,.035,.10,.075,bronze),plate(.635,0,.035,.10,.075,bronze)));
    const slipper=pack(box(0,0,0,.30,.23,.18,steel,.64));
    const needle=pack(M.merge(box(0,.103,0,.024,.20,.015,soot,.65),plate(0,0,0,.033,.023,bronze)));
    flywheel.tintedMetal=.71;fan.tintedMetal=.62;rod.tintedMetal=.71;slipper.tintedMetal=.6;
    // A single soft density map for the entire bank. Feathered lobes overlap as they
    // rise. Both renderers reuse the same bitmap, including in the single-file build.
    const steam=M.geometry();
    M.face(steam,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>M.pushVert(steam,x,y,0)),
      [207,218,216],{emissive:.65});
    let steamImage;
    steam.imageSurface={rect:[-1,-1,2,2],blend:"alpha",cutout:true,fallback(){
      if(steamImage)return steamImage;
      steamImage=document.createElement("canvas");steamImage.width=steamImage.height=96;
      const ctx=steamImage.getContext("2d"),rand=BL.math.mulberry32(9481);
      for(let k=0;k<56;k++){
        const a=rand()*tau,r=Math.sqrt(rand()),x=46+24*r*Math.cos(a)+6*Math.sin(2*a),
          y=50+27*r*Math.sin(a),size=7+rand()*12;
        const g=ctx.createRadialGradient(x,y,0,x,y,size);
        g.addColorStop(0,y<50?"rgba(214,224,215,.42)":"rgba(153,172,177,.35)");
        g.addColorStop(.47,"rgba(174,191,192,.21)");g.addColorStop(1,"rgba(155,172,179,0)");
        ctx.fillStyle=g;ctx.fillRect(x-size,y-size,2*size,2*size);
      }
      return steamImage;
    }};
    const vapour=pack(steam),engines=[],sources=[];
    for(let j=0;j<5;j++){
      const x=(j-2)*6.3,z=(j%2)*.78,foot=-1.69,h=2.48+(j%3)*.45,roof=foot+h;
      const wall=z+1.34,axisY=foot+1.08,axisX=x-.41,stackX=x+1.74,stackZ=z-.34;
      const stackH=2.65+[.38,.95,.22,.70,0][j],mouthY=roof+stackH;
      const p=[box(x,foot+h*.5,z,5.48,h,2.67,iron,.49),
        box(x,foot+.12,z,5.64,.22,2.88,bronze,.54),box(x,roof,z,5.62,.16,2.93,bronze,.60),
        box(x,roof-.18,wall,5.41,.07,.10,gold,.60),box(x,axisY,wall+.03,2.62,1.72,.14,soot,.49)];
      // Slotted heat exchangers and bolted fan guards keep the hashboards recognizable.
      for(const dx of [1.04,2.12]){
        p.push(plate(x+dx,axisY,wall+.04,.51,.12,soot),hoop(x+dx,axisY,wall+.25,.52,.052,gold));
        for(const sign of [-1,1])p.push(beam(x+dx-.34,axisY+sign*.34,wall+.28,x+dx+.34,axisY-sign*.34,wall+.28,.025,bronze));
      }
      for(let k=0;k<(lite?6:12);k++){
        const xx=x-1.12+k*(lite?.24:.12);
        p.push(box(xx,roof+.28,z+.53,.052,.49,1.19,steel,.54));
      }
      // A jacketed boiler across the roof, with copper bands, a steam main and flanged uptake.
      p.push(M.moved(M.turnedZ(turned(0,0,0,[[0,-1.72],[.35,-1.69],[.52,-1.47],[.52,1.47],
        [.35,1.69],[0,1.72]],j%2?"#836449":"#86614a",lite?10:16,.61),Math.PI/2),x-.28,roof+.68,z-.47));
      for(const dx of [-1.67,-.82,.15,1.12]){
        p.push(M.moved(M.turnedZ(M.torus(.526,.052,gold,.63,16,5),Math.PI/2),x+dx,roof+.68,z-.47));
      }
      p.push(turned(stackX,roof,stackZ,[[.61,0],[.63,.22],[.40,.4],[.36,stackH-.48],[.49,stackH-.39],
        [.53,stackH-.09],[.51,stackH],[.34,stackH],[.33,stackH-.38],[0,stackH-.4]],soot,lite?10:18,.56),
        beam(x-2.38,roof+.67,z-.45,x-2.38,axisY,z-.45,.21,copper),
        beam(x-2.38,axisY,z-.45,x-2.38,axisY,wall+.18,.21,copper));
      for(const dy of [.31,.85,stackH-.48,stackH-.10]){
        const r=dy>stackH-.52?.505:.407;
        p.push(turned(stackX,roof+dy,stackZ,[[r,0],[r+.021,.04],[r,.09]],gold,12,.63));
      }
      for(const dx of [-2.57,.45,2.55]){
        p.push(box(x+dx,foot+h*.53,wall+.04,.12,h-.25,.13,bronze,.60));
        for(let k=0;k<4;k++)p.push(plate(x+dx,foot+.38+k*(h-.62)/3,wall+.11,.052,.04,gold));
      }
      // Inspection dial, fire grate, brass cylinder and a slide bed on the audience face.
      const dialX=x+1.12,dialY=roof-.44;
      p.push(plate(dialX,dialY,wall+.045,.258,.12,bronze),plate(dialX,dialY,wall+.17,.208,.016,"#e4d5ac"),
        box(x-2.13,axisY,wall+.27,.58,.46,.37,copper,.64),box(x-2.13,axisY,wall+.48,.60,.10,.045,gold,.66),
        box(axisX-1.33,axisY-.20,wall+.34,1.23,.09,.22,bronze,.58),
        box(x-1.93,foot+.39,wall+.09,1.22,.37,.10,"#e77536",.90));
      for(let i=0;i<6;i++)p.push(box(x-2.46+.21*i,foot+.39,wall+.16,.09,.39,.07,soot,.38));
      for(let k=0;k<7;k++){
        const a=k*Math.PI/4-.75*Math.PI;
        p.push(beam(dialX+.15*Math.sin(a),dialY+.15*Math.cos(a),wall+.194,
          dialX+.194*Math.sin(a),dialY+.194*Math.cos(a),wall+.194,.015,soot));
      }
      // The arched maker's panel carries a sight glass, upper steam lines and a relief
      // valve. Their fittings stand proud of the jacket so they catch the terrace light.
      const panelY=roof-.52, faceZ=wall+.20;
      p.push(box(x-1.22,panelY,wall+.06,2.30,.64,.10,"#2e625f",.53),
        box(x-1.22,panelY-.34,wall+.14,2.36,.055,.045,gold,.61));
      for(const side of [-1,1])for(let k=0;k<3;k++){
        const xx=x-1.22+side*(.32+k*.34);
        p.push(beam(xx,panelY-.20,faceZ,xx+side*.20,panelY+.14,faceZ,.061,bronze));
      }
      p.push(hoop(x-1.22,panelY,faceZ+.02,.235,.040,gold),
        plate(x-1.22,panelY,faceZ,.145,.055,"#b76335"));
      const gaugeX=x+2.14;
      p.push(box(gaugeX,roof-.58,wall+.15,.29,.68,.06,soot,.44),
        box(gaugeX,roof-.59,faceZ,.088,.48,.056,"#91cfbb",.84));
      for(const y of [roof-.87,roof-.30])p.push(box(gaugeX,y,faceZ,.30,.085,.11,bronze,.68));
      // Steam from the receiver feeds the exhaust manifold through a swan-neck pipe.
      const pipe=[[x-.55,roof+1.11],[x-.55,roof+1.57],[x-.39,roof+1.72],
        [x+1.43,roof+1.72],[stackX,roof+1.51]];
      for(let i=1;i<pipe.length;i++)p.push(beam(pipe[i-1][0],pipe[i-1][1],stackZ,
        pipe[i][0],pipe[i][1],stackZ,.18,copper));
      for(const dx of [.05,.82])p.push(box(x+dx,roof+1.72,stackZ,.095,.28,.28,gold,.62));
      const valveX=x-1.43,valveY=roof+1.43;
      p.push(turned(valveX,roof+1.03,z-.25,[[.13,0],[.13,.20],[.06,.23],[.06,.42]],bronze,8,.62),
        hoop(valveX,valveY,z-.18,.27,.055,"#bf6143"),
        beam(valveX-.24,valveY,z-.18,valveX+.24,valveY,z-.18,.047,bronze));
      // Main air compressor has a taller twin-fluted cap and two reinforcing stays.
      if(j===2){
        for(const dx of [-.48,.48])p.push(beam(stackX+dx,roof+.55,stackZ,stackX+dx*1.55,mouthY-.27,stackZ,.09,copper));
        p.push(turned(stackX,mouthY-.36,stackZ,[[.56,0],[.64,.11],[.64,.16],[.53,.23]],bronze,16,.64));
      }
      if(j<4)p.push(beam(x+2.68,foot+.7,z,x+3.63,foot+.7,z+(j%2?-.78:.78),.32,copper));
      const casing=M.merge(...p);casing.tintedMetal=.55;mount(casing,0,0,0);
      const driven=add(bank,flywheel,axisX,axisY,wall+.20);
      const fans=[add(bank,fan,x+1.04,axisY,wall+.18),add(bank,fan,x+2.12,axisY,wall+.18)];
      const link=add(bank,rod,0,0,wall+.53),slide=add(bank,slipper,0,axisY,wall+.47);
      const gauge=add(bank,needle,dialX,dialY,wall+.20),puffs=[];
      for(let k=0;k<(lite?4:8);k++)puffs.push(add(bank,vapour));
      const yaw=bank.rotation.y;
      sources.push({x:bank.position.x+axisX*Math.cos(yaw)+wall*Math.sin(yaw),
        z:bank.position.z-axisX*Math.sin(yaw)+wall*Math.cos(yaw),speed:2.9+j*.19,phase:j*1.62});
      engines.push({axisX,axisY,stackX,stackZ,mouthY,driven,fans,link,slide,gauge,puffs});
    }
    const release=Array.from({length:lite?10:21},()=>{const n=add(bank,vapour);n.visible=false;return n;});
    const update=(time,calm,age)=>{
      const drain=1-pressureRamp((age-valveOpens-1.2)/5.6);
      const fill=pressureRamp(age/1.45)*drain;
      liquid.scale.y=travel*(.19+.74*fill);
      meniscus.position.y=glassY+liquid.scale.y;
      for(let j=0;j<engines.length;j++){
        const surge=age<12?Math.max(0,Math.min(5,age-3,12-age)):0;
        const e=engines[j],t=calm?0:time+surge*.54,a=t*sources[j].speed+sources[j].phase;
        e.driven.rotation.z=a;e.fans[0].rotation.z=-a*2.3;e.fans[1].rotation.z=a*2.7+.81;
        const dx=.42*Math.cos(a),dy=.42*Math.sin(a),run=Math.sqrt(1.27**2-dy**2);
        e.slide.position.x=e.axisX+dx-run;
        e.link.position.x=e.slide.position.x+run*.5;e.link.position.y=e.axisY+dy*.5;
        e.link.rotation.z=Math.atan2(dy,run);
        const pressure=pressureRamp((age-.92-j*.82)/.82)*drain;
        e.gauge.rotation.z=.72+.12*Math.sin(a-.45)-2.52*pressure;
        for(let k=0;k<e.puffs.length;k++){
          const n=e.puffs[k],u=((a/Math.PI+k)/e.puffs.length+j*.31)%1;
          const curl=Math.sin(u*5.7-j)*u,wide=.54+1.95*u;
          n.position.x=e.stackX+u*u*2.5+curl*.46;
          n.position.z=e.stackZ+u*u*.63+u*.24*Math.cos(u*7+j);
          n.position.y=e.mouthY+.04+u*(4.5+j*.16);
          n.scale.x=wide*(1+.37*u);n.scale.y=wide*.95;n.scale.z=wide;
          n.rotation.z=.30*Math.sin(u*3.7+j)+.75*k;
          n.smokeOpacity=Math.min(1,u*18)*(1-u)**.90;
        }
      }
      // One finite discharge. Each parcel leaves the final stack at its own time,
      // then drifts and thins independently after the valve has shut.
      const last=engines[engines.length-1];
      for(let k=0;k<release.length;k++){
        const n=release[k],born=valveOpens+k*valveSeconds/release.length,u=(age-born)/3.9;
        n.visible=u>=0 && u<1;
        if(!n.visible)continue;
        const bend=calm?0:.28*Math.sin(7*u+.53*k)*u;
        n.position.x=last.stackX+4.5*u*u+bend;
        n.position.z=last.stackZ+.92*u*u;
        n.position.y=last.mouthY+.12+9.8*u-1.6*u*u;
        n.scale.x= .56+2.3*u;n.scale.y=.84+2.5*u;
        n.rotation.z=.71*k+.24*u;
        n.smokeOpacity=pressureRamp(u*16)*(1-u*u)*.95;
      }
    };
    return {update,sources,ventLevel,vapour};
  };
  const booths=[], pitRadius=1.04;
  const fixtures=[{x:station.x,z:station.z,r:.55}];
  for(const side of [-1,1]) for(const [x,offset] of [[30.6,9],[40,17.8],[far-5.7,8.4]]){
    const z=side*offset, planterX=x-2.65, planterZ=z+side*2.65, seats=[];
    const pit={x,z:z-side*1.8,r:pitRadius};
    booths.push({x,z,side,planterX,planterZ,seats,pit});
    fixtures.push(pit,{x:planterX,z:planterZ,r:.50});
    for(let i=0;i<7;i++){
      const a=.12+i*(Math.PI-.24)/6, dx=Math.cos(a),dz=side*Math.sin(a);
      const seat={x:x+2.2*dx,z:z+2.2*dz,ry:Math.atan2(-dx,-dz),r:.64,pit};
      seats.push(seat);fixtures.push(seat);
    }
  }
  // Revolve the bowl, its lining and both brass bands about the same axis as the walking boundary.
  const firepitBowl=lite=>{
    const segments=lite?16:32;
    const shell=(profile,color,glow)=>turned(0,0,0,profile,color,segments,glow);
    const parts=[
      shell([[0,.06],[.73,.06],[.76,.11],[.73,.18],[.57,.22]],dark,.23),
      shell([[.57,.20],[.74,.28],[.96,.43],[pitRadius,.54],[pitRadius,.60],[.86,.60],[.78,.46],[.60,.33],[0,.33]],copper,.29),
      shell([[1.015,.505],[1.035,.53],[1.037,.548]],brass,.43),
      shell([[pitRadius,.575],[pitRadius,.607],[.86,.607],[.855,.584]],edge,.52),
      shell([[.855,.58],[.77,.456],[.59,.35],[0,.35]],"#332d30",.23)
    ];
    for(let i=0;i<12;i++){
      const a=i*tau/12,dx=Math.cos(a),dz=Math.sin(a);
      parts.push(beam(.68*dx,.265,.68*dz,.965*dx,.46,.965*dz,.027,brass));
    }
    for(let i=0;i<6;i++){
      const a=i*tau/6,dx=Math.cos(a),dz=Math.sin(a);
      parts.push(beam(.12*dx,.38,.12*dz,.64*dx,.41,.64*dz,.13,"#4f3230"),
        turned(.44*dx,.415,.44*dz,[[.09,0],[.105,.03],[.066,.064],[0,.067]],i%2?"#ee7430":"#ffc453",8,.92));
    }
    return K.staticMesh(M.merge(...parts));
  };
  const fixturesClear = (ax,az,bx,bz,r) => {
    for(const f of BL.pokerClub.fixtures) if(BL.pokerModels.crosses(ax,az,bx,bz,r,f)) return false;
    const dx=bx-ax,dz=bz-az,dd=dx*dx+dz*dz;
    for(const f of fixtures){
      const u=dd?Math.max(0,Math.min(1,((f.x-ax)*dx+(f.z-az)*dz)/dd)):0;
      if((ax+dx*u-f.x)**2+(az+dz*u-f.z)**2<(f.r+r)**2) return false;
    }
    return true;
  };
  // Reject a sweep through the wall beside the opening, including diagonal steps from the terrace.
  const clear = (ax,az,bx,bz,r) => {
    if(Math.max(ax,bx)<=23-r) return true;
    const opening=BL.pokerGlazing.OPEN-r;
    if(bx>outer(bz)-r || (bx>23-r && Math.abs(bz)>(bx<inner+r?opening:halfSpan-r))) return false;
    for(let i=0;i<2;i++){
      const x=i?inner+r:23-r;
      if((ax-x)*(bx-x)<0 && Math.abs(az+(bz-az)*(x-ax)/(bx-ax))>opening) return false;
    }
    return fixturesClear(ax,az,bx,bz,r);
  };
  const {SILL,RAIL}=BL.pokerGlazing;
  const wing=BL.pokerFloor.WEST_EXTENSION;
  const hall={x:-wing/2,z:0,hx:SILL.outer+wing/2,hz:SILL.endOuter};
  // The promenade joins the loggia inside both end posts. Keep a swept body between the sill and rail.
  const liftGate=36.4;
  const promenadeClear=(ax,az,bx,bz,r)=>{
    if(Math.min(ax,bx)>=inner+r && Math.max(ax,bx)<=liftGate-r &&
      Math.min(az,bz)>=BL.pokerGalleryLifts.front-r-.3 && Math.max(az,bz)<-halfSpan+2)
      return fixturesClear(ax,az,bx,bz,r);
    const limit=RAIL.x-.10-r;
    if(Math.min(ax,bx)<-limit-wing || Math.max(ax,bx)>limit || Math.max(Math.abs(az),Math.abs(bz))>RAIL.z-.10-r)return false;
    if(BL.pokerModels.crosses(ax,az,bx,bz,r,hall))return false;
    // Only the loggia has furniture. All other stretches are clear between the sill and the rail.
    return Math.max(ax,bx)<inner || Math.min(az,bz)>halfSpan || Math.max(az,bz)<-halfSpan || fixturesClear(ax,az,bx,bz,r);
  };
  // Seated guests and roaming waiters use the crowd graph. These parties stay at their rail or bar.
  const company=(root,lite)=>{
    const models=BL.pokerCrowdModels, guests=models.CAST.filter(m=>m.rig==="caveman" && m.type==="businessman");
    const cast=models.LOUNGE, parties=[], couples=[];
    const person=(x,z,yaw,actor,role,phase)=>{
      const body=M.caveman(actor.traits),p=body.parts;
      for(const key of ["club","gun","snack","jetpack","jetFlame"]) if(p[key]) p[key].visible=false;
      body.root.position.x=x;body.root.position.z=z;body.root.rotation.y=yaw;
      p.head.rotation.x=role==="rail"?-.21:.02;
      p.armR.rotation.x=role==="rail"?-.56:-.87;
      S.addChild(root,body.root);
      const guest={p,role,phase,x,z}; parties.push(guest);return guest;
    };
    for(const side of [-1,1]){
      for(let j=0;j<(lite?1:2);j++){
        const x=side<0?-18+j*2.9:6.9+j*6.05, z=side<0?-60.6:-31.67+j*.18, beat=j*2.3+(side+1)*.8;
        const first=person(x-.65,z,1.72,cast[(j+(side+1))%cast.length],"talk",beat);
        const second=person(x+.65,z-.13,-1.78,guests[(j+(side+1))%guests.length],"talk",beat+Math.PI);
        couples.push([first,second]);
      }
      for(let j=0;j<(lite?2:4);j++){
        const z=side*((side>0?7.7:5.3)+j*3.9);
        person(outer(z)-.97-(j%2)*.36,z,Math.PI/2+side*(.16+j*.055),
          j%2?guests[(j+(side+1))%guests.length]:cast[(j+(side+1))%cast.length],"rail",j*1.73+side);
      }
    }
    person(8.1,-34.81,.06,guests[0],"serve",2.12);
    const lines=[["You saved me a seat?","Only if you stay for the next set."],
      ["One more dance?","I thought you’d never ask."],["You know the pianist?","Only his favorite request."]];
    let nextLine=0,partner=null,exchange=0;
    const update=(t,calm,listener,fx)=>{
      if(listener && fx && t>=nextLine){
        const p=listener.root.position;
        if(partner){
          if(Math.hypot(p.x-partner.x,p.z-partner.z)<5)fx.sayAt(partner.x,1.88,partner.z,lines[exchange%lines.length][1],2.8);
          partner=null;exchange++;nextLine=t+15;
        }else{
          nextLine=t+1.2;
          for(const pair of couples){
            const speaker=pair[0];
            if(Math.hypot(p.x-speaker.x,p.z-speaker.z)>=4.6) continue;
            fx.sayAt(speaker.x,1.88,speaker.z,lines[exchange%lines.length][0],2.5);
            partner=pair[1];nextLine=t+3;break;
          }
        }
      }
      for(const guest of parties){
        const {p,role,phase}=guest, turn=calm?0:Math.sin(t*(role==="rail"?.21:.79)+phase);
        if(role==="rail"){
          p.head.rotation.x=-.24+.09*turn;p.head.rotation.y=.19*turn;
          p.armR.rotation.x=-.45-.97*Math.max(0,turn)**5;
        }else{
          p.head.rotation.z=.07*turn;p.head.rotation.y=.11*turn;
          p.head.rotation.x=.055*turn;p.armR.rotation.x=-.58-.66*Math.max(0,turn);
          p.armL.rotation.z=.12+.09*turn;
        }
      }
    };
    const clear=(ax,az,bx,bz,r)=>{
      if(Math.max(ax,bx)<far-5 && Math.min(az,bz)>-30)return true;
      const dx=bx-ax,dz=bz-az,dd=dx*dx+dz*dz,rr=(r+.29)**2;
      for(const g of parties){
        const x=ax-g.x,z=az-g.z,t=dd?Math.max(0,Math.min(1,-(x*dx+z*dz)/dd)):0;
        if((x+t*dx)**2+(z+t*dz)**2<rr && (x*x+z*z>=rr || x*dx+z*dz<=0))return false;
      }
      return true;
    };
    return {update,clear};
  };
  const build = lite => {
    const root=S.createNode(), p=[], glass=M.merge();
    const add=(parent,geometry,x=0,y=0,z=0)=>{const n=S.createNode({geometry,position:{x,y,z}});S.addChild(parent,n);n.glow=1;return n;};
    // Short stretches of railing and each booth have small independent view bounds.
    const install = () => {
      const g=K.staticMesh(M.merge(...p));g.castShadow=false;add(root,g);p.length=0;
    };
    const floor=BL.pokerFloor.tiles(lite);
    // Reuse full-size casino marble. At the two chamfers only the outermost tile is tapered.
    const rows=14, dz=2*halfSpan/rows, columns=Math.ceil((far-inner)/4);
    const tileWidth=(outer(halfSpan)-inner)/(columns-1);
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      const z0=-halfSpan+row*dz, z=z0+dz/2, x0=inner+col*tileWidth;
      const set=(row+col)%2?floor.border:floor.field, tile=set[(row*3+col)%set.length];
      if(col===columns-1){
        const g=M.merge(tile),v=g.verts;
        for(let k=0;k<v.length;k+=3){
          const wz=z+v[k+2]*dz/4;
          v[k]=x0+(v[k]/4+.5)*(outer(wz)-x0);
          v[k+2]=wz;
        }
        add(root,g,0,-.112,0);
      }else{
        const n=add(root,tile,x0+tileWidth/2,-.112,z);n.scale.x=tileWidth/4;n.scale.z=dz/4;
      }
    }
    // Continue the marble through the open bay, overlapping the indoor threshold.
    for(const side of [-1,1]){
      const n=add(root,floor.field[0],(22.2+inner)/2,-.122,side*BL.pokerGlazing.OPEN/2);
      n.scale.x=(inner-22.2)/4;n.scale.z=BL.pokerGlazing.OPEN/4;
    }
    const apron=M.merge(),rim=[[inner,-halfSpan],[outer(halfSpan),-halfSpan],[far,-flatSpan],[far,flatSpan],[outer(halfSpan),halfSpan],[inner,halfSpan]];
    for(let i=0;i<rim.length;i++){
      const [x,z]=rim[i],[xx,zz]=rim[(i+1)%rim.length];
      const ids=[[x,.04,z],[xx,.04,zz],[xx,-.54,zz],[x,-.54,z]].map(q=>M.pushVert(apron,...q));
      M.face(apron,ids,BL.math.hexToRgb("#654d40"));
      p.push(beam(x,-.075,z,xx,-.075,zz,.065,brass));
    }
    p.push(apron);install();
    const perimeter=[[liftGate,-halfSpan],...rim.slice(1,-1),[RAIL.x,halfSpan]],points=[];
    for(let i=0;i<perimeter.length-1;i++){
      const [x,z]=perimeter[i],[xx,zz]=perimeter[i+1],n=Math.ceil(Math.hypot(xx-x,zz-z)/3.4);
      for(let k=0;k<n;k++)points.push([x+(xx-x)*k/n,z+(zz-z)*k/n]);
    }
    points.push(perimeter[perimeter.length-1]);
    // Leave the full four metres between the platform portal posts clear.
    const gate=points.findIndex(([x,z])=>x===far && z>=2);
    while(points[gate][1]<6)points.splice(gate,1);
    points.splice(gate,0,[far,2],[far,6]);
    points.forEach(([x,z],i)=>{
      p.push(turned(x,.06,z,[[0,0],[.14,0],[.095,.10],[.055,.16],[.055,1.05],[.11,1.08],[.07,1.16],[0,1.18]],brass,lite?5:8,.3));
      if(i%2===1) p.push(terraceLamp(x,1.23,z));
      if(!i || i===gate+1)return;const [xx,zz]=points[i-1];
      for(const y of [.13,1.10])p.push(beam(x,y,z,xx,y,zz,y>1?.073:.06,edge));
      for (const level of [.22,.97]) p.push(beam(x,level,z,xx,level,zz,.025,brass));
      const ids=[[x,.19,z],[xx,.19,zz],[xx,1.03,zz],[x,1.03,z]].map(v=>M.pushVert(glass,...v));
      M.face(glass,ids,BL.math.hexToRgb("#8ba8aa"));M.face(glass,ids.slice().reverse(),BL.math.hexToRgb("#8ba8aa"));
      if(i%5===0 || i===points.length-1)install();
    });
    glass.glassOpacity=.10;glass.glassGrazing=.42;glass.castShadow=false;add(root,glass);
    for(const s of [-1,1]){
      const z=s*BL.pokerGlazing.OPEN;
      p.push(turned(24.4,.03,z,[[0,0],[.40,0],[.40,.18],[.30,.32],[.26,3.95],[.36,4.11],[.4,4.25],[0,4.25]],"#a18568",12,.20));
      for(let i=0;i<10;i++){const a=i*tau/10;p.push(beam(24.4+.26*Math.cos(a),.36,z+.26*Math.sin(a),24.4+.26*Math.cos(a),3.94,z+.26*Math.sin(a),.037,brass));}
      p.push(lamp(24.15,2.26,z-s*.22,.68));
    }
    install();
    const seatNodes=[],firepits=[],fire=BL.pokerHearth.fire(true),bowl=firepitBowl(lite);
    const padded=(w,h,d,y,z,color)=>M.bevelBox({w,h,d,color,bevel:.075,offset:{x:0,y,z}});
    const cushion=K.staticMesh(M.merge(box(0,.29,0,1.11,.38,1.08,dark),box(0,.235,0,1.13,.036,1.10,edge),
      padded(1.12,.22,1.05,.50,0,leather),padded(1.09,.83,.25,.91,.44,leather),
      box(0,1.34,.44,1.04,.032,.21,brass),box(0,.95,.302,.034,.048,.018,brass)));
    for(const {x,z,side,planterX:px,planterZ:pz,seats,pit} of booths){
      // A continuous leather rail and brass piping join the individual cushions into a banquette.
      for(let j=1;j<=14;j++){
        const a=.12+(j-1)*(Math.PI-.24)/14,b=.12+j*(Math.PI-.24)/14;
        for(const [radius,y,width,color] of [[2.63,1.23,.16,leather],[2.64,1.33,.045,edge]]){
          p.push(beam(x+radius*Math.cos(a),y,z+side*radius*Math.sin(a),
            x+radius*Math.cos(b),y,z+side*radius*Math.sin(b),width,color));
        }
      }
      for(const seat of seats){
        const node=add(root,cushion,seat.x,0,seat.z);
        node.rotation.y=seat.ry+Math.PI;
        seatNodes.push({node,seat});
      }
      const basin=add(root,bowl,pit.x,0,pit.z);
      firepits.push(basin);
      for(let i=0;i<fire.plumes.length;i++){
        const plume=fire.plumes[i],a=i*tau/fire.plumes.length;
        const flame=add(basin,plume.geometry,.18*Math.sin(a),.38,.18*Math.cos(a));
        flame.rotation.y=a;
        Object.assign(flame.scale,{x:plume.rx*.55,y:plume.scaleY*.45,z:plume.rz*.65});
      }
      p.push(turned(px,0,pz,[[0,.06],[.31,.06],[.45,.49],[.48,.53],[.47,.60],[0,.60]],copper));
      for(let i=0;i<(lite?8:17);i++){
        const a=i*2.40,len=.72+(i%4)*.15,h=.9+(i%3)*.24,leaf=M.merge();
        const pts=[[0,.58,0],[.32,.62+h,-.12],[len,.62+h*.72,0],[.32,.65+h,.12],[.34,.73+h,0]];
        const v=pts.map(q=>M.pushVert(leaf,...q));
        for(let j=0;j<4;j++)M.face(leaf,[v[4],v[j],v[(j+1)%4]],BL.math.hexToRgb(j%2?"#345545":"#587057"),{emissive:.22,doubleSided:true});
        p.push(M.moved(M.turnedY(leaf,a),px,0,pz));
      }
      install();
    }
    p.push(beam(24.4,4.26,-4.6,24.4,4.26,4.6,.22,brass));
    const sign=entranceSign("TERRACE","CASINO");
    sign.position.x=24.4;sign.position.y=4.42;sign.rotation.y=-Math.PI/2;
    S.addChild(root,sign);
    install();
    const engines=miningShelf(root,add,lite);
    const barService=service(root,add,lite), guests=company(root,lite);
    const updateService=(t,calm,listener,fx,pressureAge=Infinity)=>{guests.update(t,calm,listener,fx);engines.update(t,calm,pressureAge);
      if(listener && contains(listener.root.position.x,listener.root.position.z))fire.update(calm?0:t);};
    const scope=mount(station); S.addChild(root,scope.root);
    return {root,engines,seatNodes,firepits,barService,updateService,guestsClear:guests.clear,yaw:scope.yaw,pitch:scope.pitch,target:scope.target,station};
  };
  const mount=station=>{
    const root=S.createNode(), p=[];
    const add=(parent,geometry,x=0,y=0,z=0)=>{
      const n=S.createNode({geometry,position:{x,y,z}}); S.addChild(parent,n); return n;
    };
    for(let i=0;i<3;i++){
      const a=i*tau/3;
      p.push(beam(station.x+.62*Math.cos(a),.07,station.z+.62*Math.sin(a),station.x,1.34,station.z,.106,brass));
    }
    p.push(turned(station.x,1.05,station.z,[[.13,0],[.22,.04],[.22,.12],[.12,.18],[.12,.52],[0,.54]],dark));
    const dial=ring(station.x,1.12,station.z,.32,.035,edge);
    p.push(dial,ring(station.x,.68,station.z,.33,.025));
    for(let i=0;i<16;i++){
      const a=i*tau/16,dx=Math.cos(a),dz=Math.sin(a);
      p.push(beam(station.x+dx*.25,1.14,station.z+dz*.25,station.x+dx*.31,1.14,station.z+dz*.31,.015,edge));
    }
    add(root,M.merge(...p),0,station.y-1.62,0);
    const yaw=add(root,null,station.x,station.y,station.z),pitch=add(yaw,null);
    const tube=M.merge(turned(0,0,0,[[0,-.68],[.066,-.68],[.066,-.49],[.10,-.45],[.12,-.30],[.13,.22],[.16,.28],[.16,.61],[.19,.64],[.19,.78],[0,.78]],brass,16,.25),
      turned(0,0,0,[[.17,.782],[.15,.793],[0,.793]],"#4399a5",16,.62));
    for(const y of [-.43,-.13,.23,.60]){const r=y>.2?.165:.134;const band=turned(0,0,0,[[r,y],[r+.007,y+.016],[r,y+.044]],dark,16);S.addChild(pitch,S.createNode({geometry:M.turnedX(band,Math.PI/2)}));}
    const target=add(pitch,M.turnedX(tube,Math.PI/2));return {root,yaw,pitch,target,station};
  };
  BL.pokerTerrace=Object.freeze({westBar,station,booths,inner,halfSpan,outer,contains,clear,promenadeClear,serviceX,cocktail,makeCocktail,bartender,minuetStock,minuetService,fillGlass,counterZ,bar,mount,terraceLamp,entranceSign,build});
})();
