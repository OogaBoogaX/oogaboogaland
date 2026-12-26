(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // The controller screen (`#pad-settings`): a diagram of the player's own controller that lights as it is pressed and
  // shows each stick against its dead zone, one tab per context with every action's buttons, remap by pressing, a
  // conflict question with Swap focused, Undo, the feel settings and, for a controller the browser doesn't know, a
  // guided setup that learns it. Opened from the controls panel, View in any menu, View and Menu together anywhere,
  // and on its own for an unknown controller. It works the gamepad's own tables (`bind`, `setFeel`, `learn`), which
  // save themselves; a frame loop runs only while the dialog is open.
  const G = BL.gamepad, B = G.BUTTON, P = G.PLACE;
  const S = 0, E = 1, W = 2, N = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, HOME = 16, PAD = 17;
  // Front views. The two rear triggers are tipped towards the player so they remain selectable.
  // Each layout places its controls relative to its own shell, in the diagram's 450 × 340 viewBox.
  const MODELS = {
    xbox: {
      shell: "M225 35 C122 35 96 33 76 62 C58 89 15 206 14 258 C13 291 30 317 53 319 C79 321 112 244 137 239 Q149 235 166 235 H284 Q301 235 313 239 C338 244 371 321 397 319 C420 317 437 291 436 258 C435 206 392 89 374 62 C354 33 328 35 225 35Z",
      tones: ["#52555a", "#25262a", "#101114", "#08090b"], shoulder: 115, ls: [117, 105], rs: [280, 171], pad: [169, 175], face: [334, 107, 29, 14]
    },
    playstation: {
      shell: "M225 38 Q134 38 63 56 C40 85 4 207 18 271 Q24 310 50 311 L74 313 C107 235 109 210 142 217 H308 C341 210 343 235 376 313 L400 311 Q426 310 432 271 C446 207 410 85 387 56 Q316 38 225 38Z",
      tones: ["#fff", "#e7eaf3", "#d2d4de", "#989ca9"], shoulder: 94, ls: [157, 173], rs: [293, 173], pad: [94, 115], face: [356, 115, 31, 14]
    },
    nintendo: {
      shell: "M225 34 C91 34 57 36 42 104 Q13 233 15 270 C17 313 62 336 84 299 C104 265 110 235 126 235 H324 C340 235 346 265 366 299 C388 336 433 313 435 270 Q437 233 408 104 C393 36 359 34 225 34Z",
      tones: ["#808388", "#494c52", "#2e3036", "#1b1c21"], shoulder: 108, ls: [109, 116], rs: [281, 175], pad: [160, 175], face: [336, 116, 32, 15]
    },
    stadia: {
      shell: "M225 39 H141 C89 39 63 66 46 124 Q19 220 16 264 C13 324 87 329 101 276 C118 214 119 202 152 202 H298 C331 202 332 214 349 276 C363 329 437 324 434 264 Q431 220 404 124 C387 66 361 39 309 39Z",
      tones: ["#fff", "#f5f5f7", "#e5e6ec", "#a7a9af"], shoulder: 112, ls: [158, 149], rs: [292, 149], pad: [106, 98], face: [344, 98, 27, 13]
    }
  };
  // Other shares the Xbox hardware layout, with its own center buttons and saved bindings.
  const shellFor = layout => layout === "generic" ? "xbox" : layout;
  const COLORS = { xbox: ["g-xa", "g-xb", "g-xx", "g-xy"], playstation: ["g-pcross", "g-pcircle", "g-psquare", "g-ptri"] };
  const CONTEXT_IDS = Object.keys(G.CONTEXTS);
  const STEPS = [[S, "the bottom face button"], [E, "the right face button"], [W, "the left face button"], [N, "the top face button"],
    [LB, "the left bumper"], [RB, "the right bumper"], [LT, "the left trigger"], [RT, "the right trigger"],
    [VIEW, "the small left middle button"], [MENU, "the small right middle button"], [LS, "the left stick: click it in"], [RS, "the right stick: click it in"],
    [UP, "d-pad up"], [DOWN, "d-pad down"], [LEFT, "d-pad left"], [RIGHT, "d-pad right"],
    [-1, "the left stick: push it right"], [-2, "the left stick: push it down"], [-3, "the right stick: push it right"], [-4, "the right stick: push it down"]];
  const NS = "http://www.w3.org/2000/svg";
  const create = ({ ready, current, hold }) => {
    const $ = (id) => document.getElementById(id);
    const dialog = $("pad-settings"), svg = $("pad-diagram"), tabs = $("pad-tabs"), list = $("pad-list"), hintEl = $("pad-hint");
    const actions = $("pad-actions"), tune = $("pad-tune"), assign = $("pad-assign"), adjust = $("pad-adjust");
    const reset = $("pad-reset"), pages = assign.parentElement;
    const toastEl = $("pad-toast"), toastText = $("pad-toast-text"), undoButton = $("pad-toast-undo");
    let tab = "foot", capture = null, setup = null, raf = 0, owner = null, undo = null, toastTimer = 0;
    const nodes = {};
    let sticks = [];
    const family = () => G.family;
    const name = i => G.glyph(i);
    const stickSide = e => G.feel.swap ? 1 - e.stick : e.stick;
    const stickLabel = side => side ? "Right stick" : "Left stick";
    const def = () => G.CONTEXTS[tab];
    const glyph = (i) => {
      const el = document.createElement("span");
      const colors = COLORS[shellFor(family())];
      el.className = "pad-glyph" + (i < 4 ? " round" : "") + (colors && i < 4 ? " " + colors[i] : "");
      el.textContent = (i === LS || i === RS ? "Press " : "") + name(i);
      return el;
    };
    const stickGlyph = (side) => {
      const el = document.createElement("span");
      el.className = "pad-glyph";
      el.textContent = stickLabel(side);
      return el;
    };
    const mk = (tag, attrs, parent) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(n);
      return n;
    };
    // Keep the physical places fixed when swapping the sticks' jobs. Only the dots and action labels change.
    const draw = () => {
      svg.replaceChildren();
      for (const k in nodes) delete nodes[k];
      shown = -1;
      const layout = family(), shell = shellFor(layout), ps = layout === "playstation", stadia = layout === "stadia", xbox = shell === "xbox";
      const symmetric = ps || stadia;
      svg.setAttribute("aria-label", `${G.FAMILIES[layout]} controller layout. ${symmetric ? "Both sticks below the D-pad and face buttons." : "Left stick above the D-pad, right stick below the face buttons."}`);
      const model = MODELS[shell], pro = layout === "nintendo";
      const defs = mk("defs", {});
      const gradient = (id, colors, radial) => {
        const grad = radial ? mk("radialGradient", { id, cy: "25%", r: "78%" }, defs) : mk("linearGradient", { id, x2: 0, y2: "100%" }, defs);
        colors.forEach((color, i) => mk("stop", { offset: i / (colors.length - 1), "stop-color": color }, grad));
        return "url(#" + id + ")";
      };
      const body = gradient("pad-shell", model.tones, true);
      const rubber = gradient("pad-rubber", ["#46494f", "#25282d", "#08090b"]);
      const dish = gradient("pad-dish", ["#111216", "#34363d"]);
      const glass = gradient("pad-glass", ps ? ["#fff", "#e3e6ee", "#bdc0cc"] : ["#55585d", "#1c1d22", "#050609"], true);
      const trim = gradient("pad-trim", ["#96999e", "#282a30", "#08090d", "#4b4e55"]);
      const bevel = gradient("pad-bevel", ["#000", "#17181c", "#797b80"]);
      const grain = mk("pattern", { id: "pad-grain", width: 3, height: 3, patternUnits: "userSpaceOnUse" }, defs);
      const circle = (g, cx, cy, r, fill, attrs) => mk("circle", { cx, cy, r, fill, ...attrs }, g);
      const path = (g, d, fill, attrs) => mk("path", { d, fill, ...attrs }, g);
      const rect = (g, x, y, width, height, rx, fill, attrs) => mk("rect", { x, y, width, height, rx, fill, ...attrs }, g);
      const line = (g, d, stroke, width = 1) => path(g, d, "none", { stroke, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" });
      const label = (g, x, y, value, size, fill = "#eee") => {
        mk("text", { x, y, fill, "font-size": size }, g).textContent = value;
      };
      const ctl = (i, x, y, hit = 0) => {
        const g = mk("g", { class: "ctl", "data-i": i, transform: "translate(" + x + " " + y + ")" });
        mk("title", {}, g).textContent = i === LS || i === RS ? stickLabel(i === RS) : name(i);
        if (hit) circle(g, 0, 0, hit, "transparent");
        nodes[i] = g;
        return g;
      };
      const cap = { class: "cap", stroke: ps ? "#9699a3" : trim };
      const button = (i, x, y, r, fill = rubber) => {
        const g = ctl(i, x, y, Math.max(19, r));
        circle(g, 0, 1, r + 2, ps || stadia && i === HOME ? "#acafb8" : bevel);
        circle(g, 0, 0, r, fill, cap);
        return g;
      };
      const menu = g => line(g, "M-5 -3 H5 M-5 0 H5 M-5 3 H5", "#eee", 1.3);
      const home = g => path(g, "M-7 0 L0 -6 L7 0 H5 V6 H-5 V0Z", "#ddd");
      circle(grain, 1, 1, .7, "#ffffff24");
      circle(grain, 1, 2, .6, "#0003");

      // Separate hit areas for the trigger and the raised shoulder in front of it.
      for (const right of [false, true]) {
        const x = right ? 450 - model.shoulder : model.shoulder;
        const trigger = ctl(right ? RT : LT, x, 7);
        path(trigger, "M-26 12 Q-25 -9 -16 -10 Q0 -14 16 -10 Q25 -9 26 12Z", rubber, cap);
        label(trigger, 0, 0, name(right ? RT : LT), 12);
        const bumper = ctl(right ? RB : LB, x, 27);
        path(bumper, right ? "M-39 22 L-34 -9 Q31 -13 40 32 L25 42Z" : "M39 22 L34 -9 Q-31 -13 -40 32 L-25 42Z", rubber, cap);
        label(bumper, right ? 7 : -7, 1, name(right ? RB : LB), 12);
      }
      path(svg, model.shell, body, { stroke: symmetric ? "#fff" : "#71747a", "stroke-width": 1.2 });
      const shine = mk("radialGradient", { id: "pad-shine" }, defs);
      mk("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": symmetric ? .7 : .15 }, shine);
      mk("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 0 }, shine);
      for (const side of [0, 1]) {
        const half = side ? mk("g", { transform: "translate(450 0) scale(-1 1)" }) : svg;
        if (pro) {
          const grip = "M39 119 L119 237 C104 246 99 276 83 299 C61 335 18 312 16 270 Q14 229 39 119Z";
          path(half, grip, rubber);
          path(half, grip, "url(#pad-grain)");
          path(half, "M75 73 L113 54 H170 V97 H195 V195 L183 215 H121 L71 148Z", "#17191d26");
          for (const [x, y] of [[57, 97], [161, 60], [131, 219]]) circle(half, x, y, 4, "#1113", { stroke: "#fff1" });
        } else if (xbox || symmetric) {
          mk("ellipse", { cx: 68, cy: 171, rx: 38, ry: 115, transform: "rotate(16 68 171)", fill: "url(#pad-shine)" }, half);
        }
      }
      if (ps) {
        path(svg, "M137 58 H313 L301 103 C300 136 344 132 390 299 L399 311 L376 313 C341 224 340 213 306 218 H144 C110 213 109 224 74 313 L51 311 L60 299 C106 132 150 136 149 103Z", rubber);
        const touch = ctl(PAD, 225, 85);
        path(touch, "M-88 -39 L-73 28 Q-69 43 -49 43 H49 Q69 43 73 28 L88 -39", "#4277ff", { stroke: "#669aff", "stroke-width": 3 });
        path(touch, "M-85 -41 Q0 -52 85 -41 L70 27 Q67 42 49 42 H-49 Q-67 42 -70 27Z", gradient("pad-touch", ["#f1f3fb", "#cbd0dc"]), cap);
        for (let row = 0; row < 3; row++) {
          for (let j = -3 + row; j <= 3 - row; j++) circle(svg, 225 + j * 5, 134 + row * 4, 1.5, "#06070b");
        }
        for (const i of [VIEW, MENU]) {
          const g = ctl(i, i === VIEW ? 126 : 324, 69, 14);
          rect(g, -5, -10, 10, 20, 5, glass, { ...cap, transform: i === VIEW ? "rotate(-13)" : "rotate(13)" });
          line(g, i === VIEW ? "M-6 -14 L-8 -17 M-2 -15 L-3 -19 M2 -15 V-18" : "M-2 -18 H7 M-2 -15 H7 M-2 -12 H7", "#80838d");
        }
        const guide = ctl(HOME, 225, 167, 15);
        path(guide, "M-4 -10 Q10 -7 8 -1 Q7 3 3 1 V-4 L1 -5 V10 L-4 8Z M-6 0 L-13 3 Q-18 7 -6 8 V5 L-10 5 L-6 3Z M3 4 Q14 0 15 5 L3 10 V7 L10 5 L3 6Z", "#07090e", cap);
        rect(svg, 215, 189, 20, 5, 2.5, rubber, { stroke: "#090b0d" });
        line(svg, "M222 198 L228 204 M228 198 L222 204", "#787b80");
      } else if (pro) {
        rect(ctl(VIEW, 172, 84, 17), -9, -3, 18, 6, 1, rubber, cap);
        path(ctl(MENU, 278, 84, 17), "M-3 -9 H3 V-3 H9 V3 H3 V9 H-3 V3 H-9 V-3 H-3Z", rubber, cap);
        const captureKey = ctl(PAD, 195, 116, 17);
        rect(captureKey, -9, -9, 18, 18, 2, rubber, cap);
        circle(captureKey, 0, 0, 6, dish);
        circle(svg, 255, 116, 14, trim);
        home(button(HOME, 255, 116, 10));
        path(svg, "M223 51 H219 Q211 51 211 59 V70 Q211 78 219 78 H223Z", "none", { stroke: "#22252a", "stroke-width": 2 });
        path(svg, "M227 50 H231 Q240 50 240 59 V70 Q240 79 231 79 H227Z", "#22252a");
        circle(svg, 218, 59, 3, "#22252a"); circle(svg, 233, 69, 3, "#61656b");
        label(svg, 225, 87, "N I N T E N D O", 6, "#17191d");
        label(svg, 225, 97, "SWITCH", 11, "#17191d");
      } else if (stadia) {
        for (const i of [VIEW, MENU]) {
          const g = ctl(i, i === VIEW ? 177 : 273, 70, 16);
          rect(g, -11, -6, 22, 12, 6, rubber, cap);
          if (i === MENU) menu(g);
          else for (const x of [-4, 0, 4]) circle(g, x, 0, 1.3, "#eee");
        }
        const assistant = button(PAD, 195, 98, 8);
        circle(assistant, -2, -1, 2.6, "#fff"); circle(assistant, 3, -3, 1.1, "#fff");
        circle(assistant, 2, 3, 1.7, "#fff"); circle(assistant, 5, 1, .8, "#fff");
        circle(svg, 255, 98, 9, rubber);
        line(svg, "M251 97 V94 H254 M256 94 H259 V97 M259 99 V102 H256 M254 102 H251 V99", "#fff");
        circle(svg, 255, 98, 1.5, "#fff");
        path(button(HOME, 225, 153, 14, "#f7f7fa"), "M-9 -4 Q1 -9 9 -4 L6 -1 Q0 -4 -6 0Z M-5 1 Q0 -2 6 1 L3 4 Q0 3 -2 6Z", "#292b30");
      } else if (layout === "xbox") {
        const guide = button(HOME, 225, 63, 16, "#e9eaeb");
        path(guide, "M-11 -12 Q-7 -14 0 -10 Q7 -14 11 -12 Q6 -12 3 -8 Q13 2 13 9 Q7 0 0 -5 Q-7 0 -13 9 Q-13 2 -3 -8 Q-6 -12 -11 -12Z", "#16171a");
        const view = button(VIEW, 194, 105, 9);
        line(view, "M-3 1 H-5 V-4 H2 V-2 M-2 -1 H5 V4 H-2Z", "#ddd", 1.2);
        menu(button(MENU, 256, 105, 9));
        const share = ctl(PAD, 225, 128, 16);
        rect(share, -12, -6, 24, 12, 6, rubber, cap);
        line(share, "M-5 0 V3 H5 V0 M0 1 V-4 M-3 -1 L0 -4 L3 -1", "#ddd", 1.2);
      } else {
        home(button(HOME, 225, 63, 16));
        for (const i of [VIEW, MENU]) {
          const g = ctl(i, i === VIEW ? 194 : 256, 105);
          rect(g, -26, -11, 52, 24, 12, bevel);
          rect(g, -24, -10, 48, 20, 10, rubber, cap);
          label(g, 0, 0, name(i), 11);
        }
      }

      // One hit area per direction, even where the physical D-pad is one piece.
      const [dx, dy] = model.pad;
      if (xbox) circle(svg, dx, dy, 35, bevel);
      if (!ps) rect(svg, dx - 11, dy - 11, 22, 22, 1, "#25262b");
      const directions = [UP, RIGHT, DOWN, LEFT];
      for (let j = 0; j < 4; j++) {
        const g = ctl(directions[j], dx, dy);
        const arm = mk("g", { transform: "rotate(" + j * 90 + ")" }, g);
        path(arm, "M0 0 L-22 -22 V-39 H22 V-22Z", "transparent");
        if (ps) {
          path(arm, "M-12 -19 Q-13 -34 -8 -34 Q0 -36 8 -34 Q13 -34 12 -19 L4 -9 Q0 -5 -4 -9Z", glass, cap);
          path(arm, "M-4 -20 H4 L0 -25Z", "#989ca7");
        } else if (xbox) {
          path(arm, "M-11 -11 V-31 H11 V-11Z", j === 0 ? dish : rubber, cap);
          path(arm, "M11 -11 V-31 L24 -24 L31 -11Z", j < 2 ? "#3a3b40" : "#18191c", { stroke: "#0e0f12" });
        } else {
          path(arm, stadia ? "M-11 -10 V-21 C-11 -35 11 -35 11 -21 V-10Z" : "M-10 -10 V-29 Q-10 -32 -7 -32 H7 Q10 -32 10 -29 V-10Z", "#25262b", { class: "cap", stroke: "#16171a" });
          if (!stadia) path(arm, "M-4 -20 H4 L0 -25Z", "#989ca7");
        }
      }
      const [fx, fy, pitch, r] = model.face;
      for (const [i, x, y] of [[N, fx, fy - pitch], [E, fx + pitch, fy], [W, fx - pitch, fy], [S, fx, fy + pitch]]) {
        const g = button(i, x, y, r, glass);
        if (ps) {
          const ink = "#6f7381";
          if (i === E) circle(g, 0, 0, 8.5, "none", { stroke: ink, "stroke-width": 1.5 });
          else line(g, i === S ? "M-7 -7 L7 7 M7 -7 L-7 7" : i === W ? "M-7 -7 H7 V7 H-7Z" : "M0 -9 L9 7 H-9Z", ink, 1.6);
        } else {
          const ink = xbox ? ["#96d554", "#ff5457", "#51aaff", "#ffda4b"][i] : "#eee";
          label(g, 0, 0, name(i), xbox ? 19 : 14, ink);
        }
      }
      sticks = [model.ls, model.rs].map(([x, y], side) => {
        const radius = pro ? 27 : stadia ? 22 : 25;
        if (stadia) {
          circle(svg, x, y + 5, 28, "#ff572c", { stroke: "#d5d6dc", "stroke-width": 3 });
        } else {
          circle(svg, x, y + 1, radius + 10, bevel);
          circle(svg, x, y, radius + 8, "#0c0d10", { stroke: trim, "stroke-width": 2 });
        }
        const g = ctl(side ? RS : LS, x, y);
        circle(g, 0, 0, radius, rubber, { class: "cap", stroke: trim });
        circle(g, 0, 0, radius - 3, "none", { stroke: "#ffffff30", "stroke-width": 2, "stroke-dasharray": "1 2" });
        circle(g, 0, 0, radius - 6, ps || pro ? rubber : dish, { stroke: "#0e1014", "stroke-width": 1.5 });
        const dot = circle(g, 0, 0, 2.5, "none", { class: "stickdot rest" });
        const dead = circle(g, 0, 0, 0, "none", { class: "dead" });
        return { dead, dot, x: 0, y: 0 };
      });
      paintDead();
      paintUse();
    };
    const paintDead = () => { for (const s of sticks) s.dead.setAttribute("r", (19 * G.feel.dead).toFixed(1)); };
    // Dash the caps that do nothing in this tab, so free buttons are easy to spot.
    const paintUse = () => {
      const used = new Set([LS, RS]);
      for (const e of def().entries) if (e.stick === undefined) for (const n of G.bindings(e.id, tab)) used.add(P.indexOf(n));
      for (const i in nodes) nodes[i].classList.toggle("unused", !used.has(+i) && !(G.BUTTON[P[i]] & G.RESERVED));
    };
    const hint = (text) => { hintEl.textContent = text; };
    const idle = () => hint(capture ? "Press a button or choose one on the diagram." : setup ? "" : !tune.hidden ?
      "Move each stick to check its range. The dotted ring shows the dead zone." :
      `${def().label} · Choose a button to see its actions. Dashed buttons are free.`);
    const usersOf = (i) => def().entries.filter(e => e.stick === undefined ? G.bindings(e.id, tab).includes(P[i]) : (i === LS || i === RS) && stickSide(e) === (i === RS ? 1 : 0));
    const hintFor = (i) => {
      for (const n of Object.values(nodes)) n.classList.remove("sel");
      for (const r of list.querySelectorAll(".pad-row.lit")) r.classList.remove("lit");
      if (nodes[i]) nodes[i].classList.add("sel");
      if (G.BUTTON[P[i]] & G.RESERVED) { hint(`${name(i)} is kept for your ${i === HOME ? "system" : "controller"}.`); return; }
      const users = usersOf(i);
      for (const e of users) { const row = list.querySelector(`.pad-row[data-action="${e.id}"]`); if (row) row.classList.add("lit"); }
      if (!actions.hidden) list.querySelector(".lit")?.scrollIntoView({ block: "nearest" });
      const what = i === LS || i === RS ? stickLabel(i === RS) : name(i);
      const role = e => e.stick === undefined && (i === LS || i === RS) ? "Press to " + e.label : e.label;
      hint(users.length ? `${def().label} · ${what} · ${users.map(role).join(" · ")}` : `${what} is free. Choose Change next to an action to assign it.`);
    };
    // ---- Tabs and rows ----
    for (const id of CONTEXT_IDS) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.textContent = G.CONTEXTS[id].label;
      b.dataset.tab = id;
      b.id = "pad-tab-" + id;
      b.setAttribute("aria-controls", "pad-list");
      b.addEventListener("click", () => {
        endCapture(); tab = id; render(); list.scrollTop = 0; idle();
      });
      tabs.appendChild(b);
    }
    tabs.addEventListener("keydown", e => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const count = CONTEXT_IDS.length;
      const next = tabs.children[(CONTEXT_IDS.indexOf(tab) + (e.key === "ArrowLeft" ? -1 : 1) + count) % count];
      next.click(); next.focus();
    });
    const showPage = tuning => {
      endCapture();
      assign.setAttribute("aria-pressed", String(!tuning)); adjust.setAttribute("aria-pressed", String(tuning));
      tune.hidden = !tuning; actions.hidden = tuning; reset.hidden = tuning;
      idle();
    };
    assign.addEventListener("click", () => showPage(false));
    adjust.addEventListener("click", () => showPage(true));
    const highlight = (row, entry) => {
      if (capture || setup) return;
      const names = entry.stick === undefined ? G.bindings(entry.id, tab) : [stickSide(entry) ? "rs" : "ls"];
      for (const i in nodes) nodes[i].classList.toggle("sel", names.includes(P[i]));
      for (const r of list.children) r.classList.toggle("lit", r === row);
      const label = entry.stick === undefined ? names.map(n => G.glyph(n)).join(" / ") || "Unassigned" : stickLabel(stickSide(entry));
      hint(`${entry.label} · ${label}`);
    };
    const render = () => {
      const top = list.scrollTop;
      list.setAttribute("aria-labelledby", "pad-tab-" + tab);
      reset.textContent = `Reset · ${def().label}`;
      const shortcut = family() === "nintendo" ? "− and +" : `${name(VIEW)} + ${name(MENU)}`;
      $("pad-saved").textContent = `${shortcut} opens settings · Saved in this browser`;
      for (const i in nodes) nodes[i].classList.remove("sel");
      for (const b of tabs.children) {
        b.setAttribute("aria-selected", String(b.dataset.tab === tab));
        b.tabIndex = b.dataset.tab === tab ? 0 : -1;
      }
      list.replaceChildren();
      const d = def();
      if (d.note) { const p = document.createElement("p"); p.className = "pad-note"; p.textContent = d.note; list.appendChild(p); }
      for (const e of d.entries) {
        const row = document.createElement("div"), nm = document.createElement("div"), gl = document.createElement("div"), ch = document.createElement("button");
        row.className = "pad-row";
        row.dataset.action = e.id;
        nm.className = "pad-name";
        nm.textContent = e.label;
        if (e.note && !(e.id === "move" && (tab === "foot" || tab === "poker")) && !e.fixed) {
          const s = document.createElement("small"); s.textContent = e.note; nm.appendChild(s);
        }
        row.addEventListener("pointerenter", () => highlight(row, e));
        row.addEventListener("focusin", () => highlight(row, e));
        row.addEventListener("click", event => { if (!event.target.closest("button")) highlight(row, e); });
        gl.className = "pad-glyphs";
        if (e.stick !== undefined) gl.appendChild(stickGlyph(stickSide(e)));
        else for (const n of G.bindings(e.id, tab)) gl.appendChild(glyph(P.indexOf(n)));
        if (!gl.childElementCount) { const none = document.createElement("span"); none.className = "pad-none"; none.textContent = "None"; gl.appendChild(none); }
        ch.type = "button";
        ch.className = "pad-change";
        ch.textContent = e.fixed ? "Fixed" : e.stick !== undefined ? "Swap" : "Change";
        ch.disabled = !!e.fixed || !!capture;
        ch.setAttribute("aria-label", `${ch.textContent} ${e.label}`);
        ch.addEventListener("click", () => (e.stick !== undefined ? swapSticks(e.id) : startCapture(e.id)));
        row.append(nm, gl, ch);
        if (capture && capture.id === e.id) {
          row.classList.add("capture");
          const p = document.createElement("div");
          p.className = "pad-prompt";
          if (capture.conflict) {
            const other = d.entries.find(x => x.id === capture.conflict.with);
            const key = name(capture.conflict.i), previous = G.bindings(e.id, tab)[0];
            const question = document.createElement("span");
            question.textContent = `${key} already does ${other.label}. Use it for ${e.label}?`;
            p.append(question);
            const swap = document.createElement("button"), keep = document.createElement("button");
            swap.type = keep.type = "button";
            swap.textContent = previous ? `Swap ${key} and ${name(P.indexOf(previous))}` : `Move ${key}`;
            keep.textContent = "Cancel";
            keep.className = "plain";
            swap.addEventListener("click", () => commit(capture.conflict.i, true));
            keep.addEventListener("click", endCapture);
            p.append(swap, keep);
          } else {
            const message = document.createElement("span"), cancel = document.createElement("button");
            message.id = "pad-capture-prompt"; message.textContent = promptText(e);
            cancel.type = "button"; cancel.textContent = "Cancel";
            cancel.addEventListener("click", endCapture);
            p.append(message, cancel);
          }
          row.appendChild(p);
        }
        list.appendChild(row);
      }
      list.scrollTop = top;
      if (capture) {
        const row = list.querySelector(".capture");
        row.querySelector(".pad-prompt button").focus({ preventScroll: true });
        row.scrollIntoView({ block: "nearest" });
      }
      for (const b of dialog.querySelectorAll("[data-family]")) {
        b.setAttribute("aria-pressed", String((b.dataset.family || null) === G.familyOverride));
        if (!b.dataset.family) b.title = G.state.connected ? `Detected ${G.FAMILIES[G.detectedFamily]}` : "Use the connected controller";
      }
      paintUse();
      device();
    };
    const promptText = (e) => `Press the button you want for ${e.label} · ${name(MENU)} or Escape to cancel · ${Math.max(0, Math.ceil((capture.until - performance.now()) / 1000))}`;
    const device = () => {
      const id = G.state.id, unknown = G.state.unknown;
      $("pad-device-dot").classList.toggle("live", G.state.connected);
      $("pad-device-name").textContent = G.state.connected ? G.nameOf(id) : unknown ? G.nameOf(unknown) : "No controller yet";
      const status = G.state.connected ? "Connected" : unknown ? "Setup needed" : "Press a button to connect";
      const auto = G.state.connected && G.familyOverride ? ` · Detected ${G.FAMILIES[G.detectedFamily]}` : "";
      $("pad-device-sub").textContent = `${status}${auto} · ${G.FAMILIES[family()]} layout`;
      const pad = G.raw();
      $("pad-setup-open").hidden = !!setup || !pad || pad.mapping === "standard";
      $("pad-setup-open").textContent = pad && G.profileOf(pad.id) ? "Set up this controller again" : "Set up this controller";
    };
    // ---- Remap ----
    const toast = (text, before) => {
      toastText.textContent = text;
      toastEl.hidden = false;
      undo = before;
      undoButton.hidden = !before;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { toastEl.hidden = true; undo = null; }, 5000);
    };
    undoButton.addEventListener("click", () => {
      endCapture();
      if (undo) G.restore(undo);
      undo = null;
      toastEl.hidden = true;
      syncFeel();
      render();
    });
    const startCapture = (id) => {
      endSetup();
      capture = { id, armed: false, seconds: -1, until: performance.now() + 6000, conflict: null };
      G.listen(onRaw);
      render();
      idle();
    };
    const endCapture = () => {
      if (!capture) return;
      const id = capture.id;
      capture = null;
      G.listen(null);
      render();
      list.querySelector(`[data-action="${id}"] .pad-change`).focus({ preventScroll: true });
      idle();
    };
    // A press while waiting: the same button again changes nothing; a button another action uses asks first.
    const offer = (i) => {
      const e = def().entries.find(x => x.id === capture.id), now = G.bindings(e.id, tab);
      if (G.BUTTON[P[i]] & G.RESERVED) { hint(`${name(i)} belongs to your ${i === HOME ? "system" : "controller"}, so the game leaves it alone.`); return; }
      if (i === MENU) { endCapture(); hint("Nothing changed."); return; }
      if (now.length === 1 && now[0] === P[i]) { endCapture(); return; }
      const other = def().entries.find(x => x.id !== e.id && x.stick === undefined && G.bindings(x.id, tab).includes(P[i]));
      if (other && other.fixed) { hint(`${name(i)} is fixed to ${other.label}.`); return; }
      if (other) { capture.conflict = { i, with: other.id }; G.listen(null); render(); return; }
      commit(i, false);
    };
    const commit = (i, swap) => {
      const before = G.snapshot(), e = def().entries.find(x => x.id === capture.id), was = G.bindings(e.id, tab);
      if (swap) {
        const other = capture.conflict.with, theirs = G.bindings(other, tab).filter(n => n !== P[i]);
        G.bind(other, was.length ? [...new Set([...theirs, was[0]])] : theirs, tab);
      }
      G.bind(e.id, [P[i]], tab);
      capture = null;
      G.listen(null);
      render();
      list.querySelector(`[data-action="${e.id}"] .pad-change`).focus({ preventScroll: true });
      idle();
      toast(`${def().label} · ${e.label} now uses ${name(i)}.`, before);
    };
    const swapSticks = id => {
      const before = G.snapshot();
      G.setFeel("swap", !G.feel.swap);
      syncFeel();
      render();
      list.querySelector(`[data-action="${id}"] .pad-change`).focus({ preventScroll: true });
      toast(G.feel.swap ? "Stick assignments swapped across games." : "Original stick assignments restored.", before);
    };
    // Raw presses from the gamepad while waiting for one.
    const onRaw = (mask) => {
      if (setup) return;
      if (!capture || capture.conflict || !capture.armed) { if (capture && mask & B.menu) endCapture(); return; }
      let i = 0;
      while (!(mask & 1 << i)) i++;
      offer(i);
    };
    svg.addEventListener("click", (e) => {
      const g = e.target.closest(".ctl");
      if (!g || setup) return;
      const i = +g.dataset.i;
      if (capture) { if (!capture.conflict) offer(i); return; }
      hintFor(i);
    });
    // ---- Feel ----
    const fields = {
      dead: [$("pad-dead"), (v) => `${Math.round(v * 100)}%`, 100],
      look: [$("pad-look"), (v) => `${v.toFixed(2)}×`, 100]
    };
    for (const k in fields) {
      const [input, fmt, scale] = fields[k];
      input.addEventListener("input", () => { G.setFeel(k, Number(input.value) / scale); $(`${input.id}-out`).textContent = fmt(G.feel[k]); if (k === "dead") paintDead(); });
    }
    const rumbleInput = $("pad-rumble");
    rumbleInput.addEventListener("input", () => { G.setStrength(Number(rumbleInput.value) / 100); $("pad-rumble-out").textContent = G.strength ? `${Math.round(G.strength * 100)}%` : "Off"; });
    for (const b of dialog.querySelectorAll("[data-feel]")) b.addEventListener("click", () => { G.setFeel(b.dataset.feel, b.dataset.value === "true"); syncFeel(); });
    for (const k of ["invertX", "invertY", "swap"]) $(`pad-${k}`).addEventListener("change", (e) => { G.setFeel(k, e.target.checked); if (k === "swap") render(); });
    const syncFeel = () => {
      for (const k in fields) { const [input, fmt, scale] = fields[k]; input.value = String(Math.round(G.feel[k] * scale)); $(`${input.id}-out`).textContent = fmt(G.feel[k]); }
      rumbleInput.value = String(Math.round(G.strength * 100));
      $("pad-rumble-out").textContent = G.strength ? `${Math.round(G.strength * 100)}%` : "Off";
      for (const b of dialog.querySelectorAll("[data-feel]")) b.setAttribute("aria-pressed", String(G.feel[b.dataset.feel] === (b.dataset.value === "true")));
      for (const k of ["invertX", "invertY", "swap"]) $(`pad-${k}`).checked = G.feel[k];
      paintDead();
    };
    $("pad-rumble-test").addEventListener("click", () => {
      if (!G.strength) { toast("Vibration is off.", null); return; }
      if (!G.rumble(0.7, 0.7, 260)) toast("This controller or browser doesn't vibrate.", null);
    });
    // Undo and an in-progress swap belong to the layout that started them.
    const changeLayout = () => {
      endCapture();
      undo = null; toastEl.hidden = true;
      draw(); render(); showStep();
    };
    for (const b of dialog.querySelectorAll("[data-family]")) b.addEventListener("click", () => {
      G.setFamily(b.dataset.family || null); changeLayout();
    });
    reset.addEventListener("click", () => {
      endCapture();
      const before = G.snapshot();
      G.resetBindings(tab);
      render();
      toast(`${def().label} is back to the defaults.`, before);
    });
    $("pad-done").addEventListener("click", () => close());
    $("pad-close").addEventListener("click", () => close());
    // ---- Guided setup for a controller the browser doesn't know ----
    const showStep = () => {
      for (const n of Object.values(nodes)) n.classList.remove("target");
      $("pad-setup").hidden = !setup;
      pages.hidden = !!setup;
      reset.hidden = actions.hidden = !!setup || !tune.hidden;
      device();
      if (!setup) { idle(); return; }
      if (setup.step >= STEPS.length) { finishSetup(); return; }
      const [i, what] = STEPS[setup.step];
      $("pad-setup-step").textContent = `Step ${setup.step + 1} of ${STEPS.length} · ${i < 0 ? what : `Press ${what}`}`;
      $("pad-setup-bar").style.width = `${100 * setup.step / STEPS.length}%`;
      const at = i >= 0 ? i : i > -3 ? LS : RS;
      if (nodes[at]) nodes[at].classList.add("target");
    };
    const startSetup = () => {
      const pad = G.raw();
      if (!pad) return;
      showPage(false);
      setup = { id: pad.id, step: 0, map: new Array(18).fill(null), axes: [null, null, null, null], base: null, wait: true };
      G.listen(() => {});
      showStep();
      $("pad-setup-skip").focus();
    };
    const endSetup = () => { if (!setup) return; setup = null; G.listen(null); showStep(); };
    const finishSetup = () => {
      const learned = setup.map.filter(Boolean).length + setup.axes.filter(Boolean).length;
      G.learn(setup.id, { map: setup.map, axes: setup.axes });
      setup = null;
      G.listen(null);
      showStep();
      render();
      toast(`Controller set up: ${learned} of ${STEPS.length} inputs learned.`, null);
    };
    const answer = (found) => {
      const [i] = STEPS[setup.step];
      if (i >= 0) setup.map[i] = found;
      else setup.axes[-i - 1] = { i: found.i, v: found.v };
      setup.step++;
      setup.wait = true;
      showStep();
    };
    // A snapshot at rest, then the first input that moves well away from it answers the step. Triggers resting at -1
    // and a d-pad reported as one hat axis (resting outside -1..1, stepping through eight values) both count as moved.
    // After an answer nothing is heard until every input is back at rest, so the trip back never answers the next one.
    const learnTick = () => {
      const pad = G.raw();
      if (!pad || pad.id !== setup.id) return;
      const b = pad.buttons, a = pad.axes;
      let calm = true;
      for (let k = 0; k < b.length; k++) if (b[k].value > 0.2) calm = false;
      if (!setup.base) { if (calm) setup.base = Array.from(a); return; }
      const base = setup.base;
      for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - base[k]) > 0.25) calm = false;
      if (setup.wait) { if (calm) setup.wait = false; return; }
      const [i] = STEPS[setup.step];
      if (i >= 0) for (let k = 0; k < b.length; k++) if (b[k].value > 0.5) { answer({ k: "b", i: k }); return; }
      for (let k = 0; k < a.length; k++) {
        const hat = Math.abs(base[k]) > 1.05, d = a[k] - base[k];
        if (Math.abs(d) <= (hat ? 0.1 : 0.6)) continue;
        if (i < 0) { if (!hat) answer({ i: k, v: Math.sign(d) }); }
        else answer(hat ? { k: "h", i: k, at: a[k] } : { k: "a", i: k, v: Math.sign(d), rest: base[k] });
        return;
      }
    };
    $("pad-setup-open").addEventListener("click", startSetup);
    $("pad-setup-skip").addEventListener("click", () => { if (setup) { setup.step++; setup.wait = true; showStep(); } });
    $("pad-setup-cancel").addEventListener("click", endSetup);
    // ---- The live picture ----
    let shown = -1;
    const tick = () => {
      raf = window.requestAnimationFrame(tick);
      const st = G.state;
      if (setup) { learnTick(); return; }
      if (st.physical !== shown) {
        const fresh = st.physical & ~shown;
        shown = st.physical;
        for (const i in nodes) nodes[i].classList.toggle("on", !!(st.physical & 1 << i));
        if (fresh && !capture) for (let i = 0; i < 18; i++) if (fresh & 1 << i && i !== S && i !== E && i < UP) { hintFor(i); break; }
      }
      for (let s = 0; s < 2; s++) {
        const x = s ? st.rawRx : st.rawLx, y = s ? st.rawRy : st.rawLy, m = Math.hypot(x, y), stick = sticks[G.feel.swap ? 1 - s : s];
        if (x !== stick.x) { stick.x = x; stick.dot.cx.baseVal.value = x * 19; }
        if (y !== stick.y) { stick.y = y; stick.dot.cy.baseVal.value = y * 19; }
        stick.dot.classList.toggle("rest", m <= G.feel.dead);
      }
      if (capture && !capture.conflict) {
        if (!capture.armed && !st.physical) capture.armed = true;
        if (performance.now() > capture.until) { endCapture(); hint("Nothing pressed, so nothing changed."); return; }
        const seconds = Math.ceil((capture.until - performance.now()) / 1000);
        if (seconds !== capture.seconds) {
          capture.seconds = seconds;
          $("pad-capture-prompt").textContent = promptText(def().entries.find(x => x.id === capture.id));
        }
      }
    };
    // Escape cancels a wait or the setup before it closes the screen.
    dialog.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !capture && !setup) return;
      e.preventDefault();
      e.stopPropagation();
      if (setup) endSetup(); else endCapture();
    });
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (capture || setup) { if (setup) endSetup(); else endCapture(); return; }
      close();
    });
    dialog.addEventListener("close", () => { if (!dialog.open) finish(); });
    const offDevice = G.subscribe((what) => {
      if (!dialog.open) return;
      if (what === "device" || what === "unknown" || what === "disconnected") changeLayout();
    });
    const open = (opts = {}) => {
      if (dialog.open) { if (opts.setup) startSetup(); return; }
      if (!ready()) return;
      const help = document.getElementById("controls-help");
      // Controls keeps its scene hold and scroll position beneath the settings dialog.
      if (document.querySelector("dialog:modal:not(#controls-help)")) return;
      if (!help.open) {
        owner = current();
        owner?.controlsHelpHold?.(true);
        hold(true);
      }
      if (document.pointerLockElement) document.exitPointerLock();
      tab = current().padContext || "foot";
      $("pad-done").textContent = help.open ? "Back to Controls" : "Done";
      showPage(false);
      shown = -1;
      draw();
      syncFeel();
      render();
      idle();
      dialog.showModal();
      list.scrollTop = tune.scrollTop = dialog.scrollTop = 0;
      assign.focus({ preventScroll: true });
      tabs.scrollLeft = Math.max(0, $("pad-tab-" + tab).offsetLeft - tabs.offsetLeft);
      raf = window.requestAnimationFrame(tick);
      if (opts.setup) startSetup();
    };
    const finish = () => {
      if (!raf) return;
      window.clearTimeout(toastTimer);
      window.cancelAnimationFrame(raf);
      raf = 0;
      capture = null;
      endSetup();
      G.listen(null);
      toastEl.hidden = true;
      if (owner) {
        owner.controlsHelpHold?.(false);
        owner = null;
        hold(false);
      }
      G.requireNeutral();
    };
    const close = () => { if (dialog.open) { dialog.close(); finish(); } };
    return { open, close, get isOpen() { return dialog.open; }, dispose() { close(); offDevice(); } };
  };
  BL.padSettings = { create, open: () => {}, close: () => {} };
  // The director creates the screen; until then `open` does nothing.
  BL.padSettings.install = (screen) => { BL.padSettings.open = screen.open; BL.padSettings.close = screen.close; return screen; };
})();
