// Daily routines in the existing exterior. Solar time sets the scene, elapsed time animates the people.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,M=BL.models,K=BL.dressing.beach,A=BL.dsbLifeModels,PI=Math.PI,TAU=2*PI;
  const node=(parent,geometry,x=0,y=0,z=0,yaw=0)=>{
    const n=S.createNode({geometry,position:{x,y,z},rotation:{x:0,y:yaw,z:0},sightHidden:true});
    S.addChild(parent,n);return n;
  };
  const ease=v=>v<=0?0:v>=1?1:v*v*(3-2*v);
  const VIEWS={
    "evening-gate":{yaw:1.075,pitch:.1,dist:12,target:{x:-45,y:40.1,z:-48}},
    "fishers":{yaw:.26,pitch:.34,dist:11,target:{x:-40.7,y:1.1,z:64}},
    "panigyri":{yaw:.29,pitch:.23,dist:16,target:{x:-58,y:5.2,z:35}},
    "sea-rose":{yaw:-2.64,pitch:.62,dist:9,target:{x:74.7,y:3.7,z:15.4}}
  };
  // Sitting folds both legs forward. Hands, head and feet share the beach staff's joints.
  const local=(parent,x,y,z,yaw,i,sitting=false)=>{
    const body=node(parent,K.uniform(i),x,y,z,yaw),head=node(body,K.head(i),0,1.3,0);
    const arm=node(body,K.arm(i),.305,1.05,0),other=node(body,K.arm(i),-.305,1.05,0);
    for(const side of [-1,1])node(body,K.leg(i),side*.125,.55,0).rotation.x=sitting?-1.47:0;
    return {body,arm,other,head};
  };
  const harbor=(group,structures)=>{
    const fleet=node(group,null),boat=node(fleet,BL.dressing.coastal("boat")),crew=local(boat,-.31,.74,-.28,-PI/2,2);
    // Working berth on the inside of the western pier. Nothing crosses the two deck surfaces.
    const box=node(fleet,A.catchBox()),stack=node(group,A.catchBox(),-41.95,1.35,63.15);
    structures.push(stack);
    node(stack,A.catchBox(),.01,.285,.02,.08);
    const dock=local(fleet,-41.96,1.35,64.75,PI*.67,0);
    const birds=[];
    for(let i=0;i<3;i++){
      const body=node(fleet,A.gull());
      birds.push({body,left:node(body,A.wing()),right:node(body,A.wing(),0,0,0,PI)});
    }
    const update=(t,hour,low,calm,stats)=>{
      // The crew leaves at dawn, works beyond the breakwater and lands the catch at dusk.
      const out=ease((hour-5.85)/.25)*(1-ease((hour-16.8)/.35)),working=hour>5.45&&hour<19.5;
      const run=out*(63+7*Math.sin(t*.095)),atSea=ease((run-37)/20),p=boat.position;
      p.x=-40.03+atSea*7*Math.sin(t*.073);p.z=64+run;p.y=-.3+.052*Math.sin(1.4*t);
      boat.rotation.y=PI+atSea*.65*Math.sin(t*.086);
      boat.rotation.z=.038*Math.sin(t*1.57);boat.rotation.x=.028*Math.sin(t*1.34);
      boat.glow=.32;crew.body.visible=working;
      const landed=working&&hour>=17.15;
      stats.landed=landed;stats.offshore=out;
      dock.body.visible=landed;box.visible=landed;
      const f=(t%8)/8,lift=ease(f*4),reach=ease((f-.18)*2.6),set=ease((f-.56)*4);
      if(landed){
        box.position.x=p.x-.66-1.25*reach;box.position.y=p.y+.77+1.75*lift-.62*set;
        box.position.z=64.72-1.53*set;
        box.rotation.y=.08*set;box.visible=f<.88;
        crew.arm.rotation.x=-1.45*lift*(1-reach);crew.other.rotation.x=crew.arm.rotation.x;
        dock.body.rotation.y=PI*(.52+.48*set);dock.arm.rotation.x=dock.other.rotation.x=-1.5*reach*(1-.6*set);
      }else crew.arm.rotation.x=crew.other.rotation.x=working?-.86-.26*Math.sin(t*1.6):0;
      for(let i=0;i<birds.length;i++){
        const b=birds[i];b.body.visible=working&&!calm&&(!low||i===0);if(!b.body.visible)continue;
        const a=t*(.56+i*.058)+i*2.1,r=2.5+i*.9;
        b.body.position.x=p.x+Math.sin(a)*r;b.body.position.z=p.z+Math.cos(a)*r;
        b.body.position.y=4+.63*i+.57*Math.sin(a*2);b.body.rotation.y=a+PI/2;
        b.right.rotation.z=b.left.rotation.z=.35*Math.sin(t*8+i)*Math.max(0,Math.sin(a*2));
      }
    };
    return {update,boat};
  };
  const village=(group,land,structures)=>{
    const people=[],shutters=[],tables=[];
    const table=(x,z,yaw,i,y=land.heightAt(x,z))=>{
      const base=node(group,A.supper(),x,y,z,yaw);
      const shell=S.createNode({geometry:M.box({w:2.34,h:1,d:1.15,color:"#774f38"}),position:{x,y:y+.4,z},rotation:{x:0,y:yaw,z:0}});
      structures.push(shell);
      const a=local(base,-.96,.025,0,PI/2,i,true),b=local(base,.96,.025,0,-PI/2,(i+1)%4,true);
      for(const v of [a,b])node(v.arm,BL.dressing.beach.treat(i%2),0,-.42,.055).scale.x=.8;
      people.push(a,b);tables.push(base);
    };
    const cafe=land.buildings[4];
    table(cafe.x,cafe.z,cafe.yaw,1,cafe.floor+cafe.h);
    table(-52.96,33.47,1.94,0);table(-62.46,38.44,1.94,2);
    const cord=node(group,A.cord(),-58,8.62,36.42,.38);
    for(const side of [-1,1]){
      const x=-58+side*5.6*Math.cos(.38),z=36.42-side*5.6*Math.sin(.38),y=land.heightAt(x,z);
      const post=node(group,M.bevelBox({w:.135,h:9.05-y,d:.135,color:"#84442c",bevel:.022}),x,(8.85+y)*.5,z);
      structures.push(post);
    }
    for(const index of [9,12,15,18]){
      const b=land.buildings[index],house=node(group,null,b.x,b.floor,b.z,b.yaw);
      // A pair of operating shutters over a real window, pivoted at the outside hinges.
      const front=b.d/2;
      for(const side of [-1,1]){
        const hinge=node(house,null,side*.52,b.h-.93,front+.24);
        node(hinge,A.panel(),-side*.26,0,0);
        shutters.push({hinge,side,index});
      }
      if(index===15){
        const gardener=local(house,-.78,b.h,.57,.92,index%4);
        node(house,M.bevelBox({w:1.46,h:.62,d:.43,color:"#faf0d6",bevel:.055}),.15,b.h+.31,1.18);
        node(house,BL.dressing.coastal("flowerbox"),.15,b.h+.58,1.18);
        node(gardener.arm,A.can(),0,-.44,.09);
        people.push(gardener);
      }
    }
    const watchers=[local(group,-36.6,land.heightAt(-36.6,-41.2),-41.2,-2.26,2),
      local(group,-37.4,land.heightAt(-37.4,-41.4),-41.4,-2.12,1)];
    const disk=node(group,A.rose(),-35.85,land.heightAt(-35.85,-43)+.04,-43);
    disk.rotation.z=Math.atan((land.heightAt(-35.45,-43)-land.heightAt(-36.25,-43))/.8);
    disk.rotation.x=-Math.atan((land.heightAt(-35.85,-42.6)-land.heightAt(-35.85,-43.4))/.8);
    disk.scale.x=disk.scale.z=.7;
    const update=(t,h,opts,stats)=>{
      const party=h>=18||h<1,setting=h>12&&opts.sunAltitude<10&&opts.sunAltitude> -5;
      stats.festival=party;stats.sunset=setting;
      cord.glow=party?.94:0;
      for(const v of watchers){v.body.visible=setting;v.head.rotation.y=.11*Math.sin(t*.48);}
      for(const s of shutters){
        const a=ease((h-6-s.index*.08)*1.8)*ease((20+s.index*.11-h)*1.8);
        s.hinge.rotation.y=s.side*2.86*a;
      }
      for(let i=0;i<people.length;i++){
        const v=people[i],garden=i>=6,phase=t*.86+2*i;
        v.body.visible=garden?h>7&&h<17:i<2?h>=7&&h<17:party;
        if(!v.body.visible)continue;
        v.head.rotation.y=.26*Math.sin(phase);v.head.rotation.x=.075*Math.cos(phase*1.5);
        v.arm.rotation.x=garden?-1.32-.33*Math.sin(phase):-1.46-.62*Math.max(0,Math.sin(phase*.55))**4;
        v.arm.rotation.z=.12;v.other.rotation.x=party?-.97-.54*Math.sin(phase*3):-.32;
      }
    };
    return {update,tables};
  };
  const trail=(group,land,structures,hud)=>{
    // Follow the actual shallow shelf. The jar's handles clear the surface in a trough.
    let lo=71,hi=94;
    for(let i=0;i<18;i++){const x=(lo+hi)*.5;if(land.heightAt(x,36)>-.99)lo=x;else hi=x;}
    const jar=node(group,A.jar(),lo,land.heightAt(lo,36)-.04,36,-.87);
    jar.rotation.z=-.23;
    jar.scale.x=jar.scale.y=jar.scale.z=1.48;
    // A partial second vessel on the strand points toward the buried pair of handles.
    const shard=node(group,A.jar(),lo-2.45,land.heightAt(lo-2.45,36.6)-.14,36.6,.28);
    shard.rotation.z=1.09;shard.scale.x=shard.scale.y=shard.scale.z=.65;
    const mosaic=(x,z,r)=>{
      const d=node(group,A.rose(),x,land.heightAt(x,z)+.034,z);d.scale.x=d.scale.z=r;
      d.rotation.z=Math.atan((land.heightAt(x+.4,z)-land.heightAt(x-.4,z))/.8);
      d.rotation.x=-Math.atan((land.heightAt(x,z+.4)-land.heightAt(x,z-.4))/.8);return d;
    };
    const rose=mosaic(74.7,15.4,1.19),key=mosaic(80.16,25.46,.8);
    rose.position.y+=.035;
    // Straddle the tidal shelf beyond the dogs' patrols. The opening faces the jar.
    const passage=node(group,null,81,0,27,.5),parts=[];
    for(let k=-1;k<=1;k++){
      for(const side of [-1,1]){
        const x=side*2.64;
        for(let j=0;j<5;j++)parts.push(M.bevelBox({w:1.86+j*.045,h:1.23,d:2.13,color:["#826759","#ac8e77","#bca58c","#d1b79a","#af9179"][(k+2+j)%5],
          offset:{x:x+side*(j%2)*.14,y:-1.35+j*1.1,z:k*2.03},bevel:.16}));
      }
      for(let j=-4;j<=4;j++){
        const a=j*.315,stone=M.bevelBox({w:.84,h:1.18,d:2.16,color:j===0?"#e9d6b1":j%2?"#d1b595":"#c2a784",bevel:.083});
        parts.push(M.moved(M.turnedZ(stone,-a),2.42*Math.sin(a),2.94+2.18*Math.cos(a),k*2.03));
      }
    }
    passage.geometry=M.merge(...parts);structures.push(passage);
    for(const side of [-1,1]){
      node(passage,BL.dressing.coastal("vine"),side*2.68,.33,side*3.11,side<0?PI:0);
      node(passage,BL.dressing.mediterranean("shrub"),side*2.63,3.48,side*2.34);
      for(const edge of [-1,1]){
        node(passage,M.bevelBox({w:2.03,h:.19,d:.42,color:"#d9c3a3",bevel:.04}),side*2.72,2.86,edge*3.01);
        node(passage,M.box({w:1.91,h:.072,d:.36,color:"#305b79"}),side*2.72,2.72,edge*3.024);
      }
      const lamp=node(passage,BL.dsbAtmosphere.lantern(),side*1.58,2.47,side*1.36);lamp.glow=.96;
    }
    const finds=[rose,key,jar],labels=["Read the sea rose","Trace the arch seal","Inspect the amphora"];
    const clues=["1 / 3 · Find the seal under the arch.","2 / 3 · Wade southeast to the clay jar.","3 / 3 · Your footsteps light the sea at night."];
    let step=0;
    const near=p=>{
      for(let i=0;i<finds.length;i++){
        const q=finds[i].position;
        if(Math.abs(p.y-q.y)<2.7&&Math.hypot(p.x-q.x,p.z-q.z)<2.36)return i;
      }
      return -1;
    };
    const hint=["Start at the sea rose by the ruins.","Walk southeast beneath the arch.","Look in the shallows beyond the arch.","Sea rose · Voyage complete"];
    const act=p=>{
      const i=near(p);if(i<0)return false;
      if(i<step)return false;
      if(i>step){hud.toast(hint[step],"dsb-rose");return true;}
      hud.toast(clues[step++],"dsb-rose");
      if(step<3)BL.destinationMap.guide("sea-rose");
      else BL.destinationMap.guide("panigyri");
      return true;
    };
    return {finds,act,get step(){return step;},label(p){const i=near(p);return i<step?null:i===step?labels[i]:"Read the clue";}};
  };
  // Follow actual wave and foot contacts. No second water surface, framebuffer or per-frame geometry.
  const seaLight=(parent,water,boat,jar)=>{
    const pool=[];
    for(let i=0;i<32;i++)pool.push(node(parent,A.sparks()));
    const update=(t,low,amount,stats)=>{
      let count=0;
      const limit=low?12:pool.length;
      if(amount>.005){
        for(let i=5;i<water.impulses.length&&count<limit;i++){
          const p=water.impulses[i],q=p.node;if(!q.visible||q.position.y>-.15)continue;
          const n=pool[count++];Object.assign(n.position,q.position);n.position.y+=.026;
          n.rotation.y=q.rotation.y;n.scale.x=q.scale.x;n.scale.z=q.scale.z;n.glow=amount*(1-p.age/p.life);
        }
        for(let i=0;i<3&&count<limit;i++){
          const n=pool[count++],a=t*.43+i*TAU/3;
          n.position.x=jar.position.x+Math.cos(a)*1.06;n.position.z=jar.position.z+Math.sin(a)*1.06;
          n.position.y=-.249;n.scale.x=.46;n.scale.z=.56;n.glow=amount*(.92+.34*Math.sin(t*1.87+i));
        }
        for(let i=0;i<6&&count<limit;i++){
          const n=pool[count++],k=(i/6+t*.32)%1;
          n.position.x=boat.position.x+(i%2?1:-1)*(.96+k*.44);n.position.z=boat.position.z+1.6-k*4.7;
          n.position.y=-.237;n.glow=amount*(1-k*.67)*1.3;n.scale.x=.33+k*.39;n.scale.z=.65;
        }
        for(let i=0;i<water.swash.length&&count<limit;i++){
          const q=water.swash[i].node;if(!q.visible||q.smokeOpacity<.1)continue;
          const n=pool[count++];Object.assign(n.position,q.position);n.position.y+=.026;
          n.rotation.y=q.rotation.y;n.scale.x=.72;n.scale.z=.14;n.glow=q.smokeOpacity*amount*1.4;
        }
      }
      for(let i=0;i<pool.length;i++)pool[i].visible=i<count;
      stats.sparks=count;
    };
    return update;
  };
  const create=({root,land,structures,nature,enrichment,waterInteraction,hud,renderer})=>{
    const group=node(root,null);
    // Clear low scrub from the mosaic, keeping the rocks along the dogs' patrols.
    const blocked=(x,z)=>Math.hypot(x-74.7,z-15.4)<2.25;
    const free=(x,z,r)=>!enrichment.reserved(x,z,r)&&z<18;
    nature.rehome(blocked,free);enrichment.rehome(blocked,free);
    const port=harbor(group,structures),town=village(group,land,structures),path=trail(group,land,structures,hud);
    const glow=seaLight(group,waterInteraction,port.boat,path.finds[2]);
    const stats={landed:false,offshore:0,festival:false,sunset:false,sparks:0};
    const update=(time,hour,day,o,calm)=>{
      const low=renderer.kind==="canvas2d"||renderer.quality==="low",t=calm?0:time;
      port.update(t,hour,low,calm,stats);town.update(t,hour,o,stats);
      const bloom=day%3===0||path.step===3;
      glow(t,low,!calm&&bloom?ease((-o.sunAltitude-3)/9)*(1-o.clouds*.82):0,stats);
      for(let i=0;i<path.finds.length;i++)path.finds[i].glow=i<path.step?1:i===path.step?.54+.21*Math.sin(2*t):0;
    };
    return {group,stats,path,port,town,update,dispose:()=>S.removeChild(root,group)};
  };
  BL.dsbIslandLife={VIEWS,create};
})();
