// Turned fittings and cast ironwork for the east pier. The metal finish uses
// the same analytic reflections as the hall roof, with no extra render pass.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,pi=Math.PI,tau=2*pi;
  const {add,box,beam,panel,iron,gold,copper,cream}=R;
  // A photographed wall, laid on its panel when that is first drawn, over plain `ground` until it has loaded.
  // `early`: the journey draws it on the way out, since it is slow to lay.
  const artwork=(source,w,h,width,height,ground)=>{
    const image=new Image();
    const lay=c=>{c.resetTransform();c.drawImage(image,0,0,c.canvas.width,c.canvas.height);surface.rests=true;};
    let bare=null;
    const picture=panel(w,h,width,height,c=>{
      if(image.complete && image.naturalWidth){lay(c);return;}
      c.fillStyle=ground;c.fillRect(0,0,width,height);bare=c;
    }),surface=picture.imageSurface;
    surface.rests=false;surface.early=true;
    image.onload=()=>{if(bare){lay(bare);surface.version++;}};
    image.src=source;
    return picture;
  };
  const brass="#af7840",edge="#e6c58c",steel="#546366",patina="#235754",ebony="#16171b";
  const casting=(round,flat=[],amount=.74)=>{
    const g=M.shaded(round,flat);
    g.tintedMetal=amount;g.castShadow=false;g.fogPierce=.8;
    return BL.pokerMarble.staticMesh(g);
  };
  const lathe=(x,y,z,profile,col,n=24)=>M.moved(M.turn(profile,n,col,.29),x,y,z);
  const flange=(x,y,z,r,t,color=brass,n=32)=>M.moved(M.turnedX(M.torus(r,t,color,.31,n,6),pi/2),x,y,z);
  const spindle=(x,y,z,profile,col,n=24)=>M.moved(M.turnedX(M.turn(profile,n,col,.3),pi/2),x,y,z);
  const pin=(x,y,z,r,color=edge)=>spindle(x,y,z,[[r,0],[r,.45*r],[.68*r,r],[0,r]],color,6);
  const scroll=(x,y,z,w,h,s,color=brass)=>M.tube({segments:5,rings:22,radius:t=>.029-.014*t,
    path:t=>{
      const a=t*2.75*pi,k=1-.94*t;
      return {x:x+s*w*k*Math.cos(a),y:y+h*k*Math.sin(a),z};
    },colorFn:()=>color,emissive:.32});
  // The pitch radii set the tooth spacing and the angular speed of both
  // meshing wheels. The spokes are recessed behind their chamfered crowns.
  const wheel=(r,count,col,lite)=>{
    const n=lite?20:r<.4?24:40,t=r/count;
    const round=[spindle(0,0,0,[[r*.75,-.045],[r-t,-.045],[r-t,.043],[r-1.5*t,.059],[r*.75,.059],[r*.75,-.045]],col,n),
      flange(0,0,.06,.8*r,.012,edge,n),spindle(0,0,0,[[0,-.085],[r*.21,-.085],[r*.21,.083],[r*.17,.109],[0,.109]],brass,16),
      pin(0,0,.102,r*.111,steel)],flat=[];
    for(let j=0;j<count;j++){
      const a=tau*j/count;
      flat.push(M.turnedZ(box(0,r,0,t*2.79,t*2.17,.074,col,.28),a));
      if(j%4===0)round.push(pin(-.866*r*Math.sin(a),.866*r*Math.cos(a),.06,.024));
    }
    for(let j=0;j<6;j++)flat.push(M.turnedZ(box(0,.46*r,.001,r*.11,.64*r,.064,col,.29),j*pi/3));
    return casting(round,flat);
  };
  // Radial glazing over the station clock and the ticket window. Every
  // lancet gets its own pool of light behind the dark lead and brass bead.
  const fanlight=M.cached(()=>panel(4.48,2.24,768,384,(c,W,H)=>{
    c.translate(W/2,H);
    c.beginPath();c.arc(0,0,382,pi,2*pi);c.closePath();c.clip();
    c.fillStyle="#0d1722";c.fillRect(-H,-H,W,H);
    const rand=BL.math.mulberry32(2121);
    for(let j=-10;j<=10;j++){
      c.save();c.rotate(j*pi/21);
      const pane=c.createLinearGradient(0,-364,0,-94);
      pane.addColorStop(0,"#092939");pane.addColorStop(.28,j%3?"#218388":"#48a698");
      pane.addColorStop(.55,"#15455d");pane.addColorStop(1,"#0c1824");
      c.beginPath();c.moveTo(0,-363);c.bezierCurveTo(37,-311,10,-213,0,-87);
      c.bezierCurveTo(-10,-213,-37,-311,0,-363);
      c.fillStyle=pane;c.fill();c.strokeStyle="#c59856";c.lineWidth=2;c.stroke();
      c.beginPath();c.moveTo(0,-338);c.lineTo(11,-300);c.lineTo(0,-228);c.lineTo(-11,-300);c.closePath();
      c.fillStyle=j%3?"#89c6b6":"#f3ae50";c.fill();c.strokeStyle="#15202c";c.lineWidth=5;c.stroke();
      c.fillStyle="#ffdf86";c.beginPath();c.arc(0,-300,4,0,tau);c.fill();
      c.rotate(pi/42);c.fillStyle=brass;c.fillRect(-1.5,-369,3,257);
      c.restore();
    }
    for(let j=0;j<3200;j++){
      c.fillStyle=j%2?"#020b1240":"#f3d19c2e";c.fillRect(rand()*W-H,-rand()*H,rand()*4,1.4);
    }
    for(const r of [164,171,211,363,371,379]){
      c.beginPath();c.arc(0,0,r,pi,tau);c.strokeStyle=r===371?brass:edge;c.lineWidth=r===371?8:2;c.stroke();
    }
  },true));
  const escapement=function* (base,clock,lite){
    const glazing=fanlight();
    // Hard silhouette writes depth before the clock face is composited.
    delete glazing.imageSurface.blend;
    add(base,glazing,0,5.216,-.052);
    const transom=add(base.parent,glazing,8,8.51+R.clerestory,-6.71);
    transom.scale.x=transom.scale.y=2.49;
    yield;
    const crown=wheel(.934,48,brass,lite);yield;
    const pinion=wheel(.467,24,copper,lite),drive=add(clock,crown,0,0,-.106);
    const pair=[];
    for(const s of [-1,1])pair.push(add(clock,pinion,1.362*s,-.329,-.111));
    yield;
    const cornice=[flange(0,0,.018,.801,.053,gold,48),flange(0,0,.064,.759,.014,edge,48),
      pin(0,0,.085,.069,brass)],finials=[];
    for(let j=0;j<12;j++){
      const a=j*pi/6;
      cornice.push(pin(.802*Math.cos(a),.802*Math.sin(a),.068,.021));
    }
    for(const s of [-1,1]){
      cornice.push(flange(1.362*s,-.329,-.204,.544,.027),scroll(1.78*s,-.016,-.194,.33,.41,s),
        scroll(.702*s,.704,-.181,.422,.269,s),scroll(1.32*s,.426,-.184,.38,.319,-s));
      for(const r of [1.03,1.081]){
        for(let j=0;j<9;j++){
          const a=j*pi/18,b=a+pi/18;
          finials.push(beam(s*r*Math.cos(a),r*Math.sin(a),-.177,s*r*Math.cos(b),r*Math.sin(b),-.177,.023,edge,.37));
        }
      }
      finials.push(beam(s*1.36,-.3,-.22,s*1.96,-.953,-.22,.118,iron,.24),
        beam(s*1.36,-.3,-.22,s*.72,-.87,-.22,.095,brass,.31));
    }
    add(clock,casting(cornice,finials));yield;
    const round=[],flat=[];
    for(const s of [-1,1]){
      round.push(lathe(s*2.09,3.34,0,[[.32,0],[.31,.21],[.184,.32],[.153,.67],[.224,.75],[.19,.81],[.089,.93],[.14,1.08],[0,1.32]],brass,14),
        scroll(s*1.764,2.685,.02,.309,.275,s),scroll(s*1.184,2.82,.02,.281,.157,-s));
      round.push(lathe(s*2.09,2.81,0,[[.21,0],[.265,.06],[.265,.13],[.21,.17]],brass,18));
      for(const y of [3.061,4.094])for(let j=0;j<9;j++)round.push(pin(s*(.124+j*.258),y,.217,.024));
      flat.push(beam(s*2.085,2.54,0,s*1.29,2.995,0,.078,brass,.28));
    }
    // The raised archivolt stands proud of the glass, clear of the gears.
    for(let j=0;j<32;j++){
      const a=j*pi/32,b=a+pi/32;
      for(const r of [2.24,2.313])flat.push(beam(r*Math.cos(a),4.096+r*Math.sin(a),.007,
        r*Math.cos(b),4.096+r*Math.sin(b),.007,r<2.3?.103:.036,r<2.3?brass:edge));
      if(!(j%2))round.push(pin(2.244*Math.cos(a),4.096+2.244*Math.sin(a),.057,.032));
    }
    add(base,casting(round,flat));yield;
    return t=>{
      drive.rotation.z=-t*.052;
      pair[0].rotation.z=pair[1].rotation.z=t*.104+pi/24;
    };
  };

  // One rigid axle per pair. The tread sits on the rail head, the flange
  // runs inside it and the axle boxes stay with the sprung frame.
  const driverRadius=.9,trailerRadius=.56;
  const trailerAxle=lite=>{
    const n=lite?12:20,round=[],web=[];
    const shaft=(x,profile,col,count=n)=>M.turnedY(spindle(0,0,x,profile,col,count),pi/2);
    round.push(shaft(0,[[.072,-1.57],[.072,1.57]],steel,8));
    for(const s of [-1,1]){
      const tyre=spindle(0,0,0,[[.415,-.12],[.59,-.12],[.59,-.086],[trailerRadius,-.07],
        [trailerRadius,.079],[.525,.108],[.415,.108],[.415,-.12]],steel,n);
      round.push(M.moved(M.turnedY(tyre,s*pi/2),s*1.33,0,0),
        shaft(s*1.33,[[.072,-.113],[.154,-.113],[.154,.113],[.072,.113]],brass,10));
      for(let j=0;j<3;j++)web.push(M.turnedX(box(s*1.33,0,0,.103,.077,.868,"#963e2f",.46),j*pi/3));
      web.push(box(s*1.395,-.34,0,.052,.069,.083,edge,.56));
    }
    return casting(round,web,.63);
  };

  // Each side is a slider-crank. The crosshead can move only along the guide,
  // so its stroke is set by the crankpin and the fixed length of the main rod.
  const runningGear=function* (loco,lite){
    const n=lite?24:40,throwR=.416,length=3.61,first=-2.64,spacing=1.83;
    const axle=first+2*spacing,middle=first+1.5*spacing;
    const tyre=spindle(0,0,0,[[.76,-.091],[.884,-.091],[driverRadius,-.074],[driverRadius,.071],[.871,.092],[.76,.092],[.76,-.091]],steel,n);
    const rim=spindle(0,0,0,[[.697,.02],[.775,.02],[.775,.094],[.697,.094]],brass,n);
    const hub=spindle(0,0,0,[[.18,-.05],[.18,.11],[.145,.144],[0,.144]],copper,12);
    // A crescent opposite the crank makes a full turn readable even when
    // the repeated spokes appear to stand still at the display's frame rate.
    const weight=[],spokes=[],round=[tyre,rim,hub,pin(0,0,.143,.077),
      spindle(0,0,0,[[.782,.093],[.803,.093]],edge,n),
      spindle(0,throwR,0,[[.136,.066],[.136,.124],[.083,.155],[.083,.26]],brass,12)];
    for(let j=-5;j<=5;j++)weight.push([.728*Math.sin(j*.176),-.728*Math.cos(j*.176)]);
    spokes.push(M.moved(M.prism(weight,.122,"#be693d",.5),0,0,.052));
    for(let j=0;j<10;j++){
      const a=j*tau/10;
      spokes.push(M.turnedZ(M.prism([[-.065,.124],[.065,.124],[.037,.719],[-.037,.719]],.113,"#a1372c",.44),a));
      if(!lite)round.push(pin(.735*Math.sin(a),.735*Math.cos(a),.094,.024));
    }
    spokes.push(box(0,.277,.073,.19,.385,.071,brass));
    for(const x of [-.32,0,.32])round.push(pin(x,-.561,.113,.042));
    const driver=casting(round,spokes,.68);
    yield;
    const links=[box(0,0,0,.093,.128,5.6,gold,.53),box(0,0,0,.107,.046,5.486,ebony)];
    for(let j=0;j<4;j++){
      const z=(j-1.5)*spacing;
      links.push(M.moved(M.turnedY(spindle(0,0,0,[[0,-.071],[.137,-.071],[.137,.071],[0,.071]],brass,12),pi/2),0,0,z),
        box(0,.143,z,.083,.049,.091,copper),box(0,0,z,.172,.131,.131,edge,.65));
      if(j===2)links.push(M.moved(M.turnedY(spindle(0,0,0,[[.081,-.245],[.081,.245]],steel,10),pi/2),0,0,z));
    }
    const ends=[];
    for(const z of [0,length]){
      ends.push(M.moved(M.turnedY(spindle(0,0,0,[[0,-.073],[.137,-.073],[.137,.073],[0,.073]],brass,14),pi/2),0,0,z),
        M.moved(M.turnedZ(M.turn([[0,-.09],[.085,-.09],[.085,.09],[0,.09]],6,edge,.64),pi/2),0,0,z));
    }
    const sideRod=R.mesh(...links),main=R.mesh(box(0,0,length/2,.088,.143,length,"#b6c0c1",.58),
      box(0,0,length/2,.094,.049,length-.244,ebony),...ends);
    const slide=casting([spindle(0,0,-1.12,[[.054,0],[.054,1.12]],steel,8)],
      [box(0,0,0,.178,.245,.321,brass),box(0,0,0,.194,.136,.146,steel)]);
    sideRod.tintedMetal=.76;main.tintedMetal=.84;
    const wheels=[],rods=[],pistons=[],cranks=[],guides=[],pipes=[];
    for(const s of [-1,1]){
      for(let j=0;j<4;j++)wheels.push(add(loco,driver,s*1.327,.9,first+j*spacing,s*pi/2));
      rods.push(add(loco,sideRod,s*1.563,.9,middle));
      pistons.push(add(loco,slide,s*1.726,.9));
      cranks.push(add(loco,main,s*1.866,.9));
      for(const dy of [-.16,.16])guides.push(box(s*1.726,.9+dy,-2.621,.106,.044,1.427,steel));
      pipes.push(spindle(s*1.726,.9,-4.146,[[0,0],[.198,0],[.222,.042],[.222,.824],[.145,.901],[0,.901]],patina,14));
      for(const z of [-4.105,-3.446,-3.335])pipes.push(spindle(s*1.726,.9,z,[[.226,0],[.226,.05]],brass,14));
      // The cylinder saddle ties into the frame ahead of the first tyre.
      guides.push(box(s*1.395,.97,-3.79,.51,.284,.52,iron));
      pipes.push(lathe(s*1.71,1.09,-3.76,[[.14,0],[.14,.118],[.095,.162],[.095,.741],[.148,.759],[.148,.799]],copper,12));
      for(const y of [1.26,1.67,1.76])pipes.push(lathe(s*1.71,y,-3.76,[[.096,0],[.125,.01],[.125,.062],[.096,.077]],gold,12));
    }
    for(let j=0;j<4;j++)pipes.push(M.moved(M.turnedY(spindle(0,0,0,[[.102,-1.31],[.102,1.31]],steel,10),pi/2),0,.9,first+j*spacing));
    add(loco,casting(pipes,guides));yield;
    return spin=>{
      for(let i=0;i<2;i++){
        // Quartering keeps one piston under load at the other's dead centre.
        const a=spin+i*pi/2,dy=throwR*Math.cos(a),dz=-throwR*Math.sin(a);
        const slideZ=axle+dz-Math.sqrt(length*length-dy*dy);
        for(let j=i*4;j<i*4+4;j++)wheels[j].rotation.z=i?-a:a;
        rods[i].position.y=.9+dy;rods[i].position.z=middle+dz;
        pistons[i].position.z=cranks[i].position.z=slideZ;
        cranks[i].rotation.x=-Math.atan2(dy,axle+dz-slideZ);
      }
    };
  };

  // Local +X is the renderer's attenuation axis. A smooth frustum uses
  // the same chord-length falloff as the casino chandelier shafts.
  const shaft=(length,r,spread,color,opacity)=>{
    const g=M.turnedZ(M.lathe({profile:[[r,0],[r+length*spread,length]],segments:16,
      color,emissive:1}),-pi/2);
    g.smooth=true;g.glass=opacity;g.roundBeam=true;g.lightBeam=length;
    g.fogPierce=.78;g.castShadow=false;
    return g;
  };

  // A blued boiler jacket with spun bands, rolled chimney lip, steam dome,
  // backhead and a recessed bull's-eye lamp. The smokebox looks toward -Z.
  // The boiler jacket reflects the sky along its shoulders and the
  // copper running boards below. Pinstripes and raised seams follow the
  // cylinder rather than a rectangular decal.
  const jacket=function* (loco,lite){
    const n=lite?32:64,coat=spindle(0,2.41,-4,[[0,0],[1.1,0],[1.179,.081],[1.179,5.98],[1.15,6.15]],patina,n);
    for(let i=0;i<coat.faces.length;i++){
      const y=-Math.sin((i+.5)*tau/n);
      const sky=Math.exp(-(((y-.723)/.103)**2)),glint=Math.exp(-(((y-.355)/.051)**2)),rail=Math.exp(-(((y+.31)/.14)**2));
      const k=.5+.36*y;
      coat.faces[i].color=[10+32*sky+26*rail+14*glint,38+k*69+29*sky+12*glint,32+k*55+36*sky+19*glint].map(Math.round);
    }
    const copperwork=[coat],pins=[];
    for(const s of [-1,1]){
      for(const a of [.416,.469,.98,1.004]){
        const x=s*1.184*Math.cos(a),y=2.41+1.184*Math.sin(a);
        copperwork.push(spindle(x,y,-3.804,[[.012,0],[.012,5.659]],edge,6));
      }
      for(let j=0;j<6;j++){
        const z=-3.92+j*1.14;
        for(let k=0;k<9;k++){
          const a=(k+.5)*pi/16,x=s*1.214*Math.cos(a),y=2.41+1.214*Math.sin(a);
          pins.push(box(x,y,z,.041,.041,.043,edge,.53));
        }
      }
      // Steam supply and the recurved return from the regulator dome.
      for(let j=0;j<2;j++){
        const x=s*(.946+j*.086),y=3.166-j*.132,r=.146+j*.04;
        copperwork.push(spindle(x,y,-2.42,[[0,-.03],[.04,0],[.036,3.27]],j?brass:copper,10),
          M.tube({segments:8,rings:8,radius:()=>.036,path:t=>({
            x:x-s*r*(1-Math.cos(t*pi/2)),y,z:.85+r*Math.sin(t*pi/2)
          }),colorFn:()=>gold,emissive:.34}),
          M.moved(M.turnedY(spindle(0,0,0,[[.036,0],[.036,.33]],gold,8),-s*pi/2),x-s*r,y,.85+r));
        for(const z of [-2.396,-1.667,-.553,.631])
          copperwork.push(spindle(x,y,z,[[.054,0],[.063,.012],[.063,.086],[.054,.098]],edge,8));
      }
    }
    add(loco,casting(copperwork,pins,.72));yield;
    // A pressure-fed lantern in a copper hood above the smokebox.
    const light=add(loco,null,0,3.806,-3.906,pi),casework=[],stays=[];
    casework.push(spindle(0,0,0,[[0,0],[.168,.049],[.235,.144],[.261,.431],[.294,.45],[.295,.512],[.246,.538],[.221,.522],[.216,.446]],brass,24),
      flange(0,0,.524,.249,.017,edge,24),lathe(0,.235,.309,[[.109,0],[.107,.048],[.048,.076],[0,.081]],copper,12));
    for(const s of [-1,1]){
      stays.push(beam(.18*s,-.11,.204,s*.41,-.351,-.202,.065,brass));
      casework.push(pin(.226*s,.012,.209,.042,edge));
    }
    add(light,casting(casework,stays));
    add(light,panel(.449,.449,128,128,c=>{
      const lens=c.createRadialGradient(64,64,6,64,64,64);
      lens.addColorStop(0,"#fffef4");lens.addColorStop(.68,"#ffea8c");lens.addColorStop(1,"#d87729");
      c.fillStyle=lens;c.beginPath();c.arc(64,64,64,0,tau);c.fill();
      c.strokeStyle="#d59b4580";for(let r=14;r<64;r+=6){c.beginPath();c.arc(64,64,r,0,tau);c.stroke();}
    },true),0,0,.512).glow=1.83;
    if(!lite){
      const glow=R.spill(2.38,2.38);glow.imageSurface.blend="add";add(light,glow,0,0,.55);
      const throwLight=add(loco,shaft(17,.206,.087,"#ffda8b",.064),0,3.806,-4.46,pi/2);
      throwLight.rotation.z=-.142;
    }
    yield;
  };
  const engine=function* (loco,lite){
    yield* jacket(loco,lite);
    const segments=lite?20:40,round=[],ribs=[];
    round.push(lathe(0,3.34,-2.9,[[.617,0],[.642,.067],[.598,.14],[.43,.23],[.364,.36],[.337,.93],[.427,1.04],[.623,1.19],[.66,1.418],[.585,1.444],[.565,1.31],[0,1.31]],ebony,segments),
      lathe(0,3.35,.41,[[.649,0],[.681,.081],[.598,.14],[.545,.216],[.543,.536],[.492,.632],[.374,.687],[.1,.746],[0,.757]],"#98542f",segments));
    for(const [y,r] of [[3.58,.445],[4.283,.351],[4.54,.635],[4.775,.672]])round.push(lathe(0,y,-2.9,[[r,0],[r+.034,.011],[r+.034,.068],[r,.089]],gold,segments));
    for(let i=0;i<6;i++){
      const z=-3.92+i*1.14;
      round.push(spindle(0,2.41,z,[[1.17,-.076],[1.202,-.061],[1.202,.061],[1.17,.076]],brass,segments));
      if(!lite)round.push(flange(0,2.41,z,1.202,.015,edge,segments));
    }
    add(loco,casting(round,ribs,.85));yield;
    const face=add(loco,null,0,2.41,-4.02,pi);
    const cast=[spindle(0,0,0,[[0,0],[1.144,0],[1.144,.095],[1.069,.152],[.887,.159],[.858,.218],[.79,.249],[.723,.278],[0,.278]],iron,segments),
      spindle(0,0,.261,[[.406,0],[.443,.088],[.425,.18],[.372,.202],[.338,.201],[.331,.119],[0,.119]],brass,segments),
      flange(0,0,.147,1.081,.035,brass,segments),flange(0,0,.193,.89,.032,steel,segments),
      flange(0,0,.264,.745,.021,brass,segments),flange(0,0,.461,.362,.023,edge)];
    for(let j=0;j<24;j++){
      const a=j*pi/12;
      cast.push(pin(.977*Math.cos(a),.977*Math.sin(a),.159,.039,j%3?steel:edge));
    }
    for(const s of [-1,1])for(const y of [-.341,.341]){
      cast.push(lathe(s*.724,y-.117,.279,[[.081,0],[.081,.212],[.054,.246],[0,.246]],brass,10));
      ribs.push(box(s*.677,y,.254,.387,.087,.063,steel,.35));
    }
    for(let j=0;j<32;j++){
      const a=j*pi/16;
      ribs.push(M.turnedZ(box(0,.599,.301,j%4?.023:.054,j%4?.157:.244,.036,j%4?copper:edge,.46),a));
    }
    cast.push(flange(0,0,.31,.718,.016,edge),flange(0,0,.31,.459,.022,copper));
    add(face,casting(cast,ribs));yield;
    add(face,panel(.69,.69,128,128,c=>{
      const lens=c.createRadialGradient(59,52,6,64,64,64);
      lens.addColorStop(0,"#fffef1");lens.addColorStop(.48,"#fff3af");lens.addColorStop(.92,"#de8935");lens.addColorStop(1,"#652b15");
      c.fillStyle=lens;c.beginPath();c.arc(64,64,64,0,tau);c.fill();
      c.strokeStyle="#8a371846";
      for(let r=13;r<64;r+=5){c.beginPath();c.arc(64,64,r,0,tau);c.stroke();}
    },true),0,0,.444);
    // The lantern shines through a pierced enamel roundel.
    add(face,R.medal(.6),0,0,.473).glow=1.34;
    if(!lite){
      const flare=R.spill(2.8,2.8);
      flare.imageSurface.blend="add";
      add(face,flare,0,0,.497);
    }
    const pipes=[],steps=[];
    for(const s of [-1,1]){
      for(const [dy,r,col] of [[2.036,.052,copper],[2.762,.032,gold],[2.879,.024,steel]]){
        pipes.push(spindle(s*1.234,dy,-3.836,[[r,0],[r,5.759]],col,8));
        for(let j=0;j<5;j++){
          const z=j*1.14-3.396;
          pipes.push(spindle(s*1.234,dy,z,[[r*1.64,0],[r*1.64,.082]],brass,8));
          steps.push(box(s*1.141,dy,z+.044,.229,.035,.038,steel,.25));
        }
      }
      pipes.push(spindle(s*1.726,.9,-4.198,[[0,0],[.144,0],[.198,.055]],brass,14));
      for(let j=0;j<3;j++)steps.push(box(s*1.798,.596+j*.246,4.129,.336,.055,.67,brass,.36));
    }
    // Rolled running boards and curved cab eaves.
    for(const s of [-1,1]){
      for(const z of [2.196,4.005])pipes.push(lathe(s*1.605,3,z,[[.106,0],[.106,.14],[.061,.193],[.061,1.046],[.121,1.101],[.121,1.19]],brass,10));
      for(let j=0;j<8;j++){
        const a=pi*j/16,b=a+pi/16;
        steps.push(beam(s*1.646,3.745+.434*Math.sin(a),2.18+.44*(1-Math.cos(a)),
          s*1.646,3.745+.434*Math.sin(b),2.18+.44*(1-Math.cos(b)),.056,edge));
      }
      pipes.push(spindle(s*1.772,1.879,-3.932,[[.042,0],[.042,5.931]],brass,8));
    }
    add(loco,casting(pipes,steps));yield;
    // A pair of sprung buffer lamps, polished handrails and twin feed pumps.
    // Keep the valve gear behind the handrail and above the moving rods.
    const fittings=[],catwalk=[],lenses=[];
    for(const s of [-1,1]){
      const x=s*1.42;
      fittings.push(spindle(x,1.57,-4.86,[[.176,0],[.217,.041],[.197,.24],[.145,.32]],brass,16),
        flange(x,1.57,-4.846,.185,.029,edge,20),
        lathe(x,1.75,-4.694,[[.151,0],[.151,.051],[.08,.112],[.043,.123],[0,.159]],brass,12));
      lenses.push(spindle(x,1.57,-4.89,[[0,0],[.157,.034],[.161,.085]],cream,16));
      for(const z of [-3.16,1.28]){
        fittings.push(lathe(x,1.916,z,[[.17,0],[.218,.06],[.218,.17],[.13,.236],[.13,.58],
          [.194,.63],[.2,.77],[.165,.834],[0,.859]],patina,14));
        for(const y of [2.006,2.197,2.311,2.425,2.637])
          fittings.push(lathe(x,y,z,[[.13,0],[.225,.013],[.225,.05],[.13,.064]],brass,12));
        catwalk.push(beam(x,2.74,z,x,2.88,z,.062,copper),beam(x,2.88,z,s*1.05,2.88,z,.068,brass));
      }
      for(const z of [-3.8,-2.32,.23,1.86]){
        fittings.push(lathe(s*1.68,1.91,z,[[.07,0],[.071,.081],[.03,.12],[.03,.489],[.059,.531],[0,.565]],brass,8));
      }
      fittings.push(spindle(s*1.68,2.431,-3.81,[[.033,0],[.033,5.71]],gold,8));
      // Cambered copper roof with standing seams and a curved fascia.
      for(let k=0;k<10;k++){
        const x=k*.196,u=x+.196,y=5.404-.119*x*x,v=5.404-.119*u*u;
        const slat=M.turnedZ(box(0,0,0,Math.hypot(.196,v-y)+.008,.059,3.14,k%2?"#225450":"#215051"),s*Math.atan2(v-y,.196));
        catwalk.push(M.moved(slat,s*(x+u)/2,(y+v)/2,3.1),box(s*(x+.098),(y+v)*.25+2.45,3.1,.196,(y+v)*.5-4.91,3.04,patina));
        if(k%2)catwalk.push(box(s*x,y+.037,3.1,.028,.05,3.144,brass));
        for(const z of [1.523,4.677])catwalk.push(beam(s*x,y,z,s*u,v,z,.073,edge));
      }
      for(const r of [.308,.394])fittings.push(flange(s*.879,3.592,1.997,r,.024,brass,24));
      fittings.push(spindle(s*.879,3.592,1.989,[[0,0],[.302,0],[.302,.059]],"#37555d",24));
      for(const k of [-1,1])catwalk.push(beam(s*.879-.192,3.592+k*.192,1.975,s*.879+.192,3.592-k*.192,1.975,.02,edge));
      for(let j=0;j<7;j++){
        const x=.127+.22*j,y=5.21-.109*x*x;
        catwalk.push(box(s*x,(y+4.937)/2,1.555,.143,Math.max(.026,y-4.937),.037,ebony));
      }
      for(let k=0;k<9;k++){
        const z=1.89+k*.304;
        catwalk.push(box(s*1.9,4.747,z,.079,.216,.226,patina),
          box(s*1.945,4.747,z,.038,.058,.058,cream,.96));
      }
    }
    add(loco,casting(fittings,catwalk));add(loco,R.mesh(...lenses)).glow=1.64;yield;
  };
  // Cut opals under a double crown. Each pendant has its own facets, but
  // the entire light fitting instances as two materials down the hall.
  const gasolier=function* (lite){
    const metal=[],arms=[],prisms=[];
    for(const [r,y,n] of [[1.49,0,24],[.97,-.57,16],[.51,-1,8]]){
      metal.push(lathe(0,y,0,[[r-.066,-.1],[r+.02,-.1],[r+.054,-.053],[r+.021,.09],[r-.066,.09],[r-.066,-.1]],brass,32));
      for(let j=0;j<n;j++){
        const a=tau*j/n,x=r*Math.cos(a),z=r*Math.sin(a);
        if(!(j%4)){
          arms.push(beam(x,y,z,0,y+1.29,0,.037,gold),beam(x,y,z,0,y,0,.044,brass));
          metal.push(lathe(x,y,z,[[.04,0],[.04,.22],[.119,.27],[.103,.343],[0,.343]],brass,10));
          prisms.push(R.drum(x,y+.326,z,.083,.21,"#fff5c2",1,8));
        }
        const depth=j%2?.38:.52;
        const crystal=M.lathe({segments:lite?5:8,profile:[[0,-depth-.12],[.113,-.277],[.123,-.216],[.048,-.103],[0,-.086]],
          color:cream,emissive:.88});
        const tints=["#fcfffc","#85adde","#ffdf88","#fff4dd","#9be7eb","#ffcf9f"];
        for(let k=0;k<crystal.faces.length;k++)crystal.faces[k].color=BL.math.hexToRgb(tints[(j+k*5)%6]);
        prisms.push(M.moved(crystal,x,y,z));
      }
      yield;
    }
    metal.push(lathe(0,0,0,[[0,-1.61],[.16,-1.37],[.074,-1.25],[.093,.76],[.31,.86],[.11,1.14],
      [.173,1.32],[.043,1.52],[.043,4.37],[.32,4.41],[.31,4.53]],brass,16));
    const drops=R.mesh(...prisms);drops.chrome=.19;
    return [casting(metal,arms),drops];
  };
  // The ticket kiosk and the newspaper lift share a lintel. Leave the
  // boarding opening clear up to the timetable, including its camera path.
  const ticketFront=function* (root,lite,hands){
    const frame=[],trim=[],wall=add(root,null,8,0,-6.78);
    frame.push(box(0,4.83,0,11.42,1.83,.16,patina),
      box(3.8,3.44,0,3.41,.98,.19,iron));
    for(const y of [3.92,5.01,5.62]){
      frame.push(box(0,y,.077,11.5,.094,.22,brass),box(0,y+.085,.09,11.47,.045,.26,edge));
    }
    for(let j=0;j<35;j++){
      const x=(j-17)*.313;
      frame.push(beam(x-.148,5.29,.11,x,5.54,.11,.027,gold),
        beam(x,5.54,.11,x+.149,5.29,.11,.027,gold),
        beam(x-.148,5.29,.11,x,5.11,.11,.027,gold),
        beam(x,5.11,.11,x+.149,5.29,.11,.027,gold));
      if(j%2===0)trim.push(pin(x,5.29,.13,.057,cream));
    }
    for(const x of [-5.44,-1.97,1.91,5.52]){
      trim.push(lathe(x,0,.17,[[.19,0],[.19,.26],[.12,.33],[.086,.56],[.086,3.46],
        [.157,3.66],[.203,3.78],[.2,3.91]],brass,14));
      for(const y of [.72,1.11,3.37])trim.push(lathe(x,y,.17,[[.091,0],[.114,.034],[.117,.102],[.086,.119]],edge,12));
    }
    for(const s of [-1,1]){
      frame.push(box(s*1.53,1.43,.94,.119,2.86,1.51,R.wood),
        box(s*1.52,.61,1.57,.144,1.14,1.05,brass));
      trim.push(scroll(s*1.27,3.55,1.61,.27,.213,s));
      // Fine brass rules on the transom, with the same lozenge as the frieze.
      frame.push(box(s*1.138,2.99,1.865,.32,.019,.028,gold),
        M.moved(M.turnedZ(box(0,0,0,.096,.096,.031,edge),pi/4),s*1.39,2.99,1.865));
      for(const y of [4.38,4.57])frame.push(box(s*2.92,y,.11,4.58,.027,.045,brass));
      for(const x of [.64,5.22])trim.push(pin(s*x,4.475,.11,.056,gold));
    }
    // Winged wheel cast into the counter's inset panel.
    trim.push(flange(0,.58,2.155,.205,.022,gold,24),pin(0,.58,2.18,.061,brass));
    for(let j=0;j<8;j++){
      const a=j*pi/4;
      frame.push(beam(0,.58,2.155,.19*Math.cos(a),.58+.19*Math.sin(a),2.155,.021,brass));
    }
    for(const s of [-1,1])for(let j=0;j<3;j++){
      const y=.49+j*.068;
      frame.push(beam(s*.225,y,2.155,s*(.66+j*.185),y+.082,2.155,.041,j===2?edge:gold));
    }
    // The booking clock reads the same time as the large dial opposite.
    trim.push(flange(0,4.475,.19,.487,.044,brass),pin(0,4.475,.25,.04,edge));
    add(wall,R.medal(.954,true),0,4.475,.2).glow=.78;
    const clock=add(wall,null,0,4.475,.2);
    clock.scale.x=clock.scale.y=clock.scale.z=.954/3.59;
    const pointers=hands.map((hand,i)=>add(clock,hand.geometry,0,0,.041+i*.044));
    frame.push(box(0,3.39,.91,3.32,.094,1.83,brass),box(0,3.47,.93,3.19,.071,1.78,patina));
    add(wall,casting(trim,frame,.47));yield;
    const bezel=[],x=-3.72,y=2.27;
    for(const s of [-1,1])for(const d of [1.47,1.559]){
      bezel.push(box(x+s*d,y,.162,.061,2*d+.04,.113,d<1.5?gold:brass),
        box(x,y+s*d,.162,2*d+.04,.058,.113,d<1.5?gold:brass));
    }
    for(let j=0;j<6;j++)bezel.push(box(-5.07+j*.54,.36,.19,.48,.57,.034,R.wood));
    add(wall,R.mesh(...bezel));
    add(wall,artwork(BL.pokerRailwayArt,2.924,2.924,lite?512:1024,lite?512:1024,"#14303a"),x,y,.174);
    return pointers;
  };
  // The clockmaker’s railway runs along the viaduct in the mosaic.
  // Each carriage passes behind the tunnel cheeks before wrapping.
  // `load.age` is the seconds since the visitor's lever put one more wagon on: -1 leaves the train to its rounds, 0 holds
  // it in the middle of the wall. Every loan wagon needs a coal wagon, and every coal wagon another loan.
  const automaton=function* (wall,lite,load){
    add(wall,artwork(BL.pokerViaductArt,11.18,5.37,lite?768:1248,lite?512:832,"#123039"),0,2.94,.116);
    const track=[],round=[];
    for(const y of [.15,.24,1.365,1.431,5.64])track.push(box(0,y,.176,11.43,.047,.155,gold));
    track.push(box(0,.083,.189,11.43,.154,.217,patina));
    for(const s of [-1,1]){
      const x=s*5.001;
      track.push(box(x,1.775,.402,1.38,1.01,.152,iron),box(x,1.746,.482,1.24,.81,.044,patina));
      for(const y of [1.27,2.24])track.push(box(x,y,.479,1.52,.096,.098,brass));
      for(let j=-2;j<=2;j++){
        track.push(box(x+j*.217,1.763,.518,.138,.677-.099*Math.abs(j),.035,iron),
          box(x+j*.217,1.763,.539,.041,.49-.105*Math.abs(j),.012,edge,.73));
      }
      round.push(flange(s*3.53,4.34,.166,.967,.041,brass));
    }
    add(wall,casting(round,track));yield;
    const stock=[];
    for(let j=0;j<2;j++){
      const parts=[box(0,.109,0,.644,.046,.118,brass)];
      for(const x of [-.211,.211]){
        parts.push(R.ring(x,.065,.062,.056,.017,edge),box(x,.067,.083,.054,.032,.018,copper));
      }
      if(j){
        parts.push(box(0,.211,0,.612,.173,.095,R.blue),box(0,.311,0,.653,.032,.13,gold));
        for(let k=-2;k<=2;k++)parts.push(box(k*.112,.219,.057,.077,.106,.025,"#ffde88",1));
      }else{
        parts.push(box(-.172,.222,0,.207,.204,.109,R.red),box(-.166,.342,0,.265,.041,.142,gold),
          box(-.173,.243,.062,.118,.104,.014,cream,1),box(.104,.188,0,.385,.136,.128,patina),
          box(.207,.308,0,.055,.145,.103,iron),box(.208,.382,0,.099,.034,.113,edge),
          box(.307,.224,.04,.052,.077,.071,"#fff6be",1));
        for(let k=0;k<4;k++)parts.push(box(.012+k*.076,.197,.066,.019,.12,.018,gold));
      }
      stock.push(R.mesh(...parts));
    }
    const train=[];
    const wagon=(...parts)=>R.mesh(box(0,.109,0,.644,.046,.118,brass),R.ring(-.211,.065,.062,.056,.017,edge),R.ring(.211,.065,.062,.056,.017,edge),...parts);
    const loan=wagon(box(0,.232,0,.58,.2,.12,"#c33322",.7),box(0,.232,.062,.3,.11,.012,cream,1)),coal=wagon(box(0,.19,0,.6,.12,.13,iron),
      box(-.14,.28,0,.24,.09,.11,"#0b0c10",.1),box(.12,.3,0,.28,.13,.11,"#0b0c10",.1));
    for(let i=0;i<30;i++)train.push(add(wall,i>4?i%2?loan:coal:stock[i?1:0],0,1.451,.258));
    return t=>{
      const age=load.age,lead=age<0?t%30*.68:8.6+age*.9;
      for(let i=0;i<train.length;i++){
        const x=lead+20.4-i*.675,n=train[i];
        n.position.x=(age<0?x-10.2:x)%20.4-10.2;
        // Wagons join from the left. Until the engine comes round again nothing can be ahead of it.
        n.visible=Math.abs(n.position.x)<4.95 && (i<5 || age>0 && lead>i*.675);
      }
    };
  };
  // Leaded half-moons fill just the heads of the arcades. The valley
  // and the passing trains remain visible at seated and walking height.
  const lunette=()=>panel(5.58,2.38,672,288,(c,w,h)=>{
    c.translate(w/2,h);c.scale(1,h*2/w);
    c.beginPath();c.arc(0,0,335,pi,tau);c.clip();
    const blue=c.createLinearGradient(0,-336,0,0);
    blue.addColorStop(0,"#131327");blue.addColorStop(.53,"#123455");blue.addColorStop(1,"#15938e");
    c.fillStyle=blue;c.fillRect(-336,-336,672,336);
    const rng=BL.math.mulberry32(1701);
    for(let k=0;k<850;k++){
      const x=(rng()-.5)*668,y=-rng()*332,r=rng()**4*2.4+.5;
      c.fillStyle=k%4?"#ffedb3ae":"#9acacbe8";c.fillRect(x,y,r,r);
    }
    for(const r of [94,102,137,238,249,303,312,331]){
      c.strokeStyle=r===303?"#c49253":"#f2ca7d";c.lineWidth=r===303?6:1.6;
      c.beginPath();c.arc(0,0,r,pi,tau);c.stroke();
    }
    c.save();
    for(let k=-6;k<=6;k++){
      c.save();c.rotate(k*pi/14);
      c.fillStyle="#b68e50";c.fillRect(-1.2,-330,2.4,230);
      c.fillStyle=k%2?"#8cded9":"#ffdc80";
      c.beginPath();c.moveTo(0,-299);c.lineTo(9,-273);c.lineTo(0,-253);c.lineTo(-9,-273);c.closePath();c.fill();
      c.translate(0,k%2?-179:-210);
      c.beginPath();
      for(let j=0;j<16;j++){
        const r=j%2?5:j%4?13:23;
        c.lineTo(r*Math.sin(j*pi/8),r*Math.cos(j*pi/8));
      }
      c.closePath();c.fillStyle="#fff3ae";c.fill();c.restore();
    }
    c.restore();
    for(let j=0;j<2;j++){
      c.fillStyle=j?"#fbd078":"#72502d";c.beginPath();c.arc(0,0,90-6*j,pi,tau);c.fill();
    }
    c.fillStyle="#2e3543";c.fillRect(-336,-9,672,9);c.fillStyle=gold;c.fillRect(-336,-8,672,4);
  },true);
  // Small indoor palms in fluted brass urns. Each frond bends over a
  // raised midrib. All six castings and crowns share a single mesh.
  const palm=()=>{
    const leaves=M.geometry(),rng=BL.math.mulberry32(1898),pot=[],trim=[];
    pot.push(lathe(0,0,0,[[.31,0],[.32,.079],[.196,.16],[.175,.243],[.293,.35],[.366,.686],[.354,.735],[0,.735]],patina,16));
    for(const [y,r] of [[.03,.324],[.172,.215],[.359,.304],[.657,.373],[.741,.399]])
      pot.push(lathe(0,y,0,[[r-.029,0],[r,.009],[r,.038],[r-.029,.05]],brass,16));
    for(let j=0;j<16;j++){
      const a=j*pi/8,x=Math.cos(a),z=Math.sin(a);
      trim.push(beam(.291*x,.34,.291*z,.354*x,.697,.354*z,.023,gold));
    }
    for(let j=0;j<25;j++){
      const a=j*2.4,x=Math.sin(a),z=Math.cos(a),r=.28+rng()*.531,h=(1-r)*1.8+rng()*.39;
      const color=BL.math.hexToRgb(["#487949","#3b603f","#257453","#95a958","#2d5845"][j%5]);
      const dark=color.map(n=>Math.round(n*.62));
      for(let k=0;k<=7;k++){
        const u=k/7,b=r*u,y=.74+h*u+.62*Math.sin(u*2.95),w=.104*Math.sin(u*pi)**.7;
        const v=M.pushVert(leaves,b*x-w*z,y-w*.42,b*z+w*x);
        M.pushVert(leaves,b*x,y,b*z);M.pushVert(leaves,b*x+w*z,y-w*.42,b*z-w*x);
        if(k)for(let m=v;m<v+2;m++){
          const face=[m-3,m-2,m+1,m];
          M.face(leaves,face,m===v?dark:color,{emissive:.43});M.face(leaves,face.slice().reverse(),m===v?color:dark,{emissive:.37});
        }
      }
    }
    return casting(pot,[leaves,...trim],.24);
  };
  const galleryLights=function* (root,lite){
    const stars=lunette(),plant=palm();
    delete stars.imageSurface.blend;
    const bead=R.mesh(box(0,3.033,0,5.67,.069,.129,brass),box(0,2.969,0,5.56,.036,.108,cream,.91));
    yield;
    for(const s of [-1,1]){
      for(const z of [-3,4,...R.waiting]){
        if(s<0 && z===4)continue; // The entrance clock fills this arch.
        const x=8+s*(R.hallWidth(z)-.035),width=z===-3?8/6:1;
        add(root,stars,x,4.214+R.clerestory,z,-s*pi/2).scale.x=width;
        add(root,bead,x,R.clerestory,z,-s*pi/2).scale.x=width;
      }
      for(const z of [7.61,13,19,25,31,37])add(root,plant,8+s*(R.hallWidth(z)-.89),0,z).rotation.y=z*s;
    }
    // The interior sky is lined with sapphire and turquoise leadwork
    // between the ribs. Keep the centre transparent to the moving heavens.
    const vault=M.geometry(),rng=BL.math.mulberry32(210000);
    for(const s of [-1,1])for(let k=0;k<5;k++){
      const a=k*pi/20,b=(k+1)*pi/20;
      for(let j=0;j<6;j++){
        const z=j-3;
        const start=M.pushVert(vault,s*5.632*Math.cos(a),5.72+5.632*Math.sin(a),z);
        M.pushVert(vault,s*5.632*Math.cos(b),5.72+5.632*Math.sin(b),z);
        M.pushVert(vault,s*5.632*Math.cos(b),5.72+5.632*Math.sin(b),z+1);
        M.pushVert(vault,s*5.632*Math.cos(a),5.72+5.632*Math.sin(a),z+1);
        M.pushVert(vault,s*5.604*Math.cos((b+a)/2),5.72+5.604*Math.sin((b+a)/2),z+.5);
        for(let d=0;d<4;d++){
          const color=[13,32+Math.round(46*rng())+k*7,63+Math.round(49*rng())],ids=[start+d,start+(d+1)%4,start+4];
          M.face(vault,ids,color,{emissive:.63});M.face(vault,ids.slice().reverse(),color,{emissive:.43});
        }
      }
    }
    const facets=R.mesh(vault);
    const lamps=[];
    for(const s of [-1,1])for(let j=0;j<=10;j++){
      const a=(j+.5)*pi/22,x=5.07*Math.cos(a),y=5.72+5.07*Math.sin(a);
      lamps.push(box(s*x,y,0,.075,.081,.24,cream,1));
    }
    const necklace=R.mesh(...lamps);
    for(let i=0;i<R.hallBays.length;i++){
      const z=R.hallBays[i],next=R.hallBays[i+1];
      const arch=span(root,z);
      if(next)add(arch,facets,0,0,(next-z)*.5).scale.z=(next-z)/6;
      if(!lite)add(arch,necklace).glow=1.4;
    }
  };
  // A lattice girder in two planes, with a gilded inner chord. All the
  // vertical loads come down at the perimeter, leaving a column-free floor.
  const span=(root,z)=>{
    const scale=R.hallWidth(z)/5.74;
    const arch=add(root,null,8,R.clerestory+5.72*(1-scale),z);
    arch.scale.x=arch.scale.y=scale;return arch;
  };
  // One clear span in front of the ticket hall and another at the seats.
  // The short upper posts carry the original fanlights off the box girder.
  const viewingSpan=length=>{
    const frame=[],ornaments=[],half=length/2,y=R.clerestory+2.78;
    frame.push(box(0,y,0,length,.43,.37,patina),box(0,y-.25,0,length,.11,.54,iron),
      box(0,y+.22,0,length,.094,.54,brass),box(0,y-.32,0,length,.047,.46,edge,.82));
    for(const side of [-1,1]){
      for(const front of [-1,1])for(const dy of [-.15,.143])
        frame.push(box(0,y+dy,front*.193,length,.033,.039,gold));
      // Rolled iron knees and a brass return at the spring of each arch.
      const point=(j,r)=>[side*(half-3.72+3.72*r*Math.sin(j*pi/24)),y-3.18+2.9*r*Math.cos(j*pi/24)];
      for(let i=0;i<12;i++){
        for(const scale of [1,.92]){
          const [x,a]=point(i,scale),[u,b]=point(i+1,scale);
          frame.push(beam(x,a,0,u,b,0,scale===1?.19:.073,scale===1?patina:gold));
        }
      }
      for(let i=0;i<3;i++){
        const r=.68-.21*i;
        ornaments.push(scroll(side*(half-.87-i*.87),y-.45-r,0,r,r,side));
      }
      for(let i=0;i<length;i++){
        const x=side*(.25+i*.5);
        for(const front of [-1,1])frame.push(box(x,y,front*.199,.064,.067,.044,i%4?brass:cream,i%4?.44:1));
      }
    }
    return casting(ornaments,frame);
  };
  // The trillion drop, the little train's lever and the newspaper rack. What stands still is one mesh.
  const waitingRoom=function* (root,load){
    const parts=[],spots=R.diversions.map(q=>add(root,null,q.x,0,q.z,q.x<8?pi-.9:.9-pi));
    const fixed=(i,...list)=>{
      const n=spots[i];
      for(const g of list)parts.push(M.moved(M.turnedY(g,n.rotation.y),n.position.x,0,n.position.z));
    };
    fixed(0,box(0,.21,0,.98,.42,.72,R.wood),box(0,.43,0,1.04,.04,.78,gold),box(0,.03,0,1.06,.06,.8,copper),box(0,.95,-.3,.86,1,.04,"#0d1b20"),
      box(0,1.47,0,1,.08,.74,copper),box(0,1.36,0,.22,.16,.22,gold),box(0,1.73,0,1.02,.4,.06,gold),box(.57,.86,.3,.16,.16,.16,iron));
    for(const s of [-1,1])for(const z of [-.31,.31])fixed(0,box(s*.45,.95,z,.05,1,.05,gold));
    // Each mark up the back is ten trillion dollars.
    for(let j=1;j<4;j++)fixed(0,box(0,.45+.88*j*10000/BL.pokerLedger.debt,-.275,.82,.014,.012,cream,1));
    fixed(1,box(0,.46,0,.48,.88,.38,R.wood),box(0,.91,0,.58,.05,.48,gold),box(0,.03,0,.58,.06,.48,copper),box(0,.62,.2,.42,.22,.03,"#1b3030"),
      M.moved(R.carving("LOAD",R.signCell("LOAD",.42,.2),"#ffdfa0"),0,.62,.2));
    for(const s of [-1,1])fixed(2,box(s*.71,.82,0,.06,1.64,.06,copper),box(s*.71,.03,0,.09,.06,.52,copper),box(s*.71,1.66,0,.1,.06,.1,gold));
    fixed(2,box(0,.98,-.02,1.38,1.04,.03,R.wood),box(0,1.55,0,1.46,.045,.045,gold),box(0,.42,0,1.46,.045,.045,gold));
    const ink="#282126";
    add(spots[2],panel(1.32,.98,1100,816,(c,W,H)=>{
      c.fillStyle="#14272b";c.fillRect(0,0,W,H);
      const paper=(x,name,date,lines,by,art)=>{
        c.save();c.translate(x,0);c.fillStyle="#ffebc5";c.fillRect(-258,16,516,H-32);c.fillStyle=ink;c.textAlign="center";
        c.font="bold 50px Georgia,serif";c.fillText(name,0,92,476);c.fillRect(-236,112,472,5);c.fillRect(-236,122,472,2);
        c.font="bold 27px monospace";c.fillText(date,0,164);c.font="bold 66px Georgia,serif";
        lines.forEach((line,i)=>c.fillText(line,0,264+i*82,470));
        c.font="bold 32px monospace";c.fillText(by,0,524);c.fillRect(-236,556,472,3);c.fillRect(-236,772,472,3);art();c.restore();
      };
      paper(280,"The Night Edition","8 SEPTEMBER 2024",["Why Nothing","Stops This","Fiscal Train"],"LYN ALDEN",()=>{c.translate(-236,622);c.scale(.98,1.3);R.vignette(c,4);});
      paper(820,"The Morning Edition","DECEMBER 2026",["The Train","Has Stopped","Before"],"THE OTHER SIDE",()=>{
        c.save();c.beginPath();c.rect(-236,560,472,172);c.clip();c.fillStyle="#d5722c";
        for(let j=0;j<=12;j++){c.save();c.translate(0,732);c.rotate((j-6)*pi/13);c.fillRect(-5,-178,10,82);c.restore();}
        c.beginPath();c.arc(0,732,78,pi,2*pi);c.fill();c.restore();c.fillStyle=ink;c.fillRect(-236,732,472,6);
        for(let j=-8;j<=8;j++)c.fillRect(j*28-5,738,10,14);
      });
    },false,1),0,.985,.012);
    add(root,R.mesh(...parts));yield;
    const discs=[],drop=spots[0],handle=R.mesh(box(0,.17,0,.045,.34,.045,edge),box(0,.39,0,.12,.12,.12,"#e0452e",.9));
    for(let j=0;j<24;j++)discs.push(R.drum((j%6-2.5)*.128,0,(Math.floor(j/6)-1.5)*.13,.062,.985+.015*(j*5%3),j%3?gold:"#e9bd5c"));
    const heap=add(drop,R.mesh(...discs),0,.45),levers=[add(drop,handle,.57,.9,.3),add(spots[1],handle,0,.93)],coins=[],coin=R.mesh(R.drum(0,0,0,.055,.02,gold,.8));
    for(let j=0;j<9;j++){const n=add(drop,coin);n.visible=false;coins.push(n);}
    const sign=R.board(drop,0,1.73,.035,0,.96,.34,"$1 MILLION","EVERY SECOND");
    heap.visible=false;
    return {
      load(age){load.age=age;},
      sign,
      heap(bn){heap.visible=bn>0;heap.scale.y=.88*bn/BL.pokerLedger.debt;},
      // Coins from the spout while `t` runs, or none at -1. `pull` throws that piece's lever, 0 to 1.
      play(t,i,pull){
        for(let j=0;j<coins.length;j++){
          const n=coins[j],u=(t*1.9+j/coins.length)%1,low=.46+heap.scale.y;
          n.visible=t>=0 && 1.28-u*u*.9>low;
          n.position.x=.05*Math.sin(j*2.4);n.position.z=.05*Math.cos(j*2.4);n.position.y=1.28-u*u*.9;n.rotation.x=u*9+j;
        }
        for(let j=0;j<2;j++)levers[j].rotation.x=j===i?1.1*pull-.5:-.5;
      }
    };
  };
  const concourse=function* (root,lite){
    const piers=BL.pokerMarble.column({h:5.72+R.clerestory,r:.38}),web=[],curl=[];
    for(let j=0;j<24;j++){
      const a=j*pi/24,b=a+pi/24;
      for(const r of [5.11,5.66]){
        const x=r*Math.cos(a),y=5.72+r*Math.sin(a),u=r*Math.cos(b),v=5.72+r*Math.sin(b);
        web.push(beam(x,y,0,u,v,0,.179,r<5.2?patina:iron));
        for(const s of [-1,1])web.push(beam(x,y,s*.105,u,v,s*.105,.049,gold,.49));
      }
      const q=j%2?5.12:5.66;
      web.push(beam(q*Math.cos(a),5.72+q*Math.sin(a),0,(10.78-q)*Math.cos(b),5.72+(10.78-q)*Math.sin(b),0,.066,brass));
    }
    for(const side of [-1,1]){
      curl.push(scroll(4.87*side,5.45,0,.72,.69,side),scroll(4.05*side,6.11,0,.52,.51,-side),
        scroll(5.2*side,4.47,0,.38,.45,-side));
      web.push(beam(5.74*side,3.51,0,3.29*side,6.52,0,.139,patina),
        beam(3.29*side,6.52,0,4.41*side,8.29,0,.09,gold));
      for(let j=0;j<3;j++)curl.push(flange(side*(3.85+j*.473),6.77+j*.12,0,.197+j*.059,.029,edge,16));
    }
    const truss=casting(curl,web,.59);yield;
    const arcade=[],scrolls=[];
    for(const side of [-1,1]){
      scrolls.push(scroll(side*2.31,4.56,0,.51,.51,side),scroll(side*1.55,5.19,0,.29,.28,-side));
      for(let j=0;j<10;j++){
        const a=j*pi/20,b=a+pi/20;
        for(const r of [2.82,2.97])arcade.push(beam(side*r*Math.cos(a),3.01+2.43*Math.sin(a),0,
          side*r*Math.cos(b),3.01+2.43*Math.sin(b),0,r<2.9?.113:.047,r<2.9?patina:gold));
      }
    }
    for(const y of [5.61,5.83])arcade.push(box(0,y,0,6,.108,.35,gold),box(0,y-.1,0,6,.125,.29,iron));
    const lintel=casting(scrolls,arcade),light=R.mesh(BL.pokerTerrace.terraceLamp(0,0,0));
    const glow=R.spill(2.17,2.8),pool=R.spill(7,7);glow.imageSurface.blend="add";
    const stanchion=R.mesh(box(0,4.31,0,.23,2.78,.23,patina),box(0,4.31,0,.29,2.74,.072,brass),
      box(0,3.13,0,.38,.16,.36,edge),box(0,5.53,0,.43,.21,.41,brass));
    for(const [a,b] of [[-7,19],[19,43]]){
      const girder=viewingSpan(b-a),w=R.hallWidth(a);
      for(const s of [-1,1])add(root,girder,8+s*w,0,(a+b)/2,pi/2);
      // Open transoms tie the ends of the hall back to the higher spring line.
      const end=a<0?a:b,braces=[],high=5.72+R.clerestory;
      for(const y of [5.72,high])braces.push(box(0,y,0,2*w,.16,.35,patina),box(0,y-.11,0,2*w,.055,.39,gold));
      for(let i=-3;i<=3;i++){
        const x=w*i/3;
        braces.push(box(x,(high+5.72)/2,0,.117,R.clerestory,.16,brass));
        if(i<3)braces.push(beam(x,i%2?5.72:high,0,x+w/3,i%2?high:5.72,0,.078,patina));
      }
      add(root,R.mesh(...braces),8,0,end);
      yield;
    }
    for(let i=0;i<R.hallBays.length;i++){
      const z=R.hallBays[i],next=R.hallBays[i+1];
      add(span(root,z),truss);
      // Support both sets of arches where the waiting hall opens out.
      if(z===19){
        add(root,truss,8,R.clerestory,z);
        for(const s of [-1,1]){
          add(root,piers,8+s*5.74,0,z);
          add(root,R.mesh(box(0,5.72+R.clerestory,0,2,.34,.42,iron)),8+s*6.7,0,z);
        }
      }
      for(const s of [-1,1]){
        const x=8+s*R.hallWidth(z);
        if(z===-7 || z===19 || z===43){
          add(root,piers,x,0,z);
          add(root,light,x-s*.48,2.52,z);
          if(!lite)add(root,glow,x-s*.71,2.82,z,-s*pi/2);
        }else add(root,stanchion,x,R.clerestory,z);
        if(next)add(root,lintel,x,R.clerestory,(z+next)/2,pi/2).scale.x=(next-z)/6;
      }
    }
    yield;
    yield* galleryLights(root,lite);yield;
    const crown=yield* gasolier(lite);
    for(const z of [-3,4,13,25,37]){
      const lift=R.clerestory+(z>=19?1.92:0);
      for(const g of crown)add(root,g,8,6.92+lift,z);
      if(!lite){
        R.floorPanel(root,pool,8,.059,z);
        for(const s of [-1,1])add(root,glow,8,6.53+lift,z+s*.72,s>0?0:pi).scale.x=1.56;
      }
    }
    // A terminal clock facing the waiting room. The rings and toothed
    // wheels sit out from the sunburst, so they have parallax from the door.
    const wall=add(root,null,8,0,42.85,pi),rays=[],rim=[];
    const backdrop=fanlight();
    const fan=add(wall,backdrop,0,9.44+R.clerestory,.028);
    fan.scale.x=fan.scale.y=3.32;
    rays.push(box(0,2.86,0,15.3,5.72,.19,"#102c30"));
    // Matching brass pilasters flank the moving mosaic in the wide bay.
    for(const s of [-1,1]){
      const x=s*6.54;
      rays.push(box(x,2.88,.141,1.56,5.53,.087,patina));
      for(const offset of [-.77,-.66,.66,.77])rays.push(box(x+offset,2.88,.213,.041,5.51,.101,brass));
      for(let j=0;j<4;j++){
        const y=.84+1.33*j;
        for(const u of [-1,1])for(const v of [-1,1])rays.push(beam(x+.58*u,y,.227,x,y+v*.64,.227,.052,gold));
        rim.push(flange(x,y,.254,.29,.031,edge),pin(x,y,.242,.13));
      }
    }
    const load={age:-1},traverse=yield* automaton(wall,lite,load);
    for(let j=0;j<48;j++){
      const a=j*pi/24,x=Math.cos(a),y=Math.sin(a),r=j%2?2.44:2.64;
      rays.push(beam(1.87*x,4.75+1.87*y,.23,r*x,4.75+r*y,.23,j%2?.043:.113,j%2?edge:brass));
    }
    for(const r of [1.84,1.94,2.17])rim.push(flange(0,4.75,.31,r,r<1.9?.094:.039,brass,48));
    add(wall,casting(rim,rays));yield;
    add(wall,R.medal(3.59,true),0,4.75,.34).glow=.78;
    const hands=[];
    for(const [length,width,color] of [[.98,.098,iron],[1.46,.051,iron],[1.58,.029,R.red]]){
      hands.push(add(wall,R.mesh(box(0,length*.39,0,width,length*1.22,.035,color)),0,4.75,.381+hands.length*.044));
    }
    add(wall,casting([pin(0,4.75,.48,.128,brass)]));
    const gear=wheel(.83,36,copper,lite),pair=[];
    for(const s of [-1,1]){
      pair.push(add(wall,gear,s*3.53,4.34,.26));
    }
    yield;
    const pointers=yield* ticketFront(root,lite,hands);
    const seats=R.bench(),tables=R.readingTable(),shade=R.seatShade();
    for(const seat of R.stationSeats){
      const x=seat.x+seat.side*.12;
      add(root,seats,x,0,seat.z,seat.side>0?0:pi);
      if(!lite)R.floorPanel(root,shade,x,.022,seat.z);
    }
    for(const side of [-1,1])for(const z of R.waiting)
      add(root,tables,8+side*(R.hallWidth(z)-.91),0,z,side>0?0:pi);
    const rug=R.carpet(3.48,6);
    for(const z of R.waiting)R.floorPanel(root,rug,8,.033,z);
    const compass=R.medal(4.21,false,false);
    R.floorPanel(root,compass,8,.052,4);
    const waiting=yield* waitingRoom(root,load);waiting.play(-1,-1,0);
    return {waiting,tick(t,clock){
      for(let i=0;i<3;i++)pointers[i].rotation.z=hands[i].rotation.z=clock[i].rotation.z;
      traverse(t);
      pair[0].rotation.z=t*.083;pair[1].rotation.z=-t*.083;
    }};
  };
  // The sprung canopy spans one bay. Both sides of the glass use the
  // terrace's grazing reflection, while the tracery is solid and throws
  // a second, narrower line of highlights inside the structural ribs.
  const canopy=function* (root,lite){
    const glass=M.geometry(),lead=M.geometry(),bars=[],rope=[],r=4.83,h=4.65,d=6.3,n=lite?12:20;
    const color=BL.math.hexToRgb("#84b2af"),gilt=BL.math.hexToRgb("#ce9657");
    // Two-sided ribbons follow the pane tangent. Only the structural
    // spars need solid beams. Keep the thin leading off the glass plane.
    const strip=(x,y,z,u,v,w)=>{
      const a=M.pushVert(lead,x,y,z-.016);
      M.pushVert(lead,x,y,z+.016);M.pushVert(lead,u,v,w+.016);M.pushVert(lead,u,v,w-.016);
      M.face(lead,[a,a+1,a+2,a+3],gilt,{emissive:.45});
      M.face(lead,[a+3,a+2,a+1,a],gilt,{emissive:.45});
    };
    for(let j=0;j<=n;j++){
      const a=j*pi/n,b=(j+1)*pi/n,x=r*Math.cos(a),y=r*Math.sin(a);
      bars.push(box(x,h+y,d/2,.062,.071,d,j%2?brass:iron,.29));
      if(j===n)break;
      const u=r*Math.cos(b),v=r*Math.sin(b);
      const ids=[M.pushVert(glass,x,h+y,0),M.pushVert(glass,x,h+y,d),
        M.pushVert(glass,u,h+v,d),M.pushVert(glass,u,h+v,0)];
      M.face(glass,ids,color);M.face(glass,ids.slice().reverse(),color);
      for(let k=0;k<4;k++){
        const z=k*d/4;
        bars.push(beam(x,h+y,z,u,h+v,z,.037,brass,.3));
        if(!lite){
          const m=(x+u)*.497,l=h+(y+v)*.497;
          const left=x*.994,right=u*.994,low=h+y*.994,high=h+v*.994;
          strip(left,low,z+d/8,m,l,z);strip(m,l,z,right,high,z+d/8);
          strip(left,low,z+d/8,m,l,z+d/4);strip(m,l,z+d/4,right,high,z+d/8);
          if(j===2 || j===n-3 || j===n/2-1 || j===n/2){
            const q=M.pushVert(lead,left,low,z+d/8);
            M.pushVert(lead,m,l,z);M.pushVert(lead,right,high,z+d/8);M.pushVert(lead,m,l,z+d/4);
            const tint=k%2?[27,92,98]:[18,61,79];
            M.face(lead,[q,q+1,q+2,q+3],tint,{emissive:.68});
            M.face(lead,[q+3,q+2,q+1,q],tint,{emissive:.68});
          }
        }
      }
    }
    const panes=BL.pokerVault.glaze(glass,.57),frame=R.mesh(lead,...bars);
    frame.tintedMetal=.69;yield;
    const trim=[];
    for(const s of [-1,1]){
      rope.push(scroll(s*4.203,4.726,-.176,.583,.518,s),scroll(s*3.34,5.03,-.188,.419,.378,-s),
        scroll(s*4.438,3.699,-.153,.341,.543,s),flange(s*2.41,6.97,-.173,.51,.029,brass));
      for(let j=0;j<7;j++){
        const t=j/6;
        trim.push(beam(s*(3.12+1.69*t),5.28-.97*t,-.061,s*(3.12+1.69*t),6.823-1.18*t*t-.796*t,-.061,.038,brass,.32));
      }
      for(let j=0;j<10;j++){
        const a=j*pi/20;
        rope.push(pin(s*4.336*Math.cos(a),h+4.336*Math.sin(a),.059,.064,edge));
      }
      trim.push(beam(s*4.91,3.27,0,s*3.026,5.211,0,.126,brass,.34));
      // Four parallel service pipes with alternating collars.
      for(let k=0;k<4;k++){
        const x=s*(4.709-.134*k),y=4.68+.267*k;
        rope.push(spindle(x,y,0,[[.083,0],[.083,d]],k%2?patina:copper,10));
        for(let j=0;j<3;j++)rope.push(spindle(x,y,.5+j*2.1,[[.084,0],[.111,.014],[.111,.09],[.084,.106]],brass,8));
      }
    }
    const fill=casting(rope,trim);yield;
    if(!lite){
      const amber=shaft(6.46,.24,.163,"#ffb553",.022);
      const light=R.spill(3.25,4.7);light.imageSurface.blend="add";
      for(let j=0;j<6;j++){
        const z=4+j*4.55;
        add(root,amber,32,5.47,z).rotation.z=-pi/2;
        R.floorPanel(root,light,32,.061,z);
      }
    }
    for(let j=0;j<6;j++){
      const z=.4+j*d;
      add(root,frame,32,0,z);add(root,fill,32,0,z);
      if(!lite)add(root,panes,32,0,z);
    }
    // The station roof springs from the capitals, well above the track.
    for(let i=1;i<R.hallBays.length;i++){
      const z=R.hallBays[i-1],bay=add(root,null,8,R.clerestory+5.72-h*R.hallWidth(z)/r,z);
      bay.scale.x=bay.scale.y=R.hallWidth(z)/r;bay.scale.z=(R.hallBays[i]-z)/d;
      add(bay,frame);if(!lite)add(bay,panes);
    }
    const {tick,waiting}=yield* concourse(root,lite);
    // A pair of suspended geared regulators flanks each dial. Brass bezels
    // sit in front of the console at its ends, clear of the printed legends.
    const balance=wheel(.328,20,brass,lite),rotors=[],round=[],stand=[];
    for(const s of [-1,1]){
      round.push(lathe(s*1.177,.144,.123,[[.125,0],[.146,.056],[.127,.149],[.062,.21],[.062,.546],[.147,.59],[.144,.646]],copper,12),
        flange(s*.782,.472,.158,.394,.029,patina,24),pin(s*.782,.472,.267,.054),
        scroll(s*.682,1.791,.147,.299,.119,s));
      for(let k=0;k<4;k++)round.push(pin(s*1.425,.301+k*.396,.153,.039));
      stand.push(box(s*.782,.472,.038,.804,.699,.113,ebony,.21));
    }
    const surround=casting(round,stand);
    for(let j=0;j<5;j++){
      const desk=add(root,surround,36.49,0,3.4+j*6.3,-pi/2);
      for(const s of [-1,1])rotors.push(add(desk,balance,s*.782,.472,.193));
    }
    yield;
    const body=[],pins=[];
    for(const y of [-.68,.68]){
      body.push(lathe(0,y,0,[[.76,-.049],[.891,-.025],[.901,.034],[.745,.073]],brass,24));
      for(let j=0;j<12;j++){
        const a=j*pi/6,x=.826*Math.cos(a),z=.826*Math.sin(a);
        if(y<0)pins.push(beam(x,y,z,x*.59,-.968,z*.59,.024,gold,.39),
          box(x*.58,-1.019,z*.58,.046,.157,.046,cream,.89));
        else pins.push(beam(x,y,z,x*.16,1.19,z*.16,.027,brass,.42));
      }
    }
    body.push(lathe(0,-1.218,0,[[0,0],[.101,.146],[.21,.168],[.19,.22],[.126,.315],[.33,.405]],brass,16));
    const crown=casting(body,pins,.44);yield;
    return {crown,tick,waiting,turn(t,phase){
      for(let i=0;i<rotors.length;i++){
        const a=t*(.545+(i>>1)*.125)+phase*2.6;
        rotors[i].rotation.z=i%2?-a:a;
      }
    }};
  };
  const cab=function* (root){
    const round=[],trim=[];
    // The pressure manifold turns up the side walls and folds back above the
    // gauges. Telescoping collars and stopcocks break the lengths of copper.
    for(const s of [-1,1])for(let j=0;j<3;j++){
      const x=s*(1.721+j*.263),h=2.284+j*.264,z=-4.571+j*.038;
      round.push(lathe(x,.077,z,[[.125,0],[.126,.162],[.084,.223],[.084,h-.33]],j===1?brass:copper,12),
        M.tube({rings:9,segments:8,radius:()=>.084,path:t=>({x:x-s*.256*(1-Math.cos(t*pi/2)),y:h-.256+.256*Math.sin(t*pi/2),z}),colorFn:()=>j===1?brass:copper,emissive:.28}));
      trim.push(beam(x-s*.256,h,z,s*1.119,h,z,.135,brass,.25));
      for(const y of [.35,1.43,h-.481])round.push(lathe(x,y,z,[[.085,0],[.126,.021],[.126,.047],[.111,.049],[.111,.108],[.131,.117],[.13,.142],[.085,.152]],brass,10));
    }
    add(root,casting(round,trim));yield;
    const rims=[],pins=[];
    for(let j=-1;j<=1;j++){
      const x=j*.84;
      rims.push(spindle(x,1.68,-4.243,[[.381,0],[.414,.042],[.412,.102],[.385,.141],[.364,.141],[.353,.089]],brass,36),
        flange(x,1.68,-4.097,.375,.018,edge),flange(x,1.68,-4.138,.417,.021,copper));
      for(let k=0;k<8;k++){
        const a=(k+.5)*pi/4;
        rims.push(pin(x+.392*Math.sin(a),1.68+.392*Math.cos(a),-4.105,.012));
      }
    }
    for(const s of [-1,1]){
      rims.push(lathe(1.36*s,1.001,-4.144,[[.095,0],[.108,.087],[.062,.148],[.062,.84],[.098,.881],[.096,.983]],brass,16),
        flange(s*1.504,1.293,-4.026,.206,.029,copper,20),pin(s*1.504,1.293,-4.041,.061));
      for(let k=0;k<3;k++)pins.push(M.moved(M.turnedZ(box(0,0,0,.396,.028,.031,copper,.38),k*pi/3),s*1.504,1.293,-4.027));
      for(let k=0;k<9;k++)pins.push(box(s*1.349,1.196+k*.066,-4.075,.083,.019,.027,k%3?edge:cream,.68));
    }
    // The test cocks and engraved pressure scales sit just beneath the dials.
    pins.push(box(0,1.127,-4.152,2.52,.252,.029,patina),box(0,1.011,-4.121,2.58,.023,.026,brass));
    for(let j=-1;j<=1;j++){
      const x=j*.84;
      for(const s of [-1,1]){
        rims.push(pin(x+s*.363,1.125,-4.13,.025));
        for(let k=0;k<9;k++)pins.push(box(x+s*(.126+k*.022),1.128,-4.123,.009,k%4?.042:.088,.014,edge));
      }
      rims.push(flange(x,1.125,-4.116,.071,.015,brass,16),pin(x,1.125,-4.121,.049));
    }
    add(root,casting(rims,pins));yield;
    const plinth=[lathe(0,.946,-3.13,[[.237,0],[.224,.044],[.203,.082],[.168,.144],[0,.152]],iron,18),
      flange(0,1.082,-3.016,.096,.019,brass,20),pin(0,1.082,-3.012,.062)];
    for(const s of [-1,1]){
      for(let j=0;j<8;j++)plinth.push(pin(s*(.089+j*.139),.904,-2.779,.026));
      plinth.push(scroll(.987*s,.474,-2.738,.178,.348,s),flange(s*.975,.47,-2.743,.112,.017,brass,16));
    }
    add(root,casting(plinth));yield;
  };
  // The last coach. The fixed annulus counts halvings. The separate lamp
  // rail underneath records the visitor's ledger punches, in coach order.
  const sweep=i=>(i/33-.5)*pi*1.62;
  const regulator=function* (root,lite,stamps){
    const end=add(root,null,0,1.53,R.tailZ+7.11,pi);
    end.scale.x=end.scale.y=end.scale.z=.54;
    const backing=panel(5.78,3.72,1024,656,(c,w,h)=>{
      const rand=BL.math.mulberry32(210000);
      c.translate(w/2,h/2);
      const shade=c.createRadialGradient(0,8,72,0,30,580);
      shade.addColorStop(0,"#274041");shade.addColorStop(.52,"#1b222a");shade.addColorStop(1,"#0a0d13");
      c.fillStyle=shade;c.fillRect(-512,-328,w,h);
      for(let i=0;i<620;i++){
        const x=rand()*1024-512;
        c.fillStyle=i%3?"#08101c42":"#84503f2e";c.fillRect(x,-328,rand()*3,656);
      }
      for(const s of [-1,1]){
        c.save();c.scale(s,1);
        for(const d of [0,6,13]){
          c.strokeStyle=d===6?"#775437":"#dba967";c.lineWidth=d===6?4:1;
          c.strokeRect(241+d,-286+d,240-2*d,574-2*d);
        }
        // Etched fanlights, with an individual piece of marbled glass in each leaf.
        for(let j=0;j<3;j++){
          const x=295+65*j;
          const glass=c.createLinearGradient(x-36,0,x+32,0);
          glass.addColorStop(0,"#091821");glass.addColorStop(.42,j===1?"#697569":"#276160");glass.addColorStop(1,"#102637");
          c.fillStyle=glass;c.strokeStyle="#ac7e43";c.lineWidth=2;
          c.beginPath();c.moveTo(x,-261);c.quadraticCurveTo(x+26,-237,x+26,-210);
          c.lineTo(x+26,263);c.lineTo(x-26,263);c.lineTo(x-26,-210);c.quadraticCurveTo(x-26,-237,x,-261);c.fill();c.stroke();
          for(let k=0;k<9;k++){
            const y=k*52-204;
            c.strokeStyle="#0a161d";c.lineWidth=3;c.beginPath();c.moveTo(x,y-26);
            c.lineTo(x+25,y);c.lineTo(x,y+26);c.lineTo(x-25,y);c.closePath();c.stroke();
            c.fillStyle=k%2?"#f3c57d":"#75ada2";c.fillRect(x-2,y-2,4,4);
          }
        }
        c.restore();
      }
      for(let i=0;i<2500;i++){
        c.fillStyle=i%2?"#00000036":"#ffdfad1f";c.fillRect(rand()*1024-512,rand()*656-328,rand()*4,rand()*3);
      }
    });
    add(end,backing,0,.27,0);yield;
    const face=panel(2.57,2.57,640,640,c=>{
      c.translate(320,320);
      const circle=(r,w,col)=>{c.beginPath();c.arc(0,0,r,0,tau);c.lineWidth=w;c.strokeStyle=col;c.stroke();};
      const enamel=c.createRadialGradient(0,0,152,0,0,316);
      enamel.addColorStop(0,"#050e18");enamel.addColorStop(.56,"#133a42");enamel.addColorStop(1,"#06121c");
      c.fillStyle=enamel;c.beginPath();c.arc(0,0,318,0,tau);c.fill();
      for(const r of [191,198,222,277,303,311])circle(r,r===303?4:1.8,"#c2955b");
      c.textAlign="center";c.textBaseline="middle";c.font="bold 26px Georgia,serif";
      for(let i=0;i<=165;i++){
        c.save();c.rotate(sweep(i/5));
        const major=i%5===0;
        c.fillStyle=major?"#ffda98":"#a77c48";c.fillRect(major?-2:-1,-299,major?4:2,major?22:9);
        if(major){
          c.fillStyle=i===165?"#ffb84d":"#ffedbb";c.fillText(i/5,0,-250);
          c.beginPath();c.arc(0,-211,4,0,tau);c.fill();
        }
        c.restore();
      }
      c.fillStyle="#f8d99a";c.font="bold 22px Georgia,serif";c.fillText("HALVINGS",0,239);
      c.font="bold 16px monospace";c.fillText("210 000  BLOCKS",0,264);
    },true);
    add(end,face,0,0,.117);
    const rose=add(end,R.medal(1.54,false,false),0,0,.196);
    const bezel=[flange(0,0,.115,1.291,.052,brass,64),flange(0,0,.151,1.253,.013,edge,64),
      flange(0,0,.184,.774,.026,brass,48)],rail=[];
    for(let i=0;i<48;i++){
      const a=tau*i/48;
      bezel.push(pin(Math.cos(a)*1.297,Math.sin(a)*1.297,.155,.019));
    }
    add(end,casting(bezel));yield;
    const pointer=add(end,casting([flange(0,.832,.235,.052,.012,edge,16),pin(0,.832,.232,.046,"#ca3017")],[
      beam(-.052,1.204,.218,0,1.113,.218,.034,cream,1),beam(.052,1.204,.218,0,1.113,.218,.034,cream,1),
      beam(-.046,.844,.24,0,.977,.24,.029,cream,.95),beam(.046,.844,.24,0,.977,.24,.029,cream,.95),
      box(0,.884,.231,.037,.157,.026,"#ff7419",1)]));
    const gears=[],driver=wheel(.435,24,brass,lite),follower=wheel(.29,16,copper,lite);yield;
    const pipes=[];
    for(const s of [-1,1]){
      gears.push(add(end,driver,s*1.77,.22,.158),add(end,follower,s*2.164,-.389,.148));
      for(const x of [1.403,2.524]){
        pipes.push(lathe(s*x,-1.58,.104,[[.129,0],[.117,.25],[.073,.32],[.069,2.98],[.141,3.12],[.124,3.29]],brass,14));
        for(const y of [-1.27,-1.12,.91,1.31])pipes.push(lathe(s*x,y,.104,[[.079,0],[.104,.012],[.104,.055],[.079,.07]],edge,12));
      }
      for(let k=0;k<4;k++){
        const x=s*(1.618+k*.21),y=-.52-Math.sin(k*.69)*.46;
        pipes.push(lathe(x,-1.48,.136,[[.077,0],[.077,y+1.44],[.089,y+1.46],[.089,y+1.53],[0,y+1.53]],k%2?copper:patina,10));
        rail.push(box(x,y-.124,.215,.075,.139,.014,iron));
      }
      pipes.push(scroll(1.8*s,1.062,.14,.389,.31,s),scroll(2.19*s,.732,.148,.289,.262,-s),
        flange(2.154*s,1.167,.125,.169,.027,brass,20),pin(2.154*s,1.167,.124,.11,patina));
      rail.push(beam(1.4*s,.29,.03,2.54*s,.29,.03,.102,copper),beam(1.4*s,-.39,.03,2.54*s,-.39,.03,.084,copper));
    }
    add(end,casting(pipes,rail));yield;
    const lamps=[],sockets=[],jewel=casting([spindle(0,0,0,[[.057,0],[.057,.021],[.036,.049],[0,.052]],"#87ffda",8)],[],.14);
    for(let j=0;j<11;j++){
      const x=(j-5)*.216,y=-1.436;
      sockets.push(flange(x,y,.188,.076,.019,brass,12));
      lamps.push(add(end,jewel,x,y,.193));
    }
    add(end,casting(sockets,[box(0,-1.436,.1,2.46,.217,.133,iron),box(0,-1.553,.094,2.61,.036,.203,brass)]));
    const halo=R.spill(.36,.36),spills=[];
    for(let i=0;i<11;i++)spills.push(add(end,halo,(i-5)*.216,-1.436,.26));
    // The left train drives issuance. The right escapement circulates
    // existing value. Only a hand-wound demonstration dispenses a coin.
    const runners=[],token=R.medal(.28),fee=casting([pin(0,0,0,.106,"#70edce")],[],.16);
    for(let j=0;j<3;j++)runners.push(add(end,fee,0,0,.37));
    const last=add(end,token,-1.79,0,.39);
    // A logarithmic scale keeps the final satoshi legible. One graduation
    // goes dark per halving, while the separate fee channel keeps circulating.
    const graduations=[],pip=casting([pin(0,0,0,.032,"#ffb036")],[],.21);
    for(let j=0;j<33;j++)graduations.push(add(end,pip,-2.38+(j%3)*.094,-1.22+Math.floor(j/3)*.21,.335));
    const pool=add(end,R.spill(1.14,1.14),-1.79,-1.12,.41);
    const labels=add(end,null);
    R.board(labels,-1.92,1.17,.32,0,1.04,.331,"NEW BTC");
    R.board(labels,1.92,1.17,.32,0,1.04,.331,"FEES");
    let angle=0,setting=-1,lit=false,maskOn=0,fall=0;

    const punch=mask=>{
      lit=mask===BL.pokerExhibits.sealMask;
      maskOn=mask;
      rose.glow=lit?1:.74;
      for(let j=0;j<11;j++){
        const punched=!!(mask&(1<<j));
        spills[j].visible=punched;
        lamps[j].scale.x=lamps[j].scale.y=punched?1:.57;
      }
    };
    punch(stamps);
    return {punch,set(i){
      if(i===33 && i!==setting)fall=0;
      setting=i;
    },update(dt,t,h,calm){
      const goal=-sweep(setting<0?Math.min(33,Math.floor(h/210000)):setting);
      angle=calm?goal:BL.math.damp(angle,goal,9,dt);
      pointer.rotation.z=angle;
      for(let j=0;j<11;j++){
        const flash=calm || !lit?0:Math.max(0,1-Math.abs((t*4)%15-j-2));
        lamps[j].glow=maskOn&(1<<j)?3.2+flash*4:.09;
        spills[j].glow=.47+flash*1.5;
      }
      labels.visible=last.visible=setting>=0;
      if(setting===33)fall=calm?1:Math.min(1,fall+dt*.82);
      const progress=setting===33?fall*fall:calm?.43:(t*.63)%1;
      last.position.y=.23-1.36*progress;
      last.scale.x=last.scale.y=setting<0?1:.85+.61*(1-Math.min(32,setting)/32);
      for(let j=0;j<33;j++){
        graduations[j].visible=setting>=0;
        graduations[j].glow=j<33-setting?2.4:.065;
      }
      last.glow=setting===33?2:1.28;
      pool.visible=setting===33;pool.glow=fall*2;
      for(let j=0;j<3;j++){
        const phase=(calm?0:t*1.87)+j*tau/3,n=runners[j];
        n.visible=setting>=0;n.position.x=1.77+.341*Math.cos(phase);n.position.y=.22+.341*Math.sin(phase);
        n.glow=1.8;
      }
      const a=angle*1.25+(calm?0:t*(lit?.42:.12));
      for(let j=0;j<4;j+=2){
        if(j===0 && setting===33)continue;
        gears[j].rotation.z=a;
        gears[j+1].rotation.z=-a*1.5+pi/16;
      }
    }};
  };
  BL.pokerRailwayModels={driverRadius,trailerRadius,trailerAxle,runningGear,engine,escapement,fanlight,canopy,cab,regulator};
})();
