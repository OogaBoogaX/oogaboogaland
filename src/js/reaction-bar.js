// The emoji bar, the island's and Ooga Chat's alike (#655, #656), on X Spaces' pattern: a dark card of ten emoji (one row
// where the panel is wide enough, else one row that scrolls, by drag or under an edge chevron at each end: style.css `.reactions`) and, past a divider, the raised hand
// pinned beside them. Nothing here reads anything at load but window.BL (the policy and emoji-data.js), so Ooga Chat
// shares it; `create(net)` makes one set of bars over one connection, the island's net.js (reactions.js) or a page's
// own of the same shape: `state` ({ me, reactions, room,
// hand, handTone, handEmoji, customHand }, read live), `sendReaction(emoji)`, `setHand(on, tone, emoji)` and
// `subscribe(fn)`. A tap sends that emoji for a moment; the right slot stays up until tapped again (`setHand`),
// defaulting to the raised hand. A long press on any slot (or a right click, the context-menu key or Shift+F10) opens
// the picker, floating in the middle of the screen: the custom reactions first (the policy's `CUSTOM`, #730, drawn as
// their pictures), then every emoji in emoji-data.js under its group, a search by name, a
// the slot's emoji in each of its colours when it has them, under the title "Replace or colour" (a heart's twelve, or a
// toned emoji's six; an emoji held down in the grid shows its own), and Reset. A colour chosen on any one is the one
// every heart, or every emoji that takes a skin tone, shows in from then on, as on the iPhone (red and no tone until
// changed). Choosing one puts it in that slot, swapping with the slot that already held
// it so the ten stay distinct; choosing a heart sets the heart colour too, and the slot keeps "a heart". The right slot
// is independent of the ten; only it can stay up. Its choice lives in `ooga-reactions-persistent`, defaulting to the
// hand on older rooms. The ten, tone and heart are this browser's (localStorage `ooga-reactions`, `ooga-reactions-tone`,
// `ooga-reactions-heart`), read at `create` and checked against the shared policy. The bars show only where the
// connection takes reactions (`state.reactions`), signed in, and work only while its room is live. The picker's grid is
// built on its first opening and kept for the page life. No frame work and no timers but a long press's.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const P = BL.reactionPolicy;
  const SLOTS_KEY = "ooga-reactions", TONE_KEY = "ooga-reactions-tone", HEART_KEY = "ooga-reactions-heart", PIN_KEY = "ooga-reactions-persistent";
  // The plain hearts, red first: a slot holding any of them holds "a heart" (stored as the red one) in the chosen colour.
  const HEARTS = ["❤️", "🩷", "🧡", "💛", "💚", "💙", "🩵", "💜", "🤎", "🖤", "🩶", "🤍"], HEART = HEARTS[0];
  const HEART_NAMES = ["Red", "Pink", "Orange", "Yellow", "Green", "Blue", "Light blue", "Purple", "Brown", "Black", "Grey", "White"];
  const asSlot = (emoji) => HEARTS.includes(emoji) ? HEART : emoji;
  const HOLD_MS = 450, MOVE_PX = 10, PERSISTENT = P.DEFAULTS.length;
  // The group bar's icons, white line drawings as the iPhone's emoji keyboard has them, on a 24-unit square.
  const GROUP_ICONS = {
    "Recently used": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    "Ooga": '<path d="M9 6h4.5a3 3 0 0 1 0 6H9zM9 12h5a3 3 0 0 1 0 6H9zM9 6v12M7.5 6H9M7.5 18H9M11 4v2M13.5 4v2M11 18v2M13.5 18v2"/>',
    "Smileys & Emotion": '<circle cx="12" cy="12" r="9"/><path d="M8.2 14.2q3.8 3.6 7.6 0M9 9.4v.9M15 9.4v.9"/>',
    "People & Body": '<circle cx="12" cy="8" r="3.6"/><path d="M5 20.5a7 7 0 0 1 14 0"/>',
    "Animals & Nature": '<circle cx="12" cy="13.5" r="6.8"/><path d="M7.4 8.6a2.6 2.6 0 1 1 3-3.3M16.6 8.6a2.6 2.6 0 1 0-3-3.3M10 16q2 1.5 4 0M9.6 12v.5M14.4 12v.5"/>',
    "Food & Drink": '<path d="M12 7.8c-2-1.6-6.6-1.4-6.6 4 0 4 2.6 8.2 4.5 8.2 1 0 1.3-.6 2.1-.6s1.1.6 2.1.6c1.9 0 4.5-4.2 4.5-8.2 0-5.4-4.6-5.6-6.6-4zM12 7.8c0-2 1-3.6 3.2-4.3"/>',
    "Travel & Places": '<path d="M4.5 16.5V13l2.2-5.5h10.6l2.2 5.5v3.5zM4.5 13h15M6 16.5v2.5h2.6v-2.5M15.4 16.5v2.5H18v-2.5"/>',
    "Activities": '<circle cx="12" cy="12" r="9"/><path d="M12 8.2l3.2 2.3-1.2 3.7h-4l-1.2-3.7zM12 8.2V3.2M15.2 10.5l4.6-1.5M14 14.2l2.8 3.9M10 14.2l-2.8 3.9M8.8 10.5L4.2 9"/>',
    "Objects": '<path d="M9.2 17.2h5.6M10.2 20.4h3.6M9.2 17.2c0-2.6-3.1-3.9-3.1-7.6a5.9 5.9 0 0 1 11.8 0c0 3.7-3.1 5-3.1 7.6"/>',
    "Symbols": '<path d="M12 19.8s-7.2-4.4-7.2-10a4.1 4.1 0 0 1 7.2-2.7 4.1 4.1 0 0 1 7.2 2.7c0 5.6-7.2 10-7.2 10z"/>',
    "Flags": '<path d="M6 21V3.8M6 4.2h11.5l-2.2 4.1 2.2 4.1H6"/>'
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${GROUP_ICONS[name]}</svg>`;
  // Recently used: the picker's last choices, newest first, as chosen (untoned, so a new skin tone shows on them too).
  const RECENT_KEY = "ooga-emoji-recent", RECENT_MAX = 30, RECENT = "Recently used";
  const TONE_NAMES = ["No skin tone", "Light skin tone", "Medium-light skin tone", "Medium skin tone", "Medium-dark skin tone", "Dark skin tone"];
  // The picker's groups: Ooga's own reactions ahead of Unicode's.
  const GROUPS = [{ name: "Ooga", emoji: P.CUSTOM.map((id) => [id, P.name(id)]) }, ...BL.emojiData.groups];
  const names = new Map();
  for (const group of GROUPS) for (const [emoji, name] of group.emoji) names.set(emoji, name);

  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private window: kept for the page */ } };
  // A row too narrow for all its buttons in a line (style.css: `.reaction-grid` scrolls sideways) fades into its card's
  // edge under a chevron at each end that has more beyond it, the island's and Ooga Chat's emoji bars and Ember Den's
  // emotes alike. `scrolling(scroller, grid)` puts the two chevrons in `scroller` (which holds `grid`) and wires them: a
  // press pages that way by the whole buttons in view less one, landing on a button's edge and never past either end;
  // a wheel scrolls it sideways; and a mouse drags it as a finger does, settling on the nearest button, or on either end
  // within half a button of it (the click that ends a drag is swallowed by the long press's move rule, reaction-bar's
  // own, or by `dragged`). Returns `syncMore`, which shows the chevrons the row's place calls for, and `dragged()`,
  // true for a click that ended a drag.
  const scrolling = (scroller, grid) => {
    const more = document.createElement("button"), back = document.createElement("button");
    more.type = "button"; more.className = "reaction-more"; more.hidden = true;
    more.setAttribute("aria-label", "More reactions");
    more.title = "More reactions";
    more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    back.type = "button"; back.className = "reaction-more reaction-back"; back.hidden = true;
    back.setAttribute("aria-label", "Earlier reactions");
    back.title = "Earlier reactions";
    back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    scroller.append(back, more);
    const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const overflow = () => grid.scrollWidth - grid.clientWidth;
    const step = () => { const cell = grid.firstElementChild; return cell ? cell.offsetWidth + (parseFloat(getComputedStyle(grid).columnGap) || 0) : 0; };
    // The place for `left`: a button's edge, or either end within half a button of it.
    const settle = (left) => { const max = overflow(), s = step(); return s <= 0 ? Math.max(0, Math.min(max, left)) : max - left < s / 2 ? max : left < s / 2 ? 0 : Math.min(max, Math.round(left / s) * s); };
    const syncMore = () => {
      const end = overflow() - grid.scrollLeft < 4, start = grid.scrollLeft < 4;
      if (more.hidden !== end) more.hidden = end;
      if (back.hidden !== start) back.hidden = start;
    };
    grid.addEventListener("scroll", syncMore, { passive: true });
    if (typeof ResizeObserver === "function") new ResizeObserver(syncMore).observe(grid);
    const page = (dir) => {
      const s = step();
      if (s <= 0) return;
      const cells = Math.max(1, Math.floor(grid.clientWidth / s) - 1);
      grid.scrollTo({ left: settle(Math.round(grid.scrollLeft / s) * s + dir * cells * s), behavior: calm() });
    };
    more.addEventListener("click", () => page(1));
    back.addEventListener("click", () => page(-1));
    grid.addEventListener("wheel", (e) => {
      if (overflow() < 4 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      grid.scrollLeft += e.deltaY;
    }, { passive: false });
    // A mouse or pen drag (touch scrolls natively): past MOVE_PX the row follows the pointer with snapping held off. A
    // press let go off the row before it dragged (never captured, so its pointerup went elsewhere) is dropped on its
    // next move here, with the button no longer held.
    let dragPointer = null, dragX = 0, dragLeft = 0, dragging = false, endedAt = -1;
    grid.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 0 || e.isPrimary === false || overflow() < 4) return;
      dragPointer = e.pointerId; dragX = e.clientX; dragLeft = grid.scrollLeft; dragging = false;
    });
    grid.addEventListener("pointermove", (e) => {
      if (e.pointerId !== dragPointer) return;
      if (!(e.buttons & 1)) { if (!dragging) dragPointer = null; return; }
      const dx = e.clientX - dragX;
      if (!dragging) {
        if (Math.abs(dx) <= MOVE_PX) return;
        dragging = true;
        grid.dataset.dragging = "true";
        grid.setPointerCapture(e.pointerId);
      }
      grid.scrollLeft = dragLeft - dx;
    });
    const endDrag = (e) => {
      if (e.pointerId !== dragPointer) return;
      dragPointer = null;
      if (!dragging) return;
      dragging = false; endedAt = e.timeStamp;
      const left = grid.scrollLeft;
      delete grid.dataset.dragging;
      grid.scrollLeft = left;
      grid.scrollTo({ left: settle(left), behavior: calm() });
    };
    grid.addEventListener("pointerup", endDrag);
    grid.addEventListener("pointercancel", endDrag);
    return { syncMore, dragged: (e) => endedAt >= 0 && e.timeStamp - endedAt < 400 };
  };

  // One emoji bar set over one connection (`net`: the island's net.js, or a page's own with the same shape).
  const create = (net) => {
    let slots = P.DEFAULTS.slice(), tone = 0, heart = 0, persistent = P.HAND;
    {
      let saved = null;
      try { saved = JSON.parse(read(SLOTS_KEY)); } catch { saved = null; }
      if (Array.isArray(saved) && saved.length === slots.length && saved.every((e) => P.valid(e))) {
        saved = saved.map(asSlot);
        if (new Set(saved).size === saved.length) slots = saved;
      }
      const pin = read(PIN_KEY);
      if (P.valid(pin)) persistent = asSlot(pin);
      const t = Number(read(TONE_KEY)), h = Number(read(HEART_KEY));
      if (P.tone(t)) tone = t;
      if (Number.isInteger(h) && h >= 0 && h < HEARTS.length) heart = h;
    }
    let recent = [];
    try { const saved = JSON.parse(read(RECENT_KEY)); if (Array.isArray(saved)) recent = [...new Set(saved.filter((e) => typeof e === "string" && names.has(e)))].slice(0, RECENT_MAX); } catch { recent = []; }
    const used = (emoji) => {
      const at = recent.indexOf(emoji);
      if (at >= 0) recent.splice(at, 1);
      recent.unshift(emoji);
      if (recent.length > RECENT_MAX) recent.length = RECENT_MAX;
      write(RECENT_KEY, JSON.stringify(recent));
    };
    const save = () => {
      write(SLOTS_KEY, JSON.stringify(slots));
      write(TONE_KEY, String(tone));
      write(HEART_KEY, String(heart));
      write(PIN_KEY, persistent);
    };
    const shown = (emoji) => emoji === HEART ? HEARTS[heart] : P.toned(emoji, tone);
    // A toned form's plain one (built on first need), so a slot coloured from the picker's colour row is named and
    // offered its colours by its emoji.
    let bases = null;
    const baseOf = (emoji) => {
      if (!bases) {
        bases = new Map();
        for (const group of BL.emojiData.groups) for (const [e, , l] of group.emoji) if (l) for (let t = 1; t < TONE_NAMES.length; t++) bases.set(P.toned(e, t), e);
      }
      return bases.get(emoji) || emoji;
    };
    const label = (emoji) => names.get(shown(emoji)) || names.get(baseOf(emoji)) || emoji;
    const selected = (slot) => slot === PERSISTENT ? persistent : slots[slot];
    const persistentEmoji = () => net.state.customHand ? shown(persistent) : P.HANDS[tone];
    // The empty wire emoji retains the original hand and skin-tone semantics for older pages.
    const setPersistent = (on) => net.setHand(on, tone, persistent === P.HAND ? "" : persistentEmoji());
    const syncPersistent = () => { if (net.state.hand) setPersistent(true); };

    // One bar: the grid of ten, the divider and the hand.
    const bars = [];
    // Every bar's row stands at the same scroll (`offset`): one that scrolls moves the others, and one shown later (a
    // tab opened) takes it up as it gets its size. A follower is moved with its snapping held off, since snapping
    // would round each step of the leader's glide; it snaps again once the visitor reaches for it, from a snap point,
    // since the leader came to rest on one.
    let offset = 0;
    // Each row's scroll as its own scroll events last said, or as last set here: reading `scrollLeft` in a follower's
    // resize or after another row's write forced a layout.
    const scrolled = new WeakMap();
    const follow = (g) => {
      if (Math.abs((scrolled.get(g) || 0) - offset) < 1) return;
      g.style.scrollSnapType = "none";
      g.scrollLeft = offset;
      scrolled.set(g, offset);
    };
    const lead = (g) => { if (g.style.scrollSnapType) g.style.scrollSnapType = ""; };
    const makeBar = (host, handAllowed = null) => {
      const card = document.createElement("div"), grid = document.createElement("div"), divider = document.createElement("span"), hand = document.createElement("button");
      card.className = "reaction-bar"; card.setAttribute("role", "group"); card.setAttribute("aria-label", "Reactions");
      grid.className = "reaction-grid";
      const buttons = slots.map((_, i) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "reaction"; b.dataset.slot = String(i);
        grid.append(b);
        return b;
      });
      divider.className = "reaction-divider"; divider.setAttribute("aria-hidden", "true");
      hand.dataset.slot = String(PERSISTENT);
      hand.type = "button"; hand.className = "reaction reaction-hand"; hand.setAttribute("aria-pressed", "false");
      const scroller = document.createElement("div");
      scroller.className = "reaction-scroll";
      scroller.append(grid);
      const { syncMore } = scrolling(scroller, grid);
      grid.addEventListener("scroll", () => {
        // A follower's own scroll (or one clamped short by a narrower row) is never passed back.
        const left = grid.scrollLeft;
        scrolled.set(grid, left);
        if (grid.style.scrollSnapType === "none" || Math.abs(left - offset) < 1 || !grid.clientWidth) return;
        offset = left;
        for (const other of bars) if (other.grid !== grid) follow(other.grid);
      }, { passive: true });
      if (typeof ResizeObserver === "function") new ResizeObserver(() => { scrolled.delete(grid); follow(grid); syncMore(); }).observe(grid);
      for (const type of ["pointerdown", "focusin", "wheel"]) scroller.addEventListener(type, () => lead(grid), { passive: true });
      card.append(scroller, divider, hand);
      host.append(card);
      const bar = { host, card, grid, buttons, hand, handAllowed };
      bars.push(bar);
      return bar;
    };
    const paint = () => {
      for (const bar of bars) {
        bar.buttons.forEach((b, i) => {
          const e = slots[i], text = shown(e);
          P.show(b, text);
          b.setAttribute("aria-label", label(e));
          b.title = `${label(e)} · long-press to change`;
        });
        const up = net.state.hand, text = up ? net.state.handEmoji || P.HANDS[net.state.handTone] : persistentEmoji();
        P.show(bar.hand, text);
        bar.hand.setAttribute("aria-pressed", String(up));
        const words = up ? P.lowerWords(text) : P.HANDS.includes(text) ? "Raise your hand" : `Pin ${P.name(text)}`;
        bar.hand.setAttribute("aria-label", words);
        bar.hand.title = `${words}: stays over your Ooga until toggled off${net.state.customHand ? " · long-press to change" : ""}`;
        bar.hand.setAttribute("aria-haspopup", net.state.customHand ? "dialog" : "false");
      }
    };

    // Available only signed in, in a live room that takes reactions.
    let available = false;
    const account = () => {
      const s = net.state, on = !!s.me && s.reactions && s.room === "live", hide = !s.me || !s.reactions;
      for (const bar of bars) {
        if (bar.host.hidden !== hide) bar.host.hidden = hide;
        for (const b of bar.buttons) b.disabled = !on;
        // A bar may hold the hand to a rule of its own (Ooga Chat's panel: an active speaker only); it stays in view.
        bar.hand.disabled = !on || !!bar.handAllowed && !bar.handAllowed();
      }
      if (available !== on) { available = on; if (!on) { cancelHold(); if (!inserting) close(); } }
      paint();
    };

    const react = (i) => net.sendReaction(shown(slots[i]));

    // A long press: a held pointer that stays put opens the picker and swallows the click that follows.
    let holdTimer = 0, holdSlot = -1, holdBar = null, holdX = 0, holdY = 0, holdPointer = null, swallow = false;
    const cancelHold = () => { window.clearTimeout(holdTimer); holdTimer = 0; holdSlot = -1; holdPointer = null; };
    const wire = (bar) => {
      bar.card.addEventListener("pointerdown", (e) => {
        const b = e.target.closest(".reaction[data-slot]");
        if (e.isPrimary === false || holdPointer !== null) { cancelHold(); swallow = true; return; }
        swallow = false;
        if (!b || b.disabled || e.button !== 0) return;
        if (b === bar.hand && !net.state.customHand) return;
        holdPointer = e.pointerId;
        holdSlot = Number(b.dataset.slot); holdBar = bar; holdX = e.clientX; holdY = e.clientY;
        window.clearTimeout(holdTimer);
        holdTimer = window.setTimeout(() => {
          holdTimer = 0;
          swallow = true;
          if (holdSlot >= 0) open(holdBar, holdSlot);
        }, HOLD_MS);
      });
      bar.card.addEventListener("pointermove", (e) => {
        if (holdPointer === e.pointerId && Math.hypot(e.clientX - holdX, e.clientY - holdY) > MOVE_PX) { cancelHold(); swallow = true; }
      });
      for (const type of ["pointerup", "pointercancel", "pointerleave"]) bar.card.addEventListener(type, (e) => {
        if (holdPointer !== e.pointerId) return;
        if (type !== "pointerup") swallow = true;
        cancelHold();
      });
      bar.card.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const b = e.target.closest(".reaction[data-slot]");
        cancelHold();
        // A touch's long press opened it already; a right click opens it now.
        if (b && !b.disabled && !(picker && !picker.root.hidden && pickSlot === Number(b.dataset.slot))) open(bar, Number(b.dataset.slot));
      });
      bar.card.addEventListener("click", (e) => {
        const b = e.target.closest(".reaction");
        if (!b || b.disabled) return;
        if (swallow) { swallow = false; return; }
        if (b === bar.hand) setPersistent(!net.state.hand);
        else react(Number(b.dataset.slot));
      });
      bar.card.addEventListener("keydown", (e) => {
        const b = e.target.closest(".reaction[data-slot]");
        if (!b || !(e.key === "ContextMenu" || e.key === "F10" && e.shiftKey)) return;
        e.preventDefault();
        open(bar, Number(b.dataset.slot));
      });
    };

    // The picker, one for both bars, floating in the middle of the screen over everything, outside the panels.
    // `inserting` is a composer's (The Commons' emoji button, `insert`): the picker then hands the chosen emoji, toned,
    // to it instead of filling a slot (an Ooga picture as its code, reaction-policy.js `code`), without the colour row or
    // Reset, which only a slot can take.
    let picker = null, pickSlot = -1, pickBar = null, inserting = null, insertFocus = null, insertOwner = null;
    // An emoji held down (or right-clicked) in the grid, whose colours the colour row shows in place of the slot's.
    let held = "";
    const build = () => {
      const root = document.createElement("div"), head = document.createElement("div"), title = document.createElement("span"), current = document.createElement("span");
      const closeButton = document.createElement("button"), tools = document.createElement("div"), search = document.createElement("input");
      const nav = document.createElement("div"), grid = document.createElement("div"), foot = document.createElement("div"), reset = document.createElement("button");
      const colours = document.createElement("div");
      root.className = "reaction-picker"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Choose a reaction"); root.hidden = true;
      root.setAttribute("data-own-escape", "");
      document.body.append(root);
      head.className = "reaction-picker-head";
      title.className = "reaction-picker-title"; current.className = "reaction-picker-current";
      title.append("Replace ", current);
      closeButton.type = "button"; closeButton.className = "reaction-picker-close"; closeButton.setAttribute("aria-label", "Close"); closeButton.textContent = "×";
      head.append(title, closeButton);
      tools.className = "reaction-picker-tools";
      search.type = "search"; search.className = "reaction-picker-search"; search.placeholder = "Search emoji"; search.setAttribute("aria-label", "Search emoji");
      search.autocomplete = "off"; search.spellcheck = false;
      tools.append(search);
      // The slot's emoji (or the one held in the grid) in each of its colours, under the search: a heart's twelve, or a
      // skin-toned emoji's six. Choosing one sets the colour every heart, or the skin tone every emoji that takes one,
      // is shown in, as the iPhone's does: there is one tone, set from any emoji. A fixed pool, filled by `paintColours`
      // and hidden for an emoji with none.
      colours.className = "reaction-colours"; colours.setAttribute("role", "radiogroup"); colours.hidden = true;
      const colourButtons = HEARTS.map(() => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "reaction-colour"; b.setAttribute("role", "radio");
        colours.append(b);
        return b;
      });
      nav.className = "reaction-picker-nav"; nav.setAttribute("role", "group"); nav.setAttribute("aria-label", "Emoji groups");
      grid.className = "reaction-picker-grid";
      const all = [], toneable = [], sections = [], light = new Set(), keywords = BL.emojiKeywords || {};
      for (const group of GROUPS) for (const [emoji, , l] of group.emoji) if (l) light.add(emoji);
      // Recently used, first: a fixed pool of buttons filled from `recent` each time the picker opens or the tone changes.
      const recentJump = document.createElement("button"), recentHeading = document.createElement("h4"), recentSet = document.createElement("div");
      recentJump.type = "button"; recentJump.className = "reaction-picker-jump"; recentJump.dataset.group = "recent"; recentJump.innerHTML = icon(RECENT);
      recentJump.setAttribute("aria-label", RECENT); recentJump.title = RECENT;
      nav.append(recentJump);
      recentHeading.className = "reaction-picker-group"; recentHeading.textContent = RECENT;
      recentSet.className = "reaction-picker-set";
      const recentButtons = [];
      for (let i = 0; i < RECENT_MAX; i++) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "reaction-choice"; b.hidden = true;
        recentSet.append(b); recentButtons.push(b);
      }
      grid.append(recentHeading, recentSet);
      const recentSection = { heading: recentHeading, set: recentSet, jump: recentJump };
      GROUPS.forEach((group, g) => {
        const jump = document.createElement("button"), heading = document.createElement("h4"), set = document.createElement("div");
        jump.type = "button"; jump.className = "reaction-picker-jump"; jump.dataset.group = String(g); jump.innerHTML = icon(group.name);
        jump.setAttribute("aria-label", group.name); jump.title = group.name;
        nav.append(jump);
        heading.className = "reaction-picker-group"; heading.textContent = group.name;
        set.className = "reaction-picker-set";
        const items = [];
        for (const [emoji, name, light] of group.emoji) {
          const b = document.createElement("button");
          b.type = "button"; b.className = "reaction-choice"; b.dataset.e = emoji; b.title = name; b.setAttribute("aria-label", name);
          P.show(b, emoji);
          set.append(b);
          const item = { b, emoji, name: name.toLowerCase(), words: ` ${name.toLowerCase()} ${P.custom(emoji) ? `ooga ${emoji.slice(5)}` : keywords[emoji] || ""}`.replace(/[^a-z0-9#*]+/g, " ") };
          all.push(item); items.push(item);
          if (light) toneable.push(item);
        }
        grid.append(heading, set);
        sections.push({ heading, set, items, jump });
      });
      if (!BL.emojiKeywords && BL.deferred) {
        BL.deferred.load("emoji-keywords")?.then(() => {
          const kw = BL.emojiKeywords;
          if (!kw) return;
          for (const item of all) item.words = ` ${item.name} ${P.custom(item.emoji) ? `ooga ${item.emoji.slice(5)}` : kw[item.emoji] || ""}`.replace(/[^a-z0-9#*]+/g, " ");
          if (search.value) search.dispatchEvent(new Event("input"));
        }, () => {});
      }
      foot.className = "reaction-picker-foot";
      reset.type = "button"; reset.className = "link reaction-picker-reset"; reset.textContent = "Reset to defaults";
      foot.append(reset);
      root.append(head, tools, colours, nav, grid, foot);
      const p = { root, title, current, search, grid, all, toneable, sections, colours, foot, nav };
      // "Replace" the slot's emoji, or "Replace or colour" it where it comes in colours, with the row of them.
      const coloursOf = (value) => {
        const base = baseOf(asSlot(value));
        if (base === HEART) return { list: HEARTS, words: HEART_NAMES.map((n) => `${n} heart`), now: HEARTS[heart], label: "Heart colour" };
        if (!P.takesTone(base)) return null;
        return { list: TONE_NAMES.map((n, t) => P.toned(base, t)), words: TONE_NAMES.map((n) => `${names.get(base) || base}: ${n.toLowerCase()}`), now: P.toned(base, tone), label: "Skin tone" };
      };
      const paintColours = () => {
        const slot = !inserting && pickSlot >= 0 ? coloursOf(selected(pickSlot)) : null;
        const c = held ? coloursOf(held) : slot;
        const list = c && c.list, words = c && c.words, now = c ? c.now : "";
        if (!inserting && pickSlot >= 0) title.replaceChildren(slot ? "Replace or colour " : "Replace ", current);
        if (c) colours.setAttribute("aria-label", c.label);
        colours.hidden = !list;
        colourButtons.forEach((b, i) => {
          const v = list && list[i];
          b.hidden = !v;
          if (!v) return;
          if (b.textContent !== v) b.textContent = v;
          b.dataset.v = v; b.dataset.t = String(i); b.title = words[i]; b.setAttribute("aria-label", words[i]);
          b.setAttribute("aria-checked", String(v === now));
        });
      };
      p.paintColours = paintColours;
      // The recent pool, shown as chosen and toned.
      const fillRecent = () => {
        let n = 0;
        if (!search.value.trim()) for (const emoji of recent) {
          const b = recentButtons[n++], name = names.get(emoji) || emoji;
          b.dataset.e = emoji; b.title = name; b.setAttribute("aria-label", name);
          // Through `show` alone, so a button that held an Ooga picture before lets go of it.
          P.show(b, light.has(emoji) ? P.toned(emoji, tone) : emoji);
          b.hidden = false;
        }
        for (let i = n; i < RECENT_MAX; i++) recentButtons[i].hidden = true;
        recentHeading.hidden = recentSet.hidden = recentJump.hidden = n === 0;
      };
      // The group in view, lit behind its icon as the iPhone's is: the last whose heading the scroll has reached, or the
      // last shown once the grid is scrolled to its end.
      const order = [recentSection, ...sections];
      const spy = () => {
        const top = grid.scrollTop + 8, end = grid.scrollHeight > grid.clientHeight && grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 2;
        let lit = null;
        for (const section of order) {
          if (section.heading.hidden) continue;
          if (!lit || end || section.heading.offsetTop - grid.offsetTop <= top) lit = section;
        }
        for (const section of order) {
          if (section === lit) section.jump.dataset.active = "true"; else delete section.jump.dataset.active;
        }
      };
      grid.addEventListener("scroll", spy, { passive: true });
      p.fillRecent = fillRecent; p.spy = spy;
      const paintTones = () => {
        for (const item of toneable) { const text = P.toned(item.emoji, tone); if (item.b.textContent !== text) item.b.textContent = text; }
        fillRecent();
        paintColours();
      };
      p.paintTones = paintTones;
      paintTones();
      closeButton.addEventListener("click", () => close(true));
      // A colour is the one every heart, or every emoji that takes a skin tone, shows in from now on: the bars, the
      // raised hand, the grid and Recently used. While a composer picks, the held emoji goes in, in that colour.
      colours.addEventListener("click", (e) => {
        const b = e.target.closest(".reaction-colour");
        if (!b || !b.dataset.v) return;
        const v = b.dataset.v, h = HEARTS.indexOf(v);
        if (h >= 0) heart = h;
        else tone = Number(b.dataset.t);
        // A slot coloured on its own before (a toned form) follows the one tone again.
        for (let i = 0; i < slots.length; i++) slots[i] = baseOf(slots[i]);
        persistent = baseOf(persistent);
        save();
        paintTones();
        if (!inserting) P.show(p.current, shown(selected(pickSlot)));
        // A raised hand takes the new colour at once.
        syncPersistent();
        paint();
        if (inserting && held) { const pick = inserting; used(held); close(false); pick(v); }
      });
      // Held down (or right-clicked), an emoji that comes in colours shows them in the colour row, and the click that
      // ends the hold is swallowed.
      let holdTimer = 0, holdX = 0, holdY = 0, swallowGrid = false;
      const hold = (b) => { if (b && b.dataset.e && coloursOf(b.dataset.e)) { held = b.dataset.e; paintColours(); return true; } return false; };
      const letGo = () => { if (holdTimer) { window.clearTimeout(holdTimer); holdTimer = 0; } };
      grid.addEventListener("pointerdown", (e) => {
        const b = e.target.closest(".reaction-choice");
        // A hold that ended off its button, or in a scroll, swallowed no click: a new press starts afresh.
        letGo(); swallowGrid = false;
        if (!b || e.button !== 0) return;
        holdX = e.clientX; holdY = e.clientY;
        holdTimer = window.setTimeout(() => { holdTimer = 0; if (hold(b)) swallowGrid = true; }, HOLD_MS);
      });
      grid.addEventListener("pointermove", (e) => { if (holdTimer && Math.hypot(e.clientX - holdX, e.clientY - holdY) > MOVE_PX) letGo(); });
      for (const type of ["pointerup", "pointercancel", "pointerleave"]) grid.addEventListener(type, letGo);
      grid.addEventListener("contextmenu", (e) => {
        const b = e.target.closest(".reaction-choice");
        if (!b) return;
        e.preventDefault();
        if (!holdTimer && swallowGrid) return;
        letGo();
        hold(b);
      });
      nav.addEventListener("click", (e) => {
        const b = e.target.closest(".reaction-picker-jump");
        if (!b) return;
        const section = b.dataset.group === "recent" ? recentSection : sections[Number(b.dataset.group)];
        if (!section.heading.hidden) grid.scrollTop = section.heading.offsetTop - grid.offsetTop;
        spy();
      });
      // A search matches an emoji when every word typed starts a word of its name or its CLDR keywords
      // (emoji-keywords.js), as the iPhone's does: "coffee" finds the hot beverage, "heart red" the red heart.
      const query = [];
      const matches = (item) => {
        for (const w of query) if (!item.words.includes(" " + w)) return false;
        return true;
      };
      search.addEventListener("input", () => {
        query.length = 0;
        for (const w of search.value.toLowerCase().replace(/[^a-z0-9#*]+/g, " ").split(" ")) if (w) query.push(w);
        const q = query.length > 0;
        for (const [g, section] of sections.entries()) {
          let any = false;
          for (const item of section.items) { const hide = q && !matches(item); if (item.b.hidden !== hide) item.b.hidden = hide; any = any || !hide; }
          section.heading.hidden = section.set.hidden = !any;
        }
        fillRecent();
        grid.scrollTop = 0;
        spy();
      });
      grid.addEventListener("click", (e) => {
        const b = e.target.closest(".reaction-choice");
        if (!b) return;
        if (swallowGrid) { swallowGrid = false; return; }
        used(b.dataset.e);
        if (inserting) { const pick = inserting; close(false); pick(P.custom(b.dataset.e) ? P.code(b.dataset.e) : b.textContent); return; }
        choose(b.dataset.e);
      });
      reset.addEventListener("click", () => {
        slots = P.DEFAULTS.slice();
        tone = 0;
        heart = 0;
        persistent = P.HAND;
        save();
        paintTones();
        syncPersistent();
        paint();
        close(true);
      });
      root.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        close(true);
      });
      return p;
    };
    const choose = (picked) => {
      if (pickSlot < 0) return;
      if (HEARTS.includes(picked)) heart = HEARTS.indexOf(picked);
      const emoji = asSlot(picked);
      if (pickSlot === PERSISTENT) persistent = emoji;
      else {
        const was = slots[pickSlot], other = slots.indexOf(emoji);
        if (other >= 0) slots[other] = was;
        slots[pickSlot] = emoji;
      }
      syncPersistent();
      save();
      paint();
      close(true);
    };
    // Closes on a press outside it, as every popup does.
    const outside = (e) => {
      if (picker && !picker.root.contains(e.target) && !(inserting && insertOwner && insertOwner.contains(e.target))) close(false);
    };
    const open = (bar, slot) => {
      if (!available || slot === PERSISTENT && !net.state.customHand) return;
      if (!picker) picker = build();
      if (inserting) close(false);
      held = "";
      dress(false);
      pickSlot = slot; pickBar = bar;
      P.show(picker.current, shown(selected(slot)));
      picker.current.title = label(selected(slot));
      picker.paintColours();
      picker.search.value = "";
      picker.search.dispatchEvent(new Event("input"));
      picker.root.hidden = false;
      picker.spy();
      for (const bar of bars) bar.card.dataset.picking = String(bar === pickBar);
      for (const b of [...bar.buttons, bar.hand]) b.dataset.picking = String(Number(b.dataset.slot) === slot);
      document.addEventListener("pointerdown", outside, true);
      // A fine pointer types the search at once; a phone's keyboard would cover the grid, so it waits for a tap.
      if (window.matchMedia("(pointer: fine)").matches) picker.search.focus({ preventScroll: true });
      else picker.root.querySelector(".reaction-picker-close").focus({ preventScroll: true });
    };
    // The picker's head and foot for a slot ("Replace" it, its colours, Reset) or for a composer ("Insert emoji",
    // neither): `paintColours` writes a slot's title once the slot is known.
    const dress = (insert) => {
      picker.root.setAttribute("aria-label", insert ? "Insert emoji" : "Choose a reaction");
      if (insert) { picker.title.replaceChildren("Insert emoji"); picker.paintColours(); }
      picker.foot.hidden = insert;
    };
    // `insert(onPick, focusAfter, owner)` opens the picker for a composer: a choice goes to `onPick(emoji)` and closes
    // it; a close without one gives `focusAfter` the focus back; a press on `owner` (the button that opened it, whose
    // aria-expanded follows the picker) is left to its own click, which closes it. Works whether or not reactions are available. `inserting` says whether it is
    // open so.
    const insert = (onPick, focusAfter, owner) => {
      if (picker && !picker.root.hidden) close(false);
      if (!picker) picker = build();
      inserting = onPick; insertFocus = focusAfter || null; insertOwner = owner || null; held = "";
      if (insertOwner) insertOwner.setAttribute("aria-expanded", "true");
      dress(true);
      picker.search.value = "";
      picker.search.dispatchEvent(new Event("input"));
      picker.root.hidden = false;
      picker.spy();
      document.addEventListener("pointerdown", outside, true);
      if (window.matchMedia("(pointer: fine)").matches) picker.search.focus({ preventScroll: true });
      else picker.root.querySelector(".reaction-picker-close").focus({ preventScroll: true });
    };
    const close = (refocus) => {
      swallow = false; held = "";
      if (!picker || picker.root.hidden) return;
      picker.root.hidden = true;
      document.removeEventListener("pointerdown", outside, true);
      if (inserting) {
        const back = insertFocus;
        if (insertOwner) insertOwner.setAttribute("aria-expanded", "false");
        inserting = null; insertFocus = null; insertOwner = null;
        if (refocus && back) back.focus({ preventScroll: true });
        return;
      }
      for (const bar of bars) { delete bar.card.dataset.picking; for (const b of [...bar.buttons, bar.hand]) delete b.dataset.picking; }
      if (refocus && pickBar) (pickSlot === PERSISTENT ? pickBar.hand : pickBar.buttons[pickSlot]).focus({ preventScroll: true });
      pickSlot = -1; pickBar = null;
    };

    window.addEventListener("blur", cancelHold);
    document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelHold(); close(); } });
    net.subscribe(account);
    account();

    // The hand's key (H, director.js): false where there is no room to raise it in, so the key stays with the scene.
    const toggleHand = () => available && (setPersistent(!net.state.hand), true);

    // A bar in a panel, on the same state; `handAllowed` gates its hand (Ooga Chat's: an active speaker), asked again on
    // `refresh`.
    const mount = (host, { handAllowed = null } = {}) => { wire(makeBar(host, handAllowed)); account(); };

    return {
      close,
      insert,
      get inserting() { return !!inserting && !!picker && !picker.root.hidden; },
      mount,
      refresh: account,
      toggleHand,
      get slots() { return slots.slice(); },
      get tone() { return tone; },
      get heart() { return HEARTS[heart]; },
      get persistent() { return persistent; },
      stats: () => ({ bars: bars.length, available, open: !!picker && !picker.root.hidden, slot: pickSlot, picker: picker ? picker.all.length : 0 })
    };
  };
  // A reaction popping up over whoever sent it, the same on Online Oogas' rows (players.js) and Ooga Chat's tiles
  // (audience-tiles.js), as it does over their Ooga: it pops in, rises a little and fades over 2.6 s, and under Calm only
  // fades. `pop(el)` plays it on `el` and returns the animation; the caller shows the emoji (the policy's `show`) and
  // hides it on finish.
  const POP_TIMING = { duration: 2600, easing: "linear" }, CALM = window.matchMedia("(prefers-reduced-motion: reduce)");
  const POP = [
    { opacity: 1, transform: "translateY(0) scale(0.4)" },
    { opacity: 1, transform: "translateY(-2px) scale(1.15)", offset: 0.07 },
    { opacity: 1, transform: "translateY(-3px) scale(1)", offset: 0.12 },
    { opacity: 1, transform: "translateY(-5px) scale(1)", offset: 0.73 },
    { opacity: 0, transform: "translateY(-7px) scale(1)" },
  ];
  const POP_CALM = [{ opacity: 1 }, { opacity: 1, offset: 0.73 }, { opacity: 0 }];
  const pop = (el) => el.animate(CALM.matches ? POP_CALM : POP, POP_TIMING);
  BL.reactionBar = { create, pop, scrolling };
})();
