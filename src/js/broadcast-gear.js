// Presentation only. No colliders, pick targets, listener or view transforms.
// Borrow arms after simulation, restore them before the next simulation.
(() => {
  "use strict";
  const BL=window.BL, {createNode,addChild,removeChild}=BL.scene, Q=BL.math.quat;
  const dark="#222936", rubber="#101724", gold="#eda33a", steel="#708395", cyan="#62e6ef", red="#ff2718";
  const cubes=new Map();
  const part=(parent,x,y,z,w,h,d,color)=>{
    let geometry=cubes.get(color);
    if(!geometry) {
      geometry=BL.models.box({w:1,h:1,d:1,color,emissive:color===red?1:color===cyan?.65:0});
      cubes.set(color,geometry);
    }
    const n=createNode({geometry,position:{x,y,z},scale:{x:w,y:h,z:d},sightHidden:true});
    addChild(parent,n);
    return n;
  };
  const group=parent=>{
    const n=createNode({sightHidden:true});
    if(parent) addChild(parent,n);
    return n;
  };
  const hand=(parent,side)=>{
    const pivot=group(parent), q=Q.create();
    pivot.position.x=side*.175; pivot.position.y=.065;
    part(parent,side*.235,-.025,0,.115,.18,.18,rubber);
    part(parent,side*.235,.07,0,.105,.026,.16,gold);
    part(parent,side*.15,.107,.12,.023,.125,.024,dark).rotation.x=.2;
    part(parent,side*.15,.174,.14,.028,.035,.028,gold);
    part(pivot,0,.039,0,.026,.07,.026,steel);
    part(pivot,0,.076,0,.066,.026,.061,rubber);
    // A padded thumb rides the stick, hinged at the inside of the grip.
    const thumb=group(parent);
    thumb.position.x=side*.259; thumb.position.y=.074;
    part(thumb,-side*.5,0,0,1,.046,.054,steel);
    part(pivot,0,.107,0,.052,.041,.056,gold);
    const trigger=part(parent,side*.225,.017,.11,.085,.052,.039,steel);
    let arm,fore,prior,bend;
    const reach=(cave,sx,gripY,gripZ,u,v,extra)=>{
      const p=cave.parts;
      arm=side>0?p.armL:p.armR;
      fore=side>0?p.forearmL:p.forearmR;
      prior=arm.quaternion;
      if (fore) {
        bend=fore.rotation.x;
        BL.crew.reachArm(cave,arm,fore,q,side*sx,gripY,gripZ,side*.65,-1,-.2);
      } else {
        // Rigid voxel arm. Rotate its hanging hand forward about the shoulder.
        Q.fromEuler(q,-1.16,0,-side*.22);
        arm.quaternion=q;
      }
      pivot.rotation.x=v*.54; pivot.rotation.z=u*.54;
      // Follow the actual YXZ stick tip, including diagonal deflections.
      const rise=.107*Math.cos(pivot.rotation.z);
      const x=-side*.084-.107*Math.sin(pivot.rotation.z);
      const y=rise*Math.cos(pivot.rotation.x)-.009, z=rise*Math.sin(pivot.rotation.x);
      thumb.scale.x=Math.hypot(x,y,z);
      thumb.rotation.z=-side*Math.atan2(y,Math.hypot(x,z));
      thumb.rotation.y=Math.atan2(side*z,-side*x);
      trigger.position.y=.017+extra*.028;
    };
    return {reach,restore(){arm.quaternion=prior; if(fore) fore.rotation.x=bend; arm=fore=prior=null;}};
  };
  const remote=()=>{
    const root=group(), left=hand(root,1), right=hand(root,-1);
    const gaze=BL.operatorGaze.create();
    root.broadcastProp=true;
    part(root,0,0,0,.465,.13,.24,dark);
    part(root,0,.073,.018,.246,.032,.16,rubber);
    part(root,0,.093,.015,.21,.014,.127,cyan);
    part(root,0,.015,.128,.35,.045,.025,gold);
    part(root,0,.018,.147,.12,.032,.02,rubber);
    part(root,0,.018,.159,.076,.018,.01,cyan);
    const hidden=["club","gun","snack"], saved=[];
    let parts=null;
    const restore=()=>{
      gaze.restore();
      if(!parts) return;
      left.restore(); right.restore();
      for(let i=0;i<hidden.length;i++) if(parts[hidden[i]]) parts[hidden[i]].visible=saved[i];
      parts=null; root.visible=false;
    };
    const release=()=>{ restore(); gaze.clear(); };
    const dispose=()=>{ release(); if(root.parent) removeChild(root.parent,root); };
    const pose=(cave,a,point,dt,sample)=>{
      if(root.parent!==cave.root) { dispose(); addChild(cave.root,root); }
      gaze.pose(cave,point,dt,sample);
      parts=cave.parts;
      const l=parts.armL.position,r=parts.armR.position,e=cave.elbow;
      const reach=e ? (Math.hypot(e.y,e.z)+e.length)*cave.armScale : Math.abs(parts.fingersR.position.y);
      const sx=Math.max(.14,(l.x-r.x)*.5-.18*reach);
      const apple=BL.crew.appleRig(cave);
      const y=(l.y+r.y)*.5-reach*(apple ? .65 : .39);
      const z=(l.z+r.z)*.5+reach*(apple ? .65 : e ? .73 : .89);
      root.visible=true; root.position.y=y; root.position.z=z;
      root.scale.x=sx/.235; root.scale.y=root.scale.z=reach/(apple ? .72 : .57);
      left.reach(cave,sx,y,z,a[0],a[1],a[2]);
      right.reach(cave,sx,y,z,a[3],a[4],a[5]);
      for(let i=0;i<hidden.length;i++) {
        const node=parts[hidden[i]];
        if(node) { saved[i]=node.visible; node.visible=false; }
      }
    };
    return {pose,restore,release,dispose,gaze};
  };
  let local=null, scene=null;
  const sampleData=new Array(15), view={position:{},target:{}};
  const sample=()=>{
    const controller=BL.broadcastCamera;
    if(!controller.active || !scene || document.hidden) return null;
    const scope=BL.outdoorScope.state.scope;
    if(scene.id==="hub" ? scope!=="main" : scene.id==="dsb" ? scope!=="dsb" : !scene.gameplayPublic) return null;
    const camera=controller.lens || BL.broadcastFlight.read(view,scene.camera), p=camera.position;
    const pilot=scene.debug.pilot, mount=controller.mount, a=controller.actions;
    let x=p.x,y=p.y,z=p.z;
    if(!controller.lens && pilot?.view==="first-person" && pilot.player) {
      const feet=pilot.player.root.position, radius=scene.id==="hub"?4:3;
      x=feet.x-radius*Math.sin(camera.yaw); z=feet.z+radius*Math.cos(camera.yaw);
      y=feet.y-pilot.player.baseY+2.1;
    }
    const out=sampleData;
    out.length=a?15:7;
    out[0]=Math.round(100*x); out[1]=Math.round(100*y); out[2]=Math.round(100*z);
    out[3]=Math.round(camera.yaw*100); out[4]=Math.round(camera.pitch*100);
    out[5]=controller.lens ? mount?.kind || 0 : 4;
    out[6]=controller.lens && mount ? Math.round(100*mount.length) : 0;
    if(a) {
      if(!local?.gaze.active) { out.length=7; return out; }
      for(let i=0;i<6;i++) out[i+7]=Math.round(a[i]*100);
      out[13]=Math.round(local.gaze.yaw*100);
      out[14]=Math.round(BL.math.clamp(local.gaze.pitch,-1.2,1.2)*100);
    }
    return out;
  };
  const observer=parent=>{
    const root=group(parent), air=group(root), lens=group(root), legs=group(root), bracket=group(root);
    const arms=remote(), actions=new Float32Array(6), rotors=[];
    part(lens,0,0,0,.32,.23,.23,dark);
    part(lens,0,0,-.15,.195,.186,.11,rubber);
    part(lens,0,0,-.21,.136,.126,.024,cyan);
    const tally=part(lens,.128,.105,-.11,.064,.07,.06,red);
    const tail=part(lens,0,.065,.125,.14,.038,.02,red);
    part(air,0,.21,0,.45,.14,.31,gold);
    part(air,0,.15,0,.29,.08,.22,rubber);
    for(const side of [-1,1]) {
      part(air,0,.23,0,.9,.064,.076,dark).rotation.y=side*.55;
      for(const end of [-1,1]) {
        const x=side*.37,z=end*.23;
        part(air,x,.25,z,.102,.11,.102,steel);
        rotors.push(part(air,x,.32,z,.38,.022,.055,rubber));
      }
    }
    for(let i=0;i<3;i++) {
      const pivot=group(legs); pivot.rotation.y=i*2*Math.PI/3;
      part(pivot,0,-.5,.14,.038,1.035,.038,steel).rotation.x=-.27;
      part(pivot,0,-.99,.276,.079,.05,.075,rubber);
    }
    part(bracket,0,0,.5,.08,.09,1,steel);
    const plate=part(bracket,0,0,1,.26,.32,.055,gold);
    const update=(cave,rec,dt,gorilla)=>{
      const now=BL.net.serverNow(), a=rec.camera, age=now-rec.cameraAt;
      if(!a || age>800 || age< -200 || rec.zone!==rec.cameraZone || !cave.root.visible) {
        root.visible=false; arms.release(); actions.fill(0); return;
      }
      const k=root.visible ? 1-Math.exp(-16*dt) : 1;
      root.visible=true;
      const p=root.position;
      // First person has a distinct visual destination. Approach it even
      // after the on-air lens has settled at the eyes.
      const dx=a[0]/100-p.x, dy=a[1]/100-p.y, dz=a[2]/100-p.z;
      const travel=root.visible && k<1 ? Math.min(k,18*dt/(Math.hypot(dx,dy,dz)||1)) : 1;
      p.x+=dx*travel; p.y+=dy*travel; p.z+=dz*travel;
      const turn=-a[3]/100-root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*k;
      lens.rotation.x+=(a[4]/100-lens.rotation.x)*k;
      air.visible=a[5]===0 || a[5]===4; legs.visible=a[5]===1; bracket.visible=a[5]===2 || a[5]===3;
      legs.scale.y=bracket.scale.z=Math.max(.01,a[6]/100);
      plate.scale.x=a[5]===3?.48:.26;
      tally.visible=tail.visible=now%1000<650;
      for(let i=0;i<4;i++) rotors[i].rotation.y+=dt*(i%2?32:-32);
      if(a.length===15 && !gorilla && cave.parts?.armL) {
        for(let i=0;i<6;i++) actions[i]+=((age<320?a[7+i]/100:0)-actions[i])*k;
        arms.pose(cave,actions,p,dt,a);
      } else { arms.release(); actions.fill(0); }
    };
    root.visible=false;
    return {update,restore:arms.restore,dispose(){arms.dispose(); removeChild(parent,root);}};
  };
  BL.broadcastGear={sample,observer,track(s){scene=s;},pose(cave,a,p,dt){ (local ||= remote()).pose(cave,a,p,dt); },
    restore(){local?.restore();},
    release(){local?.release();}, stop(){local?.dispose(); local=null; scene=null;}};
})();
