// Turned fittings and cast ironwork for the east pier. The metal finish uses
// the same analytic reflections as the hall roof, with no extra render pass.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,pi=Math.PI,tau=2*pi;
  const {add,box,beam,panel,iron,gold,copper,cream}=R;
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
  const fanlight=()=>panel(4.48,2.24,768,384,(c,W,H)=>{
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
  },true);
  const escapement=function* (base,clock,lite){
    const glazing=fanlight();
    // Hard silhouette writes depth before the clock face is composited.
    delete glazing.imageSurface.blend;
    add(base,glazing,0,5.216,-.052);
    const transom=add(base.parent,glazing,10,5.62,-6.71);
    transom.scale.x=1.31;transom.scale.y=.79;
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
      for(let k=0;k<4;k++)round.push(lathe(s*2.09,.37+k*.817,0,[[.25,0],[.265,.032],[.265,.083],[.249,.115]],brass,18));
      for(const y of [3.061,4.094])for(let j=0;j<9;j++)round.push(pin(s*(.124+j*.258),y,.217,.024));
      flat.push(beam(s*2.085,2.14,0,s*1.29,2.995,0,.078,brass,.28));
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

  // Each side is a slider-crank. The crosshead can move only along the guide,
  // so its stroke is set by the crankpin and the fixed length of the main rod.
  const runningGear=function* (loco,lite){
    const n=lite?16:28,throwR=.416,length=3.61,axle=1.02;
    const tyre=spindle(0,0,0,[[.76,-.091],[.884,-.091],[.9,-.074],[.9,.071],[.871,.092],[.76,.092],[.76,-.091]],steel,n);
    const rim=spindle(0,0,0,[[.697,.02],[.775,.02],[.775,.094],[.697,.094]],brass,n);
    const hub=spindle(0,0,0,[[.18,-.05],[.18,.11],[.145,.144],[0,.144]],copper,12);
    const spokes=[box(0,.233,.08,.195,.44,.075,copper),box(0,-.557,.054,.689,.203,.102,copper)];
    for(let j=0;j<7;j++)spokes.push(M.turnedZ(box(0,0,.012,.063,1.46,.104,"#963934",.44),j*pi/7));
    const driver=casting([tyre,rim,hub,pin(0,0,.143,.093),pin(0,throwR,.107,.115)],spokes,.68);
    yield;
    const links=[box(0,0,0,.093,.128,5.6,gold,.53),box(0,0,0,.107,.046,5.486,ebony)];
    for(let j=0;j<4;j++){
      const z=(j-1.5)*1.83;
      links.push(box(0,0,z,.137,.212,.227,steel),box(0,0,z,.169,.127,.141,edge));
    }
    const sideRod=R.mesh(...links),main=R.mesh(box(0,0,length/2,.088,.143,length,"#b6c0c1",.58),
      box(0,0,length/2,.094,.063,length-.244,ebony),box(0,0,length,.124,.216,.228,brass),
      box(0,0,length,.153,.112,.111,edge));
    const slide=casting([spindle(0,0,-1.12,[[.054,0],[.054,1.12]],steel,8)],
      [box(0,0,0,.178,.245,.321,brass),box(0,0,0,.194,.136,.146,steel)]);
    sideRod.tintedMetal=.76;main.tintedMetal=.84;
    const wheels=[],rods=[],pistons=[],cranks=[],guides=[],pipes=[];
    for(const s of [-1,1]){
      for(let j=0;j<4;j++)wheels.push(add(loco,driver,s*1.327,.9,-2.64+j*1.83,s*pi/2));
      rods.push(add(loco,sideRod,s*1.563,.9,.105));
      pistons.push(add(loco,slide,s*1.726,.9));
      cranks.push(add(loco,main,s*1.726,.9));
      for(const dy of [-.16,.16])guides.push(box(s*1.726,.9+dy,-2.621,.106,.044,1.427,steel));
      pipes.push(spindle(s*1.726,.9,-4.146,[[0,0],[.198,0],[.222,.042],[.222,.824],[.145,.901],[0,.901]],patina,14));
      for(const z of [-4.105,-3.446,-3.335])pipes.push(spindle(s*1.726,.9,z,[[.226,0],[.226,.05]],brass,14));
    }
    add(loco,casting(pipes,guides));yield;
    return spin=>{
      for(let i=0;i<2;i++){
        // Quartering keeps one piston under load at the other's dead centre.
        const a=spin+i*pi/2,dy=throwR*Math.cos(a),dz=-throwR*Math.sin(a);
        const slideZ=axle+dz-Math.sqrt(length*length-dy*dy);
        for(let j=i*4;j<i*4+4;j++)wheels[j].rotation.z=i?-a:a;
        rods[i].position.y=.9+dy;rods[i].position.z=.105+dz;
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
  const engine=function* (loco,lite){
    const segments=lite?20:40,round=[],ribs=[];
    round.push(spindle(0,2.41,-4,[[0,0],[1.1,0],[1.179,.081],[1.179,5.98],[1.15,6.15]],"#11483f",segments),
      lathe(0,3.34,-2.9,[[.617,0],[.642,.067],[.598,.14],[.43,.23],[.364,.36],[.337,.93],[.427,1.04],[.623,1.19],[.66,1.418],[.585,1.444],[.565,1.31],[0,1.31]],ebony,segments),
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
      const beamLight=add(loco,shaft(14,.298,.127,"#ffcd82",.077),0,2.41,-4.486,pi/2);
      beamLight.rotation.z=-.121;
      const flare=R.spill(2.8,2.8);
      flare.imageSurface.blend="add";
      add(face,flare,0,0,.497);
    }
    const pipes=[],steps=[];
    for(const s of [-1,1]){
      for(const [dy,r,col] of [[1.842,.052,copper],[2.762,.032,gold],[2.879,.024,steel]]){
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
      for(const z of [2.196,4.005])pipes.push(lathe(s*1.605,2.42,z,[[.106,0],[.106,.14],[.061,.193],[.061,1.046],[.121,1.101],[.121,1.19]],brass,10));
      for(let j=0;j<8;j++){
        const a=pi*j/16,b=a+pi/16;
        steps.push(beam(s*1.646,3.165+.434*Math.sin(a),2.18+.44*(1-Math.cos(a)),
          s*1.646,3.165+.434*Math.sin(b),2.18+.44*(1-Math.cos(b)),.056,edge));
      }
      pipes.push(spindle(s*1.772,1.494,-3.932,[[.042,0],[.042,5.931]],brass,8));
    }
    add(loco,casting(pipes,steps));yield;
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
    // The smaller ticket hall reuses the ironwork at the pitch of its own arches.
    for(const z of [-6.8,.8]){
      const bay=add(root,null,10,3-h*3.8/r,z);
      bay.scale.x=bay.scale.y=3.8/r;bay.scale.z=(z<0?7.6:7.9)/d;
      add(bay,frame);if(!lite)add(bay,panes);
    }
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
    return {crown,turn(t,phase){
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
    const end=add(root,null,0,1.62,124.74,pi);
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
  BL.pokerRailwayModels={runningGear,engine,escapement,canopy,cab,regulator};
})();
