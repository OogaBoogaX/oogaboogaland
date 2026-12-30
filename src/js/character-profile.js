// A Character Profile, the island's and Ooga Chat's alike: one modal dialog a page, opened on any Ooga (a name, a
// portrait, a tile). The viewer shows the Ooga standing alone with empty hands. Drag or swipe to look around it,
// zoom with the wheel or a pinch and let go to ease back to the front (character-preview.js). The dialog also shows
// what its account has earned, a section each for badges, items, weapons and gear (`collection`, achievements.js),
// and the display name, bio, sayings, links and tipping details its owner chose to publish (profile-policy.js), each
// tipping detail copied by a press on it, with a QR button (a pop-up of the code a wallet scans, the code and the
// address there copied the same way); nothing here pays. The owner sees the editor in its place from the start, beside the
// viewer on a wide screen and under it on a narrow one: the display name (the island's own, which the world and Ooga Chat show), a short bio, the sayings (added,
// changed and removed, and fed to the Ooga's idle lines), Nostr and other links, the X account (connected by signing in
// with X, never typed), and an LNURL or
// Lightning Address, an on-chain address and a Silent Payments address. Every field is optional and checked as it is
// typed, each tip with a QR button that wakes once the field holds a valid address. Showing the editor changes nothing: an Ooga with no sayings of its own starts from its file's lines, which
// stay its lines unless the owner changes them, and the name is saved only when it was changed.
// `create(host)` takes what only the page knows: `load(handle)` (a promise of the public profile, `{ handle, display,
// revision, equipment, … }`), `save(body)` (a promise of `{ status, profile?, errors? }`), `mine()` (the handle the
// visitor owns, or null), `lines(handle)` (its file's own sayings), `preview()` (a promise, true once the 3D code is
// here), optional `accountMarks` for GitHub and X, `badge` beside the name, `volume` for a chat speaker, optional `saved(profile)`, optional `x()` (how X is connected from this page: `{ connect, disconnect }`,
// `connect(ready)` a promise of an error's words, or of nothing, the page leaving for X only if `ready()` still says so once X's address is here, and `disconnect` a promise of the
// profile without it, or null; `{ href }`, the page where it is; or null, where it can't be) and optional `qr()` (a promise, settled once `BL.qr` is here, for a page that
// fetches it later). On narrow screens the profile follows the preview, before the island's pet and room controls,
// collection and moderation. `open`'s `aside` holds personal
// controls below the public profile (even when it can't load) or after Name in the editor.
// `openTips` and `closeTips` handle the island's QR shortcut without opening the full profile.
// Returns `{ open(handle), refresh(handle, equipment), confirmAction, close(), node }`: `refresh`
// draws an open profile's Ooga again from the cast as it is now, in the
// outfit given or the one it had. Reads nothing at load but
// `window.BL`; the dialog is built on first `open`.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const TIPS = [["lnurl", "Lightning", "LNURL or Lightning Address"], ["onchain", "On-chain", "Bitcoin address"], ["silent", "Silent Payments", "Silent Payments address"]];
  // What a wallet scans for each tip: LUD-01/17's `lightning:`, BIP-21's `bitcoin:`, a Silent Payments address bare.
  const SCHEME = { lnurl: "lightning:", onchain: "bitcoin:", silent: "" };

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
    // Into the topmost open dialog: under a modal one the rest of the page is inert and cannot be selected.
    ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append(area); area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
    return ok;
  };
  // A QR code's mark, drawn in the button's own colour: three finder squares (ring and centre) and a few modules.
  const SVG = "http://www.w3.org/2000/svg";
  const QR_MARK = "M1 1h6v6H1zM2 2v4h4V2zM3 3h2v2H3zM9 1h6v6H9zM10 2v4h4V2zM11 3h2v2h-2zM1 9h6v6H1zM2 10v4h4v-4zM3 11h2v2H3z"
    + "M9 9h2v2H9zM13 9h2v2h-2zM11 11h2v2h-2zM9 13h2v2H9zM13 13h2v2h-2z";
  const qrMark = () => {
    const svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
    svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "profile-qr-mark");
    path.setAttribute("d", QR_MARK); path.setAttribute("fill", "currentColor"); path.setAttribute("fill-rule", "evenodd");
    svg.append(path);
    return svg;
  };
  const qrButton = (cls, label) => {
    const b = button(`profile-icon profile-qr ${cls}`, qrMark());
    b.setAttribute("aria-label", `Show ${label} QR code`); b.title = "Show QR code";
    return b;
  };
  const ACCOUNT_MARK = {
    GitHub: "M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.3c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.3 1.8 1.3 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6a4.7 4.7 0 0 1 1.2-3.2c-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11 11 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2a4.7 4.7 0 0 1 1.2 3.2c0 4.7-2.8 5.7-5.5 6 .5.4.9 1.1.9 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z",
    X: "M2 2h6.4L14 9.5 20.5 2H23l-7.9 9L23 22h-6.4l-6-8L3.5 22H1l8.5-9.6ZM5.3 3.8l12.2 16.4h2.2L7.5 3.8Z"
  };
  const accountRow = (provider, href, words, marks) => {
    const row = make("li", "", make("span", "profile-label", provider), outLink(href, words));
    if (marks) {
      const svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("class", "profile-provider");
      path.setAttribute("d", ACCOUNT_MARK[provider]);
      path.setAttribute("fill-rule", "evenodd");
      svg.append(path);
      row.prepend(svg);
    }
    return row;
  };
  // The GitHub account behind an Ooga: its character's own login, else its handle, which is one. Shown, never edited.
  const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
  const githubOf = (p) => { const login = p.github || BL.characters?.get(p.handle)?.github || p.handle; return LOGIN.test(login) ? login : null; };
  const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);

  const create = (host) => {
    const P = BL.profilePolicy;
    let dialog = null, ui = null, preview = null, profile = null, handle = "", asked = 0, observer = null;
    const VALID = { lnurl: P.lnurl, onchain: P.onchain, silent: P.silentPayment };

    // A decision belongs to this visit. Opening a different profile also dismisses it.
    let decision = null;
    const dismiss = () => {
      if (!decision) return;
      const box = decision;
      decision = null;
      box.close();
      box.remove();
    };
    const confirmAction = (title, words, label, cancel, run, { positive = false } = {}) => {
      if (decision) return;
      const keep = button(positive ? "menu-button" : "panel-primary", cancel);
      const proceed = button(positive ? "panel-primary" : "profile-cancel", label);
      const detail = make("p", "", words);
      detail.id = "profile-decision-detail";
      const box = decision = make("dialog", "profile-dialog profile-decision", make("h2", "profile-title", title),
        detail, make("div", "profile-choices", keep, proceed));
      box.setAttribute("aria-label", title);
      box.setAttribute("aria-describedby", detail.id);
      box.addEventListener("keydown", (event) => event.stopPropagation());
      box.addEventListener("keyup", (event) => event.stopPropagation());
      box.addEventListener("cancel", (event) => { event.preventDefault(); dismiss(); });
      box.addEventListener("close", () => { if (decision === box) dismiss(); });
      keep.addEventListener("click", dismiss);
      proceed.addEventListener("click", () => {
        if (decision !== box || !box.open) return;
        dismiss();
        run();
      });
      document.body.append(box);
      box.showModal();
      keep.focus();
    };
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
      const stage = make("div", "profile-stage-wrap", canvas, hint, stageNote);
      // What the account has earned, under the viewer.
      const collection = make("div", "profile-collection slab");
      collection.hidden = true;
      const look = make("div", "profile-look", stage, host.pet, host.bedroom, collection, host.moderation);
      const name = make("p", "profile-name"), handleLine = make("p", "profile-handle");
      const bio = make("p", "profile-bio");
      const sayings = make("ul", "profile-sayings");
      const sayingsBox = make("section", "profile-section", make("h3", "profile-section-head", "Sayings"), sayings);
      const links = make("ul", "profile-links");
      const linksBox = make("section", "profile-section", make("h3", "profile-section-head", "Links"), links);
      const tips = make("ul", "profile-tips");
      const tipsBox = make("section", "profile-section", make("h3", "profile-section-head", "Tips"), tips, make("p", "profile-tips-note", "Tap an address to copy it. Nothing is sent from here."));
      const status = make("p", "profile-status");
      status.setAttribute("role", "status");
      // A page's own words under the Ooga (`open`'s `note`): a returning visitor signed out, or a first one's way in.
      const note = make("div", "profile-note slab");
      note.hidden = true;
      const identity = host.badge ? make("div", "profile-identity", name, host.badge) : name;
      const body = make("div", "profile-body slab", identity, handleLine, host.volume || null, bio, sayingsBox, linksBox, tipsBox);
      // The editor, the owner's in place of the profile under the note.
      const form = make("form", "profile-form");
      form.noValidate = true; form.autocomplete = "off";
      form.hidden = true;
      // A page's own controls for this Ooga's player (`open`'s `aside`).
      const aside = make("div", "profile-aside slab");
      aside.hidden = true;
      const side = make("div", "profile-side", note, body, aside, status, form);
      const main = make("div", "profile-main", look, side);
      // Keep keyboard order with the layout. Move the existing editor so a rotation keeps its draft.
      const stacked = window.matchMedia("(width < 760px)");
      const layout = () => {
        const parent = stacked.matches ? look : main;
        if (side.parentNode === parent) return;
        const before = stacked.matches ? stage.nextSibling : null;
        if (parent.moveBefore) parent.moveBefore(side, before);
        else {
          const focus = document.activeElement;
          parent.insertBefore(side, before);
          if (side.contains(focus)) focus.focus({ preventScroll: true });
        }
      };
      dialog.append(head, main);
      document.body.append(dialog);
      close.addEventListener("click", () => { if (!form.hidden && dirty()) return confirmLeave(); closeDialog(); });
      dialog.addEventListener("cancel", (event) => { event.preventDefault(); if (!form.hidden && dirty()) return confirmLeave(); closeDialog(); });
      dialog.addEventListener("click", (event) => { if (event.target === dialog) { if (!form.hidden && dirty()) return; closeDialog(); } });
      // Keys typed in the dialog are the dialog's, never a scene's.
      dialog.addEventListener("keydown", (event) => event.stopPropagation());
      dialog.addEventListener("keyup", (event) => event.stopPropagation());
      ui = { title, canvas, hint, stageNote, stage, collection, note, body, name, handleLine, bio, sayings, sayingsBox, links, linksBox, tips, tipsBox, aside, status, form, stacked, layout };
    };

    // The Ooga in the preview, once the 3D code is here; a page that cannot draw it shows a note instead.
    const showPreview = async () => {
      const ask = asked;
      ui.stageNote.textContent = "Loading Ooga…";
      ui.stage.dataset.state = "loading";
      let ok = false;
      try { ok = await host.preview(); } catch { ok = false; }
      if (ask !== asked || !dialog.open) return;
      if (!ok || !BL.characterPreview) { ui.stage.dataset.state = "none"; ui.stageNote.textContent = "This device can't show the 3D Ooga."; return; }
      try {
        if (!preview) {
          preview = BL.characterPreview.create(ui.canvas);
          observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => preview && preview.resize()) : null;
          if (observer) observer.observe(ui.canvas);
        }
        // The cast may have arrived with the 3D code, bringing the Ooga's own lines and its GitHub login: show them.
        refill(!Array.isArray(profile.sayings));
        preview.resize();
        preview.show(profile.handle, profile.display, profile.equipment || null);
        ui.stage.dataset.state = "ready";
        ui.stageNote.textContent = "";
      } catch {
        ui.stage.dataset.state = "none";
        ui.stageNote.textContent = "This device can't show the 3D Ooga.";
      }
    };

    // Fill again from the profile as it is now (a save may have moved it on since it opened), the editor too where
    // `editor` asks and nothing in it is changed, else only its GitHub row; the page's own title and note stay.
    let pageTitle = null, pageNote = false;
    const refill = (editor) => {
      fill(profile);
      if (fields && editor && !dirty()) { const said = fields.saved.textContent; openEditor(); fields.saved.textContent = said; }
      else if (fields) { const github = githubRow(profile); fields.github.replaceWith(github); fields.github = github; }
      if (pageTitle) ui.title.textContent = pageTitle;
      if (pageNote) ui.status.textContent = "";
    };
    // A section of the collection for each kind of thing the account holds. Badges come from the server alone, so a
    // profile it did not answer (`collection` missing) shows none; its owner sees where the first is earned.
    const showCollection = (p, owner) => {
      const boxes = [];
      for (const [key, label] of BL.achievements.SECTIONS) {
        const rows = (p.collection && p.collection[key] || []).map(({ id, at }) => {
          const a = BL.achievements.get(id);
          return a && make("li", "", BL.achievements.mark(a, "profile-badge"), make("div", "", make("p", "profile-badge-name", a.name),
            make("p", "profile-badge-about", `${a.about} ${new Date(at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}`)));
        }).filter(Boolean);
        const empty = !rows.length && owner && p.collection && key === "badges";
        if (rows.length || empty) boxes.push(make("section", "profile-section", make("h3", "profile-section-head", label),
          empty ? make("p", "profile-badge-about", "None yet. Open every lesson in EntropyLab's hall to earn your first.") : make("ul", "profile-badges", ...rows)));
      }
      ui.collection.replaceChildren(...boxes);
      ui.collection.hidden = !boxes.length;
    };
    const sayingsOf = (p) => Array.isArray(p.sayings) ? p.sayings : host.lines(p.handle) || [];
    const fill = (p) => {
      profile = p;
      const owner = !!host.mine() && host.mine().toLowerCase() === p.handle.toLowerCase();
      ui.title.textContent = owner ? "Your Ooga" : "Ooga profile";
      ui.canvas.setAttribute("aria-label", `${p.display}'s Ooga. Drag or use the arrow keys to look round it, and scroll, pinch or use + and - to zoom.`);
      showCollection(p, owner);
      ui.name.textContent = p.display;
      ui.handleLine.textContent = p.handle.toLowerCase() === p.display.toLowerCase() ? "" : p.handle;
      ui.handleLine.hidden = !ui.handleLine.textContent;
      ui.bio.textContent = p.bio || "";
      ui.bio.hidden = !p.bio;
      const lines = sayingsOf(p);
      ui.sayings.replaceChildren(...lines.map((line) => make("li", "", line)));
      ui.sayingsBox.hidden = !lines.length;
      const linkRows = [], login = githubOf(p);
      if (login) linkRows.push(accountRow("GitHub", `https://github.com/${login}`, login, host.accountMarks));
      if (p.x) linkRows.push(accountRow("X", `https://x.com/${p.x}`, `@${p.x}`, host.accountMarks));
      if (p.npub) linkRows.push(tipRow("Nostr", p.npub));
      for (const row of p.links || []) linkRows.push(make("li", "", make("span", "profile-label", "Link"), outLink(row.url, P.linkText(row))));
      ui.links.replaceChildren(...linkRows);
      ui.linksBox.hidden = !linkRows.length;
      const tipRows = TIPS.filter(([key]) => p[key]).map(([key, label]) => tipRow(label, p[key], key));
      ui.tips.replaceChildren(...tipRows);
      ui.tipsBox.hidden = !tipRows.length;
      ui.status.textContent = !owner && !p.bio && !lines.length && !linkRows.length && !tipRows.length ? "Nothing more here yet." : "";
      return owner;
    };
    // A button holding `kids` that copies `text()` when pressed, the word laid over it for a moment (`data-flash`).
    const copyOnPress = (cls, label, text, ...kids) => {
      const b = make("button", `profile-copyable ${cls}`, ...kids);
      b.type = "button";
      b.setAttribute("aria-label", `Copy ${label}`);
      let timer = 0;
      b.addEventListener("click", async () => {
        const ok = await copyText(text());
        b.dataset.flash = ok ? "Copied to clipboard" : "Couldn't copy";
        clearTimeout(timer);
        timer = setTimeout(() => { delete b.dataset.flash; }, 1600);
      });
      return b;
    };
    // `key` names a tip (TIPS), which gets a QR button; a link row (Nostr) has none.
    const tipRow = (label, value, key = null) => {
      const code = copyOnPress("profile-code", label, () => value, shortCode(value));
      code.title = value;
      let qr = null;
      if (key) { qr = qrButton("profile-qr-small", label); qr.addEventListener("click", () => showQr(key, label, value)); }
      return make("li", "", make("span", "profile-label", label), code, qr);
    };

    // The profile opens one address. The island shortcut names the recipient and lets the visitor switch
    // between their published addresses in the same dialog. Either the code or the address copies it.
    let qrBox = null, qrText = "";
    const buildQr = () => {
      const box = make("dialog", "profile-dialog profile-qr-dialog");
      box.setAttribute("aria-labelledby", "profile-qr-title");
      const title = make("h2", "profile-title");
      title.id = "profile-qr-title";
      const close = button("profile-close", "×");
      close.setAttribute("aria-label", "Close QR code");
      const canvas = make("canvas", "profile-qr-code");
      canvas.setAttribute("role", "img");
      const shown = copyOnPress("profile-qr-copy", "address", () => qrText, canvas), status = make("p", "profile-status");
      const code = copyOnPress("profile-qr-text", "address", () => qrText);
      const methods = make("div", "profile-qr-methods");
      methods.setAttribute("role", "group"); methods.setAttribute("aria-label", "Payment method");
      const body = make("div", "profile-qr-body", methods, shown, status, code, make("p", "profile-tips-note", "Scan with your own wallet, or tap to copy. Nothing is sent from here."));
      box.append(make("header", "profile-head", title, close), body);
      document.body.append(box);
      close.addEventListener("click", () => box.close());
      box.addEventListener("click", (event) => { if (event.target === box) box.close(); });
      box.addEventListener("keydown", (event) => event.stopPropagation());
      box.addEventListener("keyup", (event) => event.stopPropagation());
      box.addEventListener("close", () => { if (!box.open) methods.replaceChildren(); });
      qrBox = { box, title, canvas, shown, code, status, methods, shortcut: false };
    };
    const showQr = async (key, label, value, recipient = "") => {
      if (!qrBox) buildQr();
      const q = qrBox;
      q.shortcut = !!recipient;
      q.methods.hidden = !recipient || !q.methods.childElementCount;
      for (const choice of q.methods.children) choice.setAttribute("aria-pressed", String(choice.dataset.method === key));
      qrText = value;
      q.title.textContent = recipient ? `${q.methods.hidden ? label : "Zap"} · @${recipient}` : `${label} QR code`;
      q.code.textContent = value;
      delete q.shown.dataset.flash; delete q.code.dataset.flash;
      q.shown.hidden = true; q.status.textContent = "Loading…";
      q.canvas.setAttribute("aria-label", `QR code for ${value}`);
      if (!q.box.open) q.box.showModal();
      let ok = !!BL.qr;
      if (!ok && host.qr) try { await host.qr(); ok = !!BL.qr; } catch { ok = false; }
      if (!q.box.open || qrText !== value) return;
      if (!ok) { q.status.textContent = "Couldn't load the QR code. Tap the address to copy it."; return; }
      BL.qr.drawTo(q.canvas, SCHEME[key] + value, { scale: 8, light: "#ffffff" });
      q.shown.hidden = false; q.status.textContent = "";
    };
    const openTips = (tips) => {
      if (!qrBox) buildQr();
      const available = TIPS.filter(([key]) => tips[key]);
      const pick = ([key, label]) => showQr(key, label, tips[key], tips.handle);
      qrBox.methods.replaceChildren();
      if (available.length > 1) for (const method of available) {
        const choice = button("menu-button", method[1]);
        choice.dataset.method = method[0];
        choice.addEventListener("click", () => pick(method));
        qrBox.methods.append(choice);
      }
      return pick(available[0]);
    };
    const closeTips = () => { if (qrBox?.shortcut && qrBox.box.open) qrBox.box.close(); };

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
      const remove = button("profile-icon profile-remove", "×");
      remove.setAttribute("aria-label", "Remove saying");
      const error = make("p", "profile-error");
      const li = make("li", "profile-saying-row", make("div", "profile-row-line", input, remove), error);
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
    // The GitHub account in the editor: the account signed in with, as a link, with nothing to type into.
    const githubRow = (p) => {
      const login = githubOf(p);
      const row = make("div", "profile-field");
      if (login) row.append(make("div", "profile-field-top", make("span", "profile-field-label", "GitHub")),
        make("p", "profile-fixed", outLink(`https://github.com/${login}`, login)),
        make("p", "profile-help", "The account you sign in with. It can't be changed here."));
      else row.hidden = true;
      return row;
    };
    // The X account in the editor: the one signed in with, as a link, and the buttons that connect and remove it at once,
    // apart from Save. Connecting leaves the page, so unsaved changes are settled first.
    const xRow = (p) => {
      const row = make("div", "profile-field"), way = host.x ? host.x() : null;
      if (!p.x && !way) { row.hidden = true; return row; }
      const error = make("p", "profile-error");
      error.setAttribute("role", "alert");
      row.append(make("div", "profile-field-top", make("span", "profile-field-label", "X")));
      if (p.x) row.append(make("p", "profile-fixed", outLink(`https://x.com/${p.x}`, `@${p.x}`)));
      if (way && way.href) row.append(make("p", "profile-help", p.x ? "To change it, open your profile on " : "To show your X account, connect it in your profile on ", outLink(way.href, "Ooga Booga Land"), "."));
      else if (way && p.x) {
        const remove = button("profile-add", "Disconnect X");
        remove.addEventListener("click", async () => {
          remove.disabled = true; error.textContent = "";
          const next = await way.disconnect();
          if (!fields || !row.isConnected) return;
          if (!next) { remove.disabled = false; error.textContent = "Couldn't disconnect X. Try again."; return; }
          profile = { ...profile }; delete profile.x;
          // Back from connecting it, the note over the profile says so.
          showNote(null); pageNote = false;
          fields.x = xRow(profile); row.replaceWith(fields.x);
          fields.x.querySelector("button")?.focus();
        });
        row.append(remove);
      } else if (way) {
        const connect = button("profile-add", "Connect X");
        connect.addEventListener("click", async () => {
          if (dirty()) { error.textContent = "Save or discard your changes first."; return; }
          connect.disabled = true; error.textContent = "";
          // Asked again as the page is about to leave: the form may have been edited, or closed, meanwhile.
          const words = await way.connect(() => row.isConnected && !dirty());
          connect.disabled = false;
          error.textContent = words || (row.isConnected && dirty() ? "Save or discard your changes first." : "");
        });
        row.append(make("p", "profile-help", "Sign in with X to show your account here. Nothing is ever posted."), connect);
      }
      row.append(error);
      return row;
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
      const x = xRow(p);
      const npub = field("npub", "Nostr", p.npub, { placeholder: "npub1…" });
      const links = make("ul", "profile-link-list");
      for (const row of p.links || []) links.append(linkRow(row));
      const addLink = button("profile-add", "+ Add link");
      const tips = TIPS.map(([key, label, hint]) => {
        const f = field(key, label, p[key], { placeholder: hint }), line = make("div", "profile-row-line");
        f.qr = qrButton("", label);
        f.input.replaceWith(line); line.append(f.input, f.qr);
        f.qr.addEventListener("click", () => { const value = VALID[key](f.input.value); if (value) showQr(key, label, value); });
        return f;
      });
      const error = make("p", "profile-error profile-form-error");
      error.setAttribute("role", "alert");
      const saved = make("span", "profile-saved");
      saved.setAttribute("role", "status");
      const discard = button("profile-cancel", "Discard changes"), save = make("button", "panel-primary profile-save", saved, make("span", "", "Save"));
      save.type = "submit";
      const group = (head, ...kids) => make("fieldset", "profile-group slab", make("legend", "profile-section-head", head), ...kids);
      const github = githubRow(p);
      ui.form.replaceChildren(
        group("Name", display.wrap, bio.wrap), ui.aside,
        group("Sayings", sayingsHelp, sayings, make("div", "profile-add-row", addSaying, reset), sayingsError),
        group("Links", github, x, npub.wrap, links, addLink),
        group("Bitcoin tips", make("p", "profile-help", "Shown with a QR code, and copied with a tap. Mainnet only."), ...tips.map((f) => f.wrap)),
        error, make("div", "profile-actions", discard, save));
      fields = { display, bio, github, sayings, addSaying, reset, sayingsError, x, npub, links, addLink, tips, error, save, discard, saved, defaults, own: Array.isArray(p.sayings) };
      addSaying.addEventListener("click", () => {
        if (sayings.children.length >= P.SAYINGS_MAX) return;
        const li = sayingRow(""); sayings.append(li); li.querySelector("input").focus(); check();
      });
      reset.addEventListener("click", () => { sayings.replaceChildren(...defaults.map(sayingRow)); fields.own = false; check(); });
      addLink.addEventListener("click", () => {
        if (links.children.length >= P.LINKS_MAX) return;
        const li = linkRow({}); links.append(li); li.querySelector("input").focus(); check();
      });
      for (const f of [display, bio, npub, ...tips]) f.input.addEventListener("input", check);
      discard.addEventListener("click", () => { if (dirty()) confirmLeave(false); });
      ui.form.onsubmit = (event) => { event.preventDefault(); submit(); };
      ui.body.hidden = true; ui.status.textContent = ""; ui.form.hidden = false;
      ui.title.textContent = "Your Ooga";
      start = JSON.stringify(body());
      check();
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
      out.npub = f.npub.input.value;
      out.links = [...f.links.children].map((li) => { const [label, url] = li.querySelectorAll("input"); return { label: label.value, url: url.value }; });
      for (const t of f.tips) out[t.input.name] = t.input.value;
      return out;
    };
    const dirty = () => !!fields && !ui.form.hidden && JSON.stringify(body()) !== start;
    const confirmLeave = (leave = true) => {
      if (fields.saving) return;
      confirmAction("Unsaved changes", "Your edits have not been saved.", "Discard changes", "Keep editing", () => {
        if (leave) return closeDialog();
        openEditor();
        fields.display.input.focus();
      });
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
      say(f.npub.error, f.npub.input, all.npub);
      [...f.links.children].forEach((li, i) => say(li.querySelector(".profile-error"), li.querySelector("input:last-of-type"), all[`links.${i}`]));
      f.addLink.disabled = f.links.children.length >= P.LINKS_MAX;
      for (const t of f.tips) { say(t.error, t.input, all[t.input.name]); t.qr.disabled = !!all[t.input.name] || !t.input.value.trim(); }
      const bad = Object.keys(all).length > 0;
      const changed = JSON.stringify(value) !== start;
      f.save.disabled = bad || f.saving || !changed;
      f.discard.disabled = f.saving || !changed;
      if (changed && !f.saving) f.saved.textContent = "";
      // A newer profile met on saving stays said until the next save, whatever is typed meanwhile.
      if (!server) f.error.textContent = f.conflict || "";
      return !bad;
    };
    const submit = async () => {
      const f = fields;
      if (!check() || f.saving) return;
      f.saving = true; f.discard.disabled = f.save.disabled = true; f.saved.textContent = "Saving…";
      f.conflict = "";
      let answer;
      try { answer = await host.save(body()); } catch { answer = { status: 0 }; }
      if (fields !== f) return;
      f.saving = false; f.saved.textContent = "";
      if (answer.status === 200 && answer.profile) {
        fill(answer.profile);
        if (host.saved) host.saved(answer.profile);
        openEditor();
        fields.saved.textContent = "Profile saved.";
        if (preview) preview.show(answer.profile.handle, answer.profile.display, answer.profile.equipment || null);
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
    const closeDialog = () => {
      if (!dialog || !dialog.open) return;
      dismiss();
      if (qrBox && qrBox.box.open) qrBox.box.close();
      asked++;
      fields = null;
      ui.form.hidden = true; ui.form.replaceChildren(); ui.body.hidden = false;
      ui.aside.hidden = true; ui.aside.replaceChildren();
      ui.stacked.onchange = null;
      host.closed?.();
      dialog.close();
    };
    // The open profile's Ooga drawn again from the cast as it is now, in the outfit given (undefined keeps its own), and
    // its file's lines shown again where its owner has none.
    const refresh = (who, equipment) => {
      if (!dialog || !dialog.open || !profile || String(who).toLowerCase() !== profile.handle.toLowerCase()) return;
      if (equipment !== undefined) profile = { ...profile, equipment };
      if (!Array.isArray(profile.sayings)) refill(true);
      if (preview && ui.stage.dataset.state === "ready") preview.show(profile.handle, profile.display, profile.equipment || null, equipment === undefined);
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
      if (steps.children.length) parts.push(steps);
      ui.note.replaceChildren(...parts);
    };

    // `bare` leaves out the profile under the note (a first visit's default Ooga has none).
    const open = async (who, { note = null, title = null, profile: given = null, bare = false, aside = null } = {}) => {
      if (typeof who !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(who)) return false;
      if (!dialog) build();
      dismiss();
      const ask = ++asked;
      handle = who; pageTitle = title; pageNote = !!note;
      profile = null;
      fields = null;
      ui.form.hidden = true; ui.form.replaceChildren();
      ui.title.textContent = "Ooga profile";
      ui.collection.hidden = true;
      ui.name.textContent = "Loading…"; ui.handleLine.hidden = true; ui.bio.hidden = true;
      ui.sayingsBox.hidden = ui.linksBox.hidden = ui.tipsBox.hidden = true; ui.status.textContent = "";
      showNote(note);
      ui.body.hidden = bare;
      // Keep the viewer's space while loading, without showing the last player's Ooga.
      ui.stage.hidden = false; ui.stage.dataset.state = "loading"; ui.stageNote.textContent = "";
      // The editor places personal controls after Name. Return them below the public profile.
      ui.status.before(ui.aside);
      ui.aside.replaceChildren(...(aside ? [aside] : [])); ui.aside.hidden = !aside;
      ui.stacked.onchange = ui.layout;
      ui.layout();
      if (!dialog.open) dialog.showModal();
      let p = given;
      if (!p) try { p = await host.load(who); } catch { p = null; }
      if (ask !== asked || !dialog.open) return false;
      if (!p) {
        // The player's voice controls can still be used without a public profile.
        ui.name.textContent = "@" + who;
        ui.status.textContent = "Couldn't load this profile.";
        ui.stage.hidden = true; ui.stage.dataset.state = "none";
        return false;
      }
      if (fill(p)) openEditor();
      if (title) ui.title.textContent = title;
      if (note) ui.status.textContent = "";
      showPreview();
      return true;
    };
    return { open, openTips, closeTips, refresh, dirty, confirmAction, close: closeDialog, get node() { return dialog; }, get preview() { return preview; }, get handle() { return handle; }, get profile() { return profile; } };
  };
  BL.characterProfile = { create, qrMark };
})();
