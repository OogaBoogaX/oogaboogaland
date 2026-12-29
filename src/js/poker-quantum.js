// An enlarged cutaway dilution refrigerator. The rotary joint isolates the
// moving stages from the frozen ceiling. Dimensions below the flange in metres.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,tau=2*Math.PI;
  const gold="#f1b95d",pale="#ffdb88",copper="#ca7542",silver="#b9c7ce",seal="#30262b",ink="#101e28";
  const flangeRadius=2.46,beadRadius=.063,rimRadius=flangeRadius-.04+beadRadius;
  const stages=[[6.4,4.56,.38],[8.22,4.36,.33],[11.06,3.86,.32],[13.77,3.38,.32],
    [16.51,2.94,.28],[18.96,2.33,.31],[20.4,1.74,.29]];
  // Axisymmetric clearance includes the cable bends at each change of diameter.
  const clearance=distance=>{
    if(distance<1.6)return 22.04;
    for(let i=stages.length-1;i>=0;i--){
      if(distance<stages[i][1]+.13)return i+1<stages.length?stages[i+1][0]:stages[i][0]+stages[i][2];
    }
    return 0;
  };
  const box=(x,y,z,w,h,d,color,emissive)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const pack=(g,finish=0)=>{
    if(finish)g.polishedMetal=finish;
    g.castShadow=false;
    return BL.pokerMarble.staticMesh(g);
  };
  // The two rail consoles share a display. Only its front face takes a tap.
  const screen=()=>{
    const canvas=document.createElement("canvas");canvas.width=512;canvas.height=240;
    const c=canvas.getContext("2d");
    c.fillStyle="#071f36";c.fillRect(0,0,512,240);
    c.strokeStyle="#65e3ff";c.lineWidth=4;
    for(let i=0;i<3;i++){
      c.beginPath();c.ellipse(106,120,76,26,i*tau/6,0,tau);c.stroke();
    }
    c.fillStyle="#dbfcff";c.beginPath();c.arc(106,120,10,0,tau);c.fill();
    c.font="bold 49px sans-serif";c.fillText("QUANTUM",211,108,270);
    c.fillStyle="#65e3ff";c.fillRect(211,132,268,55);
    c.fillStyle="#071f36";c.font="bold 33px sans-serif";c.fillText("INSPECT  ›",254,171);
    return canvas;
  };
  const screens=(add,cx,upper,padZ)=>{
    let canvas=null;
    const w=.864,h=.405,face=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:1});
    face.imageSurface={get canvas(){return canvas ||= screen();},version:1,rests:true,smooth:true,rect:[-w/2,-h/2,w,h]};
    face.castShadow=false;
    const frame=pack(M.merge(box(0,0,-.091,w+.085,h+.085,.14,"#45759a",.46),
      box(0,0,-.024,w+.035,h+.035,.04,"#a5eafa",.82)));
    return [-1,1].map(side=>{
      const base=add(null,cx,upper+1.205,side*padZ,side<0?Math.PI:0);
      const body=S.createNode({geometry:frame}),node=S.createNode({geometry:face});
      body.rotation.x=-.28;S.addChild(base,body);S.addChild(body,node);
      const pickRay=ray=>{
        const m=node.world,dot=ray.dx*m[8]+ray.dy*m[9]+ray.dz*m[10];
        if(dot>=0)return Infinity;
        const x=m[12]-ray.ox,y=m[13]-ray.oy,z=m[14]-ray.oz,t=(x*m[8]+y*m[9]+z*m[10])/dot;
        return Math.abs(x-t*ray.dx)<=w/2 && Math.abs(y-t*ray.dy)<=h/2*m[5]?t:Infinity;
      };
      return {node,side,pickRay};
    });
  };
  const buildSteps=function* (add,lite,slice,cx,top,upper,rz,light){
    const rotor=add(null,cx,top),pulses=[],segments=lite?28:80;
    const mount=(geometry,angle=0)=>{
      const n=S.createNode({geometry});
      n.rotation.y=angle;S.addChild(rotor,n);return n;
    };
    const ring=(r,y,w,c,e=.09)=>M.moved(M.torus(r,w,c,e,segments,lite?4:7),0,y,0);
    const barrel=(x,y,z,r,h,c,s=lite?6:10)=>M.moved(M.lathe({segments:s,
      profile:[[0,0],[r,0],[r,h],[0,h]],color:c,emissive:.11}),x,y,z);
    const metal=[],steel=[],dark=[],board=[];
    // Recess the flange so its rim stays close to the plane of the
    // channel even when seen at an angle from the opposite balcony.
    const flange=[
      M.turn([[1.65,-.12],[1.84,-.41],[2.29,-.41],[flangeRadius,-.27],[flangeRadius,0],[1.65,0]],segments,silver,.12),
      ring(flangeRadius-.04,-.28,beadRadius,gold),ring(1.87,-.41,.046,copper)];
    for(let i=0;i<16;i++){
      const a=tau*i/16;
      flange.push(barrel(2.12*Math.sin(a),-.51,2.12*Math.cos(a),.108,.12,gold,6));
    }
    flange.push(M.turn([[0,-3.59],[1.42,-3.59],[1.61,-3.51],[1.61,-3.2],
      [1.44,-3.16],[1.44,-.1],[0,-.1]],segments,silver,.12),
      ring(1.44,-2.9,.085,silver),ring(1.43,-2.58,.056,silver));
    add(pack(M.shaded(flange),.76),cx,top);
    dark.push(barrel(0,-3.86,0,1.36,.29,ink,segments));
    metal.push(ring(1.55,-3.75,.117,gold),ring(1.31,-4.14,.048,copper));
    steel.push(barrel(0,-4.14,0,1.36,.37,silver,segments));
    const loom=[],plugs=[],stays=[],clips=[],bundles=lite?8:12;
    const rod=(x,a,X,b,z,r,c)=>M.along(M.lathe({segments:lite?5:9,profile:[[r,0],[r,Math.hypot(X-x,b-a)]],
      color:c,emissive:.1}),x,a,z,X-x,b-a,0);
    stays.push(rod(1.08,-4.12,3.71,-6.43,0,.081,silver));
    for(let j=-1;j<=1;j++)loom.push(rod(.8,-4.11,2.9,-6.43,j*.158,.055,j?copper:pale));
    for(let i=0;i<stages.length;i++){
      const [depth,r,h]=stages[i],y=-depth,b=y-h;
      metal.push(M.turn([[0,b],[r-.105,b],[r-.024,b+.042],[r,b+.088],[r,y-.068],
        [r-.044,y-.018],[r-.12,y],[0,y]],segments,i===1?copper:gold,.095),
        ring(r-.004,b+.105,.022,pale),ring(r-.24,b,.041,copper));
      dark.push(ring(r-.006,y-.097,.015,seal),ring(r*.64,b,.034,seal));
      if(!lite)metal.push(ring(r*.59,b,.019,pale),ring(r*.69,b,.018,copper));
      // A captive hex fastener with a black socket and washer, repeated with its sector.
      const bolt=r-.245;
      stays.push(barrel(bolt,b-.104,0,.108,.117,silver,6));
      plugs.push(barrel(bolt,b-.033,0,.145,.044,copper),barrel(bolt,b-.11,0,.05,.01,ink,6));
      const pulse=mount(pack(ring(r+.013,y-.082,.026,"#9aeaff",1)));
      pulse.visible=false;pulses.push(pulse);
      if(i){
        const [prev,R,H]=stages[i-1],a=-prev-H,d=a-y;
        const x=r*.58;
        stays.push(rod(x,y,x,a,0,.052,silver));
        for(const v of [y,a-.18])plugs.push(barrel(x,v,0,.102,.18,gold,6));
        const wires=lite?3:7;
        for(let j=0;j<wires;j++){
          const k=j/(wires-1)-.5,z=k*r*.31,X=R*.83,u=r*.83;
          // Long bends leave clearance for the neighbouring plugs and the next stage.
          const color=j%3===0?silver:j%3===1?pale:copper;
          const path=t=>({x:X+(u-X)*t*t*(3-2*t)+(.16+.032*j)*Math.sin(t*Math.PI),
            y:a-.1-(d-.2)*t,z:z+.073*Math.sin(t*tau)});
          loom.push(M.tube({path,radius:()=>j%3===0?.032:.025,rings:lite?4:10,segments:lite?4:6,colorFn:()=>color,emissive:.12}));
          const length=.15+.08*(j%2),size=Math.min(.061,r*.022);
          plugs.push(barrel(u,y,z,size,length,j%2?gold:copper,6),barrel(X,a-.145,z,size,.145,pale,6));
          if(!lite)stays.push(barrel(u,y+length-.04,z,size*1.1,.064,silver,6));
        }
        const guide=R*.83+(r-R)*.83*.28*.28*(3-2*.28)+.22*Math.sin(.28*Math.PI);
        const anchor=a-.1-(d-.2)*.28;
        clips.push(box(guide,anchor,.071,.28,.088,r*.332,copper,.12),
          box(guide+.141,anchor,.071,.014,.044,r*.337,pale,.15));
        if(!lite)for(const k of [-1,1])stays.push(barrel(guide,anchor-.066,.071+k*r*.15,.045,.134,silver,6));
        metal.push(M.turn([[.32,y],[.32,y+.19],[.246,y+.23],[.246,a-.23],[.32,a-.19],[.32,a]],16,copper,.13));
        for(let k=1;k<=3;k++)steel.push(ring(.254,y+d*k/4,.026,silver));
      }
      yield* BL.buildTasks.pause(slice);
    }
    // The coldest stage ends in a shield, a square carrier and the recessed die.
    metal.push(M.turn([[0,-21.35],[1.15,-21.35],[1.25,-21.24],[1.25,-20.95],[1.5,-20.82],[1.5,-20.67],[0,-20.67]],segments,copper,.13),
      ring(1.25,-21.1,.045,gold),ring(1.28,-20.95,.039,pale));
    steel.push(ring(1.19,-21.31,.048,silver));
    board.push(box(0,-21.47,0,1.72,.27,1.72,seal,.12),box(0,-21.63,0,1.59,.075,1.59,"#12464d",.33),
      box(0,-21.71,0,.84,.11,.84,gold,.25),box(0,-21.79,0,.73,.062,.73,"#112432",.44));
    for(const s of [-1,1])for(let i=-5;i<=5;i++){
      const q=i*.107;
      board.push(box(q,-21.68,s*.586,.05,.052,.33,pale,.37),box(s*.586,-21.68,q,.33,.052,.05,pale,.37));
    }
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)board.push(box(i*.125,-21.826,j*.125,.102,.016,.102,
      (i+j)%2?"#479fac":"#a8dce2",.69));
    // One asymmetric service spine makes even a small part of a turn legible.
    const spine=[];
    for(let i=1;i<stages.length;i++){
      const [prev,R,H]=stages[i-1],[depth,r]=stages[i];
      spine.push(rod(R*.92,-prev-H,r*.92,-depth,.05,.106,copper),rod(R*.92,-prev-H,r*.92,-depth,-.19,.076,pale));
    }
    mount(pack(M.shaded(spine),.62),tau/(2*bundles));
    mount(pack(M.shaded(metal),.81));
    yield* BL.buildTasks.pause(slice);
    mount(pack(M.shaded(steel),.79));
    mount(pack(M.shaded(dark,board)));
    const harness=pack(M.shaded(loom.concat(plugs),clips),.73),rods=pack(M.shaded(stays),.69);
    for(let i=0;i<bundles;i++){
      const a=tau*i/bundles;
      mount(harness,a);mount(rods,a);
    }
    yield* BL.buildTasks.pause(slice);
    const padZ=rz+.125,pads=screens(add,cx,upper,padZ);
    const near=(x,y,z,side=Math.sign(z))=>Math.abs(y-upper)<.65 && side*z>=rz &&
      Math.hypot(x-cx,side*z-padZ)<=1.4;
    const panel=document.getElementById("den-quantum"),find=s=>panel.querySelector(s);
    const gates=panel.querySelectorAll("[data-gates]"),zeros=find("[data-zeros]"),ones=find("[data-ones]"),note=find("[data-result]");
    let pilot=null,n=1,pulse=-1;
    const select=count=>{
      n=count;
      for(const button of gates)button.setAttribute("aria-pressed",+button.dataset.gates===n);
      zeros.textContent="0 → —";ones.textContent="1 → —";
      note.textContent=n===1?"|0⟩ → H → Measure. Expect about half of each reading.":"|0⟩ → H → H → Measure. Expect all zeros.";
      pulse=-1;
      for(const ring of pulses)ring.visible=false;
      light(-1);
    };
    const measure=()=>{
      // Identical preparation on each shot. Compute the two real amplitudes once.
      let a=1,b=0;
      for(let i=0;i<n;i++){
        const next=(a+b)*Math.SQRT1_2;
        b=(a-b)*Math.SQRT1_2;a=next;
      }
      let count=0;
      const cut=Math.round(b*b*65536);
      for(let i=0;i<100;i++)if(BL.math.randomInt(65536)<cut)count++;
      zeros.textContent="0 → "+(100-count);ones.textContent="1 → "+count;
      note.textContent=n===1?"One H makes 0 and 1 equally likely. The split varies. Try two gates before measuring.":
        "The second H cancels the amplitude for 1. With no measurement between gates, every trial returns to 0.";
      pulse=0;
    };
    const click=e=>{
      const button=e.target.closest("button");
      if(!button)return;
      if(button.dataset.gates)select(+button.dataset.gates);
      else if(button.hasAttribute("data-measure"))measure();
      else if(button.hasAttribute("data-topic"))find("[data-answer]").textContent=[
        "Bitcoin signatures use secret keys. A future machine with enough reliable qubits could threaten some signatures. This one-qubit model cannot.",
        "A faster search could help miners find a header hash below the target. Nodes still check every block against the same rules.",
        "New signature schemes would need review, adoption and a plan to move funds. Adding a gate here cannot protect a wallet."
      ][+button.dataset.topic];
      else panel.close();
    };
    const key=e=>{
      if(e.key==="Escape"){e.preventDefault();panel.close();}
      e.stopPropagation();
    };
    const release=()=>{
      panel.removeEventListener("keydown",key);
      panel.removeEventListener("click",click);panel.removeEventListener("close",release);
      if(pilot)pilot.setMenuOpen(false,false);
      pilot=null;
    };
    const use=(p,x,y,z,side)=>{
      if(!near(x,y,z,side))return false;
      if(panel.open)return true;
      pilot=p;pilot.controls.reset();pilot.setMenuOpen(true,false);
      panel.addEventListener("keydown",key);panel.addEventListener("click",click);panel.addEventListener("close",release);
      select(1);panel.showModal();return true;
    };
    const update=(dt,calm)=>{
      if(pulse<0)return;
      pulse=calm?2:pulse+dt;
      for(let i=0;i<pulses.length;i++)pulses[i].visible=pulse>=i*.16 && pulse<i*.16+.32;
      // The three ranks of lenses carry the same measurement outward.
      light(pulse<.36?0:pulse<.72?1:pulse<1.08?2:-1);
      if(pulse>1.4)pulse=-1;
    };
    const close=()=>{if(panel.open)panel.close();};
    return {rotor,pads,near,use,update,close,get open(){return panel.open;},dispose(){close();release();}};
  };
  BL.pokerQuantum=Object.freeze({buildSteps,clearance,rimRadius});
})();
