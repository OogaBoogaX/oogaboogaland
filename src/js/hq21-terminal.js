// The camera follows the reader’s shoulder to the actual desktop display.
(() => {
  "use strict";
  const BL = window.BL, columns = 30, page = 24, seconds = 15;
  // A labelled section is both a mesh group and a source excerpt. Start
  // opposite the desk. Bare section() calls end an excerpt in both builds.
  const listing = sections => {
    const source = BL.hq21Model.toString().split(/\bsection\(\s*(?:"([^"]+)")?[^)]*\);/);
    const blocks = [];
    for (let i=1; i<source.length; i+=2) {
      const name = source[i];
      if (!name) continue;
      const {area} = sections.find(g=>g.name===name);
      const lines = [];
      // The sliding panel is built separately before the interior loads.
      const excerpt = name==="Sliding door" ? BL.hq21Door.toString() : source[i+1];
      const code = excerpt.replace(/^\s*\/\/.*$/gm,"")
        .replace(/,(?=\S)/g,", ")
        .replace(/for\s*\([^)]*\)\s*\{?|;|[)>]\s*\{|}(?=[a-z])/g,
          part => part.startsWith("for") && !part.endsWith("{") ? part : part + "\n");
      let depth = 0;
      for (const raw of code.split("\n")) {
        let line = raw.trim();
        if (!line) continue;
        const level = Math.max(0,depth - (line.startsWith("}") ? 1 : 0));
        let indent = "  ".repeat(Math.min(level,4));
        for (const ch of line) {
          if (ch === "{") depth++;
          if (ch === "}") depth--;
        }
        const before = lines.length;
        while (indent.length + line.length > columns) {
          const width = columns - indent.length;
          const space = line.lastIndexOf(" ",width), split = space > 0 ? space : width;
          lines.push(indent + line.slice(0,split));
          line = line.slice(split).trimStart();
          indent = "  ".repeat(Math.min(level+1,4));
        }
        lines.push(indent + line);
        if (lines.length > page) lines.length = before;
        if (lines.length >= page-3 || lines.length === before) break;
      }
      blocks.push({name, area, lines, ...index(lines)});
    }
    const start = blocks.findIndex(b=>b.name==="Fireplace");
    return blocks.slice(start).concat(blocks.slice(0,start));
  };
  // Scale each excerpt's keystrokes to one turn, retaining the pauses.
  const index = lines => {
    const starts = new Uint32Array(lines.length+1), keys = new Uint16Array(lines.length*columns);
    const random = BL.math.mulberry32(210);
    for (let i=0; i<lines.length; i++) {
      const line = lines[i];
      let ms = i && (lines[i-1].endsWith("}") || lines[i-1].endsWith("{")) ? 1050 : 320;
      let col = 0;
      while (line[col] === " ") col++;
      for (; col<line.length; col++) {
        keys[i*columns+col] = ms;
        ms += 85 + Math.floor(random()*160);
        if (line[col] === ";") ms += 380;
        if (line[col] === "," && random() < .22) ms += 290;
      }
      starts[i+1] = starts[i]+ms;
    }
    return {starts, keys};
  };
  let program, bookmark;
  BL.hq21Terminal = (reduced, model, sections, shift) => {
    const screenX = -2.431-shift, scale = 51/(3+shift);
    const atlas = document.createElement("canvas");
    atlas.width = 460; atlas.height = 40 + page * 20;
    const g = atlas.getContext("2d");
    const blocks = program ??= listing(sections);
    // Lay the rug under the chairs, then keep the build order (cat on bed).
    const plan = sections.filter(g=>g.area).sort((a,b)=>Number(b.name==="Rug")-Number(a.name==="Rug"));
    let turn = -1, revision = 0, painted = 0, active, progress = 0;
    // Keep the fixed header and plan in the same texture as the scrolling
    // program. Only a change of section needs an upload.
    const paint = () => {
      g.fillStyle = "#071512"; g.fillRect(0,0,atlas.width,atlas.height);
      g.fillStyle = "#102e26"; g.fillRect(0,0,460,40);
      g.font = "bold 20px monospace";
      g.fillStyle = "#87a99c"; g.fillText("HQ 21 /",12,27);
      g.fillStyle = "#82ffc1"; g.fillText(active.name.toUpperCase(),110,27);
      g.font = "bold 16px monospace";
      g.fillStyle = "#ffc37e"; g.fillText(String(turn%blocks.length+1).padStart(2,"0")+" / "+String(blocks.length).padStart(2,"0"),355,26);
      g.fillStyle = "#205046"; g.fillRect(320,48,2,202);
      g.fillStyle = "#97ceba"; g.fillText("FLOOR PLAN",343,67);
      g.lineWidth = 2;
      g.strokeStyle = "#629583"; g.strokeRect(339,155.5-4.5*scale,102,9*scale);
      g.fillStyle = "#071512"; g.fillRect(390-.7*scale,153.5+4.5*scale,1.4*scale,4);
      // Same local x,z and half-extents as the room's visibility pass.
      for (const group of plan) {
        const on = group.area===active.area;
        const w = Math.max(3,(group.w-group.pad)*scale), d = Math.max(3,(group.d-group.pad)*scale);
        // Mark the entrance on the plan even though its panel sits down the passage.
        const x = 390+group.x*scale-w, y = 155.5+Math.min(group.z,4.5)*scale-d;
        g.fillStyle = on ? "#42e899" : group.name==="Rug" ? "#0b2520" : "#20473d";
        g.strokeStyle = on ? "#c3ffe1" : "#407565";
        g.fillRect(x,y,2*w,2*d); g.strokeRect(x,y,2*w,2*d);
      }
      for (let row = 0; row < active.lines.length; row++) {
        const line = active.lines[row];
        for (const token of line.matchAll(/"[^"]*"|\b(?:const|let|function|return|for|if|else|while|new)\b|./g)) {
          g.fillStyle = token[0].length > 1 ? "#ffc37e" : "#a2f7c6";
          for (let i=0; i<token[0].length; i++) g.fillText(token[0][i], (token.index+i)*10, row*20+56);
        }
      }
      painted = revision;
    };
    let elapsed = 0, next = 0;
    let blink = 0, reading = false, pan = 0, fromX = 0, fromZ = 0;
    const cursor = new Float32Array(4);
    const type = dt => {
      elapsed += dt;
      const current = Math.floor(elapsed/seconds);
      progress = elapsed/seconds-current;
      if (current !== turn) {
        turn = current;
        active = blocks[turn%blocks.length];
        next = 0;
        revision++;
      }
      const {lines, starts, keys} = active;
      const phase = progress*starts[lines.length];
      if (phase < next) return;
      let lo = 0, hi = lines.length;
      while (lo+1 < hi) {
        const mid = (lo+hi) >>> 1;
        if (starts[mid] <= phase) lo = mid;
        else hi = mid;
      }
      const offset = lo*columns, length = lines[lo].length;
      let col = 0;
      while (col < length && keys[offset+col] <= phase-starts[lo]) col++;
      next = col < length ? starts[lo]+keys[offset+col] : starts[lo+1];
      cursor[0] = col;
      cursor[1] = lo;
      cursor[2] = Math.max(0,lo-9);
    };
    const resume = () => {
      elapsed = bookmark ? bookmark.elapsed + (performance.now()-bookmark.time)/1000 : 3;
      type(0);
    };
    const setReading = on => {
      if (reading === on) return;
      reading = on;
      document.body.classList.toggle("hq21-reading",on);
    };
    // Distinct actions let the HUD replace WATCH with BACK on a touch screen.
    const read = {kind:"hq-terminal", reading:false, use:() => setReading(true)};
    const back = {kind:"hq-terminal", reading:true, use:() => setReading(false)};
    const sx = Math.hypot(model[0],model[2]), sz = Math.hypot(model[8],model[10]);
    const facing = Math.atan2(-model[0],-model[2]);
    let reader = null, eyeX, eyeY, eyeZ, distance;
    const frame = actor => {
      if (reader === actor) return;
      reader = actor;
      if (!reader) return;
      // Choose the inside shoulder and frame its outside edge once. Breathing
      // and idle arm motion should never move the camera along with the sleeve.
      const side = fromZ > 1.826 ? -1 : 1;
      const arm = side > 0 ? actor.parts.armL : actor.parts.armR;
      const bounds = BL.scene.boundsOf(arm.geometry);
      const width = Math.abs(arm.position.x) + (side > 0 ? bounds.max[0] : -bounds.min[0])*arm.scale.x;
      const depth = (fromX-screenX)*sx, offset = Math.abs(fromZ-1.826)*sz;
      // Extend the sightline from the bezel past the shoulder by 48 cm.
      // A centred reader needs extra clearance for the oblique view.
      const edge = .24 + .3*Math.max(0,.7-offset)/depth;
      eyeX = fromX + .48/sx;
      eyeY = actor.baseY + arm.position.y + bounds.max[1]*arm.scale.y + .032;
      eyeZ = fromZ + side*(width + (width+edge-offset)*.48/depth)/sz;
      distance = Math.hypot(depth+.48,(eyeZ-1.826)*sz);
    };
    const step = (dt, actor, x, z) => {
      if (!pan) { fromX = x; fromZ = z; }
      // The pilot keeps control. Moving off the spot also returns the view.
      if (!actor || (x-fromX)**2 + (z-fromZ)**2 > .0144) setReading(false);
      const goal = reading ? 1 : 0;
      pan = reduced.matches ? goal : BL.math.clamp(pan + (reading ? dt/1.45 : -dt/.78),0,1);
      frame(actor && pan > 0 ? actor : null);
      blink = (blink + dt) % 1.08;
      cursor[3] = reduced.matches || blink < .58 ? 1 : 0;
      type(dt);
    };

    // Swing alongside the head and settle just behind the shoulder. Blend
    // against the live pilot view so backing out is reversible.
    const {lerp, ease} = BL.math;
    const place = (v,x,y,z,t) => {
      v.x = lerp(v.x,model[12]+x*model[0]+z*model[8],t);
      v.y = lerp(v.y,model[13]+y,t);
      v.z = lerp(v.z,model[14]+x*model[2]+z*model[10],t);
    };
    const view = (camera,size) => {
      if (!pan) return;
      const side = fromZ > 1.826 ? -1 : 1;
      const turn = ease.inOutQuad(Math.min(1,pan/.66));
      const push = ease.inOutQuad(Math.max(0,(pan-.28)/.72));
      if (reader && reading) {
        const rotation = reader.root.rotation, delta = facing - rotation.y;
        rotation.y += Math.atan2(Math.sin(delta),Math.cos(delta))*turn;
      }
      place(camera.position,fromX+.57,1.84,fromZ+side*.77,turn);
      place(camera.position,eyeX,eyeY,eyeZ,push);
      place(camera.target,screenX,1.148,1.826-side*.056,turn);
      // Fit the whole glass on portrait and landscape screens.
      const half = Math.max(.25,.4*size.height/size.width);
      camera.fov = lerp(camera.fov,2*Math.atan(half/distance),push);
    };
    const pause = () => {
      bookmark = {elapsed, time:performance.now()};
      pan = 0;
      frame(null);
      setReading(false);
    };
    // Typing and Matrix highlights advance even when the desk is out of view.
    return {cursor, step, view, pause, resume,
      get atlas() { if (painted !== revision) paint(); return atlas; },
      get area() { return active.area; }, get progress() { return progress; },
      get revision() { return revision; }, get action() { return reading ? back : read; }};
  };
})();
