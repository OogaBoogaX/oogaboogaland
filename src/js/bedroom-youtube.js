// The native player keeps its controls. It is projected only while the
// whole lid is legible, and otherwise stays in a visible dock. Its pixels
// and sound never enter the canvas or the browser-tab transport.
(() => {
  "use strict";
  const BL = window.BL, { mat4 } = BL.math;
  const parse = input => {
    let link;
    try { link = new URL(/^https?:\/\//i.test(input) ? input : "https://" + input); }
    catch { return null; }
    if (link.username || link.password || link.port) return null;
    const path = link.pathname.replace(/\/$/, "");
    let id;
    if (/^(www\.)?youtu\.be$/.test(link.hostname)) id = path.slice(1);
    if (/^(www\.|m\.|music\.)?youtube(-nocookie)?\.com$/.test(link.hostname))
      id = path === "/watch" ? link.searchParams.get("v") : /^\/(?:embed|live|shorts|v)\/([^/]+)$/.exec(path)?.[1];
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const t = link.searchParams.get("t") || link.searchParams.get("start") || link.hash.replace(/^#t=/, "");
    const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(t);
    const start = parts ? (+parts[1] || 0) * 3600 + (+parts[2] || 0) * 60 + (+parts[3] || 0) : 0;
    return start <= 604800 ? { id, start } : null;
  };

  const create = (stage, media, at) => {
    const player = document.createElement("iframe");
    player.title = "Bedroom YouTube player";
    player.className = "bedroom-video";
    player.referrerPolicy = "strict-origin";
    player.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    player.allowFullscreen = true;
    const join = () => {
      const start = media.start + Math.max(0, Math.floor((BL.net.serverNow() - at) / 1000));
      player.src = "https://www.youtube-nocookie.com/embed/" + media.id + "?playsinline=1&autoplay=1&start=" + start;
    };
    join();
    stage.append(player);

    const view = mat4.create(), proj = mat4.create(), pv = mat4.create(), m = mat4.create();
    const up = { x: 0, y: 1, z: 0 }, { width, height } = BL.bedroomLaptop;
    const matrix = new Float64Array(16);
    matrix[10] = 1;
    const last = new Float64Array(16);
    let projected = false;
    const update = (camera, world) => {
      if (document.fullscreenElement === player) return;
      const w = stage.clientWidth, h = stage.clientHeight;
      mat4.lookAt(view, camera.position, camera.target, up);
      BL.scene.cameraProjection(proj, camera, w / h);
      mat4.multiply(pv, proj, view);
      mat4.multiply(m, pv, world);
      // Map the 960×540 player from its upper left in CSS pixels into
      // homogeneous viewport coordinates, preserving the perspective divide.
      let dock = camera.orthoMix > 0;
      for (let i = 0; i < 2; i++) {
        const k = i === 0 ? 0 : 4, scale = i === 0 ? width / 960 : -height / 540;
        matrix[k] = (m[k] + m[k + 3]) * scale * w / 2;
        matrix[k + 1] = (m[k + 3] - m[k + 1]) * scale * h / 2;
        matrix[k + 3] = m[k + 3] * scale;
      }
      matrix[12] = (m[12] + m[15]) * w / 2 - 480 * matrix[0] - 270 * matrix[4];
      matrix[13] = (m[15] - m[13]) * h / 2 - 480 * matrix[1] - 270 * matrix[5];
      matrix[15] = m[15] - 480 * matrix[3] - 270 * matrix[7];
      let left = 0, top = 0;
      for (let i = 0; i < 4; i++) {
        const x = i & 1 ? 960 : 0, y = i & 2 ? 540 : 0;
        const depth = matrix[15] + matrix[3] * x + matrix[7] * y;
        const px = (matrix[12] + matrix[0] * x + matrix[4] * y) / depth;
        const py = (matrix[13] + matrix[1] * x + matrix[5] * y) / depth;
        if (depth <= camera.near || px < 0 || px > w || py < 0 || py > h) dock = true;
        if (i & 1) { if (px - left < 356) dock = true; } else left = px;
        if (i < 2) top = Math.max(top, py);
        else if (py - top < 200) dock = true;
      }
      if (dock) {
        if (projected) player.style.removeProperty("transform");
        projected = false;
        return;
      }
      let changed = !projected;
      for (let i = 0; i < 16 && !changed; i++) changed = matrix[i] !== last[i];
      if (changed) {
        last.set(matrix);
        player.style.transform = "matrix3d(" + matrix.join(",") + ")";
        projected = true;
      }
    };
    return { update, join, dispose: () => player.remove() };
  };
  BL.bedroomYoutube = { parse, create };
})();
