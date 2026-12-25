// Operator-only, outside the island bundle. No network routes, identifiers,
// snapshots or history. Neither collector schedules any auto-refresh.
const count = n => Number.isSafeInteger(n) && n >= 0;
const tags = ["device", "browser", "power", "network", "build", "layout"];
const counters = ["full", "reduced", "symbolic", "disconnects", "receivedStreams", "missingSignals", "forbiddenSignals"];

// Invoke frame() on animation frames of a debug build. A refresh that did
// not draw a game frame does not count. Measure stalls in the next interval.
export function deviceWindow(game, manifest) {
  if (!count(game?.renderedFrames) || !count(manifest?.seed) || !count(manifest.longFrameMs) ||
      !manifest.longFrameMs || !tags.every(k => typeof manifest[k] === "string" && manifest[k].length <= 80 && manifest[k].trim()))
    throw new Error("Named device, build and frame budget required");
  const labels = Object.fromEntries([...tags, "seed", "longFrameMs"].map(k => [k, manifest[k]]));
  const bins = new Uint32Array(5002);
  const peak = Object.fromEntries(counters.map(k => [k, 0]));
  let at, last = game.renderedFrames, total = 0, worst = 0, missed = 0, slow = 0, samples = 0;
  let gpu = null, cpu = null, oldest = null;
  function percentile(fraction) {
    let left = Math.ceil(total * fraction);
    for (let i = 0; i < bins.length; i++) if ((left -= bins[i]) <= 0) return i === 5001 ? null : i;
    return null;
  }
  return {
    frame(now) {
      const rendered = game.renderedFrames;
      if (!count(rendered) || rendered < last || !Number.isFinite(now) || at !== undefined && now <= at)
        throw new Error("Device clock or render counter reset");
      if (last === rendered) return;
      missed += rendered - last - 1;
      last = rendered;
      if (at !== undefined) {
        const ms = now - at;
        worst = Math.max(ms, worst);
        if (ms > labels.longFrameMs) slow++;
        bins[Math.min(5001, Math.ceil(ms))]++;
        total++;
      }
      at = now;
    },
    // Read expensive scene stats on an operator sample only. Never retain
    // a scene, WebRTC report or raw device payload.
    sample(row) {
      if (!counters.every(k => count(row?.[k])) || !count(row.oldestPoseMs))
        throw new Error("Incomplete presentation or audio counters");
      const gl = game.stats().gl;
      if (count(gl?.instanceStreamGPUBytes)) gpu = Math.max(gpu || 0, gl.instanceStreamGPUBytes);
      if (count(gl?.instanceStreamCPUBytes)) cpu = Math.max(cpu || 0, gl.instanceStreamCPUBytes);
      for (const k of counters) peak[k] = Math.max(peak[k], row[k]);
      oldest = Math.max(oldest || 0, row.oldestPoseMs);
      samples++;
    },
    read() {
      if (!total || !samples) throw new Error("No measured device interval");
      return { ...labels, samples, frames: total, missed, longFrames: slow, oldestPoseMs: oldest,
        peak: { ...peak, instanceStreamGPUBytes: gpu, instanceStreamCPUBytes: cpu },
        frameMs: { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), worst } };
    }
  };
}

// The caller is the isolated operations host with access to #1494's private
// namespace. A regular island or account binding has no fixtureView method.
export async function syntheticView(env, run, players) {
  if (env?.ENVIRONMENT !== "crowd-staging" || !env.CROWD_ROOMS?.getByName ||
      typeof run !== "string" || !/^[0-9a-f]{32}$/.test(run) || !count(players) || players < 1 || players > 1000)
    throw new Error("Private synthetic namespace required");
  const split = env.CROWD_RUN === run;
  if (!split && env.CROWD_RUN !== undefined) throw new Error("Wrong synthetic run");
  const start = Date.now(), owners = split ? 32 : Math.ceil(players / 32), points = [];
  let next = 1, timer, closed = false;
  const seen = new Set();
  async function lane() {
    while (!closed && next <= owners) {
      const owner = next++;
      const room = env.CROWD_ROOMS.getByName(split ? "island:" + owner : "fixtures:" + run + ":" + owner);
      const frame = await room.fixtureView(run);
      if (closed || frame?.run !== run || frame.owner !== owner || !!frame.partitioned !== split || !count(frame.at) ||
          frame.at < start || frame.at > Date.now() || !Array.isArray(frame.rows) || frame.rows.length > 32)
        throw new Error("Incomplete synthetic view");
      for (const row of frame.rows) {
        if (!count(row?.slot) || row.slot >= players || !split && (row.slot >> 5) + 1 !== owner || seen.has(row.slot) ||
            split && row.movementOwner !== null && (!count(row.movementOwner) || !row.movementOwner || row.movementOwner > 32) ||
            !count(row.poses) || ![row.body, row.outside, row.crossing, row.held].every(v => typeof v === "boolean") ||
            row.poses && ![row.x, row.z].every(Number.isFinite)) throw new Error("Invalid fixture");
        seen.add(row.slot);
        if (row.poses && row.body && row.outside) points.push({ home: owner, owner: split ? row.movementOwner : owner,
          x: row.x, z: row.z, crossing: row.crossing, held: row.held });
      }
    }
  }
  try {
    await Promise.race([Promise.all([lane(), lane(), lane()]),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Stale view")), 3000); })]);
    return { source: "fixtures", at: start, owners, connectedAndHeld: seen.size, points };
  } finally { closed = true; clearTimeout(timer); }
}

// One frame per explicit operator refresh. Numbered homes may overlap
// completely. Never draw geographic partitions inferred from their centres.
export function plotSynthetic(ctx, frame, { x, z, radius }) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  if (frame?.source !== "fixtures" || !count(frame.at) || Date.now() < frame.at || Date.now() - frame.at >= 5000 ||
      !Array.isArray(frame.points) || frame.points.length > 1000 || ![x, z, radius].every(Number.isFinite) || radius <= 0)
    throw new Error("Fresh synthetic view required");
  const cx = width / 2, cy = height / 2, scale = Math.min(width, height) * 0.42 / radius;
  ctx.save();
  try {
    ctx.strokeStyle = "#888";
    ctx.beginPath();
    ctx.arc(cx, cy, radius * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.75;
    for (const p of frame.points) {
      const u = cx + (p.x - x) * scale, v = cy + (p.z - z) * scale;
      ctx.fillStyle = ctx.strokeStyle = p.owner === null ? "#888" : "hsl(" + (137 * p.owner % 360) + " 77% 48%)";
      ctx.beginPath();
      ctx.arc(u, v, p.crossing ? 6 : 3, 0, Math.PI * 2);
      if (p.held) ctx.stroke();
      else ctx.fill();
    }
  } finally { ctx.restore(); }
}
