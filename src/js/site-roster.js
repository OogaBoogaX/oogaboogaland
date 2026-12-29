// Online Oogas (#1483). A socket's account directory is independent of the bodies that socket can see.
// The welcome starts a new stream. A full replacement is silent, deltas alone report arrivals and departures.
// A gap drops the directory until a full replacement arrives. Keep only display fields, never a player record.
(() => {
  "use strict";
  const BL = globalThis.BL = globalThis.BL || {};
  const LIMIT = 2560, positive = n => Number.isSafeInteger(n) && n > 0;
  const valid = p => p && positive(p.id) && positive(p.generation);
  const readable = p => typeof p.display === "string" && p.display.trim() && p.display.length <= 50 &&
    !/[\u0000-\u001f\u007f]/.test(p.display) && typeof p.zone === "string" && /^[a-z0-9-]{1,24}(\.[a-z0-9-]{1,16})?$/.test(p.zone);

  const create = (self, resync, presence, timers) => {
    let revision = 0, latest = 0, waiting = false, rows = null, chatOnline = 0;
    let retry = 0, attempts = 0, closed = false;
    const stop = () => {
      if (retry) timers.clearTimeout(retry);
      retry = attempts = 0;
    };
    // One lost snapshot must not leave a quiet page local-only forever.
    // Retries stay outside the Room's two-second per-player limit. A later
    // revision check can start another round after the budget runs out.
    const arm = () => {
      if (!timers || retry || attempts >= 3 || closed) return;
      retry = timers.setTimeout(() => {
        retry = 0;
        if (!waiting || closed) return;
        attempts++;
        resync();
        arm();
      }, 2500 * (1 << attempts));
    };
    // The revision orders frames. Generations protect a replacement tab from a late departure in a newer frame.
    const departed = new Map();
    const gap = () => {
      if (waiting) return false;
      waiting = true;
      rows = null;
      chatOnline = 0;
      resync();
      arm();
      return true;
    };
    const apply = frame => {
      if (closed) return false;
      if (frame?.pending || frame?.unavailable) {
        rows = null;
        chatOnline = 0;
        waiting = true;
        arm();
        return true;
      }
      if (!frame || !positive(frame.revision)) return gap();
      if (frame.revision < latest || frame.revision === revision && rows) return false;
      latest = frame.revision;
      if (frame.verify === true) {
        if (waiting && !retry) { attempts = 0; waiting = false; }
        return gap();
      }
      const full = frame.full === true;
      if (!full && (!rows || frame.revision !== revision + 1)) return gap();
      if (!Array.isArray(frame.changes) || frame.changes.length > LIMIT) return gap();
      const seen = new Set();
      for (const p of frame.changes) {
        if (!valid(p) || seen.has(p.id) || (p.left === true ? full : !readable(p))) return gap();
        seen.add(p.id);
      }
      const next = full ? new Map() : rows;
      if (full) departed.clear();
      const events = [];
      for (const p of frame.changes) {
        if (p.id === self) continue;
        const old = next.get(p.id);
        if (old && old.generation > p.generation || (departed.get(p.id) || 0) >= p.generation) continue;
        if (p.left === true) {
          if (old) { next.delete(p.id); events.push([old, false]); }
          if (departed.size >= LIMIT) departed.delete(departed.keys().next().value);
          departed.set(p.id, p.generation);
        } else {
          const row = { id: p.id, generation: p.generation, display: p.display, zone: p.zone };
          if (positive(p.audio) && p.audio <= 15) row.audio = p.audio;
          // Only a public profile reference and its outfit revision. The
          // profile dialog loads the actual equipment when someone opens it.
          if (typeof p.profile === "string" && /^[A-Za-z0-9-]{1,39}$/.test(p.profile)) {
            row.profile = p.profile;
            if (Number.isSafeInteger(p.outfit) && p.outfit >= 0) row.outfit = p.outfit;
          }
          next.set(p.id, row);
          if (!full && !old) events.push([row, true]);
        }
      }
      if (next.size > LIMIT) return gap();
      if (full && rows && frame.reconcile) {
        for (const [id, row] of next) if (!rows.has(id)) events.push([row, true]);
        for (const [id, row] of rows) if (!next.has(id)) events.push([row, false]);
      }
      rows = next;
      chatOnline = Number.isSafeInteger(frame.chatOnline) && frame.chatOnline >= 0 ? frame.chatOnline : 0;
      revision = frame.revision;
      waiting = false;
      stop();
      for (const [row, joined] of events) presence(row, joined);
      return true;
    };
    const dispose = () => { closed = true; stop(); rows = null; departed.clear(); chatOnline = 0; };
    return { apply, dispose, get rows() { return rows; }, get chatOnline() { return chatOnline; } };
  };
  BL.siteRoster = { create };
})();
