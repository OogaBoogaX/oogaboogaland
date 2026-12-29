// Apollo's Cove. The counter tops stay level, their salvaged boards extend into the sloped sand.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models;
  const cream="#fff0cb",ink="#163349",wood="#82452e",gold="#ffb629",pink="#ff4668",mint="#05c6ba";
  const paint=[mint,pink,"#ed592f","#4964dc"],skin=["#ba6a42","#ffbb80","#874633","#df9064"];
  const box=(x,y,z,w,h,d,color,emissive=0)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const round=(x,y,z,profile,color,emissive=0)=>M.moved(M.lathe({profile,color,emissive,segments:10}),x,y,z);
  const fruit=(x,y,z,r,color)=>round(x,y,z,[[0,-r],[r,-r*.45],[r,r*.45],[0,r]],color);
  const ball=M.cached(()=>{
    const profile=[];
    for(let j=-5;j<=5;j++)profile.push([.38*Math.cos(j*Math.PI/10),.38*Math.sin(j*Math.PI/10)]);
    const g=M.lathe({profile,segments:24,color:cream}),colors=[pink,cream,mint,cream,gold,cream].map(BL.math.hexToRgb);
    for(let i=0;i<g.faces.length;i++)if(i>=24&&i<216)g.faces[i].color=colors[Math.floor(i%24/4)];
    return g;
  });
  const treat=M.variants(i=>{
    if(i===2)return M.merge(box(0,.01,0,.036,.23,.04,"#d59457"),box(0,.16,0,.17,.22,.09,pink),box(0,.26,0,.17,.05,.09,gold),box(0,.09,0,.175,.044,.095,cream));
    if(i===3)return M.merge(box(0,0,0,.36,.07,.11,"#228751"),box(0,.05,0,.34,.03,.1,"#cef39d"),box(0,.11,0,.3,.1,.098,"#ff444f"),box(0,.18,0,.2,.06,.096,"#ff444f"),
      ...[-1,0,1].map(j=>box(j*.082,j?.11:.165,0,.02,.036,.102,ink)));
    return M.merge(round(0,0,0,[[0,0],[.093,0],[.125,.255],[0,.255]],i?pink:"#a2da33",.32),
      round(0,0,0,[[.123,.24],[.134,.24],[.134,.267],[.119,.267]],cream),
      M.beam(-.02,.25,0,-.1,.48,0,.025,ink),M.beam(-.1,.48,0,-.18,.49,0,.026,cream),
      M.moved(M.turnedX(M.lathe({profile:[[0,-.019],[.085,-.019],[.085,.019],[0,.019]],color:i?gold:"#89c12d"}),Math.PI/2),.09,.27,.07),
      round(.05,0,-.045,[[.008,.25],[.008,.41],[.127,.375],[0,.45]],i?mint:pink,.22));
  });
  const counter=M.variants(i=>{
    const bar=i<2,w=bar?3.36:2.24,c=paint[i],parts=[];
    const n=bar?15:10;
    for(let j=0;j<n;j++)parts.push(box((j-(n-1)/2)*w/n,-.96,0,w/n-.012,1.84,.69,j%4===1?wood:j%3?c:ink));
    parts.push(box(0,-.06,0,w+.18,.12,.86,"#d08442"),box(0,-.16,.36,w,.066,.06,gold,.32),box(0,-.67,.36,w,.08,.06,"#b56332"));
    if(bar){
      for(const side of [-1,1]){
        const x=side*1.28;
        parts.push(box(x,.04,-.06,.72,.08,.32,wood));
        for(let j=0;j<3;j++)parts.push(round(x+.21*(j-1),.08,-.07,[[0,0],[.086,0],[.086,.24],[.039,.31],[.039,.43],[0,.43]],[mint,gold,pink][j],.22),
          box(x+.21*(j-1),.235,.013,.12,.09,.018,cream));
        for(let j=0;j<3;j++)parts.push(fruit(side*(.65+j*.18),.11,.22,.11,j?gold:"#88c329"));
        parts.push(fruit(side*.72,.26,.23,.1,pink));
      }
      parts.push(box(0,-.4,.38,1.86,.45,.08,ink));
    }else{
      // Striped canvas with rolled scallops, cart wheels and two crates of produce.
      for(const side of [-1,1]){
        parts.push(box(side*1.04,.87,0,.07,1.75,.07,wood),box(side*.51,.08,0,.95,.16,.53,wood),box(side*.51,.16,0,.92,.04,.48,cream));
        for(let j=0;j<4;j++)for(let k=0;k<2;k++)parts.push(fruit(side*(.18+j*.22),.25,.12-k*.24,.113,i===2?[pink,"#ff9025",gold,"#8cca30"][j]:j%2?"#228751":"#98c93d"));
        parts.push(M.moved(M.turnedY(M.forwardLathe(M.lathe({profile:[[0,-.08],[.29,-.08],[.29,.08],[0,.08]],color:ink,segments:12})),Math.PI/2),side*1.14,-.69,0),
          box(side*1.24,-.69,0,.09,.16,.16,gold));
      }
      for(let j=-5;j<=5;j++){
        const x=j*.245,col=j%2?c:cream;
        parts.push(M.moved(M.turnedX(M.box({w:.246,h:.085,d:1.85,color:col}),.16),x,1.76,-.16),
          box(x,1.49,.74,.245,.26,.072,col),M.moved(M.forwardLathe(M.lathe({profile:[[0,-.035],[.12,-.035],[.12,.035],[0,.035]],color:col})),x,1.36,.74));
      }
      parts.push(box(0,-.4,.38,1.65,.45,.08,ink),box(0,1.82,-1.13,2.48,.48,.1,ink));
    }
    return M.merge(...parts);
  });
  const canopy=M.variants(i=>{
    const parts=[box(0,2.8,-1.94,3.32,.6,.14,ink),box(0,2.8,1.78,3.32,.6,.14,ink),box(0,2.48,1.78,3.38,.05,.17,paint[i],.85)];
    for(let j=-6;j<=6;j++){
      const x=j*.35,c=j%2?paint[i]:cream;
      parts.push(box(x,3.3,0,.35,.08,3.76,c),box(x,3.15,1.85,.35,.3,.065,c),box(x,3.15,-1.85,.35,.3,.065,c));
      // Frayed reed fringe under the sewn canvas.
      for(let k=-1;k<=1;k++)parts.push(box(x+k*.106,3,-1.84,.086,.35+.14*Math.cos(j*5+k),.09,k?"#d99b45":"#f9c774"));
    }
    for(let j=-5;j<=5;j++){
      const x=j*.346;
      parts.push(M.beam(x,3.07,1.47,x,2.37,1.47,.019,wood),round(x,2.37,1.47,[[0,-.13],[.086,-.075],[.07,0],[0,.026]],j%2?cream:gold,1.1));
    }
    for(const x of [-2,2])for(const z of [-1.5,1.5])for(const y of [2.28,2.37,2.46])parts.push(box(x,y,z,.21,.06,.21,"#edb567"));
    return M.merge(...parts);
  });
  const head=M.variants(i=>{
    const j=i%4,hair=["#432028","#9e4b26","#241b29","#f2b03a"][j],parts=[
      box(0,0,0,.41,.4,.38,skin[j]),box(0,.2,-.015,.45,.125,.42,hair),box(0,.04,-.18,.44,.32,.09,hair),
      box(0,-.036,.21,.08,.07,.08,skin[j]),box(0,-.122,.195,.125,.025,.026,cream)];
    for(const side of [-1,1])parts.push(box(side*.206,.08,0,.046,.18,.34,hair),box(side*.218,-.02,0,.065,.1,.11,skin[j]),
      box(side*.106,.034,.2,.168,.118,.041,ink),box(side*.106-.032,.06,.225,.064,.022,.012,mint,.3));
    parts.push(box(0,.064,.21,.4,.034,.03,ink));
    if(i<4||j%2)parts.push(round(0,.22,0,[[0,0],[.36,0],[.36,.038],[.225,.05],[.2,.18],[0,.18]],"#f7c56d"),round(0,.26,0,[[.23,0],[.23,.054]],paint[j]));
    else parts.push(box(0,.24,.02,.46,.074,.42,paint[j]),box(.098,.305,-.07,.25,.17,.23,hair));
    return M.merge(...parts);
  });
  const uniform=M.variants(i=>{
    const c=paint[i],parts=[box(0,.84,0,.47,.55,.33,c),box(0,.59,0,.48,.18,.34,ink),box(0,.74,.172,.32,.27,.03,cream)];
    for(const side of [-1,1])parts.push(M.beam(side*.16,1.13,.169,0,.93,.17,.055,cream),box(side*.18,.91,.172,.065,.06,.026,gold));
    return M.merge(...parts);
  });
  const leg=M.variants(i=>M.merge(box(0,-.27,0,.173,.52,.185,skin[i]),box(0,-.11,0,.206,.24,.226,ink),box(0,-.5,.05,.193,.105,.29,wood)));
  const arm=M.variants(i=>M.merge(box(0,-.215,0,.145,.48,.15,skin[i]),box(0,-.05,0,.18,.2,.19,paint[i]),box(0,-.42,0,.17,.06,.166,gold)));
  const tray=M.cached(()=>round(0,0,0,[[0,-.04],[.29,-.04],[.325,.025],[.3,.025],[.3,0],[0,0]],"#df9236"));
  const reach=M.variants(i=>M.merge(box(0,-.203,0,.135,.51,.158,skin[i]),box(0,-.38,0,.144,.056,.167,gold),box(0,-.49,0,.147,.111,.177,skin[i])));
  const bather=M.variants(i=>{
    // Hips at the break of the lounger. The shoulders rest on the raised canvas back.
    const c=paint[i],s=skin[i],parts=[box(0,.13,.11,.435,.24,.29,c),box(0,.134,.02,.444,.254,.053,cream)];
    for(const side of [-1,1]){
      const x=side*.118;
      parts.push(box(x,.113,.56,.174,.203,.76,s),box(x,.16,.94,.175,.29,.124,s),
        box(x,.14,.22,.212,.25,i%2?.34:.16,c),box(x,.17,.262,.217,.21,.035,cream));
    }
    const top=[box(0,.23,0,.398,.49,.23,i%2?s:c),box(0,.416,0,.455,.16,.24,i%2?s:c)];
    if(!(i%2))for(let j=0;j<3;j++)top.push(box(0,.14+j*.111,.12,.398,.04,.02,cream));
    const side=i===1||i===3?-1:1;
    top.push(box(side*.28,.236,0,.132,.5,.157,s),box(side*.28,.08,0,.14,.055,.17,gold));
    parts.push(M.moved(M.turnedX(M.merge(...top),.48-Math.PI/2),0,.113,0),
      M.moved(M.turnedX(M.merge(head(i+4)),-.91),0,.55,-.514));
    return M.merge(...parts);
  });
  BL.dressing.beach={ball,counter,canopy,uniform,head,arm,leg,tray,treat,bather,reach};
})();
