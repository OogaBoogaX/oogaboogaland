// The harbor outpost. A table camera looks at the same four parcels seen while walking.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,{block}=BL.dsbModels,F=BL.farmerModels;
  const {node,label,kit,seed,oak,brass,cream,red,blue,ink}=F,D=BL.farmerBills;
  const arch=M.cached(()=>{
    const k=kit();
    for(let i=0;i<21;i++){
      const a=(i+.5)*Math.PI/21;
      k.add(M.moved(M.turnedZ(M.box({w:.39,h:.399,d:.55,color:i%3?"#ffe5bb":"#f4cd95"}),a),2.61*Math.cos(a),0,0));
    }
    return k.finish();
  });
  const skiff=M.cached(()=>{
    const k=kit();
    for(let i=0;i<11;i++){
      const w=2.1-.065*(i-5)**2;
      k.box(i%2?"#ac5c2d":"#985025",0,.1,(i-5)*.51,w,.49,.52,.05);
      for(const s of [-1,1])k.box(cream,s*w*.49,.42,(i-5)*.51,.14,.25,.54);
    }
    k.rod([0,.3,0],[0,5,0],.057,oak);
    for(let i=0;i<15;i++){
      const len=2.3-i*.15;
      k.box(i===2?red:cream,.18*Math.sin(i*.21),1+i*.24,len/2+.06,.055,.25,len);
    }
    return k.finish();
  });
  const build=()=>{
    const root=S.createNode({visible:false}),lighting=F.lighting(),solids=[],seats=[],picks=[],rand=seed(205);
    const group=(x,z,yaw=0)=>node(root,null,x,0,z,yaw);
    const solid=(x,z,w,d)=>solids.push([x-w/2,x+w/2,z-d/2,z+d/2]);
    const pick=(n,route)=>{picks.push({node:n,route,kind:"provisions"});return n;};
    const light=(x,y,z,r)=>lighting.lights.set([x,y,z,r,1,.72,.4,0],lighting.lightCount++*8);
    const wood=["#864621","#9f582e","#b16935","#a75f2d"];
    const table=(x,z,w,d,h)=>{
      const t=group(x,z);solid(x,z,w,d);
      for(let i=0;i<7;i++)block(t,wood[i%4],0,h-.072,(i-3)*d/7,w,.144,d/7-.005);
      for(const s of [-1,1]){
        block(t,oak,0,h-.228,s*(d/2-.16),w-.21,.18,.1);
        for(const v of [-1,1]){
          block(t,oak,v*(w/2-.19),(h-.14)/2,s*(d/2-.18),.19,h-.14,.19);
          block(t,brass,v*(w/2-.19),.1,s*(d/2-.18),.21,.18,.21);
        }
      }
      return t;
    };
    // Limestone and glazed border, exposed rafters and copper lanterns.
    block(root,"#bc9f7e",0,-.15,0,18,.22,20);
    for(let x=-8.25;x<9;x+=1.5)for(let z=-9.375;z<10;z+=1.25){
      block(root,["#f1d4a6","#eed0a5","#efd3aa","#ebcfa6"][Math.floor(rand()*4)],x,-.052,z,1.485,.104,1.235);
      if(Math.abs(x)===6.75||Math.abs(z)===8.125){
        block(root,blue,x,.003,z,.44,.006,.44).rotation.y=.785;
        block(root,cream,x,.007,z,.24,.004,.24).rotation.y=.785;
      }
    }
    for(const s of [-1,1]){
      block(root,"#fff2d9",0,3.12,s*10,18,6.24,.3);
      block(root,blue,0,.36,s*9.8,18,.72,.11);
    }
    block(root,"#fff2d9",-9,3.12,0,.27,6.24,20);
    block(root,"#ebca97",0,6.3,0,18,.18,20);
    for(let z=-9;z<=9;z+=3){
      block(root,oak,0,6,z,18,.37,.26);
      for(const s of [-1,1])node(root,M.beam(s*8.8,4.72,z,s*7.28,5.94,z,.19,oak),0,0,0);
      if(z%6===0)for(const x of [-4.6,4.6]){
        block(root,ink,x,5.52,z,.04,.86,.04);
        node(root,F.lantern(),x,4.04,z,0,1.35);light(x,4.22,z,8);
      }
    }
    const exitDoor=F.door(root,0,9.64,Math.PI,"CHORA",blue);
    F.door(root,5,-9.64,0,"FLORIDA RANCH",red);
    // Trailing bougainvillea and a pair of woven kilims frame the return path.
    const vines=kit();
    for(const z of [-9,-3,3,9]){
      for(let j=0;j<17;j++){
        const a=j*.394,x=8.36+.19*Math.cos(j),y=4.86+.42*Math.cos(a)-rand()*.48,d=z+Math.sin(a)*1.34;
        vines.puff(x,y,d,.44,.29,.46,["#244126","#3d672a","#6d902f"],rand);
        if(j%3)vines.puff(x-.32,y-.124,d,.198,.192,.226,["#ad193d","#e62a63","#fd6a99"],rand);
      }
    }
    for(const x of [-4.73,4.73]){
      vines.box(blue,x,2.6,9.775,3.28,3,.065);
      for(const y of [1.28,1.51,3.69,3.92])vines.box(cream,x,y,9.728,3.24,.094,.022);
      for(let j=-4;j<=4;j++)for(let i=-2;i<=2;i++){
        const side=.144*(3-Math.abs(i));
        vines.add(M.moved(M.turnedZ(M.box({color:(j+i)%2?cream:"#dd9440",w:side,h:side,d:.033}),.785),x+j*.336,2.6+i*.382,9.717));
      }
      for(let i=0;i<32;i++)vines.rod([x-1.56+i*.1,1.1,9.73],[x-1.56+i*.1,.89,9.73],.024,cream);
    }
    node(root,vines.finish(),0,0,0);
    // Open colonnade and harbor beyond the rail.
    for(const z of [-9,-3,3,9]){
      block(root,"#fff0d9",8.94,3,z,.48,6,1.08);
      for(const y of [.31,2.66,5.78])block(root,"#f6dbb2",8.94,y,z,.69,.28,1.22);
      node(root,F.planter(),8.04,0,z);solid(8.04,z,.84,.84);
    }
    for(const z of [-6,0,6]){
      node(root,arch(),8.94,2.7,z,-Math.PI/2);
      block(root,"#fff0d9",8.94,5.84,z,.49,.79,6);
      block(root,blue,8.94,.39,z,.25,.78,6);
      block(root,cream,8.94,.86,z,.4,.16,6);
    }
    block(root,"#248da8",47,-1.14,0,78,.18,170,.25);
    const sea=kit();
    for(let i=0;i<290;i++)sea.box(i%3?"#62c8d5":"#cae8df",10+rand()*26,-1.034,rand()*51-25,.035+rand()*.12,.012,.2+rand()*1.2,0,.32);
    for(let j=-4;j<=4;j++){
      sea.puff(41,-1,j*7,9,4+rand()*6,8,["#80583b","#956a4b","#908043","#929544"],rand);
      for(let i=0;i<5;i++){
        const x=34.6+rand()*4,y=(x-34)*.72,z=j*7+i*1.57;
        sea.box("#fff2dc",x,y,z,2.25,3,1.86);
        sea.box(blue,x-1.15,y+.34,z,.1,.86,.48);
        if(!i)sea.puff(x,y+1.47,z,1,1,1,["#12589f","#297cca"],rand);
      }
    }
    node(root,sea.finish(),0,0,0);
    const boat=node(root,skiff(),15,-.86,1,-.35);
    // Provision counter and keeper.
    const counter=table(0,-3.55,5,1.17,1.05);
    for(let i=-7;i<=7;i++)block(counter,wood[(i+7)%4],.305*i,.495,.49,.3,.89,.08);
    for(const y of [.15,.81])block(counter,brass,0,y,.548,4.68,.04,.035);
    label(counter,"ASK THE KEEPER",0,.5,.56,.305);
    const keeper=F.keeper(root,0,-4.53);pick(keeper.head,"keeper");pick(keeper.torso,"keeper");
    solid(0,-4.56,1.45,1);
    for(const s of [-1,1]){
      node(counter,F.planter(),s*2,1.05,0,0,.81);
      node(root,BL.hubModels.barrel(),s*7.38,0,8.5);solid(s*7.38,8.5,1.2,1.2);
    }
    const sign=group(-.5,-9.55);
    block(sign,oak,0,3.72,0,6.77,2.54,.24);
    block(sign,"#ffe2ac",0,3.72,.14,6.52,2.32,.07);
    label(sign,"FARMER BILL'S",0,4.04,.19,.73,red);label(sign,"PROVISIONS",0,3.21,.19,.45,blue);
    // Spice jars, hanging peppers and bundled herbs.
    const spices=kit();
    for(const h of [.66,1.52,2.38]){
      spices.box(oak,-.45,h,-9.22,6.43,.11,.63);
      for(let i=0;i<12;i++){
        const x=-3.27+i*.51,c=["#93452a","#65802b","#cc8433","#ad2919"][i%4];
        spices.spin(c,x,h+.055,-9.22,[[0,0],[.16,0],[.186,.07],[.182,.36],[.132,.43],[.132,.46],[0,.46]],10);
        spices.box(cream,x,h+.31,-9.04,.21,.133,.025);
        spices.spin(brass,x,h+.51,-9.22,[[.144,0],[.144,.069],[0,.069]],10);
      }
    }
    for(let i=0;i<16;i++){
      const x=-3.28+i*.43;
      spices.rod([x,5.91,-9.16],[x,5.56,-9.16],.014,oak);
      for(let j=0;j<8;j++){
        const a=j*2.4,y=5.65-j*.046;
        spices.rod([x,y,-9.16],[x+.19*Math.sin(a),y-.28,-9.16+.18*Math.cos(a)],.07,i%3?"#698338":"#bc2718",.012);
      }
    }
    node(root,spices.finish(),0,0,0);solid(-.45,-9.25,6.6,1.18);
    // Each variant occupies a column. Reuse the same pick targets when inventory changes.
    const columns=[],feature=F.pouch(counter,{kind:3,tone:0},-1.18,1.16,.09);
    const featured={node:feature,kind:"provisions",route:"pack"};
    picks.push(featured);feature.visible=false;
    const plinth=block(counter,red,-1.18,1.11,.09,.94,.15,.58);
    const plaque=label(counter,"SPECIAL",-1.18,1.11,.39,.12);
    plinth.visible=plaque.visible=false;
    const delivery=node(boat,F.crate(),0,.48,-1.45,0,.62);
    delivery.visible=false;
    let lastStock=null,deliveryTime=0;
    // Three shoppable bays. The low shelf at eye level is individually pickable.
    for(let i=0;i<3;i++){
      const z=5.7-3.64*i,n=group(-8.53,z,Math.PI/2);
      solid(-8.38,z,1.23,3.59);
      block(n,"#543427",0,1.99,0,3.49,3.98,.2);
      for(const x of [-1.68,1.68])block(n,oak,x,2,.29,.13,4,.68);
      block(n,red,0,3.79,.4,3.47,.58,.56);
      label(n,["BEEF STICKS","BILTONG","SLABS"][i],0,3.8,.695,.4);
      for(let a=0;a<4;a++){
        const x=(a-1.5)*.754;
        const out=node(n,null,x,1.73,.47);
        block(out,red,0,0,0,.69,.42,.11);
        label(out,"SOLD",0,.087,.065,.119);label(out,"OUT",0,-.089,.065,.119);
        out.visible=false;
        columns.push({out,bags:[]});
      }
      for(let j=0;j<3;j++){
        const y=.4+j*1.047;
        block(n,oak,0,y-.053,.35,3.4,.106,.75);
        block(n,brass,0,y-.059,.731,3.4,.024,.02);
        for(let a=0;a<4;a++){
          const item=D.items.get(D.formats[i][2][a]);
          const bag=F.pouch(n,item,(a-1.5)*.754,y,.48);
          const target={node:bag,route:"item-"+item.code,kind:"provisions"};
          picks.push(target);columns[i*4+a].bags.push(target);
        }
      }
    }
    // Drying alcove, exposed impeller and suspended strips.
    const rack=group(-6.54,-8.86);
    solid(-6.54,-8.86,4.3,1.94);
    block(rack,"#512b1e",0,2.12,-.38,4.05,4.24,.27);
    for(const x of [-2,2])block(rack,oak,x,2.13,.11,.19,4.26,1.53);
    for(const y of [.42,3.01,4.27])block(rack,oak,0,y,.14,4.15,.17,1.61);
    label(rack,"AIR DRIED",0,3.68,.05,.34);
    const rotor=node(rack,null,0,1.82,.02);
    for(let j=0;j<4;j++)block(rotor,brass,0,0,0,.136,1.54,.07).rotation.z=j*.785;
    node(rack,M.turnedX(M.torus(.86,.054,brass),1.57),0,1.82,.08);
    const strips=kit();
    for(let i=-5;i<=5;i++)if(Math.abs(i)>2){
      const x=i*.341;
      strips.rod([x,3,.62],[x,2.54,.62],.023,brass);
      strips.rod([x,2.61,.62],[x+.042,.83+rand()*.51,.62],.14,i%2?"#943d22":"#692a22",.091);
      strips.rod([x-.09,2.49,.718],[x-.065,1.38,.71],.019,"#f7bb82",.011);
    }
    pick(node(rack,strips.finish(),0,0,0),"dry");
    // Two seats share a table beside the water.
    table(6.96,1,1.04,2.9,.81);
    for(const z of [.28,1.72]){
      const x=5.63,n=group(x,z,Math.PI/2);solid(x,z,.82,.87);
      for(const s of [-1,1])for(const t of [-1,1])block(n,oak,s*.32,.26,t*.3,.085,.53,.085);
      block(n,blue,0,.46,0,.85,.15,.81);
      for(const s of [-1,1])block(n,oak,s*.33,.88,-.34,.083,.94,.09);
      for(const y of [.77,1.03,1.25])block(n,blue,0,y,-.34,.73,.131,.094);
      seats.push({x,y:.54,z,ry:Math.PI/2,viewYaw:-Math.PI/2,floor:0,walkAt:{x:4.43,z},sitter:null,lockMovement:true});
    }
    node(root,F.planter(),6.96,.81,1,0,.51);
    const t=table(0,1.45,4,1.54,.94);
    pick(node(t,F.crate(),0,.94,0),"pack");
    label(t,"CHORA  03",0,1.205,.56,.201);
    block(t,red,0,.651,.772,3.4,.395,.06);
    label(t,"PACK YOUR CRATE",0,.658,.81,.277);
    const scale=kit();
    scale.spin(brass,0,0,0,[[0,0],[.27,0],[.254,.066],[.109,.114],[.058,.88],[.093,.92],[0,1]]);
    scale.rod([-.51,.85,0],[.51,.85,0],.032,brass);
    for(const s of [-1,1]){
      const x=.47*s;
      scale.spin(brass,x,.28,0,[[0,0],[.214,.09],[.22,.125],[.19,.105],[0,.02]]);
      for(let i=0;i<3;i++)scale.rod([x,.85,0],[x+.21*Math.cos(i*2.094),.4,.21*Math.sin(i*2.094)],.008,ink);
    }
    node(counter,scale.finish(),1.14,1.05,.239);
    const stamp=kit();
    stamp.box(brass,0,.072,0,.39,.144,.36,.034);
    stamp.spin(oak,0,.144,0,[[0,0],[.15,0],[.069,.06],[.055,.22],[.127,.33],[.13,.39],[.094,.437],[0,.456]]);
    const seal=pick(node(t,stamp.finish(),1.52,.94,0),"review");
    node(t,F.lantern(),-1.51,.94,0);
    const slots=[],samples=[];
    for(const item of D.items.values()){
      const n=F.pouch(t,item,0,1.66,0);n.visible=false;samples.push(n);
    }
    for(let tone=0;tone<4;tone++){
      const n=F.pouch(t,{kind:3,tone},0,1.66,0);n.visible=false;samples.push(n);
    }
    const dress=(target,item)=>{
      const model=samples[item.kind*4+item.tone],n=target.node;
      n.geometry=model.geometry;n.children[0].geometry=model.children[0].geometry;
      n.children[0].position.y=model.children[0].position.y;
      target.route="item-"+item.code;
    };
    const stock=catalog=>{
      const first=catalog.live&&catalog.all.find(v=>v.stock!=="out");
      feature.visible=plinth.visible=plaque.visible=!!first;
      if(first)dress(featured,first);
      for(let i=0;i<3;i++){
        const row=Array.from(catalog.items.values()).filter(v=>v.kind===i);
        for(let a=0;a<4;a++){
          const col=columns[4*i+a],item=row[a],count=!item||item.stock==="out"?0:item.stock==="low"||item.stock==="backorder"?1:3;
          col.out.visible=!!item&&!count;
          for(let j=0;j<3;j++){
            const target=col.bags[j];
            target.node.visible=j<count;
            if(j<count)dress(target,item);
          }
        }
      }
      if(catalog.live){
        if(lastStock&&catalog.all.some(v=>v.stock!=="out"&&lastStock.get(v.id)==="out"))deliveryTime=24;
        lastStock=new Map(catalog.all.map(v=>[v.id,v.stock]));
      }
    };
    for(let i=0;i<4;i++){
      const slot=node(t,null,(i-1.5)*.495,1.04,.045);
      const bags=samples.map(n=>{
        const b=node(slot,n.geometry,0,0,0);b.visible=false;
        const a=n.children[0];node(b,a.geometry,a.position.x,a.position.y,a.position.z,0,a.scale.x);
        return b;
      });
      slots.push({slot,bags,last:null});
    }
    const lid=node(t,null,0,1.43,0);
    for(let i=-3;i<=3;i++)block(lid,wood[(i+3)%4],i*.308,0,0,.303,.08,1.1);
    for(const x of [-.68,.68])block(lid,blue,x,.052,0,.062,.03,1.11);
    block(lid,cream,0,.053,0,1.15,.02,.68);
    label(lid,"PACKED",0,.136,.069,.218,red).rotation.x=-Math.PI/2;
    lid.visible=false;
    let sample=null,sealTime=0;
    const pack=(order,inspect,turn,review=false)=>{
      if(review&&order&&!lid.visible)sealTime=0;
      lid.visible=!!(order&&review);
      if(!lid.visible){seal.position.x=1.52;seal.position.y=.94;}
      if(sample)sample.visible=false;
      sample=inspect?samples[inspect.kind*4+inspect.tone]:null;
      if(sample){sample.visible=true;sample.rotation.y=turn;}
      for(let i=0;i<4;i++){
        const b=sample||lid.visible?null:order?.bags[i],s=slots[i],next=b?s.bags[b.kind*4+b.tone]:null;
        if(next!==s.last){if(s.last)s.last.visible=false;if(next){next.visible=true;s.slot.position.y=1.45;}s.last=next;}
      }
    };
    const update=(dt,time,p)=>{
      lighting.time=time;
      if(lid.visible){
        sealTime=Math.min(1,sealTime+dt*1.48);
        const u=Math.sin(Math.PI*sealTime);
        seal.position.x=1.52*(1-u);seal.position.y=.94+.555*u+.43*Math.abs(Math.sin(2*Math.PI*sealTime));
      }
      keeper.head.rotation.y=Math.max(-.72,Math.min(.72,Math.atan2(p.x,p.z+4.53)));
      keeper.head.rotation.x=.045*Math.sin(time*2);
      deliveryTime=Math.max(0,deliveryTime-dt);delivery.visible=deliveryTime>0;
      boat.position.y=-.86+.065*Math.sin(time*1.37);boat.rotation.z=.032*Math.sin(time);
      rotor.rotation.z=time*.94;
      for(const s of slots)s.slot.position.y=Math.max(1.04,s.slot.position.y-dt*2.5);
    };
    const zone=BL.dsbMenuZones.zone;
    const menuZones=[zone("pack","Pack your crate",0,1.45,3.16,2.53),zone("keeper","Ask the keeper",0,-3.55,3.3,2.04),
      zone("dry","Explore biltong",-6.54,-7.48,2.46,2.38),zone("codes","Swap crate codes",6,1,2.86,2.9)];
    for(let i=0;i<3;i++)menuZones.push(zone("bay"+i,"Inspect "+D.formats[i][0].toLowerCase(),-6.81,5.7-3.64*i,2.28,1.8));
    const clampCamera=(p,f)=>{
      if(!f)return;
      // Keep high-backed fixtures out of the follow sightline, including reverse approaches.
      const dx=p.x-f.x,dz=p.z-f.z;
      for(let i=1;i<=24;i++){
        const x=f.x+dx*i/24,z=f.z+dz*i/24;
        if((Math.abs(x)<2.5&&z>.63&&z<2.32)||(Math.abs(x)<2.68&&z>-5.1&&z<-2.83)||x< -7.61||z< -8.37&&x<3||x< -4.25&&z< -7.71){
          p.x=f.x+dx*(i-1)/24;p.z=f.z+dz*(i-1)/24;p.y=Math.max(p.y,2.42);break;
        }
      }
    };
    const portal={back:{x:5,y:0,z:-6.12},point:{x:5,y:0,z:-9},label:"Visit Florida ranch",id:"farmer-ranch",build:BL.farmerRanch.build,ambience:"ranch",title:"Florida Ranch"};
    return {id:"farmer-bills",root,lighting,solids,seats,picks,pack,stock,update,menuZones,portal,exitDoor,clampCamera,
      groundAt:()=>0,ceiling:6.12,spawnYaw:0,followDistance:3.35,spawn:{x:0,y:0,z:6.21},exit:{x:0,y:0,z:9.14},
      bounds:{minX:-8.64,maxX:8.64,minZ:-9.54,maxZ:9.54},tomatoContact:(x,y,z)=>y<.1||Math.abs(x)>8.6||Math.abs(z)>9.5};
  };
  BL.farmerRoom={build};
})();
