// The face index and image ship in the same Chat build. Crop each face once, on demand.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {}, listeners = new Set(), canvases = new Map();
  const faces = BL.oogaChatFaces, RETRY_MS = 120000;
  let sheet = null, loading = false, retryAt = 0;
  const changed = () => { for (const fn of listeners) fn(); };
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
  const participantImage = (p) => BL.characterFits.get(BL.audienceTiles.portraitHandle(p))?.portrait || "";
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
    loadSheet();
    const requested = String(name).toLowerCase();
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
  BL.oogaChatPortraits = { canvas, participantImage, onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
})();
