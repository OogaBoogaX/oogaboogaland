// A local viewfinder over the game. The only pixels copied here are a single
// candidate frame. Guides, device mattes and controls are document elements.
(() => {
  "use strict";
  const BL = window.BL;
  const names = ["Hover", "Tripod", "Wall", "Tree"];
  const create = (commit, cancel, home, place) => {
    const node = (tag, cls, text = "") => {
      const el = document.createElement(tag);
      el.className = cls; el.textContent = text;
      return el;
    };
    const button = (text, click) => {
      const el = node("button","foot-button",text);
      el.onclick = click;
      return el;
    };
    const dialog = node("dialog","bc-editor"), frame = node("div","bc-frame"), picture = node("canvas","bc-picture");
    dialog.setAttribute("aria-label","Broadcast camera");
    const guide = node("div","bc-guide"), line = node("div","bc-line"), tools = node("div","bc-tools slab");
    const badge = node("strong","bc-badge"), info = node("span","bc-info"), mount = node("select","bc-select");
    const back = button("Cancel",cancel), use = button("Use camera",commit), reset = button("Return to My View",home);
    use.classList.add("foot-primary");
    mount.setAttribute("aria-label","Camera mount");
    mount.add(new Option("Auto","-1"));
    names.forEach((name,i) => mount.add(new Option(name,i)));
    const device = node("select","bc-select"), fit = button("Preview fit",() => { fitting = !fitting; layout(); });
    device.setAttribute("aria-label","Crop guide or preview device");
    for (const label of ["Full feed","Phone portrait","Phone landscape","Desktop"]) device.add(new Option(label));
    const hint = node("span","bc-hint","Drag to aim · tap to move · WASD fly · Q/E height · arrows aim · +/− zoom");
    const aspect = [0,9/19.5,19.5/9,16/10];
    let fitting = false, ratio = 1, onAir = false;
    const layout = () => {
      const i = device.selectedIndex, sample = aspect[i] || ratio, box = fitting ? sample : ratio;
      dialog.classList.toggle("bc-fit",fitting);
      dialog.classList.toggle("bc-framing",fitting || !!i);
      guide.hidden = fitting || !i;
      guide.style.width = Math.min(100,100*sample/ratio)+"%";
      guide.style.height = Math.min(100,100*ratio/sample)+"%";
      fit.textContent = fitting ? "Show guides" : "Preview fit";
      fit.setAttribute("aria-pressed",String(fitting));
      hint.textContent = fitting ? "Viewer fit · full outgoing frame" : i ? "Crop guide only · sends full frame" :
        (onAir ? "Drag to aim" : "Drag to aim · tap to move") + " · WASD fly · Q/E height · arrows aim · +/− zoom";
      // Fit the whole viewer frame between the bars, including safe-area insets.
      const top = fitting ? hint.getBoundingClientRect().bottom + 8 : 0;
      const bottom = fitting ? tools.getBoundingClientRect().top - 8 : innerHeight;
      const h = Math.max(1,Math.min(bottom-top,innerWidth/box));
      frame.style.width = h*box+"px"; frame.style.height = h+"px";
      frame.style.top = (top+bottom-h)/2+"px";
    };
    device.onchange = layout;
    const pad = node("div","bc-pad"), held = new Map(), keys = new Set(), blocked = new Set(), axes = new Float32Array(6);
    const codes = ["KeyA","KeyD","KeyS","KeyW","KeyQ","KeyE","ArrowLeft","ArrowRight","ArrowDown","ArrowUp","Minus","Equal"];
    for (const [i,label] of ["Left","Right","Back","Fwd","Down","Up","Pan −","Pan +","Tilt −","Tilt +","−","+"] .entries()) {
      if (i>=6 && i<10) continue;
      const b = button(label, null);
      b.onpointerdown = e => { b.setPointerCapture(e.pointerId); held.set(e.pointerId,i); };
      b.onlostpointercapture = b.onpointercancel = b.onpointerup = e => held.delete(e.pointerId);
      pad.append(b);
    }
    let id = null, x, y, travel, dx = 0, dy = 0, dragged = false, lastPad = 0;
    picture.onpointerdown = e => {
      if (id !== null || fitting) return;
      picture.setPointerCapture(id=e.pointerId); x=e.clientX; y=e.clientY; dragged=false; travel=0;
    };
    picture.onpointermove = e => {
      if (id !== e.pointerId) return;
      dx += e.clientX-x; dy += y-e.clientY;
      travel+=Math.hypot(e.clientX-x,e.clientY-y);
      if (travel>3) dragged=true;
      x=e.clientX; y=e.clientY;
    };
    picture.onpointerup = e => {
      if (id !== e.pointerId) return;
      id = null;
      if (!dragged) {
        const r = picture.getBoundingClientRect();
        place((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2,ratio);
      }
    };
    picture.onpointercancel = picture.onlostpointercapture = e => { if (id === e.pointerId) id=null; };
    const key = e => {
      if (blocked.has(e.code)) {
        if (e.type==="keyup" || !e.repeat) blocked.delete(e.code);
        if (e.type==="keyup" || e.repeat) { e.stopImmediatePropagation(); e.preventDefault(); return; }
      }
      if (e.type==="keyup") keys.delete(e.code);
      if (!dialog.open || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key==="Escape") { if (e.type==="keydown") cancel(); }
      else if (e.key==="Tab" || e.key==="Enter" || e.target.tagName==="SELECT" && e.key.startsWith("Arrow")) return;
      else if (e.type==="keydown") keys.add(e.code);
      e.stopImmediatePropagation(); e.preventDefault();
    };
    const clear = () => {
      for (const code of keys) blocked.add(code);
      keys.clear(); held.clear(); id=null; dx=dy=0; axes.fill(0);
      BL.controls.resetAll(); BL.gamepad.requireNeutral();
    };
    const stick = BL.gamepad.cameraStick;
    const addButton = i => { axes[i>>1] += i%2 ? 1 : -1; };
    const read = () => {
      const g = BL.gamepad.state, b = BL.gamepad.BUTTON, bits = g.physical, fresh = bits & ~lastPad;
      lastPad = bits;
      if (fresh & b.b) { cancel(); return; }
      if (fresh & b.a) { if (!use.disabled) commit(); return; }
      axes[0]=stick(g.rawLx); axes[1]=-stick(g.rawLy);
      axes[2]=!!(bits&b.rb)-!!(bits&b.lb);
      axes[3]=stick(g.rawRx)+dx/12; axes[4]=-stick(g.rawRy)+dy/12;
      axes[5]=!!(bits&b.rt)-!!(bits&b.lt);
      dx=dy=0;
      for (let i=0;i<12;i++) if (keys.has(codes[i])) axes[i>>1] += i%2 ? 1 : -1;
      held.forEach(addButton);
      for (let i=0;i<6;i++) axes[i]=Math.min(1,Math.max(-1,axes[i]));
    };
    line.append(badge,info);
    tools.append(device,fit,mount,back,reset,use);
    frame.append(picture,guide);
    dialog.append(frame,line,hint,pad,tools);
    document.body.append(dialog);
    dialog.oncancel = e => { e.preventDefault(); cancel(); };
    window.addEventListener("keydown",key,true);
    window.addEventListener("keyup",key,true);
    const ctx = picture.getContext("2d",{alpha:false});
    let oldRange, oldMount, oldIssue;
    const show = (manual,live) => {
      clear(); onAir=manual; fitting=false; device.selectedIndex=0; mount.selectedIndex=0;
      oldRange=oldMount=oldIssue=null;
      badge.textContent=manual ? "● ON AIR · Manual Flight" : live ? "Private preview · previous shot on air" : "Private setup";
      badge.classList.toggle("bc-air",manual);
      use.textContent=manual ? "Lock camera" : "Use camera";
      use.disabled=true; back.hidden=manual;
      lastPad=BL.gamepad.state.physical;
      dialog.showModal(); dialog.focus(); layout(); window.addEventListener("resize",layout);
      window.addEventListener("blur",clear);
    };
    const hide = () => {
      if (!dialog.open) return;
      clear(); dialog.close(); picture.width=picture.height=1;
      window.removeEventListener("resize",layout); window.removeEventListener("blur",clear);
    };
    const draw = source => {
      if (picture.width!==source.width || picture.height!==source.height) {
        picture.width=source.width; picture.height=source.height;
        ratio=picture.width/picture.height; layout();
      }
      ctx.drawImage(source,0,0);
    };
    const status = (r,available,issue) => {
      const n=Math.round(r), chosen=+mount.value;
      if (chosen>0 && chosen!==available) mount.value="-1";
      const type=+mount.value<0 ? available : +mount.value;
      if ((!!issue || r>=45)!==info.classList.contains("bc-warn") || n!==oldRange || available!==oldMount || issue!==oldIssue || type!==last) {
        oldRange=n; oldMount=available; oldIssue=issue;
        for(let i=1;i<4;i++) mount.options[i+1].disabled=i!==available;
        info.textContent=issue || names[type]+" · "+n+" / 55 m"+(r>=45?" · Range limit":"");
        info.classList.toggle("bc-warn",!!issue || r>=45);
        use.disabled=!!issue;
      }
      last=type;
      return type;
    };
    mount.onchange=()=>{ if(!oldIssue) status(oldRange,oldMount,oldIssue); };
    let last=-1;
    return { show,hide,draw,status,read,axes,get mount(){return last;},dispose() {
      hide(); dialog.remove(); window.removeEventListener("keydown",key,true); window.removeEventListener("keyup",key,true);
    }};
  };
  BL.broadcastControls={ create };
})();
