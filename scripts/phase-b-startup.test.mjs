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
  for (const how of ["--reject-renewal", "--close-page"]) assert.equal(execFileSync(process.execPath,
    ["--no-warnings", script, how], { encoding: "utf8", stdio: "pipe" }), "");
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
    const renewals = [], samples = [], receipts = [], beats = [], stops = [], asks = [];
    let window = 0, rotations = 0, generator = "idle", open = false, begun, busy = false, changed, done, closed = false;
    function lane(id, players, publishers) {
      const plan = { run: id, players, publishers, seed: 1482, deadline, machines: 1,
        maxLagMs: 3000, limit: { micros: 200000000 } };
      let at = 0;
      return { plan, environment: "crowd-staging", config: { media: { scenario: "phase-b", continuous: true } },
        controller: {
          async command(key, action, data) {
            if (action === "stop") stops.push(key);
            if (action === "hold") await wait(127);
            if (action === "status") await wait(window === 3 ? 112 : 101);
            if (action === "heartbeat") {
              assert.equal(data.at, at);
              beats.push(window);
              await wait(window === 3 ? 252 : 211);
            }
            return { plan, started, heartbeatUntil: deadline, reason: null, actual: { micros: 0 }, reserved: { micros: 0 },
              phase: action === "start" || fault === "phase" ? "arrive" : action === "stop" ? "stopped" : action,
              monitor: { samples: window, at, spentMicros: 0, tailMicros: exposure(maximum) } };
          },
          async observe(reading) {
            receipts.push(window);
            if (window === 2 && fault === "cut") return false;
            await wait(window === 3 ? publishers ? 166 : 190 : publishers ? 109 : 145);
            if (window === 3 && fault === (publishers ? "media" : "protocol")) return false;
            at = reading.at;
            return true;
          }
        },
        guard: { async alerts() {
          await wait(window === 3 && publishers ? 113 : 101);
          return { run: id, attempts: 0, until: deadline, cleanupPending: false, lastCostMs: at,
            capMicros: plan.limit.micros, peakMicros: exposure(maximum) };
        } }
      };
    }
    const protocol = lane(run, 16, 0), voice = lane(media, 4, 2);
    protocol.generator = {
      async start() { generator = "started"; await wait(424); return true; },
      async tick(run, machines, ordinal) {
        generator = "driven";
        await wait(ordinal === 1 ? 1149 : 130);
        return [{ run, machine: 0, ordinal, sequence: ordinal, online: 16, stopped: false, saturated: false, peakLag: 0 }];
      }
    };
    voice.browser = { async step(key, action, config) {
      assert.equal(busy, false, action + " beside another voice call");
      busy = true;
      if (action === "begin") {
        assert.ok(open, "begin before every browser is attached");
        begun = Date.now();
        if (fault === "begin" || fault === "refused") {
          await wait(fault === "begin" ? 60 : 210);
          throw new Error("Voice refused");
        }
      }
      if (action === "renew") renewals.push(config.lagMs);
      if (action === "sample") {
        samples.push(Date.now() - changed);
        if (fault === "late") await wait(1600);
        if (samples.length === 8) throw new Error("End of trace");
      }
      if (action === "rotate") rotations++;
      // In series 40 the last listener heard its first sound 6.4 seconds after begin was sent.
      await wait({ begin: fault === "slow" ? 4700 : 3545, sample: 343,
        rotate: rotations > 1 ? 150 : fault === "turn" ? 1500 : 251,
        renew: fault === "silent" && renewals.length === 1 ? 1500 : 549,
        prime: fault === "silent" ? begun + 6750 - Date.now() : 882 }[action]);
      busy = false;
      if (action === "rotate" && fault === action) throw new Error("Rotation failed");
      if (action === "renew" && fault === "protocol") return null;
      if (action === "rotate" || action === "prime") changed = Date.now();
      return { until: deadline, result: action === "sample" ? { receivers: 4, matching: 2, expected: 2 } : true };
    } };
    const id = "16-distributed";
    const attempt = runCase(id, file, { protocol, media: voice, reviewed: true, verify() {},
      evidence: { priorReceipt: true, reviewedReserve: true, ownerFeed: true, hazardFeed: true, privateBrowsers: true,
        caseId: id, machines: 1, receivers: 4, inspector: false },
      budget: { policy: "prepaid200", prepaid: true, monitors: 510, maximum, bounds: { tracks: 6 }, owners: ["test"] },
      asks: { open: minutes => asks.push([window, minutes]), close: () => asks.push("closed") },
      async attach() { await wait(fault === "slow" ? 5000 : 1439); open = true; return fault !== "absent"; },
      close() { closed = true; },
      async window(run, start) {
        window++;
        await wait(window === 3 ? 215 : 148);
        if (window === 3 && fault === "inspect") throw new Error("Inspection failed");
        const end = Date.now();
        return { end, readings: [{ run, media, start, end, at: end, owner: "test", observed: { http: 0 } }],
          hazards: { unauthorizedMedia: 0, duplicateOwners: 0, lostSettlements: 0, unboundedQueues: 0,
            shadowWrites: 0, overloadErrors: 0, ordinaryAudioRestarts: 0, leftoverResources: 0 },
          placement: { run, at: end, ready: window >= 4, layout: "distributed", inspect: false, players: 16,
            homes: 2, owners: 2, used: [1, 2].map(home => ({ home, batches: window, picks: window })) } };
      }
    }).then(() => "Unexpected pass", error => error.message).then(message => { done = message; });
    for (let i = 0; !done && i < 35000; i++) {
      t.mock.timers.tick(1);
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.ok(done);
    await attempt;
    // Whatever still runs after the stop shows itself in the next second and a half.
    for (let i = 0; i < 1500; i++) {
      t.mock.timers.tick(1);
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.ok(closed && stops.includes(run) && stops.includes(media));
    return { done, renewals, samples, receipts, beats, asks, generator };
  }
  const twice = windows => Array.from({ length: 2 * windows }, (_, i) => 1 + (i >> 1));
  const startup = await replay("complete");
  assert.deepEqual(startup.renewals, [1796, 1678, 1623, 1489, 1434, 1379, 1324, 1975]);
  // The second renewal leaves during the first tone. After its sample it would be 3,083 ms late.
  const silent = await replay("silent");
  assert.deepEqual(silent.renewals, [1796, 1696, 706, 706, 706, 1873, 1818, 2195]);
  // The voice start leaves with the first window read after every browser is attached. When it waited
  // for that window's cost, heartbeats and the phase command, no start over 4,082 ms could fit.
  const slow = await replay("slow");
  assert.equal(slow.renewals[0], 2951);
  for (const run of [startup, silent, slow]) {
    assert.equal(run.done, "End of trace");
    assert.equal(run.samples.length, 8);
    assert.ok(run.samples.every(ms => ms >= 1600));
    assert.deepEqual(run.receipts, twice(run === slow ? 12 : 10));
    assert.deepEqual(run.beats, run.receipts);
    // Calls may be repeated from the first counted window until the case ends, however it ends.
    assert.deepEqual(run.asks, [[run === slow ? 6 : 5, 15], "closed"]);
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
    ["phase", "Phase refused", 2, 1, [], "idle"],
    ["refused", "Voice refused", 2, 1, [], "started"],
    ["rotate", "Rotation failed", 2, 2, [], "driven"],
    ["inspect", "Inspection failed", 2, 2, [], "driven"],
    ["turn", "Late media renewal by 3045 ms", 3, 2, [], "driven"],
    ["media", "Campaign stop cost-delivery", 3, 2, [1796], "driven"],
    ["protocol", "Campaign stop cost-delivery", 3, 2, [1796], "driven"]
  ]) {
    const failed = await replay(fault);
    assert.equal(failed.done, done);
    assert.deepEqual(failed.receipts, twice(costs));
    assert.deepEqual(failed.beats, twice(beats));
    assert.deepEqual(failed.renewals, renewals);
    assert.deepEqual(failed.samples, []);
    assert.equal(failed.generator, generator);
  }
});
