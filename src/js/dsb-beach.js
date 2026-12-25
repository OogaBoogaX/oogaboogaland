// Two shore bars share the existing pergolas. Each runner retraces a dry aisle to the bar.
// All orders, including the visitor's, belong to this visit.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,M=BL.models,K=BL.dressing.beach;
  const names=["LIME BAR","REEF BAR","ICE POPS","MELON"];
  const offers=["Try lime fizz","Try reef punch","Get an ice pop","Get watermelon"];
  const greetings=["Fresh lime and mint!","Passion fruit and hibiscus!","Mango or berry? Both!","Picked this morning!"];
  const drinks=["Lime fizz","Reef punch"];
  const node=(parent,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z},sightHidden:true});S.addChild(parent,n);return n;
  };
  const staff=(parent,i,runner)=>{
    const root=node(parent,K.uniform(i)),head=node(root,K.head(i),0,1.3,0);
    const left=node(root,K.arm(i),.307,1.047,0),right=node(root,K.arm(i),-.307,1.047,0);
    const a=node(root,K.leg(i),-.126,.55,0),b=node(root,K.leg(i),.126,.55,0);
    if(runner){
      left.rotation.x=-Math.PI/2;left.rotation.z=-.24;
      node(root,K.tray(),.195,1.134,.47);
    }else left.rotation.x=-1;
    return {root,head,left,right,a,b};
  };
  const build=({root,land,enrichment,nature,structures})=>{
    const group=node(root,null),shops=[],beds=[];
    const shell=S.createNode();
    structures.push(shell);
    const solid=(x,y,z,w,h,d,yaw=0)=>{node(shell,M.box({w,h,d,color:"#834329"}),x,y,z).rotation.y=yaw;};
    const shop=(x,z,i,roof)=>{
      const bar=i<2,y=land.heightAt(x,z)+.93,w=bar?3.5:2.42;
      const stand=node(group,K.counter(i),x,y,z);
      solid(x,y-.98,z,w,2.0,.85);
      BL.dsbModels.sign(stand,bar?"BAR":names[i],.026,-.493,.446,bar?.29:.266,"#fff3be");
      const rear=land.heightAt(x,z-.74),vendor=staff(group,i,false);
      Object.assign(vendor.root.position,{x,y:rear-.026,z:z-.74});
      solid(x,rear+.75,z-.74,.62,1.5,.49);
      if(bar){
        // Display the house drink before the first pickup, sharing the tray mesh.
        node(stand,K.treat(i),-.41,.01,.14);
        const canopy=node(group,K.canopy(i),x,roof.y,roof.z);
        BL.dsbModels.sign(canopy,names[i],.04,2.63,1.88,.51,i?"#ff8990":"#72ffdf");
        BL.dsbModels.sign(canopy,names[i],-.04,2.63,-2.04,.51,"#fff3be").rotation.y=Math.PI;
      }else{
        node(stand,K.treat(i),-.46,.39,.13);
        solid(x,y+1.6,z-.1,2.68,.35,1.83);
        BL.dsbModels.sign(stand,names[i],-.032,1.69,-1.21,.39,"#fff3be").rotation.y=Math.PI;
      }
      shops.push({x,y,z,i,vendor,wave:0,label:offers[i]});
    };
    for(const p of enrichment.placements)if(p.region==="beach"&&p.kind==="pergolaroof")shop(p.x,p.z+.28,shops.length,p);
    shop(13,67.6,2);shop(32.2,65.55,3);
    // Clear the counters and their serving aprons without moving any building or path.
    const blocked=(x,z,r)=>z>61&&x>0&&x<52&&shops.some(p=>Math.abs(x-p.x)<(p.i<2?1.86:1.22)+r&&Math.abs(z-p.z-.64)<1.88+r);
    nature.rehome(blocked,(x,z,r)=>z<61&&!enrichment.reserved(x,z,r));
    for(const [x,z,v,yaw] of [[6.7,65.1,1,.2],[11,67,0,3],[33.95,66.9,1,-.4],[44.1,67,2,3.4],[50.2,68.5,0,0]]){
      const y=land.heightAt(x,z);
      node(group,BL.dressing.palm(v),x,y-.17,z).rotation.y=yaw;
      solid(x,y+1.1,z,.47,2.5,.47);
    }
    // Sagging strings run from canopy to canopy, high above the beach path.
    const festoon=[],colors=["#ff5470","#ffd04b","#38edcc","#ff9358"];
    const line=(a,b)=>{
      const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.66);
      let x=a.x,y=a.y,z=a.z;
      for(let j=1;j<=n;j++){
        const t=j/n,u=a.x+(b.x-a.x)*t,v=a.y+(b.y-a.y)*t-2.1*t*(1-t),w=a.z+(b.z-a.z)*t;
        festoon.push(M.beam(x,y,z,u,v,w,.024,"#763a27"));
        if(j<n){
          const color=colors[j%4];
          festoon.push(M.lathe({profile:[[0,-.15],[.093,-.09],[.09,-.02],[0,0]],segments:6,color,emissive:1.25}));
          M.moved(festoon[festoon.length-1],u,v,w);
          if(j%2){
            const flag=M.geometry(),rgb=BL.math.hexToRgb(color);
            M.pushVert(flag,x+.12*(u-x),y-.02,z+.12*(w-z));M.pushVert(flag,(x+u)/2,(y+v)/2-.42,(z+w)/2);
            M.pushVert(flag,u-.12*(u-x),v-.02,w-.12*(w-z));
            M.face(flag,[0,1,2],rgb,{emissive:.23});M.face(flag,[2,1,0],rgb,{emissive:.23});festoon.push(flag);
          }
        }
        x=u;y=v;z=w;
      }
    };
    const anchors=[];
    for(const i of [0,2,3,1]){
      const p=shops[i],x=p.x+(i===0?2:i===1?-2:1.06),z=p.z-(i<2?1.78:1.06),y=land.heightAt(x,z)+4.5;
      const base=land.heightAt(x,z)-.13;
      festoon.push(M.beam(x,base,z,x,y,z,.085,"#91542c"));anchors.push({x,y,z});
      if(i>=2)solid(x,base+2.25,z,.085,4.5,.085);
    }
    for(let i=1;i<anchors.length;i++)line(anchors[i-1],anchors[i]);
    node(group,M.merge(...festoon));
    // Dry routes around the actual post, chair and cart footprints, listed in
    // parasol order. The last metre approaches the cushion from its free side.
    const west=[4.2,66.95],east=[46.4,70.62],bend=[44.8,71.42];
    const inland=[west,[5.4,68.15],[7.8,68.95],[9.4,67.35],[11.4,68.55],[17,70.15]];
    const aisles=[
      [west],
      [west,[5.4,68.15],[6.6,68.55]],
      [west,[5.4,68.15],[7.8,68.95],[9,67.75],[10.2,68.55],[13.4,73.75]],
      inland,
      [...inland,[18.5,73.6]],
      [east,bend,[40.4,67.82],[36,66.22],[35.2,67.02]],
      [east,bend,[41.2,72.22],[40.4,71.82]],
      [east,bend]
    ];
    for(const p of enrichment.placements)if(p.kind==="lounger"){
      const j=beds.length,i=aisles[j][0]===east?1:0,side=i||j===3?1:-1,guest=j===0||j===3||j===4||j===7;
      const path=aisles[j].map(([x,z])=>({x,z}));path.push({x:p.x+side*1.27,z:p.z});
      const seat={x:p.x,y:p.y+.63,z:p.z,ry:p.yaw,walkAt:{x:0,z:0},floor:0,sitter:null};
      const bed={p,i,side,guest,seat,path,label:"Lounge · order "+drinks[i].toLowerCase()};
      beds.push(bed);
      if(!guest)continue;
      // Apply the same shear as the instanced canvas so the guest stays on the cushion.
      const mesh=M.turnedY(M.moved(M.merge(K.bather(j>>1)),0,.57,-.34),p.yaw);
      for(let k=0;k<mesh.verts.length;k+=3)mesh.verts[k+1]+=p.gx*mesh.verts[k]+p.gz*mesh.verts[k+2];
      node(group,mesh,p.x,p.y,p.z);
      const shoulderX=p.x+side*.28+.07,shoulderZ=p.z-.72;
      bed.arm=node(group,K.reach(j>>1),shoulderX,p.y+.89+p.gz*(-.72)+p.gx*(shoulderX-p.x),shoulderZ);
      bed.arm.rotation.x=-.76;
      solid(p.x,p.y+.85,p.z-.32,.65,.64,1.19,p.yaw);
      bed.glass=node(bed.arm,K.treat(i),0,-.48,0);
      bed.glass.visible=false;bed.sip=0;
    }
    return {group,shops,beds,root,land};
  };
  const create=({group,shops,beds,root,land},{avatar,crew,pilot,hud,fx,camera})=>{
    const servers=[];
    const hand=node(avatar.parts.armL,K.treat(2),0,avatar.parts.fingersL.position.y,0);
    hand.visible=false;
    let hold=0,order=null,seated=null,jet=false,frameSeat=false;
    const take=i=>{
      hand.geometry=K.treat(i);hand.visible=true;hold=3.2;
    };
    // Keep-ups on the open sand. A return counts only on the way down, within reach.
    const ball={x:20.6,z:69.2,vy:0,hits:0,best:0,ready:true,label:"Play keep-ups"};
    const floor=land.heightAt(ball.x,ball.z)+.39;
    ball.node=node(group,K.ball(),ball.x,floor,ball.z);
    ball.node.rotation.z=.58;
    const bounce=dt=>{
      const n=ball.node;
      n.position.y+=(ball.vy-4.9*dt)*dt;ball.vy-=9.8*dt;
      n.rotation.x+=dt*2.7;n.rotation.z+=dt*1.8;
      if(n.position.y<=floor){
        n.position.y=floor;
        if(ball.hits){
          ball.best=Math.max(ball.best,ball.hits);
          fx.sayAt(ball.x,floor+1,ball.z,"Hits "+ball.hits+" · Best "+ball.best);
          ball.hits=0;ball.ready=true;ball.label="Play again";
        }
        ball.vy=ball.vy<-.8?-ball.vy*.38:0;
      }else if(ball.vy<0&&n.position.y<=floor+1.36&&ball.hits){ball.ready=true;ball.label="Hit now!";}
    };
    const contains=p=>p.z>=61&&p.z<=78&&p.x>=0&&p.x<=52;
    const near=()=>{
      const p=avatar.root.position;
      if(!contains(p)||avatar.camp.seat||Math.abs(p.y-avatar.baseY-land.heightAt(p.x,p.z))>.75)return null;
      let best=null,d=2.28;
      if(Math.hypot(p.x-ball.x,p.z-ball.z)<1.95)return ball;
      for(const shop of shops){
        const r=Math.hypot(p.x-shop.x,p.z-shop.z);
        if(r<d){d=r;best=shop;}
      }
      for(const bed of beds){
        const r=Math.hypot(p.x-bed.p.x,p.z-bed.p.z);
        if(!bed.guest&&r<d){d=r;best=bed;}
      }
      return best;
    };
    const act=()=>{
      const q=near();if(!q)return false;
      if(q===ball){
        if(ball.ready){
          ball.ready=false;ball.hits++;ball.vy=Math.sqrt(19.6*(floor+2.1-ball.node.position.y));
          ball.label="Wait for the drop";
          fx.sayAt(ball.x,floor+2.4,ball.z,String(ball.hits),.65);
        }
        return true;
      }
      if(q.vendor){
        q.wave=2;q.vendor.root.rotation.y=avatar.root.position.z<q.z-.74?Math.PI:0;take(q.i);fx.sayAt(q.x,q.vendor.root.position.y+1.9,q.z-.74,greetings[q.i]);return true;
      }
      const s=q.seat,p=avatar.root.position;
      s.walkAt.x=p.x;s.walkAt.z=p.z;s.floor=p.y-avatar.baseY;
      jet=!!avatar.jet;
      if(!crew.sitPlayer(s)){hud.toast("Stand on the sand beside the lounger.");return true;}
      order=seated=q;hold=0;hand.visible=false;frameSeat=pilot.mode!=="first-person";
      pilot.showAct();hud.toast(drinks[q.i]+" on the way · stand to cancel");
      return true;
    };
    // The two regular rounds keep running while a third server handles the player's order.
    for(let j=0;j<3;j++){
      const rig=staff(group,j,true),glass=node(rig.root,K.treat(j%2),.195,1.14,.47);
      const stops=beds.filter(b=>b.guest&&b.i===j);
      rig.root.visible=false;
      servers.push({...rig,glass,stops,index:0,bed:null,step:0,back:false,pause:0,stride:0,personal:j===2});
    }
    const run=(s,dt)=>{
      const p=s.root.position;
      if(!s.bed){
        if(s.personal&&!order)return;
        s.bed=s.personal?order:s.stops[s.index];s.back=false;s.step=0;
        if(!s.personal)s.index=(s.index+1)%s.stops.length;
        const start=s.bed.path[0];
        p.x=start.x;p.z=start.z;p.y=land.heightAt(p.x,p.z);
        s.root.visible=true;s.root.rotation.y=Math.PI;s.pause=.95;
        s.a.rotation.x=s.b.rotation.x=0;
        s.glass.geometry=K.treat(s.bed.i);s.glass.visible=false;
        s.glass.position.x=.195;s.glass.position.y=1.14;s.glass.position.z=.47;
      }
      const b=s.bed,path=b.path;
      if(s.personal&&order!==b&&!s.back){
        s.back=true;s.step=Math.max(0,s.step-1);s.pause=0;
        s.glass.position.x=.195;s.glass.position.y=1.14;s.glass.position.z=.47;
      }
      if(s.pause>0){
        s.pause=Math.max(0,s.pause-dt);
        if(!s.step&&s.pause<.44)s.glass.visible=true;
        if(s.step){
          // Lift off the tray, then reach across the gap to the waiting hand.
          const t=1-s.pause/.84,k=t*t*(3-2*t);
          s.glass.position.x=.195-.43*k;
          s.glass.position.y=1.14+.22*Math.sin(t*Math.PI)+k*((s.personal?avatar.root.position.y+.35:b.arm.position.y-.28)-p.y-1.14);
          s.glass.position.z=.47+k*(s.personal?.7:.45);
          s.right.rotation.x=-1.25-.47*k;
        }
        if(s.pause===0){
          if(!s.step)s.step=1;
          else{
            s.back=true;s.step--;s.glass.visible=false;
            if(s.personal){order=null;take(b.i);hud.toast(drinks[b.i]+" delivered!");}
            else{b.sip=4.2;b.glass.visible=true;}
          }
        }
        return;
      }
      const to=path[s.step],dx=to.x-p.x,dz=to.z-p.z,d=Math.hypot(dx,dz),move=Math.min(d,dt*2.55);
      if(d>.001){
        p.x+=dx*move/d;p.z+=dz*move/d;s.stride+=move*3.85;
        s.root.rotation.y=Math.atan2(dx,dz);
      }
      const swing=Math.sin(s.stride)*.48;
      p.y=land.heightAt(p.x,p.z)+.046*Math.abs(swing);
      s.a.rotation.x=swing;s.b.rotation.x=-swing;s.right.rotation.x=-.2-swing;
      if(d>move)return;
      if(s.back&&s.step===0){
        s.bed=null;s.root.visible=false;
      }else if(!s.back&&s.step===path.length-1){
        s.root.rotation.y=-b.side*Math.PI/2;s.pause=.84;
        s.a.rotation.x=s.b.rotation.x=0;s.right.rotation.x=-1.25;
      }else s.step+=s.back?-1:1;
    };
    // Boarding the slide needs the visitor's gear back before the lift departs.
    const releaseSeat=active=>{
      if(seated&&avatar.camp.seat!==seated.seat){
        if(jet)crew.wearJetpack(avatar,BL.hubModels.jetpack(),BL.hubModels.jetFlame());
        if(order&&active)hud.toast("Drink order canceled");
        order=seated=null;pilot.showAct();
      }
    };
    const update=(dt,time,active)=>{
      if(ball.vy||ball.node.position.y>floor)bounce(dt);
      releaseSeat(active);
      // Wait until the pilot has left its shoulder view, then frame the arriving tray.
      // A later orbit gesture or a first-person view stays entirely under player control.
      if(frameSeat&&seated){
        const o=pilot.orbit;
        o.tYaw=-seated.side*.29;o.tPitch=.26;o.tDist=innerWidth<innerHeight?6.5:4.8;
        frameSeat=false;
      }
      if(hold>0){
        hold=active?Math.max(0,hold-dt):0;hand.visible=hold>0;
        if(hold){
          const arm=avatar.parts.armL,k=Math.sin(hold*Math.PI/3.2);
          arm.rotation.x=-1.22-k*.71;arm.rotation.z=-.38*k;
          hand.rotation.x=-arm.rotation.x-.48*k;hand.rotation.z=-arm.rotation.z;
        }
      }
      const eye=camera.position;
      if(Math.hypot(eye.x-24,eye.y-2,eye.z-69)>75)return;
      for(const q of shops){
        const r=q.vendor;
        q.wave=Math.max(0,q.wave-dt);
        if(!q.wave)r.root.rotation.y=0;
        r.right.rotation.x=q.wave?-2.46:-.85+.44*Math.sin(time*2.7+q.i);
        r.right.rotation.z=q.wave?.64*Math.sin(time*11):-.21;
        r.head.rotation.y=.44*Math.sin(time*1.4+q.i);
      }
      for(const s of servers)run(s,dt);
      for(const b of beds)if(b.sip>0){
        b.sip=Math.max(0,b.sip-dt);
        const k=Math.sin(Math.PI*b.sip/4.2);
        b.arm.rotation.x=-.76-1.26*k;b.arm.rotation.z=-b.side*.32*k;
        b.glass.rotation.x=-b.arm.rotation.x-.52*k;b.glass.rotation.z=b.side*.39*k;
        b.glass.visible=b.sip>0;
      }
    };
    const dispose=()=>{
      S.removeChild(avatar.parts.armL,hand);S.removeChild(root,group);
      while(group.children.length)S.removeChild(group,group.children[group.children.length-1]);
      order=seated=null;
    };
    return {shops,beds,servers,group,ball,hand,contains,near,act,releaseSeat,update,dispose,get order(){return order;}};
  };
  BL.dsbBeach={build,create};
})();
