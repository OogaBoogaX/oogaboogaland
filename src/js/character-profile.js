// A Character Profile, the island's and Ooga Chat's alike: one modal dialog a page, opened on any Ooga (a name, a
// portrait, a tile). The viewer shows the Ooga itself, looked round, over and under by a drag or swipe and moved in and
// out by the wheel or a pinch, easing back face on when let go (character-preview.js), with arrows either side to show
// an Ooga with a pet together, the Ooga alone and the pet alone; and under
// it the display name, bio, sayings, links and tipping details its owner chose to publish (profile-policy.js), each
// tipping detail with a Copy button; nothing here pays. Only the owner sees Edit, which swaps the same dialog to the
// editor: the display name (the island's own, which the world and Ooga Chat show), a short bio, the sayings (added,
// changed, reordered and removed, and fed to the Ooga's idle lines), X, Nostr and other links, and an LNURL or
// Lightning Address, an on-chain address and a Silent Payments address. Every field is optional and checked as it is
// typed. Opening the editor changes nothing: an Ooga with no sayings of its own starts from its file's lines, which
// stay its lines unless the owner changes them, and the name is saved only when it was changed.
// `create(host)` takes what only the page knows: `load(handle)` (a promise of the public profile, `{ handle, display,
// revision, equipment, … }`), `save(body)` (a promise of `{ status, profile?, errors? }`), `mine()` (the handle the
// visitor owns, or null), `lines(handle)` (its file's own sayings), `preview()` (a promise, true once the 3D code is
// here) and optional `saved(profile)`. Returns `{ open(handle, { edit }), close(), node }`. Reads nothing at load but
// `window.BL`; the dialog is built on first `open`.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const TIPS = [["lnurl", "Lightning", "LNURL or Lightning Address"], ["onchain", "On-chain", "Bitcoin address"], ["silent", "Silent Payments", "Silent Payments address"]];

  const make = (tag, cls, ...kids) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    for (const kid of kids) if (kid !== null && kid !== undefined) el.append(kid);
    return el;
  };
  const button = (cls, words) => { const b = make("button", cls, words); b.type = "button"; return b; };
  const outLink = (href, words) => {
    const a = make("a", "profile-link", words);
    a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer";
    return a;
  };
  // A long code shown whole on one line where it fits, else its two ends around an ellipsis; its full text is its title.
  const shortCode = (text) => text.length <= 30 ? text : `${text.slice(0, 14)}…${text.slice(-12)}`;
  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* below */ }
    const area = make("textarea", "profile-copy-area");
    area.value = text; area.setAttribute("readonly", "");
    document.body.append(area); area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
    return ok;
  };
  const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);

  const create = (host) => {
    const P = BL.profilePolicy;
    let dialog = null, ui = null, preview = null, profile = null, handle = "", asked = 0, observer = null;

    const build = () => {
      dialog = make("dialog", "profile-dialog");
      dialog.setAttribute("aria-labelledby", "profile-title");
      const title = make("h2", "profile-title");
      title.id = "profile-title";
      const close = button("profile-close", "×");
      close.setAttribute("aria-label", "Close profile");
      const head = make("header", "profile-head", title, close);
      // The viewer.
      const canvas = make("canvas", "profile-stage");
      canvas.tabIndex = 0;
      canvas.setAttribute("role", "img");
      const hint = make("p", "profile-hint", "Drag to look around · scroll to zoom");
      const stageNote = make("p", "profile-stage-note");
      // With a pet: the arrows step through the Ooga with it, alone and the pet alone, named over the viewer.
      const prev = button("profile-view-step profile-view-prev", "‹"), next = button("profile-view-step profile-view-next", "›");
      prev.setAttribute("aria-label", "Previous view"); next.setAttribute("aria-label", "Next view");
      const viewName = make("p", "profile-view-name");
      viewName.setAttribute("aria-live", "polite");
      const stage = make("div", "profile-stage-wrap", canvas, hint, stageNote, viewName, prev, next);
      const name = make("p", "profile-name"), handleLine = make("p", "profile-handle");
      const bio = make("p", "profile-bio");
      const sayings = make("ul", "profile-sayings");
      const sayingsBox = make("section", "profile-section", make("h3", "profile-section-head", "Sayings"), sayings);
      const links = make("ul", "profile-links");
      const linksBox = make("section", "profile-section", make("h3", "profile-section-head", "Links"), links);
      const tips = make("ul", "profile-tips");
      const tipsBox = make("section", "profile-section", make("h3", "profile-section-head", "Tips"), tips, make("p", "profile-tips-note", "Copy to pay from your own wallet. Nothing is sent from here."));
      const status = make("p", "profile-status");
      status.setAttribute("role", "status");
      const edit = button("panel-primary profile-edit", "Edit profile");
      // A page's own words under the Ooga (`open`'s `note`): a returning visitor signed out, or a first one's way in.
      const note = make("div", "profile-note slab");
      note.hidden = true;
      const body = make("div", "profile-body slab", name, handleLine, bio, sayingsBox, linksBox, tipsBox);
      const view = make("div", "profile-view", stage, note, body, status, edit);
      // The editor.
      const form = make("form", "profile-form");
      form.noValidate = true; form.autocomplete = "off";
      form.hidden = true;
      dialog.append(head, view, form);
      document.body.append(dialog);
      close.addEventListener("click", () => closeDialog());
      dialog.addEventListener("cancel", (event) => { event.preventDefault(); if (!form.hidden && dirty()) return confirmLeave(); closeDialog(); });
      dialog.addEventListener("click", (event) => { if (event.target === dialog) { if (!form.hidden && dirty()) return; closeDialog(); } });
      // Keys typed in the dialog are the dialog's, never a scene's.
      dialog.addEventListener("keydown", (event) => event.stopPropagation());
      dialog.addEventListener("keyup", (event) => event.stopPropagation());
      edit.addEventListener("click", () => openEditor());
      prev.addEventListener("click", () => stepView(-1));
      next.addEventListener("click", () => stepView(1));
      ui = { title, canvas, hint, stageNote, prev, next, viewName, stage, note, body, name, handleLine, bio, sayings, sayingsBox, links, linksBox, tips, tipsBox, status, edit, view, form };
    };

    // The arrows and the view's name, shown only for an Ooga with a pet.
    const showViews = () => {
      const many = !!preview && ui.stage.dataset.state === "ready" && preview.views > 1;
      ui.prev.hidden = ui.next.hidden = ui.viewName.hidden = !many;
      ui.viewName.textContent = many ? BL.characterPreview.VIEWS[preview.view] : "";
    };
    const stepView = (by) => {
      if (!preview) return;
      preview.setView(preview.view + by);
      showViews();
    };

    // The Ooga in the preview, once the 3D code is here; a page that cannot draw it shows a note instead.
    const showPreview = async (p) => {
      const ask = asked;
      ui.stageNote.textContent = "Loading Ooga…";
      ui.stage.dataset.state = "loading";
      showViews();
      let ok = false;
      try { ok = await host.preview(); } catch { ok = false; }
      if (ask !== asked || !dialog.open) return;
      if (!ok || !BL.characterPreview) { ui.stage.dataset.state = "none"; ui.stageNote.textContent = "This device can't show the 3D Ooga."; showViews(); return; }
      try {
        if (!preview) {
          preview = BL.characterPreview.create(ui.canvas, () => showViews());
          observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => preview && preview.resize()) : null;
          if (observer) observer.observe(ui.canvas);
        }
        // The Ooga's own lines come with the cast, which may have arrived with the 3D code.
        if (!Array.isArray(p.sayings) && ui.view.hidden === false) fill(p);
        preview.resize();
        preview.show(p.handle, p.display, p.equipment || null);
        ui.stage.dataset.state = "ready";
        ui.stageNote.textContent = "";
        showViews();
      } catch {
        ui.stage.dataset.state = "none";
        ui.stageNote.textContent = "This device can't show the 3D Ooga.";
        showViews();
      }
    };

    const sayingsOf = (p) => Array.isArray(p.sayings) ? p.sayings : host.lines(p.handle) || [];
    const fill = (p) => {
      profile = p;
      const owner = !!host.mine() && host.mine().toLowerCase() === p.handle.toLowerCase();
      ui.title.textContent = owner ? "Your Ooga" : "Ooga profile";
      ui.canvas.setAttribute("aria-label", `${p.display}'s Ooga. Drag or use the arrow keys to look round it, and scroll, pinch or use + and - to zoom.`);
      ui.name.textContent = p.display;
      ui.handleLine.textContent = p.handle.toLowerCase() === p.display.toLowerCase() ? "" : p.handle;
      ui.handleLine.hidden = !ui.handleLine.textContent;
      ui.bio.textContent = p.bio || "";
      ui.bio.hidden = !p.bio;
      const lines = sayingsOf(p);
      ui.sayings.replaceChildren(...lines.map((line) => make("li", "", line)));
      ui.sayingsBox.hidden = !lines.length;
      const linkRows = [];
      if (p.x) linkRows.push(make("li", "", make("span", "profile-label", "X"), outLink(`https://x.com/${p.x}`, `@${p.x}`)));
      if (p.npub) linkRows.push(tipRow("Nostr", p.npub));
      for (const row of p.links || []) linkRows.push(make("li", "", make("span", "profile-label", "Link"), outLink(row.url, P.linkText(row))));
      ui.links.replaceChildren(...linkRows);
      ui.linksBox.hidden = !linkRows.length;
      const tipRows = TIPS.filter(([key]) => p[key]).map(([key, label]) => tipRow(label, p[key]));
      ui.tips.replaceChildren(...tipRows);
      ui.tipsBox.hidden = !tipRows.length;
      ui.edit.hidden = !owner;
      ui.status.textContent = !owner && !p.bio && !lines.length && !linkRows.length && !tipRows.length ? "Nothing more here yet." : "";
    };
    const tipRow = (label, value) => {
      const code = make("code", "profile-code", shortCode(value));
      code.title = value;
      const copy = button("profile-copy", "Copy");
      copy.setAttribute("aria-label", `Copy ${label}`);
      copy.addEventListener("click", async () => {
        const ok = await copyText(value);
        copy.textContent = ok ? "Copied" : "Copy failed";
        setTimeout(() => { copy.textContent = "Copy"; }, 1600);
      });
      return make("li", "", make("span", "profile-label", label), code, copy);
    };

    // The editor: built afresh from the profile each time it opens, so nothing it shows is saved until Save.
    let fields = null, start = "";
    const field = (key, label, value, { area = false, max = 0, placeholder = "", help = "" } = {}) => {
      const input = make(area ? "textarea" : "input", "profile-input");
      input.id = `profile-${key}`; input.name = key; input.value = value || "";
      if (!area) input.type = "text";
      if (area) input.rows = 3;
      if (max) input.maxLength = max + 40;
      input.placeholder = placeholder;
      input.spellcheck = area;
      input.setAttribute("autocapitalize", area || key === "display" ? "sentences" : "off");
      const lab = make("label", "profile-field-label", label);
      lab.htmlFor = input.id;
      const error = make("p", "profile-error");
      error.id = `${input.id}-error`;
      input.setAttribute("aria-describedby", error.id);
      const count = max ? make("span", "profile-count") : null;
      const wrap = make("div", "profile-field", make("div", "profile-field-top", lab, count), input, help ? make("p", "profile-help", help) : null, error);
      return { wrap, input, error, count, max };
    };
    const sayingRow = (text) => {
      const input = make("input", "profile-input");
      input.type = "text"; input.value = text; input.maxLength = P.SAYING_MAX + 40;
      input.setAttribute("aria-label", "Saying");
      const up = button("profile-icon", "↑"), down = button("profile-icon", "↓"), remove = button("profile-icon profile-remove", "×");
      up.setAttribute("aria-label", "Move saying up"); down.setAttribute("aria-label", "Move saying down"); remove.setAttribute("aria-label", "Remove saying");
      const error = make("p", "profile-error");
      const li = make("li", "profile-saying-row", make("div", "profile-row-line", input, up, down, remove), error);
      up.addEventListener("click", () => { const prev = li.previousElementSibling; if (prev) { li.parentNode.insertBefore(li, prev); up.focus(); check(); } });
      down.addEventListener("click", () => { const next = li.nextElementSibling; if (next) { li.parentNode.insertBefore(next, li); down.focus(); check(); } });
      remove.addEventListener("click", () => { const next = li.nextElementSibling || li.previousElementSibling; li.remove(); (next && next.querySelector("input") || fields.addSaying).focus(); check(); });
      input.addEventListener("input", check);
      return li;
    };
    const linkRow = (row) => {
      const label = make("input", "profile-input profile-link-label"), url = make("input", "profile-input");
      label.type = url.type = "text"; label.placeholder = "Label"; url.placeholder = "https://";
      label.value = row.label || ""; url.value = row.url || ""; label.maxLength = P.LABEL_MAX + 10; url.maxLength = P.URL_MAX + 20;
      label.setAttribute("aria-label", "Link label"); url.setAttribute("aria-label", "Link address");
      url.inputMode = "url";
      const remove = button("profile-icon profile-remove", "×");
      remove.setAttribute("aria-label", "Remove link");
      const error = make("p", "profile-error");
      const li = make("li", "profile-link-row", make("div", "profile-row-line", label, url, remove), error);
      remove.addEventListener("click", () => { li.remove(); fields.addLink.focus(); check(); });
      label.addEventListener("input", check); url.addEventListener("input", check);
      return li;
    };
    const openEditor = () => {
      const p = profile, defaults = host.lines(p.handle) || [];
      const display = field("display", "Display name", p.display, { max: P.DISPLAY_MAX, help: "The name other players see on the island and in Ooga Chat. Your GitHub login doesn't change." });
      const bio = field("bio", "Bio", p.bio, { area: true, max: P.BIO_MAX, placeholder: "A few words about you" });
      const sayings = make("ol", "profile-saying-list");
      for (const line of sayingsOf(p)) sayings.append(sayingRow(line));
      const addSaying = button("profile-add", "+ Add saying"), reset = button("profile-add", "Use my Ooga's own lines");
      reset.hidden = !defaults.length;
      const sayingsHelp = make("p", "profile-help", "Your Ooga says these now and then on the island.");
      const sayingsError = make("p", "profile-error");
      const x = field("x", "X", p.x ? `@${p.x}` : "", { placeholder: "@username" });
      const npub = field("npub", "Nostr", p.npub, { placeholder: "npub1…" });
      const links = make("ul", "profile-link-list");
      for (const row of p.links || []) links.append(linkRow(row));
      const addLink = button("profile-add", "+ Add link");
      const tips = TIPS.map(([key, label, hint]) => field(key, label, p[key], { placeholder: hint }));
      const error = make("p", "profile-error profile-form-error");
      error.setAttribute("role", "alert");
      const cancel = button("profile-cancel", "Cancel"), save = make("button", "panel-primary profile-save", "Save");
      save.type = "submit";
      const group = (head, ...kids) => make("fieldset", "profile-group slab", make("legend", "profile-section-head", head), ...kids);
      ui.form.replaceChildren(
        group("Name", display.wrap, bio.wrap),
        group("Sayings", sayingsHelp, sayings, make("div", "profile-add-row", addSaying, reset), sayingsError),
        group("Links", x.wrap, npub.wrap, links, addLink),
        group("Bitcoin tips", make("p", "profile-help", "Shown with a Copy button. Mainnet only."), ...tips.map((f) => f.wrap)),
        error, make("div", "profile-actions", cancel, save));
      fields = { display, bio, sayings, addSaying, reset, sayingsError, x, npub, links, addLink, tips, error, save, defaults, own: Array.isArray(p.sayings) };
      addSaying.addEventListener("click", () => {
        if (sayings.children.length >= P.SAYINGS_MAX) return;
        const li = sayingRow(""); sayings.append(li); li.querySelector("input").focus(); check();
      });
      reset.addEventListener("click", () => { sayings.replaceChildren(...defaults.map(sayingRow)); fields.own = false; check(); });
      addLink.addEventListener("click", () => {
        if (links.children.length >= P.LINKS_MAX) return;
        const li = linkRow({}); links.append(li); li.querySelector("input").focus(); check();
      });
      for (const f of [display, bio, x, npub, ...tips]) f.input.addEventListener("input", check);
      cancel.addEventListener("click", () => { if (dirty()) return confirmLeave(); closeEditor(); });
      ui.form.onsubmit = (event) => { event.preventDefault(); submit(); };
      ui.view.hidden = true; ui.form.hidden = false;
      ui.title.textContent = "Edit your Ooga";
      start = JSON.stringify(body());
      check();
      display.input.focus();
    };
    // What the form holds, as a save sends it: the name only when changed, the sayings only when they are no longer
    // the Ooga's own lines it started from.
    const body = () => {
      const f = fields, out = { revision: profile.revision };
      const name = f.display.input.value.replace(/\s+/g, " ").trim();
      if (name && name !== profile.display) out.display = name;
      out.bio = f.bio.input.value;
      const lines = [...f.sayings.querySelectorAll("input")].map((i) => i.value);
      if (f.own || !same(lines, f.defaults)) out.sayings = lines;
      out.x = f.x.input.value; out.npub = f.npub.input.value;
      out.links = [...f.links.children].map((li) => { const [label, url] = li.querySelectorAll("input"); return { label: label.value, url: url.value }; });
      for (const t of f.tips) out[t.input.name] = t.input.value;
      return out;
    };
    const dirty = () => !!fields && !ui.form.hidden && JSON.stringify(body()) !== start;
    const confirmLeave = () => {
      fields.error.textContent = "You have unsaved changes. Save them, or press Cancel again to discard.";
      fields.leaving = (fields.leaving || 0) + 1;
      if (fields.leaving > 1) closeEditor();
    };
    // Each field's word as it is typed: the policy's own reading of the whole form.
    const check = (server) => {
      if (!server || server instanceof Event) server = null;
      const f = fields, value = body(), { errors } = P.clean(value);
      const all = server || errors;
      const say = (el, input, words) => { el.textContent = words || ""; if (input) input.setAttribute("aria-invalid", words ? "true" : "false"); };
      // A name that was not changed is not judged (an older name may predate the rule).
      say(f.display.error, f.display.input, value.display !== undefined ? all.display : "");
      say(f.bio.error, f.bio.input, all.bio);
      for (const counted of [f.display, f.bio]) {
        const used = counted.input.value.trim().length;
        counted.count.textContent = `${used}/${counted.max}`;
        counted.count.dataset.over = String(used > counted.max);
      }
      [...f.sayings.children].forEach((li, i) => say(li.querySelector(".profile-error"), li.querySelector("input"), all[`sayings.${i}`]));
      say(f.sayingsError, null, all.sayings || "");
      f.addSaying.disabled = f.sayings.children.length >= P.SAYINGS_MAX;
      f.reset.disabled = same([...f.sayings.querySelectorAll("input")].map((i) => i.value), f.defaults) && !f.own;
      say(f.x.error, f.x.input, all.x); say(f.npub.error, f.npub.input, all.npub);
      [...f.links.children].forEach((li, i) => say(li.querySelector(".profile-error"), li.querySelector("input:last-of-type"), all[`links.${i}`]));
      f.addLink.disabled = f.links.children.length >= P.LINKS_MAX;
      for (const t of f.tips) say(t.error, t.input, all[t.input.name]);
      const bad = Object.keys(all).length > 0;
      f.save.disabled = bad || f.saving || JSON.stringify(value) === start;
      // A newer profile met on saving stays said until the next save, whatever is typed meanwhile.
      if (!server) { f.error.textContent = f.conflict || ""; f.leaving = 0; }
      return !bad;
    };
    const submit = async () => {
      const f = fields;
      if (!check() || f.saving) return;
      f.saving = true; f.save.disabled = true; f.save.textContent = "Saving…";
      f.conflict = "";
      let answer;
      try { answer = await host.save(body()); } catch { answer = { status: 0 }; }
      f.saving = false; f.save.textContent = "Save";
      if (answer.status === 200 && answer.profile) {
        fill(answer.profile);
        if (host.saved) host.saved(answer.profile);
        closeEditor();
        ui.status.textContent = "Profile saved.";
        if (preview) { preview.show(answer.profile.handle, answer.profile.display, answer.profile.equipment || null); showViews(); }
        return;
      }
      if (answer.status === 400 && answer.errors) { check(answer.errors); f.error.textContent = "Some fields need another look."; return; }
      if (answer.status === 409 && answer.profile) {
        profile = answer.profile;
        start = "";
        f.conflict = "This profile was changed somewhere else. Your edits are still here; Save again to replace it.";
        check();
        return;
      }
      f.error.textContent = answer.status === 401 ? "Sign in again to save." : answer.status === 403 ? "Only this Ooga's owner can edit it."
        : answer.status === 429 ? "Too many saves. Wait a minute and try again." : "Couldn't save. Try again.";
      check(); f.error.textContent ||= "Couldn't save. Try again.";
    };
    const closeEditor = () => {
      fields = null;
      ui.form.hidden = true; ui.form.replaceChildren();
      ui.view.hidden = false;
      fill(profile);
      ui.edit.focus();
    };
    const closeDialog = () => {
      if (!dialog || !dialog.open) return;
      asked++;
      fields = null;
      ui.form.hidden = true; ui.form.replaceChildren(); ui.view.hidden = false;
      dialog.close();
    };

    // `note`: `{ lead, steps: [{ text, actions: [{ label, primary, href, run }] }] }`, shown over the profile; an action
    // with `run` closes the dialog first.
    const showNote = (note) => {
      ui.note.hidden = !note;
      if (!note) { ui.note.replaceChildren(); return; }
      const parts = [];
      if (note.lead) parts.push(make("p", "profile-note-lead", note.lead));
      const steps = make(note.steps && note.steps.length > 1 ? "ol" : "ul", "profile-note-steps");
      for (const step of note.steps || []) {
        const acts = (step.actions || []).map((act) => {
          if (act.href) {
            const a = make("a", act.primary ? "profile-note-act panel-primary" : "profile-note-act", act.label);
            a.href = act.href; a.target = "_blank"; a.rel = "noopener noreferrer";
            return a;
          }
          const b = button(act.primary ? "profile-note-act panel-primary" : "profile-note-act", act.label);
          b.addEventListener("click", () => { closeDialog(); act.run(); });
          return b;
        });
        steps.append(make("li", "", make("p", "profile-note-text", step.text), ...(acts.length ? [make("div", "profile-note-acts", ...acts)] : [])));
      }
      parts.push(steps);
      ui.note.replaceChildren(...parts);
    };

    // `bare` leaves out the profile under the note (a first visit's default Ooga has none).
    const open = async (who, { edit = false, note = null, title = null, profile: given = null, bare = false } = {}) => {
      if (typeof who !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(who)) return false;
      if (!dialog) build();
      const ask = ++asked;
      handle = who;
      profile = null;
      fields = null;
      ui.form.hidden = true; ui.form.replaceChildren(); ui.view.hidden = false;
      ui.title.textContent = "Ooga profile";
      ui.name.textContent = "Loading…"; ui.handleLine.hidden = true; ui.bio.hidden = true;
      ui.sayingsBox.hidden = ui.linksBox.hidden = ui.tipsBox.hidden = true; ui.edit.hidden = true; ui.status.textContent = "";
      showNote(note);
      ui.body.hidden = bare;
      if (!dialog.open) dialog.showModal();
      let p = given;
      if (!p) try { p = await host.load(who); } catch { p = null; }
      if (ask !== asked || !dialog.open) return false;
      if (!p) { ui.name.textContent = "Couldn't load this profile."; ui.stage.dataset.state = "none"; ui.stageNote.textContent = ""; return false; }
      fill(p);
      if (title) ui.title.textContent = title;
      if (note) ui.status.textContent = "";
      showPreview(p);
      if (edit && !ui.edit.hidden) openEditor();
      return true;
    };
    return { open, close: closeDialog, get node() { return dialog; }, get preview() { return preview; }, get handle() { return handle; }, get profile() { return profile; } };
  };
  BL.characterProfile = { create };
})();
