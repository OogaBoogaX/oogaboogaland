// A visit-local pasture demonstration. Nothing here reports a real farm's conditions.
(() => {
  "use strict";
  const BL=window.BL,F=BL.farmerModels,M=BL.models,{block}=BL.dsbModels;
  const {kit,node,seed,label,oak,ink,cream,red,brass,blue}=F;
  const tree=M.variants(i=>{
    const k=kit(),rand=seed(i+555),leaf=["#2a482b","#43602b","#608039","#94a548"];
    k.rod([0,-.2,0],[.18,3.4,0],.65,"#59402e",.39);
    for(let j=0;j<10;j++){
      const a=j*2.4,r=2+rand()*2.9,x=r*Math.cos(a),z=r*Math.sin(a),y=3.8+rand()*2.3;
      k.rod([.13,2.3,0],[x*.69,y-.88,z*.69],.31,"#64452d",.159);
      k.rod([x*.69,y-.88,z*.69],[x,y,z],.18,"#58422d",.086);
      k.puff(x,y,z,2.7,1.52,2.65,leaf,rand);
      for(let m=0;m<5;m++){
        const dx=x*.91+rand()-.5,dz=z*.91+rand()-.5;
        k.rod([dx,y-.56,dz],[dx+.13,y-1.4-rand()*1.64,dz],.045,"#8a9668",.013);
      }
    }
    k.puff(0,6.1,0,4,1.94,3.7,leaf,rand);
    return k.finish();
  });
  const hides=["#863c21","#422e25","#b85d2a"];
  const cowBody=M.variants(i=>{
    const k=kit(),c=hides[i];
    k.box(c,0,1.05,0,.88,.91,1.82,.205);
    for(const s of [-1,1]){
      k.box(c,s*.214,1.02,-.67,.49,.94,.66,.134);
      k.box(cream,s*.427,1.124,.12,.063,.53,.421,.03);
      k.box(cream,s*.425,1.01,-.119,.06,.32,.24,.022);
    }
    k.rod([0,1.26,-.84],[.18,.48,-1.086],.035,c,.019);
    k.rod([.18,.48,-1.086],[.18,.31,-1.1],.064,ink,.02);
    return k.finish();
  });
  const cowHead=M.variants(i=>{
    const k=kit(),c=hides[i];
    k.rod([0,0,0],[0,-.14,.52],.34,c,.28);
    k.box(cream,0,-.179,.63,.595,.62,.52,.086);
    k.box("#d08e79",0,-.42,.86,.51,.25,.269,.074);
    for(const s of [-1,1]){
      k.box(ink,s*.14,-.4,.995,.055,.05,.013);
      k.box(ink,s*.284,-.137,.784,.052,.074,.049);
      k.rod([s*.229,.046,.559],[s*.55,.135,.475],.103,c,.035);
      k.rod([s*.173,.093,.6],[s*.25,.245,.58],.065,"#e6c58d",.011);
    }
    k.box(brass,.426,.03,.56,.098,.114,.032);
    return k.finish();
  });
  const leg=M.variants(i=>{
    const k=kit();
    k.rod([0,0,0],[0,-.75,0],.132,hides[i],.071);
    k.box("#302629",0,-.761,.019,.177,.15,.21,.037);
    return k.finish();
  });
  const barn=M.cached(()=>{
    const k=kit();
    k.box(red,0,2.12,4,12,4.24,8);
    for(let i=-15;i<=15;i++){
      const h=4.25+(15-Math.abs(i))*.162;
      k.box(i%2?"#b33e27":"#9f301d",i*.39,h/2,-.04,.38,h,.15);
    }
    for(const s of [-1,1]){
      k.add(M.moved(M.turnedZ(M.box({w:7.04,h:.26,d:9,color:"#344552"}),-s*.397),s*3.12,5.42,4));
      k.add(M.beam(0,6.75,-.54,s*6.29,4.1,-.54,.217,cream));
      for(const h of [.25,4.15])k.box(cream,s*3,h,-.144,6,.14,.114);
      k.box(cream,s*5.87,2.23,-.167,.18,4.5,.13);
      k.box("#31232a",s*4,2.18,-.15,1.42,1.38,.13);
      for(const y of [1.49,2.19,2.89])k.box(cream,s*4,y,-.23,1.55,.09,.09);
      for(const x of [-.73,0,.73])k.box(cream,s*4+x,2.18,-.23,.091,1.46,.092);
    }
    k.box(cream,0,6.76,4,.28,.19,9.02);
    return k.finish();
  });
  const build=()=>{
    const root=BL.scene.createNode({visible:false}),lighting=F.lighting(true),rand=seed(19);
    const solids=[],zone=BL.dsbMenuZones.zone,menuZones=[],herd=[];
    const ground=kit();
    ground.box("#9aa84c",0,-.24,0,145,.42,145);
    for(let i=0;i<34;i++){
      const a=i*2.4,x=Math.cos(a)*49,z=Math.sin(a)*49;
      ground.puff(x,-1,z,14,3+rand()*6,13,["#586532","#7e9141","#95a34b"],rand);
      node(root,tree(i%3),x*.78,0,z*.78,a,.74+rand()*.67);
    }
    for(const [x,z,s] of [[-14,6,1.22],[15,9,1.02],[-21,-13,1.33],[20,-10,1.11],[-5,-23,1.47],[11,-26,1.4],[-23,16,1.26],[25,12,1.46]]){
      node(root,tree(2),x,0,z,rand()*6,s);
      solids.push([x-.85,x+.85,z-.85,z+.85]);
    }
    for(let i=0;i<25;i++){
      const z=14.5-i*.815,w=3+rand()*.54;
      ground.box("#d4ad6b",0,-.055,z,w,.097,.85);
      if(i>18)ground.box("#d4ad6b",0,-.049,z,17+rand()*1.5,.091,.85);
    }
    for(let i=0;i<1230;i++){
      const x=rand()*57-28,z=rand()*42-24;
      if(Math.abs(x)<1.82||Math.abs(x)<9.3&&z<.3&&z>-5.6)continue;
      const h=.12+rand()*.23,c=z< -5&&x<0?"#ceaa53":i%2?"#6e882c":"#bfbc51";
      node(root,BL.hubModels.grass(),x,-.038,z,i*.29,h*3.1);
      if(i%5===0)ground.add(M.beam(x,-.06,z,x+.06,h,z-.04,.026,c));
      if(i%10===0)ground.box(i%3?"#ffdc62":"#fff4ce",x+.055,h,z-.04,.12,.071,.113);
    }
    node(root,ground.finish(),0,0,0);
    // Round bales, sun-bleached end grain and two loops of baling twine.
    const bale=kit();
    bale.rod([0,.66,-.68],[0,.66,.68],.68,"#ca903a");
    for(const z of [-.685,.685]){
      for(const r of [.18,.35,.54,.66])bale.add(M.moved(M.turnedX(M.torus(r,.021,"#e9b85a",0,16,4),Math.PI/2),0,.66,z));
      bale.add(M.moved(M.turnedX(M.torus(.681,.023,cream,0,16,4),Math.PI/2),0,.66,z*.53));
    }
    const roll=bale.finish();
    for(const [x,z] of [[-14,-18],[9,-20],[8,12.9],[-9,12.9]]){
      for(const s of [-1,1])node(root,roll,x+s*.71,0,z);
      node(root,roll,x,1.2,z);
      if(z>0)solids.push([x-1.43,x+1.43,z-.71,z+.71]);
    }
    node(root,barn(),0,0,14.6);
    const exitDoor=F.door(root,0,14.29,Math.PI,"TO THE SHOP",blue);
    const far=node(root,barn(),-10,0,-22,Math.PI,1.25);
    F.door(far,0,-.31,Math.PI,"HAY LOFT",red);
    const rails=kit();
    const fence=(x,z,dx,dz,n)=>{
      for(let i=0;i<=n;i++){
        rails.box("#805131",x+i*dx,.73,z+i*dz,.17,1.54,.17);
        if(i<n)for(const h of [.46,.93])rails.box("#bc8952",x+(i+.5)*dx,h,z+(i+.5)*dz,Math.abs(dx)+.1,.14,Math.abs(dz)+.1);
      }
    };
    fence(-18,-5.8,3,0,12);
    for(const s of [-1,1]){fence(s*18,-5.8,0,2.9,7);fence(s*6,14.5,s*3,0,4);}
    fence(0,-20.8,0,3,2);fence(0,-10.8,0,2.5,2);
    node(root,rails.finish(),0,0,0);
    const gate=node(root,null,0,0,-14.8);
    for(const h of [.33,.84,1.32])block(gate,red,0,h,2,.111,.13,4);
    node(gate,M.beam(0,.34,0,0,1.32,4,.11,red),0,0,0);
    const sign=(x,title)=>{
      block(root,ink,x,.55,-5.67,2.7,.412,.12);label(root,title,x,.55,-5.6,.267);
    };
    sign(0,"PASTURE GATE");sign(-8,"FLORIDA BEEF");
    for(let i=0;i<7;i++){
      const tone=i%3,x=-3-(i%4)*2.83,z=-8.43-Math.floor(i/4)*6.64+rand()*.76;
      const body=node(root,cowBody(tone),x,0,z,.42+rand()*.5,i===3?.72:1),head=node(body,cowHead(tone),0,1.23,.79),legs=[];
      for(const a of [-1,1])for(const b of [-1,1])legs.push(node(body,leg(tone),a*.257,.837,b*.58));
      herd.push({body,head,legs,x,z,yaw:body.rotation.y});
    }
    // Wind pump, rotating impeller, open trough, brass spout.
    const mill=node(root,null,9,0,-4.35),wheel=node(mill,null,0,6.38,.87);
    solids.push([7.63,10.37,-5.8,-1.8]);
    const tower=kit();
    for(const s of [-1,1])for(const a of [-1,1]){
      tower.rod([s,0,a],[s*.24,6.4,a*.24],.075,"#5f4e44");
      tower.rod([s,0,a],[-s*.52,4.32,a*.52],.045,oak);
    }
    tower.spin("#6a8087",0,0,1.57,[[0,0],[1,0],[1,.87],[.9,.88],[.9,.26],[0,.26]],24);
    tower.rod([0,.1,0],[0,1.6,0],.09,brass);tower.rod([0,1.6,0],[0,1.6,1.3],.08,brass);
    node(mill,tower.finish(),0,0,0);
    const water=node(mill,M.lathe({profile:[[.89,0],[0,0]],segments:24,color:"#52bcca",emissive:.25}),0,.33,1.57);
    const stream=block(mill,"#99deec",0,1.2,1.3,.08,.91,.08,.3);stream.visible=false;
    for(let i=0;i<14;i++){
      const a=i*2*Math.PI/14;
      block(wheel,i%2?cream:red,Math.sin(a)*1.18,Math.cos(a)*1.18,0,.34,1.56,.095).rotation.z=-a;
    }
    node(wheel,M.turnedX(M.torus(1.85,.046,ink),Math.PI/2),0,0,.08);
    block(wheel,brass,0,0,0,.86,.86,.31);
    let fill=0,opened=false,elapsed=0;
    const pump=()=>{if(!fill)fill=.001;};
    const release=()=>{if(fill>=1)opened=true;};
    const update=(dt,time)=>{
      lighting.time=time;wheel.rotation.z-=dt*(fill>0&&fill<1?2.8:.48);
      if(fill>0)fill=Math.min(1,fill+dt*.53);
      water.position.y=.33+fill*.46;stream.visible=fill>0&&fill<1;
      if(opened)elapsed+=dt;
      gate.rotation.y=Math.min(1.53,elapsed*1.38);
      for(let i=0;i<herd.length;i++){
        const c=herd[i],t=Math.max(0,elapsed-i*1.34-1.12),u=Math.min(1,t/(3.8-i%4*.21)),v=Math.max(0,Math.min(1,(t-(3.8-i%4*.21))/3.78));
        const moving=u>0&&v<1,dx=3+i%4*2.9,dz=i<4?-8.37:-16.37;
        const p=c.body.position;
        p.x=c.x*(1-u)+v*dx;p.z=c.z*(1-u)-12.8*(u-v)+dz*v;
        const yaw=moving?Math.atan2(u<1?-c.x:dx,u<1?-12.8-c.z:dz+12.8):v===1?-c.yaw:c.yaw;
        const delta=yaw-c.body.rotation.y;
        c.body.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*6);
        c.head.rotation.x=moving?.19:.49+.45*Math.sin(time*.86+i*3);
        c.head.rotation.y=.12*Math.sin(time*1.27+i);
        for(let j=0;j<4;j++)c.legs[j].rotation.x=moving?Math.sin(t*8)*.39*(j===0||j===3?1:-1):0;
      }
    };
    menuZones.push(zone("pump","Wind pump",9,-2,3,3.6),zone("gate","Pasture gate",0,-4,2.7,2.6),zone("range","Meet the herd",-8,-4,3,2.9));
    return {id:"farmer-ranch",root,lighting,menuZones,update,pump,release,get filled(){return fill>=1;},get opened(){return opened;},get complete(){return elapsed>14.6;},
      solids,seats:[],exitDoor,groundAt:()=>0,ceiling:18,spawnYaw:0,followDistance:4,spawn:{x:0,y:0,z:9.21},exit:{x:0,y:0,z:13.36},
      bounds:{minX:-17.86,maxX:17.86,minZ:-5.19,maxZ:14},tomatoContact:(x,y,z)=>y<.1||z< -5};
  };
  BL.farmerRanch={build};
})();
