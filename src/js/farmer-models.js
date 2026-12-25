// Hand-built props shared by the quay, provisioner and Florida pasture.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,H=BL.hubModels,{block}=BL.dsbModels;
  const cream="#ffe6b6",oak="#95512a",brass="#e7a84e",ink="#382125",blue="#20558a",red="#922f24";
  const node=(parent,geometry,x,y,z,yaw=0,size=1)=>{
    const n=S.createNode({geometry,position:{x,y,z},rotation:{x:0,y:yaw,z:0},scale:{x:size,y:size,z:size}});S.addChild(parent,n);return n;
  };
  const label=(p,text,x,y,z,s,c=cream)=>BL.memeFactorySign(p,text,x+s*.08,y-s*.32,z,s,c);
  const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223|0)>>>0)/4294967296;
  // Compose static details into a single reusable mesh per prop.
  const kit=()=>{
    const g=M.geometry(),parts=[g];
    const add=part=>{parts.push(part);return part;};
    const box=(color,x,y,z,w,h,d,b=0,e=0)=>add((b?M.bevelBox:M.box)({color,w,h,d,bevel:b,emissive:e,offset:{x,y,z}}));
    const spin=(c,x,y,z,profile,sides=16)=>add(M.moved(M.lathe({color:c,profile,segments:sides}),x,y,z));
    const rod=(a,b,r,c,t=r)=>H.limb(g,...a,...b,r,t,8,BL.math.hexToRgb(c));
    const puff=(x,y,z,w,h,d,colors,rand)=>H.puff(g,x,y,z,w,h,d,colors.map(BL.math.hexToRgb),rand,4,7);
    return {add,box,spin,rod,puff,finish:()=>M.merge(...parts)};
  };
  const lantern=M.cached(()=>{const p=[];M.lanternParts(1,0,0,0,p,p,"#ffca70");return M.merge(...p);});
  const planter=M.cached(()=>{
    const k=kit(),rand=seed(57);
    k.spin("#bf5e36",0,0,0,[[0,0],[.23,0],[.35,.41],[.32,.52],[.38,.55],[.38,.61],[0,.61]]);
    for(const h of [.43,.48])k.add(M.moved(M.torus(.35,.016,cream,0,14,4),0,h,0));
    for(let i=0;i<13;i++){
      const a=i*2.4,r=rand()*.34,x=Math.cos(a)*r,y=.75+rand()*.48,z=Math.sin(a)*r;
      k.rod([0,.58,0],[x,y,z],.024,"#53722d",.01);
      k.puff(x,y,z,.19,.13,.18,["#284e31","#487031","#76933e"],rand);
      if(i%2)k.puff(x,y+.12,z,.13,.085,.14,["#8d1846","#df2961","#ff7093"],rand);
    }
    return k.finish();
  });
  const crate=M.cached(()=>{
    const k=kit();
    k.box(oak,0,.046,0,2.16,.092,1.03);
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        const c=[oak,"#ba7136","#cd8643"][j];
        k.box(c,0,.15+j*.122,s*.49,2.16,.12,.065,.008);
        k.box(c,s*1.044,.15+j*.122,0,.065,.12,.93,.008);
      }
      for(const t of [-1,1]){
        k.box(brass,s*.99,.263,t*.535,.15,.43,.033,.012);
        for(const y of [.13,.39])k.rod([s*.99,y,t*.55],[s*.99,y,t*.57],.03,ink);
      }
      k.rod([s*1.09,.32,-.22],[s*1.09,.32,.22],.034,cream);
    }
    return k.finish();
  });
  const packageMesh=M.variants(index=>{
    const k=kit(),tone=index%4,kind=Math.floor(index/4),band=BL.farmerBills.items.get(BL.farmerBills.formats[kind%3][2][tone]).color;
    const h=[.83,.72,.94,.8][kind];
    k.box("#cc8844",0,h/2,0,.46,h,.185,.045);
    k.box("#f6ca89",0,h/2,.013,.434,h-.024,.19,.035);
    for(const y of [.028,h-.032])k.box("#e5a65d",0,y,0,.47,.055,.224,.01);
    k.box(band,0,h-.184,.109,.444,.19,.022);
    k.box(band,0,.099,.109,.43,.055,.02);
    // Steer silhouette, ears, ivory horns and a small window showing the cut.
    k.box(band,0,h-.37,.117,.106,.106,.017,.006);
    for(const s of [-1,1]){
      k.rod([s*.038,h-.34,.123],[s*.11,h-.316,.123],.022,band,.009);
      k.rod([s*.11,h-.316,.123],[s*.13,h-.278,.123],.009,band,.002);
    }
    const n=kind===2?1:kind===1?6:4;
    for(let i=0;i<n;i++)k.box(i%2?"#7f3325":"#632720",(i-(n-1)/2)*.34/n,(h-.29)/2,.113,.32/n,h-.59,.02,.008);
    for(let i=0;i<6;i++)k.box("#916236",0,.26+.038*i,-.095,.33-(i%3)*.03,.012,.01);
    return k.finish();
  });
  const pouch=(p,item,x,y,z,yaw=0)=>{
    const n=node(p,packageMesh(item.kind*4+item.tone),x,y,z,yaw);
    label(n,["STICKS","SLICES","SLAB","FRESH"][item.kind],0,[.646,.536,.756,.616][item.kind],.124,.098);
    return n;
  };
  const keeper=(p,x,z)=>{
    const body=node(p,null,x,0,z),k=kit();
    for(const s of [-1,1]){
      k.box(ink,s*.197,.36,0,.32,.72,.37,.04);
      k.box(cream,s*.51,1.18,.02,.32,.44,.42,.04);
      k.box("#b56741",s*.51,1.1,.32,.286,.29,.57,.055);
      k.box("#e89b65",s*.51,1.13,.64,.29,.26,.26,.04);
      k.box(brass,s*.23,1.32,.292,.055,.065,.05);
    }
    k.box(cream,0,1.025,0,.83,.82,.53,.055);
    k.box(blue,0,.89,.275,.75,.83,.053,.023);
    k.box("#133755",0,.91,.314,.55,.25,.04);
    const torso=node(body,k.finish(),0,0,0),a=kit();
    a.box("#dc8850",0,.36,0,.84,.75,.74,.065);
    a.box("#432621",0,.44,-.24,.9,.75,.36,.04);
    a.box("#50271b",0,.108,.25,.82,.33,.42,.055);
    for(const s of [-1,1]){
      a.box(ink,s*.19,.41,.38,.079,.109,.053,.012);
      a.box(cream,s*.176,.443,.41,.03,.028,.015);
      a.box(ink,s*.19,.535,.38,.176,.048,.05);
      a.box("#50271b",s*.368,.26,.29,.11,.305,.22);
      a.box("#e19763",s*.436,.36,0,.12,.17,.16,.032);
      a.box("#341c18",s*.102,.243,.46,.213,.072,.065,.014);
    }
    a.box("#ec9d5c",0,.32,.4,.142,.114,.15,.025);
    a.box(cream,0,.165,.469,.2,.049,.023);
    a.spin("#e3a04c",0,.66,0,[[0,0],[.75,0],[.8,.05],[.77,.1],[.507,.09],[.419,.395],[.37,.42],[0,.42]],24);
    a.spin(red,0,.78,0,[[.51,0],[.478,.102]],24);
    const head=node(body,a.finish(),0,1.345,0);
    return {head,torso};
  };
  const door=(p,x,z,yaw,title,color)=>{
    const d=node(p,null,x,0,z,yaw);
    for(let i=-4;i<=4;i++)block(d,i%2?color:color===blue?"#2468a5":"#ac402c",i*.32,1.62,0,.315,3.24,.15);
    for(const s of [-1,1]){
      block(d,oak,s*1.49,1.72,0,.19,3.44,.27);
      for(const h of [.39,2.88])block(d,ink,s*.745,h,.105,1.31,.11,.07);
      block(d,brass,s*.17,1.49,.14,.065,.4,.105);
      if(color===red)node(d,M.beam(s*1.345,.48,.1,s*.135,2.8,.1,.11,cream),0,0,0);
      node(d,lantern(),s*1.92,2.1,.21);
    }
    block(d,ink,0,3.59,0,3.79,.76,.29);
    label(d,title,0,3.59,.16,.41);
    return d;
  };
  const facade=(p,front)=>{
    // Keep the planked door and its hardware together against the plaster in Canvas.
    const door=kit();
    const panel=(c,x,y,z,w,h,d,layer)=>{
      const part=door.box(c,x,y-1.2,z-.32,w,h,d);
      for(const face of part.faces)face.layer=layer;
    };
    panel(ink,0,1.2,.1,1.2,2,.08,0);
    for(let i=-3;i<=3;i++)panel(i%2?red:"#aa3e28",i*.163,1.2,.15,.154,1.95,.04,1);
    for(const y of [.42,1.96])panel(oak,0,y,.185,1.15,.106,.045,2);
    for(const side of [-1,1]){
      panel(oak,side*.64,1.2,.15,.14,2.08,.12,2);
      for(const y of [.42,1.96])panel(brass,side*.47,y,.22,.05,.05,.04,3);
      for(const y of [1.38,1.69])panel("#203e46",side*.19,y,.18,.34,.27,.04,2);
    }
    panel(brass,.42,1.11,.22,.065,.22,.085,3);
    node(p,door.finish(),0,1.2,front+.32);
    const k=kit();
    for(let i=-5;i<=5;i++){
      const x=i*.34,c=i%2?"#f9d699":red;
      k.add(M.moved(M.turnedX(M.box({color:c,w:.34,h:.075,d:1.06}),.3),x,3.46,front+.47));
      k.box(c,x,3.215,front+.966,.338,.168,.07,.018);
    }
    for(const s of [-1,1]){
      k.rod([1.91*s,2.59,front],[1.86*s,3.31,front+.88],.034,oak);
    }
    k.spin(brass,0,2.254,front+.28,[[0,0],[.135,0],[.089,.05],[.063,.18],[0,.217]]);
    k.rod([0,2.41,front+.28],[0,2.52,front+.205],.016,ink);
    node(p,k.finish(),0,0,0);
  };
  const lighting=(ranch=false)=>{
    const o={clear:[],sky:[],ground:[],horizon:[],zenith:[],sun:[],direct:[],light:{},sunDirection:{},moon:{},celestialPole:{},starMatrix:new Float32Array(9),shadowCenter:{x:0,y:1,z:0},shadowExtent:ranch?30:16,lights:new Float32Array(64),lightCount:0,time:0};
    BL.daylight.sample(ranch?16:14,o,175,ranch?29:37);
    o.fog=o.horizon;o.fogNear=ranch?27:42;o.fogFar=ranch?75:100;o.clouds=.28;o.bloomStrength=.25;
    if(!ranch){o.ambientFloor=.46;o.shadowStrength=.42;}
    return o;
  };
  BL.farmerModels={node,label,seed,kit,lantern,planter,crate,pouch,keeper,door,facade,lighting,cream,oak,brass,ink,blue,red};
})();
