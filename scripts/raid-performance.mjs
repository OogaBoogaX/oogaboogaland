// Real-time Raid acceptance run. Keep this out of the concurrent, uncapped browser lanes.
// See docs/testing.md for the short encounter matrix and the half-hour continuous campaign.
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "../test/browser.mjs";

const args = process.argv.slice(2);
for (const arg of args) if (!["--mobile", "--endurance"].includes(arg)) throw Error("Unknown option " + arg);
const mobile = args.includes("--mobile"), endurance = args.includes("--endurance");
const size = mobile ? { w: 390, h: 844, mobile } : { w: 1920, h: 1080 };
const name = (mobile ? "phone" : "desktop") + (endurance ? "-endurance" : "-encounters");
const dir = new URL("../untracked/raid-performance/", import.meta.url);
mkdirSync(dir, { recursive: true });
const report = { size, endurance, samples: [], complete: false };
const save = () => writeFileSync(new URL(name + ".json", dir), JSON.stringify(report, null, 2) + "\n");

// Time only callbacks in which the director actually drew. A 120 Hz display can call back twice per game frame.
function install() {
  const native = requestAnimationFrame.bind(window), callbacks = new WeakMap();
  const cpu = new Float32Array(4096), gaps = new Float32Array(cpu.length);
  let count = 0, prior = 0, on = false, lostFocus = false, input = null, watched = null;
  let continuous = false, stageMask = 0, bossMask = 0, fired = 0, enemies = 0, shots = 0;
  const frame = (fn, t) => {
    const B = window.__ooga, R = B?.raid;
    if (!R || !on) return fn(t);
    const before = B.renderedFrames, sim = R.sim, state = sim.state;
    if (continuous && watched !== sim) {
      // The route planner expects one decision per fixed step, including on displays that deliver
      // several steps together. Feed buttons just before the real step. Never advance the clock here.
      watched = sim;
      const simulate = sim.simulate;
      sim.simulate = function (seconds) {
        if (R.campaign.state.phase === "play") {
          state.pBarrier[0] = 1e6;
          sim.setInput(BL.raidSim.autopilot(sim));
        }
        return simulate.call(this, seconds);
      };
    }
    const start = performance.now();
    fn(t);
    const work = performance.now() - start;
    if (before === B.renderedFrames) return;
    if (count >= cpu.length) throw Error("Raid sampling window overflow");
    cpu[count] = work;
    gaps[count++] = prior ? t - prior : 0;
    prior = t;
    if (document.hidden || !document.hasFocus()) lostFocus = true;
    if (input && input.frames === null && (state.prevInput & BL.raidSim.IN.FIRE)) input.frames = B.renderedFrames - input.at;
    if (R.campaign.state.phase !== "play") return;
    const bit = 1 << R.campaign.state.stageIndex;
    stageMask |= bit;
    if (state.phase === BL.raidSim.PHASE.BOSS) bossMask |= bit;
    let live = 0, bullets = 0;
    for (let i = 0; i < state.eType.length; i++) if (state.eType[i] !== BL.raidSim.ENEMY.FREE) live++;
    for (let i = 0; i < state.bLive.length; i++) if (state.bLive[i]) { bullets++; fired |= 1 << state.bOwner[i]; }
    enemies = Math.max(live, enemies);
    shots = Math.max(bullets, shots);
  };
  window.requestAnimationFrame = fn => {
    if (!callbacks.has(fn)) callbacks.set(fn, t => frame(fn, t));
    return native(callbacks.get(fn));
  };
  window.addEventListener("keydown", e => {
    if (e.code === "KeyJ") input = { at: __ooga.renderedFrames, frames: null };
  }, true);
  window.addEventListener("pointerdown", e => {
    if (e.target.id === "raid-fire") input = { at: __ooga.renderedFrames, frames: null };
  }, true);
  window.raidMeter = {
    start(long) {
      continuous = long;
      on = true;
      return performance.now();
    },
    read(stop) {
      const R = __ooga.raid, a = R.audio;
      const row = { now: performance.now(), stage: R.sim.stage.name, loops: R.campaign.state.loops,
        stageMask, bossMask, fired, enemies, shots, lostFocus, inputFrames: input?.frames,
        sound: a.ready && !a.muted && a.context.state === "running", tune: a.music, audioTime: a.context?.currentTime,
        voices: a.voices, quality: __ooga.renderer.quality, cap: __ooga.fpsCap,
        cpu: Array.from(cpu.subarray(0, count)), gaps: Array.from(gaps.subarray(0, count)) };
      count = stageMask = bossMask = fired = enemies = shots = 0;
      if (stop) { on = false; prior = 0; watched = null; }
      return row;
    }
  };
}

// CDP timestamps are in microseconds. Keep compositor presentations separate from the game's own frames.
// Drain the trace regularly, discarding unrelated events. Do not request a collection inside a timed run.
async function trace(b) {
  const display = [], gc = [], main = new Set();
  b.on("Tracing.dataCollected", ({ value }) => {
    for (const e of value) {
      if (e.name === "thread_name" && e.args.name === "CrRendererMain") main.add(e.tid);
      if (e.name === "Display::FrameDisplayed") display.push(e.ts);
      if ((e.name === "MinorGC" || e.name === "MajorGC") && e.ph === "X") gc.push(e);
    }
  });
  const done = new Promise(resolve => b.on("Tracing.tracingComplete", resolve));
  await b.send("Tracing.start", { categories: "-*,benchmark,v8", transferMode: "ReportEvents" });
  return async () => {
    await b.send("Tracing.end");
    const end = await done;
    if (end.dataLossOccurred || !main.size || display.length < 2) throw Error("Incomplete Chrome frame/GC trace");
    display.sort((a, b) => a - b);
    const pauses = gc.filter(e => main.has(e.tid));
    return { presented: display.slice(1).map((t, i) => (t - display[i]) / 1000),
      pauses: pauses.map(e => e.dur / 1000), afterMajor: pauses.filter(e => e.name === "MajorGC").map(e => e.args.usedHeapSizeAfter) };
  };
}

const round = x => Math.round(x * 100) / 100;
const percentile = (list, fraction) => list.slice().sort((a, b) => a - b)[Math.ceil(list.length * fraction) - 1];
function pacing(gaps) {
  if (!gaps.length) throw Error("No frame intervals");
  const elapsed = gaps.reduce((a, b) => a + b, 0);
  const missed = gaps.reduce((n, gap) => n + Math.max(0, Math.round(gap * 60 / 1000) - 1), 0);
  const p99 = percentile(gaps, .99), worst = Math.max(...gaps);
  return { fps: round(gaps.length * 1000 / elapsed), p99: round(p99), worst: round(worst), missed,
    stalls: gaps.filter(ms => ms > 50).length, pass: gaps.length * 1000 / elapsed >= 59.4 && missed / (gaps.length + missed) <= .01 && p99 <= 20 && worst <= 50 };
}

async function measure(b, seconds, label, encounter = null) {
  const long = !encounter;
  const finish = await trace(b);
  if (!long) await b.evaluate("raidMeter.start(false)");
  await b.sleep(seconds * 1000);
  const row = await b.evaluate("raidMeter.read(" + !long + ")");
  const { presented, pauses, afterMajor } = await finish();
  const { cpu, gaps, ...meta } = row;
  const game = pacing(gaps.filter(ms => ms > 0)), compositor = pacing(presented);
  const work = percentile(cpu, .95), pause = Math.max(0, ...pauses);
  const previous = report.samples.at(-1);
  const sound = row.sound && row.voices > 0 && (!previous || (row.audioTime > previous.audioTime && row.voices === previous.voices));
  const pass = game.pass && compositor.pass && work <= 10 && pause <= 5 && !row.lostFocus && row.cap === 60 && sound;
  const sample = { label, ...meta, frames: cpu.length, game, compositor, cpu95: round(work), gcCount: pauses.length,
    gcMax: round(pause), afterMajor, pass };
  if (encounter) {
    const { stage, players, boss } = encounter;
    if (row.stage !== stage || !row.enemies || row.fired !== (1 << players) - 1 || !row.tune || (boss && !row.bossMask)) {
      sample.pass = false;
      sample.coverageError = "Expected combat, music and live shots from every player";
    }
  }
  report.samples.push(sample);
  save();
  console.log(label, row.stage, game.fps, "fps", game.p99, "ms p99", compositor.fps, "presented fps", sample.pass ? "PASS" : "CHECK");
  return sample;
}

// Set up each fight outside the window. The two-player pilot navigates for player one, with
// the other player idle until combat. The timed frames exercise both automatic rifles.
function encounter(index, players, boss) {
  const R = __ooga.raid, M = BL.raidSim;
  R.setInput(0); R.setInput(0, 1);
  R.newRun({ seed: 1, stages: [BL.raidStages.STAGES[index]], players });
  const s = R.sim.state;
  s.pBarrier.fill(1e6);
  R.autopilot = true;
  if (boss) {
    for (let i = 0; i < 1200 && s.phase === M.PHASE.PLAY; i++) { s.pBarrier.fill(1e6); R.simulate(.25); }
    if (s.phase !== M.PHASE.BOSS) throw Error(`Boss unreachable in ${R.sim.stage.name}, phase ${s.phase}, room ${s.room}, t=${s.time}`);
  } else R.simulate(5);
  R.autopilot = false;
  s.pWeapon.fill(M.WEAPON.AUTO);
  // At the pass the pilot stops just short of a wall. Level shots there expire in
  // the step that creates them, so aim over it to keep real projectiles on screen.
  const forward = M.IN.RIGHT | (R.sim.stage.id === "bifrost" ? M.IN.UP : 0);
  R.setInput(M.IN.FIRE | (boss ? 0 : forward));
  if (players === 2) R.setInput(M.IN.FIRE | (boss ? M.IN.UP : forward), 1);
  return R.sim.stage.name;
}

async function matrix(b) {
  for (const players of [1, 2]) for (let i = 0; i < 8; i++) for (const boss of [false, true]) {
    const stage = await b.evaluate(`(${encounter})(${i},${players},${boss})`);
    await b.sleep(500);
    await measure(b, 8, `${players}p stage ${i + 1} ${boss ? "boss" : "field"}`, { stage, players, boss });
  }
}

async function retained(b) {
  // Only at the two bookends, never to make a timed window pass.
  await b.send("HeapProfiler.collectGarbage");
  return { ...(await b.send("Runtime.getHeapUsage")).result, ...(await b.send("Memory.getDOMCounters")).result };
}

async function soak(b) {
  // Prime the art and routes for all stages before comparing retained sizes on the same opening screen.
  const reset = `(() => { const R = __ooga.raid; R.autopilot = false; R.setInput(0); R.newRun({ seed: 1 }); return true; })()`;
  for (let i = 0; i < 8; i++) await b.evaluate(`(${encounter})(${i},1,true)`);
  await b.evaluate(reset);
  await b.sleep(500);
  const before = await retained(b);
  const start = await b.evaluate("raidMeter.start(true)");
  let stages = 0, bosses = 0, row;
  do {
    row = await measure(b, 20, "campaign " + (report.samples.length + 1));
    stages |= row.stageMask;
    bosses |= row.bossMask;
  } while (row.now - start < 1800000);
  await b.evaluate("raidMeter.read(true)");
  await b.evaluate(reset);
  await b.sleep(500);
  const after = await retained(b);
  if (!Number.isFinite(after.usedSize - before.usedSize)) throw Error("Missing retained heap measurements");
  const n = Math.floor(report.samples.length / 3);
  const median = a => percentile(a.map(s => s.cpu95), .5);
  const majors = report.samples.flatMap(s => s.afterMajor);
  const recent = Math.floor(majors.length / 3);
  report.enduranceResult = { seconds: (row.now - start) / 1000, stages, bosses, loops: row.loops, before, after,
    retainedDelta: after.usedSize - before.usedSize, majorCollections: majors.length,
    firstMajorMedian: recent ? percentile(majors.slice(0, recent), .5) : null,
    lastMajorMedian: recent ? percentile(majors.slice(-recent), .5) : null,
    firstCpu95: median(report.samples.slice(0, n)), lastCpu95: median(report.samples.slice(-n)) };
  if (stages !== 255 || bosses !== 255 || row.loops < 1) throw Error("Campaign did not cover all stages and bosses");
}

const b = await launch({ ...size, perf: true, motion: true, startupMs: 45000 });
try {
  await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${install})()` });
  await b.open(new URL("../oogaboogaland.html?scene=raid&debug=1&nosim=1&character=hotpixelgroup", import.meta.url).href);
  const wait = async expression => {
    for (let i = 0; i < 300; i++) {
      await b.sleep(100);
      if (await b.evaluate(expression)) return;
    }
    throw Error("Timed out waiting for " + expression);
  };
  await wait("!!window.__ooga?.raid?.sim && !__ooga.transitioning && !__ooga.fade && !document.getElementById('raid-intro').hidden");
  await b.key("Enter");
  await wait("document.getElementById('raid-intro').hidden && __ooga.raid.audio.ready && __ooga.raid.sim.state.pState[0] === BL.raidSim.PSTATE.NORMAL");
  report.browser = (await b.send("Browser.getVersion")).result;
  report.renderer = await b.evaluate("__ooga.renderer.kind");
  await b.evaluate("raidMeter.start(false)");
  if (mobile) {
    const point = await b.evaluate(`(() => {
      const r = document.getElementById("raid-fire").getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await b.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await b.sleep(250);
    await b.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "j", code: "KeyJ" });
    await b.sleep(250);
    await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: "j", code: "KeyJ" });
  }
  report.inputFrames = await b.evaluate("raidMeter.read(true).inputFrames");
  if (endurance) await soak(b);
  else await matrix(b);
  report.complete = true;
  report.errors = b.logs;
  report.timingPass = report.inputFrames === 1 && !b.logs.length && report.samples.every(s => s.pass);
  console.log(name, report.samples.filter(s => s.pass).length, "of", report.samples.length, "windows met targets, input frames", report.inputFrames);
  if (!report.timingPass) process.exitCode = 1;
} finally {
  save();
  await b.close();
}
