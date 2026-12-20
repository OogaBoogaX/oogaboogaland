// Host only. A private candidate never aliases the published lens. The local
// game is always drawn last, restoring the renderer's picking matrices.
(() => {
  "use strict";
  const BL=window.BL, F=BL.broadcastFlight, shot=F.create(), draft=F.create();
  const host={x:0,y:0,z:0}, probe={x:0,y:0,z:0}, start={x:0,y:0,z:0};
  const mount={kind:0,length:0}, candidate={kind:0,length:0};
  let scene=null, owner=null, editor=null, editing=false, manual=false, fixed=false, returning=false;
  let live=false, fade=0, blocked=0, notify=null, reason="", prepared=false, available=false;
  const mode=()=> returning ? "Returning to My View" : manual ? "Manual Flight" : fixed ? "Fixed Shot" : "My View";
  let badge=null;
  const update=()=>{
    if (live && !badge) {
      badge=document.createElement("button");
      badge.type="button"; badge.className="bc-live";
      badge.title="Open Go Live controls";
      badge.onclick=()=>BL.sheet.selectTab("cloud",true);
      document.body.append(badge);
    }
    if (badge) {
      if (!live) { badge.remove(); badge=null; }
      else {
        badge.hidden=editing;
        badge.textContent="● LIVE · "+mode();
      }
    }
    notify?.(mode(),live,available,reason);
  };
  const release=()=>{
    if (editing) editor.hide();
    editing=manual=false;
    BL.broadcastGear.release();
  };
  const reset=()=>{
    release();
    fixed=returning=false; owner=null; fade=0; shot.reset();
    update();
  };
  const stop=()=>{
    live=false; reset(); BL.broadcastGear.stop(); scene=null; available=false; reason="";
    if (editor) { editor.dispose(); editor=null; }
    update();
  };
  const home=()=>{
    release();
    if (live && fixed) { returning=true; shot.reset(); update(); BL.sheet.closePanel("cloud"); }
    else reset();
  };
  const lock=()=>{
    if (!editing || !prepared) return;
    if (!manual) F.read(shot.camera,draft.camera);
    Object.assign(mount,candidate); mount.kind=editor.mount;
    fixed=true; returning=false; fade=0; shot.reset(); release(); update();
    if (live) BL.sheet.closePanel("cloud");
  };
  const cancel=()=>{
    if (manual) return home();
    release();
    if (!fixed) owner=null;
    update();
  };
  // Traverse the same finite public volume for a tap, a joystick step or
  // the path from a player's shoulder to the initial preview.
  const clear=(a,b)=>{
    const space=scene.broadcast, n=Math.max(1,Math.ceil(F.distance(a,b)/.18));
    if (!Number.isFinite(n) || n>650) return false;
    if (n===1) return space.clear(a,b);
    Object.assign(start,a);
    for(let i=1;i<=n;i++){
      probe.x=a.x+(b.x-a.x)*i/n; probe.y=a.y+(b.y-a.y)*i/n; probe.z=a.z+(b.z-a.z)*i/n;
      if(!space.clear(start,probe)) return false;
      Object.assign(start,probe);
    }
    return true;
  };
  const point={x:0,y:0,z:0};
  const place=(u,v,ratio)=>{
    if (!editing || manual || !available) return;
    const c=draft.camera,p=c.position,k=Math.tan(c.fov/2),s=Math.sin(c.yaw),t=Math.cos(c.yaw);
    const f=Math.cos(c.pitch)-v*k*Math.sin(c.pitch);
    point.x=p.x+3*(s*f+u*ratio*k*t); point.z=p.z+3*(-t*f+u*ratio*k*s);
    point.y=p.y+3*(Math.sin(c.pitch)+v*k*Math.cos(c.pitch));
    if (F.distance(host,point)<=F.LIMIT && clear(p,point)) { Object.assign(p,point); draft.reset(); F.aim(c); }
    else blocked=.7;
    prepared=false;
  };
  const begin=onAir=>{
    if (editing || returning || !available || onAir && !live) return;
    const player=scene.debug.pilot.player;
    Object.assign(host,player.root.position); host.y-=player.baseY;
    const flight=onAir ? shot : draft, c=flight.camera;
    if (fixed) F.read(c,shot.camera);
    else {
      F.read(c,scene.camera);
      Object.assign(point,host); point.y+=1.65;
      if (!clear(point,point)) { reason="Move to open ground to place a camera."; update(); return; }
      if (F.distance(host,c.position)>F.LIMIT || !clear(point,c.position)) {
        Object.assign(c.position,point); c.pitch=0; F.aim(c);
      }
    }
    reason=""; flight.reset(); prepared=false; blocked=0; owner=scene.debug.pilot.player;
    editor ||= BL.broadcastControls.create(lock,cancel,home,place);
    if (document.pointerLockElement) document.exitPointerLock();
    editing=true; manual=onAir;
    if (manual) fixed=true;
    scene.input.reset();
    editor.show(manual,live); update();
  };
  // Probe behind the lens, never snap the view. Prefer a foot on solid
  // ground within one Ooga height. Only attach to a vertical span.
  const support=(c,out)=>{
    const p=c.position, space=scene.broadcast, h=p.y-space.ground(p.x,p.z);
    out.length=0;
    if(h>=.38 && h<=2.1) { out.length=h; return 1; }
    const s=Math.sin(c.yaw), t=Math.cos(c.yaw);
    for(let i=3;i<=8;i++){
      const d=i*.1, x=p.x-d*s, z=p.z+d*t;
      if (!space.surface(x,p.y,z)) continue;
      if (!space.surface(x,p.y-.12,z) || !space.surface(x,p.y+.12,z)) break;
      out.length=d;
      return space.tree(x,p.y,z) ? 3 : 2;
    }
    return 0;
  };
  const draw=(camera,renderer,rigs)=>{
    // Judge this detached eye independently. The director settles the local
    // camera again before drawing the host’s own view.
    scene.debug.pilot.syncHeadVisibility(owner,camera);
    return renderer.render(scene.root,camera,scene.renderOpts,rigs);
  };
  const step=(active,source,renderer,rigs,elapsed,capture)=>{
    if (scene && scene!==active && (editing || fixed)) return false;
    scene=active;
    const player=scene.debug?.pilot?.player;
    if (live) BL.broadcastGear.track(scene);
    const ok=!!scene.broadcast?.ready() && !!player && renderer.kind!=="canvas2d" && source.width/source.height<5;
    if (ok!==available) { available=ok; reason=ok?"":"Placed Camera needs a public outdoor Ooga view."; update(); }
    if (!fixed && !editing) { fade=Math.max(0,fade-elapsed/F.FADE); return true; }
    if (!ok || player!==owner) return false;
    Object.assign(host,player.root.position); host.y-=player.baseY;
    if (fixed && !shot.valid(host,clear)) return false;
    const dt=Math.min(.05,elapsed);
    if (editing) editor.read(); // A gamepad action can close the editor.
    if (editing) {
      const flight=manual ? shot : draft;
      if (!flight.valid(host,clear)) { if (manual) return false; cancel(); }
      else {
        if (!flight.fly(dt,host,clear,editor.axes)) {
          if (manual) return false;
          blocked=.6;
        }
        blocked=Math.max(0,blocked-dt);
        const c=flight.camera;
        editor.status(F.distance(host,c.position),support(c,candidate),blocked?"Blocked · choose open space":"");
        prepared=!blocked;
        if (manual) BL.broadcastGear.pose(player,editor.axes,c.position,dt);
      }
    }
    if (returning) {
      const done=shot.follow(dt,host,clear,scene.camera);
      fade=shot.fade;
      if (done) { fixed=returning=false; owner=null; update(); }
    }
    const due=capture?.due();
    if (fixed && (due || manual)) {
      if (!draw(shot.camera,renderer,rigs)) return false;
      if (due) capture.draw(source,fade);
      if (manual) editor.draw(source);
    }
    if (editing && !manual) {
      if (!draw(draft.camera,renderer,rigs)) return false;
      editor.draw(source);
    }
    return true;
  };
  const menu=(make,button,setup)=>{
    const choose=button("foot-button","Placed Camera"), fly=button("foot-button","Control camera live");
    const back=button("foot-button","My View"), label=make("strong","bc-label");
    const box=make("div","bc-menu",label,back,choose,fly);
    const paint=(name,on,ok,note)=>{
      if (!ok && !note) note="Placed Camera needs a public outdoor Ooga view.";
      label.textContent=(on?"● ON AIR · ":"Camera · ")+name+(note?" · "+note:"");
      label.classList.toggle("bc-air",on);
      back.textContent=setup?"My View":"Return to My View";
      back.disabled=!fixed || returning;
      choose.textContent=setup?"Placed Camera":"Preview a new shot";
      choose.disabled=fly.disabled=!ok || returning;
      fly.hidden=setup || !on;
    };
    choose.onclick=()=>begin(false); fly.onclick=()=>begin(true); back.onclick=home;
    return {box,show(on){
      box.hidden=!on;
      if(on) { notify=paint; update(); }
      else if(notify===paint) notify=null;
    }};
  };
  BL.broadcastCamera={step,stop,menu,reset,home,
    publish(){ live=true; update(); },
    get available(){return available;}, get controlling(){return editing;}, get detached(){return fixed;}, get fade(){return fade;},
    get active(){return live;}, get lens(){return fixed?shot.camera:null;},
    get mount(){return manual||returning?null:mount;}, get actions(){return manual?editor.axes:null;}
  };
})();
