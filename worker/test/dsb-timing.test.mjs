import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createDetector } from "../src/dsb-beat.js";
import { handleDsbTiming, createStation } from "../src/dsb-timing.js";

// Synthetic MPEG-1 side information only. No recording or compressed samples.
function frames(bpm, count = 460) {
  const bytes = new Uint8Array(count * 627);
  for (let i = 0; i < count; i++) {
    const base = i * 627;
    bytes.set([255, 251, 178, 100], base);
    const gain = bpm ? Math.round(160 + 25 * Math.cos(2 * Math.PI * i * 1152 / 44100 * bpm / 60)) : 160;
    bytes[base + 6] = 4;
    bytes[base + 9] = gain >> 1;
    bytes[base + 10] = gain << 7;
  }
  return bytes;
}
function feed(d, bytes) {
  for (let i = 0; i < bytes.length; i += 631) d.push(bytes.subarray(i, i + 631), i / 24);
}

test("fragmented MP3 frames find a pulse across tempos and lose lock without new evidence", () => {
  for (const bpm of [0, 90, 108, 128, 145, 160, 176, 188]) {
    const d = createDetector();
    d.push(Uint8Array.of(0, 255, 251, 0, 7), 0);
    feed(d, frames(bpm));
    const grid = d.read(12000);
    if (!bpm) assert.equal(grid, null);
    else {
      assert.ok(Math.abs(60000 / grid.period - bpm) <= 1);
      assert.ok(grid.strength > 0 && grid.strength <= 1);
      assert.equal(d.read(18000), null);
    }
  }
});

test("paired subdivisions keep the same downbeat through successive measurements", () => {
  const d = createDetector(), data = frames(200, 800);
  let previous, updates = 0;
  for (let i = 0; i < data.length; i += 627) {
    const now = i / 24;
    d.push(data.subarray(i, i + 627), now);
    const grid = d.read(now);
    if (!grid || grid === previous) continue;
    assert.ok(Math.abs(grid.period - 600) < 5);
    if (previous) {
      const expected = previous.at + (grid.beat - previous.beat) * previous.period;
      assert.ok(Math.abs(grid.at - expected) < 40);
    }
    updates++;
    previous = grid;
  }
  assert.ok(updates > 10);
});

test("a sub-watchdog stream gap discards stale phase and reacquires a current beat", () => {
  const data = frames(128, 1000), frameMs = 1152 * 1000 / 44100;
  for (const gap of [2000, 7000]) {
    const d = createDetector();
    for (let i = 0; i < 460; i++) d.push(data.subarray(i * 627, (i + 1) * 627), i * frameMs);
    assert.ok(d.read(459 * frameMs));
    const restart = 460 * frameMs + gap;
    d.push(data.subarray(460 * 627, 461 * 627), restart);
    assert.equal(d.read(restart), null, "do not publish a grid spanning the interruption");
    for (let i = 461; i < 1000; i++) d.push(data.subarray(i * 627, (i + 1) * 627), i * frameMs + gap);
    const now = 999 * frameMs + gap, grid = d.read(now);
    assert.ok(grid, "polling listeners recover without reconnecting");
    assert.ok(Math.abs(60000 / grid.period - 128) <= 1);
    assert.ok(Math.abs(now - grid.at) < 1000, "reference is recent, not behind the gap");
  }
});

test("a delayed chunk replaying its samples preserves a locked beat", () => {
  const d = createDetector(), data = frames(128, 600);
  const frameMs = 1152 * 1000 / 44100;
  for (let i = 0; i < 460; i++) d.push(data.subarray(i * 627, (i + 1) * 627), i * frameMs);
  const before = d.read(459 * frameMs);
  const now = 599 * frameMs;
  d.push(data.subarray(460 * 627), now);
  const grid = d.read(now);
  assert.ok(grid && before);
  assert.ok(Math.abs(grid.at - (before.at + (grid.beat - before.beat) * before.period)) < 100);
});

test("timing is same-site, limited and fixed to a single named object with no caller input", async () => {
  let reads = 0;
  const env = { SITE_ORIGIN: "https://example.org", WORLD: { getByName(name) {
    assert.equal(name, "dsb-radio-timing");
    return { radioTiming(...args) { reads++; assert.deepEqual(args, []); return { now: 1, grid: null }; } };
  } } };
  const call = (origin, method = "GET") => handleDsbTiming(new Request("https://example.org/api/dsb/timing?url=https://invalid.example", { method, headers: { origin } }), env);
  assert.equal((await call("https://another.example")).status, 403);
  assert.equal((await call(env.SITE_ORIGIN, "POST")).status, 405);
  const reply = await call(env.SITE_ORIGIN);
  assert.equal(reply.headers.get("cache-control"), "no-store");
  assert.deepEqual(await reply.json(), { now: 1, grid: null });
  env.WORLD_LIMITER = { limit: async () => ({ success: false }) };
  assert.equal((await call(env.SITE_ORIGIN)).status, 429);
  assert.equal(reads, 1);
});

test("two listeners share one fixed station connection which expires when polling stops", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  let stream, calls = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://stream.noderunnersradio.com/stream");
    assert.equal(opts.redirect, "error");
    calls++;
    return new Response(new ReadableStream({ start(c) {
      stream = c;
      opts.signal.addEventListener("abort", () => c.close());
    } }), { headers: { "content-type": "audio/mpeg" } });
  });
  const station = createStation(), data = frames(128);
  assert.equal(station().grid, null);
  for (let i = 0; i < 10; i++) {
    t.mock.timers.tick(1000);
    stream.enqueue(data.subarray(i * 38 * 627, (i + 1) * 38 * 627));
    await new Promise(resolve => setImmediate(resolve));
    if (i % 3 === 0) station();
  }
  const first = station();
  assert.ok(first.grid);
  assert.deepEqual(Object.keys(first.grid).sort(), ["at","beat","measured","period","strength"]);
  assert.deepEqual(station(), first);
  assert.equal(calls, 1);
  t.mock.timers.tick(11000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(station().grid, null);
  assert.equal(calls, 1);
});

test("polling station recovers from a seven-second data gap on the same connection", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  let stream, calls = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls++;
    return new Response(new ReadableStream({ start(c) {
      stream = c;
      opts.signal.addEventListener("abort", () => c.close());
    } }), { headers: { "content-type": "audio/mpeg" } });
  });
  const station = createStation(), data = frames(128, 1000);
  station();
  async function chunk(i) {
    stream.enqueue(data.subarray(i * 38 * 627, (i + 1) * 38 * 627));
    await new Promise(resolve => setImmediate(resolve));
    return station();
  }
  for (let i = 0; i < 10; i++) {
    t.mock.timers.tick(1000);
    await chunk(i);
  }
  assert.ok(station().grid);
  t.mock.timers.tick(7000);
  assert.equal((await chunk(10)).grid, null);
  for (let i = 11; i < 24; i++) {
    t.mock.timers.tick(1000);
    await chunk(i);
  }
  const current = station();
  assert.equal(calls, 1);
  assert.ok(current.grid);
  assert.ok(Math.abs(current.now - current.grid.at) < 1000);
  t.mock.timers.tick(11000);
  await new Promise(resolve => setImmediate(resolve));
});

test("two pages agree on beat and phrase after a late join, reject stale timing and ignore a cancelled reply", async () => {
  const code = readFileSync(new URL("../../src/js/dsb-noderunner.js", import.meta.url), "utf8");
  let now = 100000, requests = 0;
  const page = () => {
    const BL = { dsbModels: {} };
    const fetch = async () => {
      requests++;
      return { ok: true, json: async () => ({ now, grid: { at: 100000, measured: 100000, beat: 18, period: 400, strength: .8 } }) };
    };
    runInNewContext(code, { window: { BL }, fetch, Date: { now: () => now }, AbortController, setTimeout, clearTimeout });
    return BL.dsbNoderunner.createTiming();
  };
  const a = page(), b = page();
  assert.equal(a.update(false, now), null);
  assert.equal(requests, 0);
  a.update(true, now);
  await new Promise(resolve => setImmediate(resolve));
  now += 1800;
  b.update(true, now);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(a.update(true, now).beat, 22.5);
  assert.equal(b.update(true, now).beat, 22.5);
  now += 9000;
  assert.equal(a.update(true, now), null);
  b.update(true, now);
  b.stop();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(b.update(true, now), null);
});
