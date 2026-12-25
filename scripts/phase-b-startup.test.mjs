// Combined-tree check of the Phase B driver with the crowd manifest and
// prepaid meter. Only a temporary test file, no browser or network.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runCase } from "./phase-b.mjs";
import { openCampaign, zeroUsage, exposure } from "./phase-budget.mjs";

// The voice rehearsal needs modules from three branches and replaces the clock and the
// network, so it runs in a process of its own. Run by hand only, it had stopped passing unnoticed.
test("contract: the real voice supervisor renews, samples and drains 200 slots and repeats no step", () => {
  const script = fileURLToPath(new URL("./crowd-media-check.mjs", import.meta.url));
  const report = JSON.parse(execFileSync(process.execPath, ["--no-warnings", script], { encoding: "utf8", stdio: "pipe" }));
  assert.deepEqual([report.opens, report.stopped, report.matching, report.repeated], [200, 200, 199, true]);
  // A renewal a browser refuses, or during which its page leaves, names that, fences all peers and cannot be retried.
  // Listeners joining two at a time keep the exact inventory, and nothing else is accepted before the last packet.
  // A page begins with one connection and goes on after losing one of two, not without any.
  // Whatever ends a run first is the cause the controller keeps.
  for (const how of ["--reject-renewal", "--close-page", "--pairs", "--cut-page", "--one-wire",
    "--end=alarm", "--end=wake", "--end=fence", "--end=room", "--end=lapse", "--end=lapse --idle"]) assert.equal(execFileSync(process.execPath,
    ["--no-warnings", script, ...how.split(" ")], { encoding: "utf8", stdio: "pipe" }), "");
});

test("regression: slow and late voice starts keep the first renewals and their samples inside their windows", async t => {
  const dir = mkdtempSync(join(tmpdir(), "phase-start-"));
  t.after(() => rmSync(dir, { recursive: true }));
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000000 });
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const run = "a".repeat(32), media = "b".repeat(32);
  const maximum = Object.fromEntries(Object.keys(zeroUsage()).map(k => [k, 1]));
  // Durations from series 39's first two live windows. Repeat the
  // second window's timings after the point at which the old driver stopped.
  async function replay(fault) {
    const file = join(dir, fault);
    openCampaign(file, zeroUsage(), "prepaid200");
    const started = Date.now(), deadline = started + 1020000;
    // Series 46, observation 104. Three unanswered calls were copied in succession.
    const holdingTrace = fault.startsWith("hold");
    const burst = () => holdingTrace && window === 13;
    let lastHeartbeats = 0;
    const prep = [], renewals = [], samples = [], receipts = [], beats = [], stops = [], asks = [];
    let window = 0, rotations = 0, generator = "idle", open = false, busy = false, changed, done, closed = false;
    let joined = 0, late = 0, first, dispatch, due, begun;
    // Each of the four pages has lost one of its two connections by the fourth sample.
    // One case runs to its end. Everything sent twice in it has to be named in its result.
    const whole = fault === "whole", copies = [{ op: "inspect" }], repeats = [{ op: "status" }];
    let muted = false, drained = false, slowed = false;
    const lost = () => fault === "recount" && samples.length > 1 ? 0 : fault === "uncounted" && samples.length ? undefined :
      Math.min(samples.length, fault === "excess" ? 5 : whole || fault === "complete" || fault === "recount" ? 4 : 0);
    function lane(id, players, publishers) {
      const plan = { run: id, players, publishers, seed: 1482, deadline, machines: 1,
        maxLagMs: 3000, limit: { micros: 200000000 } };
      let at = 0;
      return { plan, environment: "crowd-staging", config: { media: { scenario: "phase-b", continuous: true } },
        controller: {
          async command(key, action, data) {
            if (action === "stop") stops.push(key);
            if (action === "hold") {
              assert.deepEqual([joined, late], [4, 0]);
              await wait(127);
            }
            if (action === "status") await wait(window === 6 ? 112 : 101);
            if (action === "heartbeat") {
              assert.equal(data.at, at);
              beats.push(window);
              await wait(burst() ? publishers ? 198 : 100 : window === 6 ? 252 : 211);
              if (burst()) {
                lastHeartbeats++;
                if (publishers && fault === "hold-beat") return null;
              }
            }
            drained ||= action === "drain";
            return { plan, started, heartbeatUntil: deadline, reason: drained ? "drained" : null, actual: { micros: 0 }, reserved: { micros: 0 },
              phase: action === "start" || fault === "phase" ? "arrive" : action === "stop" ? "stopped" : action,
              monitor: { samples: window, at, spentMicros: 0, tailMicros: exposure(maximum) } };
          },
          async observe(reading) {
            receipts.push(window);
            if (window === 2 && fault === "cut") return false;
            if (burst()) {
              await wait(publishers ? 1104 : 110);
              if (publishers && fault === "hold-cost") return false;
            } else await wait(window === 6 ? publishers ? 166 : 190 : publishers ? 109 : 145);
            if (window === 6 && fault === (publishers ? "media" : "protocol")) return false;
            at = reading.at;
            return true;
          }
        },
        guard: { async alerts() {
          if (burst()) await wait(publishers ? 72 : 1072);
          else await wait(window === 6 && publishers ? 113 : 101);
          return { run: id, attempts: 0, until: deadline, cleanupPending: false, lastCostMs: at,
            capMicros: plan.limit.micros, peakMicros: exposure(maximum) };
        } }
      };
    }
    const protocol = lane(run, 16, 0), voice = lane(media, 4, 2);
    protocol.generator = {
      async start() {
        generator = "started";
        await wait(fault === "delayed" ? 1800 : fault === "arriving" ? 527 : 424);
        return true;
      },
      async tick(run, machines, ordinal) {
        generator = "driven";
        // Series 42's seven generators took 2,617 ms for their first tick.
        const slow = whole && ordinal === 1000 && !slowed;
        slowed ||= slow;
        await wait(slow ? 1200 : ordinal !== 1 ? 130 : fault === "lost" ? 5000 : fault === "delayed" ? 3300 : fault === "arriving" ? 2617 : 1149);
        return [{ run, machine: 0, ordinal, sequence: ordinal, online: 16, stopped: false, saturated: false, peakLag: 0 }];
      },
      pulse: async () => ({ run, machine: 0, sequence: 1, online: 0, stopped: true, ended: true, saturated: false, failure: "drained" })
    };
    voice.browser = { async step(key, action, config) {
      assert.equal(busy, false, action + " beside another voice call");
      busy = true;
      if (action === "join") {
        assert.equal(generator, "idle");
        assert.equal(prep.length, window - first);
        const firstPair = !joined;
        await wait(fault === "timeout" ? 4600 : 1200);
        joined = Math.min(4, joined + 2);
        late = fault === "waiting" || fault === "caught" && prep.length === 2 || fault === "brim" && prep.length < 10 ? 1 : 0;
        busy = false;
        return { until: deadline, cut: 0, result: { joined: firstPair && fault === "skipped" ? 4 : joined,
          late: fault === "count" ? joined + 1 : late } };
      }
      const opening = action === "renew" && !begun;
      if (opening) {
        assert.equal(config.lagMs, Math.max(0, Date.now() - due));
        due = Date.now() + 2000;
        prep.push(config.lagMs);
        if (joined !== 4 || late) {
          await wait(549);
          busy = false;
          if (fault === "prepare") return null;
          return { until: deadline, cut: 0, result: true };
        }
        begun = Date.now();
        if (fault === "refused") {
          await wait(210);
          throw new Error("Voice refused");
        }
      }
      if (action === "begin") {
        assert.ok(open, "begin before every browser is attached");
        first = window;
        dispatch = Date.now();
        due = Date.now() + 2000;
        if (fault === "begin") {
          await wait(60);
          throw new Error("Voice refused");
        }
      }
      if (action === "renew" && !opening) {
        renewals.push(config.lagMs);
        if (burst() && fault === "hold-refused") throw new Error("Voice refused");
      }
      if (action === "sample") {
        samples.push(Date.now() - changed);
        if (fault === "late") await wait(1600);
        if (burst()) assert.equal(lastHeartbeats, 2, "sample before both heartbeats");
        if (samples.length === 8 && !whole) throw new Error("End of trace");
      }
      if (action === "rotate") rotations++;
      if (action === "rotate" || action === "quiet") muted = action === "quiet";
      // Keep the old slow handoff at generator admission. Before then
      // the publishers and each pair have their own five-second windows.
      const fast = holdingTrace || ["arriving", "lost", "delayed"].includes(fault);
      await wait({ begin: fault === "slow" ? 4700 : 2450, sample: holdingTrace ? 127 : 343,
        rotate: holdingTrace ? 156 : rotations > 1 ? 150 : fault === "turn" ? 1500 : 251,
        renew: opening ? (fault === "slow" ? 4700 : fast ? 549 : 3545) :
          burst() && fault === "hold-wait" ? 2600 : fault === "silent" && renewals.length === 1 ? 1500 : 549,
        prime: fault === "silent" ? begun + 6750 - Date.now() : 882, quiet: 156, drain: 156 }[action]);
      busy = false;
      if (action === "drain") return true;
      if (action === "rotate" && fault === action) throw new Error("Rotation failed");
      if (action === "renew" && !opening && fault === "protocol") return null;
      if (["rotate", "prime", "quiet"].includes(action)) changed = Date.now();
      const heard = muted ? 0 : 2;
      const packets = samples.length === 1 ? 8 : samples.length === 2 ? 14 : 9;
      return { until: deadline, cut: lost(), result: action === "sample" ?
        { receivers: 4, matching: heard, expected: heard, lost: packets } : action === "quiet" ? 0 : true };
    } };
    const id = "16-distributed";
    const attempt = runCase(id, file, { protocol, media: voice, reviewed: true, verify() {},
      evidence: { priorReceipt: true, reviewedReserve: true, ownerFeed: true, hazardFeed: true, privateBrowsers: true,
        caseId: id, machines: 1, receivers: 4, inspector: false },
      budget: { policy: "prepaid200", prepaid: true, monitors: 510, maximum, bounds: { tracks: 6 }, owners: ["test"] },
      asks: { copies, repeats, open: minutes => asks.push([window, minutes]), close: () => asks.push("closed"), async finish() {} },
      async attach() { await wait(fault === "slow" ? 5000 : 1439); open = true; return fault !== "absent"; },
      close() { closed = true; },
      reconcile: () => Object.fromEntries([["protocol", run], ["media", media]].map(([side, run]) =>
        [side, { run, fenced: true, remaining: { machines: 0, grants: 0, leases: 0, sessions: 0, tracks: 0 } }])),
      async window(run, start, requested, rows, holding, preparing) {
        window++;
        if (preparing) assert.deepEqual([rows.length, holding, generator], [0, false, "idle"]);
        if (burst()) {
          assert.ok(holding);
          const span = fault === "hold-over" ? 5001 : 3078;
          assert.ok(requested - start <= span);
          await wait(start + span - requested);
        } else await wait(window === 6 ? 215 : 148);
        if (window === 6 && fault === "inspect") throw new Error("Inspection failed");
        const end = Date.now();
        const observed = { http: burst() && fault === "hold-meter" ? 2 : 0 };
        return { end, readings: [{ run, media, start, end, at: end, owner: "test", observed }],
          hazards: { unauthorizedMedia: Number(fault === "inventory" && window === 5 || burst() && fault === "hold-inventory"),
            duplicateOwners: 0, lostSettlements: 0, unboundedQueues: 0,
            shadowWrites: 0, overloadErrors: 0, ordinaryAudioRestarts: 0, leftoverResources: 0 },
          placement: { run, at: end, ready: window >= 7, layout: "distributed", inspect: false, players: 16,
            homes: 2, owners: 2, used: [1, 2].map(home => ({ home, batches: window, picks: burst() && fault === "hold-motion" ? 0 : window })) } };
      }
    }).then(result => whole ? result : "Unexpected pass", error => error.message).then(message => { done = message; });
    // Keep the original trace budget, plus the simulated time spent
    // joining pairs. The operator still cuts preparation off at 30 s.
    for (let i = 0; !done && i < 35000 + (begun ? begun - dispatch : 0) + (whole ? 15000 : 0); i++) {
      t.mock.timers.tick(whole ? 20 : 1);
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.ok(done);
    await attempt;
    // Whatever still runs after the stop shows itself in the next second and a half.
    for (let i = 0; i < 1500; i++) {
      t.mock.timers.tick(1);
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.ok(closed && (whole ? !stops.length : stops.includes(run) && stops.includes(media)));
    return { done, prep, renewals, samples, receipts, beats, asks, generator };
  }
  const twice = windows => Array.from({ length: 2 * windows }, (_, i) => 1 + (i >> 1));
  // The copied inspection, costs, guards and heartbeats took 1078 + 1104 + 1144 + 198 ms
  // after the renewal fell due. Neither a fast nor a slow renewal may race a sample.
  for (const fault of ["hold", "hold-wait"]) {
    const burst = await replay(fault);
    assert.equal(burst.done, "End of trace");
    assert.equal(burst.renewals.length, 8);
    assert.equal(burst.renewals.at(-1), 1078);
    assert.deepEqual(burst.beats, twice(13));
    assert.deepEqual(burst.receipts, burst.beats);
  }
  for (const [fault, reason, sent] of [
    ["hold-over", "Campaign stop window", 7],
    ["hold-meter", "Campaign stop cost-delivery", 7],
    ["hold-inventory", "Campaign stop unauthorizedMedia", 7],
    ["hold-cost", "Campaign stop cost-delivery", 8],
    ["hold-beat", "Heartbeat", 8],
    ["hold-motion", "Invalid motion picks home=1", 8],
    ["hold-refused", "Voice refused", 8]
  ]) {
    const stopped = await replay(fault);
    assert.equal(stopped.done, reason);
    assert.equal(stopped.renewals.length, sent);
    assert.equal(stopped.samples.length, 7);
    assert.deepEqual(stopped.receipts, twice(sent === 7 ? 12 : 13));
    assert.deepEqual(stopped.beats, twice(["hold-beat", "hold-motion"].includes(fault) ? 13 : 12));
  }
  const startup = await replay("complete");
  assert.deepEqual(startup.renewals, [1796, 1678, 1623, 1489, 1434, 1379, 1324, 1417]);
  // The second renewal leaves during the first tone. After its sample it would be 3,083 ms late.
  const silent = await replay("silent");
  assert.deepEqual(silent.renewals, [1796, 1696, 706, 706, 706, 1873, 1818, 1637]);
  // The last preparation renewal leaves with the first window read after every listener has payload. When it waited
  // for that window's cost, heartbeats and the phase command, no start over 4,082 ms could fit.
  const slow = await replay("slow");
  assert.equal(slow.renewals[0], 2951);
  for (const run of [startup, silent, slow]) {
    assert.equal(run.done, "End of trace");
    assert.equal(run.prep.length, 3);
    assert.equal(run.samples.length, 8);
    assert.ok(run.samples.every(ms => ms >= 1600));
    assert.deepEqual(run.receipts, twice(run === slow ? 15 : 13));
    assert.deepEqual(run.beats, run.receipts);
    // Calls may be repeated from the first counted window until the case ends, however it ends.
    assert.deepEqual(run.asks, [[run === slow ? 9 : 8, 15], "closed"]);
  }
  // A case that passes names each connection it lost and every call it sent twice.
  const { cut, tickCopies, callCopies, callRepeats, samples, loss } = (await replay("whole")).done;
  assert.equal(loss.worst, 14);
  assert.equal(loss.final, 9);
  assert.equal(loss.requiresReorderingProof, true);
  assert.equal(loss.review.length, samples - 1);
  assert.deepEqual(loss.review[0], { sample: 2, lost: 14 });
  assert.deepEqual(loss.review.at(-1), { sample: samples, lost: 9 });
  assert.deepEqual([cut, tickCopies.map(copy => copy.ordinal), callCopies, callRepeats],
    [4, [1000], [{ op: "inspect" }], [{ op: "status" }]]);
  // A fast renewal must not send an empty row to the first live observation.
  const arriving = await replay("arriving");
  assert.equal(arriving.done, "End of trace");
  assert.equal(arriving.samples.length, 8);
  assert.deepEqual(arriving.receipts, arriving.beats);
  assert.equal(arriving.renewals[0], 1522);
  for (const [fault, reason] of [["lost", "Generator tick deadline ordinal=1"], ["delayed", "Startup meter deadline"]]) {
    const lost = await replay(fault);
    assert.equal(lost.done, reason);
    assert.deepEqual(lost.renewals, []);
    assert.deepEqual(lost.samples, []);
    assert.deepEqual(lost.receipts, twice(5));
    assert.deepEqual(lost.beats, lost.receipts);
  }
  const caught = await replay("caught");
  assert.equal(caught.done, "End of trace");
  assert.equal(caught.prep.length, 4);
  assert.deepEqual(caught.receipts, twice(14));
  assert.deepEqual(caught.beats, caught.receipts);
  const waiting = await replay("waiting");
  assert.equal(waiting.generator, "idle");
  assert.equal(waiting.done, "Startup meter deadline");
  assert.deepEqual(waiting.samples, []);
  assert.deepEqual(waiting.receipts, waiting.beats);
  // The last packet arrives in time for one more step. That step may not end after the thirty seconds either.
  const brim = await replay("brim");
  assert.equal(brim.generator, "driven");
  assert.equal(brim.done, "Startup meter deadline");
  assert.deepEqual(brim.samples, []);
  // A count above one a page, one that falls or none at all ends the case
  // with the reply that says so.
  for (const [fault, count, samples] of [["excess", 5, 5], ["recount", 0, 2], ["uncounted", undefined, 1]]) {
    const failed = await replay(fault);
    assert.equal(failed.done, "Voice connections cut=" + count);
    assert.equal(failed.samples.length, samples);
  }
  const late = await replay("late");
  assert.equal(late.done, "Expired voice sample window");
  assert.equal(late.samples.length, 1);
  assert.deepEqual(late.renewals, [1796]);
  for (const [fault, done, costs, beats, renewals, generator] of [
    ["absent", "Missing browsers", 2, 2, [], "idle"],
    // A refused voice start or cost stops the case at once. No machine starts after that, or is driven.
    ["begin", "Voice refused", 2, 1, [], "idle"],
    ["cut", "Campaign stop cost-delivery", 2, 1, [], "idle"],
    ["skipped", "Listener admission", 3, 3, [], "idle"],
    ["count", "Listener admission", 3, 3, [], "idle"],
    ["timeout", "Startup meter deadline", 3, 3, [], "idle"],
    ["inventory", "Campaign stop unauthorizedMedia", 4, 4, [], "idle"],
    // The lease refusal arrives at 549 ms, after the heartbeat was sent.
    ["prepare", "Media lease rejected during renew", 3, 3, [], "idle"],
    ["phase", "Phase refused", 5, 4, [], "idle"],
    ["refused", "Voice refused", 5, 4, [], "started"],
    ["rotate", "Rotation failed", 5, 5, [], "driven"],
    ["inspect", "Inspection failed", 5, 5, [], "driven"],
    ["turn", "Late media renewal by 3045 ms", 6, 5, [], "driven"],
    ["media", "Campaign stop cost-delivery", 6, 5, [1796], "driven"],
    ["protocol", "Campaign stop cost-delivery", 6, 5, [1796], "driven"]
  ]) {
    const failed = await replay(fault);
    assert.equal(failed.done, done);
    assert.deepEqual(failed.receipts, twice(costs));
    assert.deepEqual(failed.beats, twice(beats), fault);
    assert.deepEqual(failed.renewals, renewals);
    assert.deepEqual(failed.samples, []);
    assert.equal(failed.generator, generator);
    // No further pair joins on a rejected inventory.
    if (fault === "inventory") assert.equal(failed.prep.length, 2);
  }
});
