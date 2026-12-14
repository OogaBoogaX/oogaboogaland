// The open leaf of the Genesis Vault. The hourglass owns the tip and decides which changes ring.
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, S=BL.scene, TAU=2*Math.PI;
  const spoke=TAU/6, digit=TAU/10, radius=.25;
  const add=(parent,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});
    S.addChild(parent,n);
    return n;
  };
  // Wrap the whole strip around one drum. Its ten faces never change, so even a carry
  // through every wheel needs no repaint or texture upload. The case hides the other nine.
  const drum=()=>{
    const canvas=document.createElement("canvas"), g=M.geometry();
    canvas.width=960;canvas.height=96;
    const c=canvas.getContext("2d");
    c.fillStyle="#122127";c.fillRect(0,0,960,96);
    c.font="bold 86px monospace";c.textAlign="center";c.textBaseline="middle";c.fillStyle="#fff3cd";
    for(let i=0;i<10;i++){
      c.setTransform(0,-1,-1,0,48+96*i,48);
      c.fillText(String(i),0,3);
    }
    const white=BL.math.hexToRgb("#ffffff");
    for(let i=0;i<=10;i++){
      // Keep the two ends of atan2 on their own sides of the seam on Canvas too.
      const a=(i-5)*(digit-.00001),x=radius*Math.sin(a),z=radius*(1-Math.cos(a));
      const k=M.pushVert(g,x,-.078,z);
      M.pushVert(g,x,.078,z);
      if(i)M.face(g,[k-2,k-1,k+1,k],white,{emissive:1});
    }
    g.imageSurface={canvas,version:1,curve:[radius,0,0],rect:[-Math.PI*radius,-.078,TAU*radius,.156],tessellated:true};
    g.castShadow=false;
    return g;
  };
  const makeBoard=(door,display)=>{
    const canvas=document.createElement("canvas"), c=canvas.getContext("2d"), genesis=BL.pokerIce.GENESIS;
    canvas.width=960;canvas.height=540;
    const gold="#eac287",white="#f6fcff";
    const print=(text,y,size,color=white)=>{
      c.fillStyle=color;c.font="bold "+size+"px monospace";c.fillText(text,480,y);
    };
    const captions=["Block height","What a time lock is","Genesis block header","The Times headline"];
    let shown=-1,seconds=-1;
    const board={
      title:"Genesis Vault",help:"Read the time lock",canvas,count:4,index:0,version:0,
      get caption(){return captions[this.index];},
      get note(){return this.index===0 && display.historical && display.headers[0].height===shown ?
        "Historical mainnet example from the assembly pad." : "";},
      go(i){
        this.index=Math.max(0,Math.min(3,i));shown=-1;
        this.update();
      },
      update(){
        const h=door.height, snapshot=BL.chain.snapshot, row=display.headers[0];
        const stamp=h===snapshot.height?snapshot.lastBlockAt:h===row.height?row.time*1000:0;
        const age=stamp?Math.max(0,Math.floor((Date.now()-stamp)/1000)):-1;
        if(h===shown && (this.index!==0 || age===seconds))return;
        shown=h;seconds=age;
        c.fillStyle="#122127";c.fillRect(0,0,960,540);
        c.strokeStyle="#ae804a";c.lineWidth=3;c.strokeRect(14,14,932,512);
        c.textAlign="center";
        if(this.index===0){
          print("TIME LOCK",108,42,gold);
          print(h.toLocaleString("en-US"),250,112);
          print("BLOCK HEIGHT",308,31,gold);
          print(age<0?"Waiting for the block time":Math.floor(age/60).toLocaleString("en-US")+" min "+age%60+" s since this block",434,30);
        }else if(this.index===1){
          print("WHAT A TIME LOCK IS",99,40,gold);
          print("A transaction’s nLockTime can make it",200,34);
          print("wait for a block height or time.",250,34);
          print("CLTV lets a coin require a spending",344,34);
          print("transaction to set its lock time",394,34);
          print("at least that far ahead.",444,34);
        }else if(this.index===2){
          print("BLOCK 0  /  HASH",75,32,gold);
          print(genesis.hash.slice(0,32),133,36);print(genesis.hash.slice(32),178,36);
          print("MERKLE ROOT",251,32,gold);
          print(genesis.merkle.slice(0,32),309,36);print(genesis.merkle.slice(32),354,36);
          print(genesis.fields,459,27,gold);
        }else{
          print("THE TIMES",118,56,gold);
          print("03/Jan/2009",183,36);
          print("Chancellor on brink of",302,48);
          print("second bailout for banks",366,48);
          print("Recorded in Bitcoin’s first block",462,30,gold);
        }
        this.version++;
      }
    };
    return board;
  };
  const create=(root,g,lite,display)=>{
    const {count,dials,lockX,lockY}=g, bolts=[], rollers=[], stops=new Float32Array(count*4);
    const body=root,cam=add(root,g.cam),wheel=add(root,g.wheel);
    if(lite)cam.layerAnchor=root;
    if(g.glass)add(root,g.glass);
    for(let i=0;i<count;i++){
      const a=TAU*i/count, x=-Math.sin(a),y=Math.cos(a),k=i*4;
      stops[k]=x*2.04;stops[k+1]=y*2.04;stops[k+2]=x*1.98;stops[k+3]=y*1.98;
      const b=add(root,g.bolt,stops[k],stops[k+1]);
      b.rotation.z=a;
      if(lite)b.layerAnchor=root;
      if(i%3===0 || (i>=count/2-2 && i<count/2+2)){
        const tip=add(b,g.crust,0,.066,-.39);
        tip.rotation.z=Math.PI;
        if(lite)tip.layerAnchor=root;
      }
      bolts.push(b);
    }
    const strip=drum();
    if(lite)for(const face of strip.faces)face.layer=450;

    for(let i=0;i<dials;i++){
      const mount=add(root,null,lockX+((dials-1)/2-i)*.32,lockY,-.209);
      mount.rotation.z=Math.PI/2;
      const roller=add(mount,null);
      const face=add(roller,lite?{...strip,faces:[strip.faces[0]]}:strip,0,0,-radius);
      if(lite)face.layerAnchor=root;
      rollers.push(roller);
    }
    const pickRay=ray=>{
      if(ray.dx>=0)return Infinity;
      const p=root.position,t=(p.x+.47-ray.ox)/ray.dx;
      return Math.abs(ray.oz+t*ray.dz-p.z-lockX)<dials*.16+.16 &&
        Math.abs(ray.oy+t*ray.dy-p.y-lockY-.08)<.31 ? t : Infinity;
    };
    const near=actor=>{
      const p=actor.position,dx=root.position.x-p.x,dz=root.position.z-p.z,yaw=actor.rotation.y;
      const d=Math.hypot(dx,dz);
      return d<=1.6 && dx*Math.sin(yaw)+dz*Math.cos(yaw)>.55*d;
    };

    let height=0,from=0,age=Infinity,manual=false,clacks=0;
    const place=i=>i===0?1000:i===dials-1?1:i===1?100:10;
    const dial=(i,t)=>{
      const p=place(i),a=Math.floor(from/p)%10,b=Math.floor(height/p)%10;
      const value=t===1?b:a+t*((b-a+10)%10);
      rollers[i].rotation.y=(value-4.5)*digit;
      // A painter has no depth buffer to hide the far side of a drum.
      if(lite)rollers[i].children[0].geometry.faces[0]=strip.faces[Math.round(value)%10];
    };
    const rest=()=>{
      for(let i=0;i<count;i++){
        const p=bolts[i].position;
        p.x=stops[i*4];p.y=stops[i*4+1];
      }
      cam.rotation.z=0;wheel.rotation.z=height%6*spoke;
      for(let i=0;i<dials;i++)dial(i,1);
      age=Infinity;
    };
    const start=(calm,fx,audio)=>{
      if(calm){rest();return;}
      age=clacks=0;
      const p=root.position;
      audio.cue("ratchet",p.x,p.z);
      audio.cue("breath",p.x,p.z);
      for(let i=0;i<10;i++){
        const k=4*Math.floor(i*count/10),x=stops[k],y=stops[k+1];
        fx.puff(p.x+.38,p.y+1.08*y,p.z+1.08*x,.32,.43+y*.16,.18*x,.76,true);
      }
    };
    const tip=(value,quiet,fx,audio)=>{
      from=height;height=value;manual=false;
      start(quiet,fx,audio);
    };
    const replay=(calm,fx,audio)=>{
      from=Math.max(0,height-1);manual=false;
      start(calm,fx,audio);
    };
    const turn=(calm,fx,audio)=>{
      if(age<1.2)return;
      from=height;manual=true;
      start(calm,fx,audio);
    };
    const update=(dt,calm,audio)=>{
      if(age===Infinity)return;
      if(calm || document.hidden){rest();return;}
      const previous=age,p=root.position;
      age+=dt;
      // The final bolt starts at 760 ms and is home at 900 ms.
      const stroke=.9-(count-1)*.04;
      while(clacks<count && age>=clacks*.04+stroke){
        audio.clack(clacks++,p.x,p.z);
      }
      if(previous<.9){
        for(let i=0;i<count;i++){
          const t=(age-i*.04)/stroke;
          if(t<=0)continue;
          const k=i*4,f=t>=1?0:Math.sin(t*Math.PI),b=bolts[i].position;
          b.x=stops[k]+(stops[k+2]-stops[k])*f;
          b.y=stops[k+1]+(stops[k+3]-stops[k+1])*f;
        }
        cam.rotation.z=age>=.9?0:TAU/20*Math.sin(Math.PI*age/.9);
      }
      const u=Math.min(1,age/1.2),t=u*u*(3-2*u);
      wheel.rotation.z=(manual?height%6:height%6-1)*spoke+t*(manual?TAU:spoke);
      if(!manual)for(let i=0;i<dials;i++){
        const before=Math.round(rollers[i].rotation.y/digit+4.5)%10;
        dial(i,t);
        if(before!==Math.round(rollers[i].rotation.y/digit+4.5)%10)audio.cue("dial",p.x,p.z);
      }
      if(u===1)rest();
    };
    const dispose=()=>{
      while(root.children.length)S.removeChild(root,root.children[root.children.length-1]);
    };
    rest();
    let record=null;
    return {tip,turn,replay,update,near,dispose,body,pickRay,get height(){return height;},
      board(){
        if(!record)record=makeBoard(this,display);
        record.go(0);
        return record;
      }};

  };
  BL.pokerVaultDoor=Object.freeze({create});
})();
