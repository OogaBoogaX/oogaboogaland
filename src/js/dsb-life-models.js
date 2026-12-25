// Small pieces for the working harbor, the village and the three finds on the east path.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,PI=Math.PI;
  const lime="#fff1cb",blue="#205693",sea="#228b93",oak="#854628",clay="#c36638",gold="#ffc650",ink="#173454";
  const box=(x,y,z,w,h,d,color,emissive=0)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const round=(x,y,z,profile,color,segments=12,emissive=0)=>M.moved(M.lathe({profile,color,segments,emissive}),x,y,z);
  const band=(x,y,z,r,w,color)=>M.moved(M.torus(r,w,color,0,16,5),x,y,z);
  const dot=(x,y,z,r,color)=>round(x,y,z,[[0,-r],[r,-r*.4],[r,r*.42],[0,r]],color,7);
  // A ring of individual marble tesserae, wave crests and a compass rose.
  const rose=M.cached(()=>{
    const g=M.geometry(),colors=[lime,blue,sea,gold,clay,ink].map(BL.math.hexToRgb);
    const pt=(r,a)=>M.pushVert(g,r*Math.sin(a),.017,r*Math.cos(a));
    for(let j=0;j<6;j++){
      const count=[16,16,32,40,48,56][j],step=PI*2/count;
      for(let i=0;i<count;i++){
        const a=i*step,b=a+step*.94,r=.17*j+.005,s=r+.16;
        const k=j===5?i%2:j===4?(i%6<3?2:0):j===3?5:j===2?(i%4<2?0:2):j===1?(i%2?1:3):4;
        M.face(g,[pt(r,a),pt(s,a),pt(s,b),pt(r,b)],colors[k],{emissive:.48});
      }
    }
    const slab=round(0,0,0,[[1.04,-.19],[1.04,0],[0,0]],"#ccbca2",32);
    return M.merge(slab,g);
  });
  const jar=M.cached(()=>{
    const parts=[round(0,0,0,[[.14,0],[.17,.08],[.31,.37],[.35,.61],[.32,.7],[.14,.82],[.13,1],[.17,1.02],[.17,1.08],[.1,1.08],[.1,.96],[0,.92]],clay,18),
      band(0,.64,0,.342,.028,ink),band(0,.58,0,.35,.018,lime),band(0,.4,0,.32,.024,ink),band(0,.85,0,.14,.019,lime)];
    for(const side of [-1,1]){
      parts.push(M.beam(.13*side,.98,0,.37*side,1.01,0,.065,clay),M.beam(.37*side,1.01,0,.4*side,.84,0,.064,clay),M.beam(.4*side,.84,0,.294*side,.67,0,.065,clay));
    }
    for(let i=0;i<16;i++)parts.push(M.turnedY(M.turnedZ(box(0,0,.342,.074,.074,.02,lime,1),PI/4),i*PI/8));
    for(const p of parts.slice(-16))M.moved(p,0,.5,0);
    return M.merge(...parts);
  });
  const catchBox=M.cached(()=>{
    const p=[box(0,.02,0,.74,.04,.49,oak)];
    for(const s of [-1,1]){
      for(const y of [.07,.19])p.push(box(0,y,s*.245,.77,.09,.038,clay),box(s*.36,y,0,.045,.1,.48,oak));
      for(const k of [-1,1])p.push(box(s*.32,.13,k*.245,.052,.28,.054,"#dab27b"));
      p.push(box(0,.13,s*.269,.22,.055,.019,blue));
    }
    for(let i=0;i<4;i++){
      const z=(i-1.5)*.105,y=.22+.02*(i%2);
      const fish=M.merge(box(.02,y,z,.37,.114,.085,"#b5d5d4"),box(.03,y+.056,z,.32,.04,.07,"#32607a"),
        box(.223,y,z,.068,.082,.074,"#76a8b0"),box(.19,y+.045,z,.023,.036,.088,ink),
        M.moved(M.turnedZ(box(0,0,0,.102,.102,.077,sea),PI/4),-.206,y,z));
      p.push(i%2?M.turnedY(fish,PI):fish);
    }
    return M.merge(...p);
  });
  // A blue striped cloth, painted stools, coffee in tiny cups, a clay jug and a copper fruit bowl.
  const supper=M.cached(()=>{
    const p=[round(0,0,0,[[.38,-.24],[.38,.07],[.11,.12],[.1,.77],[.63,.78],[.63,.86],[0,.86]],oak,18),
      round(0,.86,0,[[.66,-.12],[.65,.01],[0,.01]],lime,18),band(0,.784,0,.66,.022,blue)];
    for(const s of [-1,1]){
      const x=.44*s;
      p.push(round(x,.87,0,[[.137,0],[.137,.023],[0,.023]],blue),round(x,.89,0,[[.065,0],[.084,.13],[0,.13]],lime),
        round(x,1.021,0,[[.07,0],[0,.002]],oak),M.moved(M.turnedX(M.torus(.034,.012,lime,0,9,4),PI/2),x+s*.08,.96,0));
      for(const t of [-1,1])for(const k of [-1,1])p.push(box(s*.96+t*.163,.17,k*.16,.065,.66,.065,blue));
      p.push(box(s*.96,.5,0,.42,.078,.42,"#e5b16a"));
    }
    p.push(round(.05,.87,-.22,[[.097,0],[.141,.15],[.066,.26],[.056,.37],[.08,.39]],clay),
      round(0,.87,.18,[[.09,0],[.212,.119],[0,.12]],"#b77833"));
    for(const [x,y,z,c] of [[.1,1,.17,gold],[-.08,1,.12,"#ee7133"],[-.035,1.05,.239,gold],[.05,1.117,.14,"#ef8831"]])p.push(dot(x,y,z,.087,c));
    return M.merge(...p);
  });
  const cord=M.cached(()=>{
    const p=[];
    // Chain of fluted paper lamps on one sagging copper wire.
    for(let i=0;i<=16;i++){
      const x=(i-8)*.7,y=.009*x*x;
      if(i)p.push(M.beam(x-.7,.009*(x-.7)**2,0,x,y,0,.024,oak));
      if(i%2===0)continue;
      p.push(box(x,y-.07,0,.07,.15,.07,oak),round(x,y-.25,0,[[.07,-.17],[.16,-.09],[.16,.085],[.075,.18]],i%4===1?"#ffb539":"#ff7650",10,1),
        band(x,y-.25,0,.16,.015,"#bf5a28"),box(x,y-.43,0,.09,.05,.09,gold));
    }
    return M.merge(...p);
  });
  const panel=M.cached(()=>{
    const p=[box(0,0,0,.51,1.16,.043,ink)];
    for(let i=0;i<9;i++)p.push(M.moved(M.turnedX(box(0,0,0,.44,.09,.043,blue),-.39),0,(i-4)*.11,.036));
    for(const side of [-1,1])p.push(box(side*.234,0,.027,.05,1.16,.06,sea),box(0,side*.548,.027,.49,.07,.064,sea));
    return M.merge(...p);
  });
  const can=M.cached(()=>M.merge(round(0,0,0,[[.14,0],[.14,.23],[.09,.26]],sea),band(0,.22,0,.142,.012,lime),
    M.beam(0,.07,.1,0,.22,.42,.05,sea),M.moved(M.turnedZ(M.torus(.135,.021,sea,0,12,5),PI/2),0,.256,0)));
  const gull=M.cached(()=>M.merge(box(0,0,0,.135,.14,.49,lime),box(0,.055,.23,.15,.16,.17,lime),box(0,.035,.353,.074,.052,.119,clay)));
  const wing=M.cached(()=>M.merge(M.beam(0,0,0,.38,.135,0,.136,lime),M.beam(.36,.135,0,.66,.036,-.09,.094,"#e2edf6"),M.beam(.65,.036,-.09,.78,-.05,-.19,.055,ink)));
  // Broken light on water. One instanced mesh for the wake, ripples and foam.
  const sparks=M.cached(()=>{
    const g=M.geometry(),rand=BL.math.mulberry32(118),palette=[[24,230,219],[38,156,251],[107,255,250]];
    for(let i=0;i<29;i++){
      const a=i*2.4,r=.55+rand()*.5,s=.043+rand()**3*.094,x=r*Math.cos(a),z=r*Math.sin(a);
      M.face(g,[M.pushVert(g,x-s,0,z),M.pushVert(g,x,0,z+s),M.pushVert(g,x+s,0,z),M.pushVert(g,x,0,z-s)],palette[i%3],{emissive:1});
    }
    g.castShadow=false;return g;
  });
  BL.dsbLifeModels={rose,jar,catchBox,supper,cord,panel,can,gull,wing,sparks};
})();
