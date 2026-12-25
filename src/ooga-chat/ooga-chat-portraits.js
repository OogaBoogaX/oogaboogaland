// The bundled face sheet remains available offline and while the shared
// island reader verifies a requested handle. Never load repository art.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {}, listeners = new Set(), canvases = new Map();
  const faces = BL.oogaChatFaces, RETRY_MS = 120000;
  let sheet = null, loading = false, retryAt = 0;
  const changed = key => { for (const fn of listeners) fn(key); };
  let signal, enabled = false, loadingLive = false, retryLive = 0;
  const waiting = new Set(), drawn = new WeakMap();
  const enable = lifetime => {
    signal = lifetime;
    enabled = true;
    signal?.addEventListener("abort", () => {
      stages.clear();
      profileName = null;
      waiting.clear();
      updatePriority();
    }, { once: true });
  };
  const observe = name => {
    if (!enabled || signal?.aborted || !name || !/^[a-z0-9-]{1,39}$/i.test(name)) return;
    if (subscribed) return BL.characterLive.portrait(name, signal);
    if (waiting.size < 256) waiting.add(name);
    if (loadingLive || Date.now() < retryLive) return;
    loadingLive = true;
    Promise.resolve(BL.oogaChatChunks.load("live")).then(() => {
      if (signal?.aborted) return;
      const off = BL.characterLive.subscribe(handle => changed(handle.toLowerCase()));
      signal?.addEventListener("abort", off, { once: true });
      subscribed = true;
      for (const handle of waiting) BL.characterLive.portrait(handle, signal);
      waiting.clear();
      updatePriority();
      changed();
    }, () => { loadingLive = false; retryLive = Date.now() + RETRY_MS; });
  };
  let subscribed = false;
  // A profile outranks a visible tile, which outranks offscreen bodies.
  // Keep the names through cold chunk loads and slow file verification.
  const stages = new Map();
  let profileName = null;
  const updatePriority = () => {
    if (!subscribed) return;
    const ranks = new Map(), handle = name => BL.characters.get(name)?.handle || name.toLowerCase();
    for (const entries of stages.values()) for (const name of entries.values()) ranks.set(handle(name), 0);
    if (profileName) ranks.set(handle(profileName), -1);
    BL.characterLoads.display(ranks);
  };
  const visible = (stage, entries) => {
    if (!enabled || signal?.aborted) return;
    if (entries?.size) stages.set(stage, entries);
    else stages.delete(stage);
    updatePriority();
  };
  const profile = name => {
    if (!enabled || signal?.aborted || name === profileName) return;
    profileName = name;
    updatePriority();
  };
  const installed = name => {
    observe(name);
    const entry = subscribed && BL.characters.get(name);
    if (!entry || !(entry.filtered || BL.characterLive.observedRevision(name))) return null;
    if (!drawn.has(entry)) {
      const out = document.createElement("canvas");
      BL.characterPortrait.renderFaceIcon(out, BL.models.caveman(BL.characters.traitsFor(entry.handle)), null, 80);
      drawn.set(entry, { canvas: out });
    }
    return drawn.get(entry);
  };
  const loadSheet = () => {
    if (sheet || loading || Date.now() < retryAt) return;
    loading = true;
    const image = new Image();
    const failed = () => { loading = false; retryAt = Date.now() + RETRY_MS; };
    image.addEventListener("error", failed, { once: true });
    image.addEventListener("load", () => {
      if (image.naturalWidth !== faces.columns * faces.size || image.naturalHeight !== Math.ceil((faces.fallback + 1) / faces.columns) * faces.size) {
        failed(); return;
      }
      loading = false; sheet = image; changed();
    }, { once: true });
    image.src = "art/ooga-faces.png";
  };
  // Only reviewed local images may override the sheet. One load per entry,
  // keeping the sheet available while the image loads or if it fails.
  const portraits = new Map();
  const participantImage = p => {
    const key = BL.audienceTiles.portraitHandle(p) || p.character;
    if (!key) {
      // A GitHub listener can have a published Ooga before joining the stage.
      if (p.id?.startsWith("gh:") && p.login && Object.hasOwn(faces.cells, p.login.toLowerCase())) observe(p.login);
      return "";
    }
    const art = installed(key);
    if (art) return art.url ||= art.canvas.toDataURL("image/png");
    return BL.characterFits.get(key.toLowerCase())?.portrait || "";
  };
  const loadPortrait = (path) => {
    const image = new Image();
    portraits.set(path, null);
    image.addEventListener("load", () => {
      const out = document.createElement("canvas");
      out.width = out.height = 80;
      out.getContext("2d").drawImage(image, 0, 0, 80, 80);
      portraits.set(path, out);
      changed();
    }, { once: true });
    image.src = path;
  };
  const canvas = (name, fallback = true) => {
    const requested = String(name).toLowerCase();
    const active = installed(requested);
    if (active) return active.canvas;
    loadSheet();
    const portrait = BL.characterFits.get(requested)?.portrait;
    if (portrait) {
      if (!portraits.has(portrait)) loadPortrait(portrait);
      const image = portraits.get(portrait);
      if (image) return image;
    }
    if (!sheet) return null;
    const key = Object.hasOwn(faces.cells, requested) ? requested : " ";
    if (!fallback && key === " ") return null;
    if (canvases.has(key)) return canvases.get(key);
    const i = faces.cells[key] ?? faces.fallback, size = faces.size, out = document.createElement("canvas");
    out.width = out.height = size;
    out.getContext("2d").drawImage(sheet, (i % faces.columns) * size, Math.floor(i / faces.columns) * size, size, size, 0, 0, size, size);
    canvases.set(key, out); return out;
  };
  BL.oogaChatPortraits = { enable, observe, visible, profile, canvas, participantImage, onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
})();
