// The operator's clock against services whose true time is known. No network, and nothing sets the machine's clock.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { calibrate, counter, follow } from "./operator-clock.mjs";

// The services' time on the counter, and the ways out and back in milliseconds.
const ahead = 1797908000000.25;
const ask = (sent, out, back) => ({ sent, at: Math.floor(sent + out + ahead), received: sent + out + back });
const trips = [[41, 52], [39, 49], [55, 33], [140, 61], [44, 47], [37, 90]];
const readings = trips.map(([out, back], i) => ask(5000 + 400 * i, out, back));

test("regression: a Mac whose time daemon set it late stamps no window ahead of or far behind the services", () => {
  // Series 41 could not start. The Mac was 190 ms late and its daemon corrects a third of that per fetch.
  let now = 8000;
  const clock = { now: () => Math.floor(now + ahead - 190) }, count = () => now;
  const anchor = calibrate(readings);
  assert.ok(anchor.slack > 0 && anchor.slack <= Math.min(...trips.map(([out, back]) => out + back)) + 2);
  follow(JSON.parse(JSON.stringify(anchor)), clock, count);
  for (now of [8000, 20000.5, 2000000.75]) {
    const behind = now + ahead - clock.now();
    assert.ok(Number.isSafeInteger(clock.now()) && behind >= 33 && behind < 33 + 2, "behind by " + behind);
  }
  // The cold checks after a 30-minute case start a process of their own.
  follow(anchor, { now: () => Math.floor(ahead + 2500000) }, () => 2500000);
  // Every reply finds the operator at or past the stamp it carries, over the quickest way back too.
  for (const [out, back] of [...trips, [1, 33]]) {
    const { at, received } = ask(9000, out, back);
    now = received;
    assert.ok(clock.now() >= at - 1);
  }
});

test("rule: too few, impossible, contradicting, old or distant clock readings set nothing", () => {
  assert.throws(() => calibrate(readings.slice(1)), /Missing clock readings/);
  assert.throws(() => calibrate(), /Missing clock readings/);
  for (const bad of [{ sent: NaN }, { at: 1.5 }, { at: undefined }, { received: 0 }])
    assert.throws(() => calibrate([...readings, { ...readings[0], ...bad }]), /Missing clock readings/);
  // Whole milliseconds from a service next door do not contradict each other. One 100 ms ahead of the rest does.
  calibrate(Array.from({ length: 6 }, (_, i) => ask(5000 + i * .17, .1, .1)));
  assert.throws(() => calibrate([...readings, { ...readings[1], at: readings[1].at + 100 }]), /Contradicting clock readings/);
  const anchor = calibrate(readings), now = () => 0;
  for (const [clock, count] of [[() => Math.floor(ahead + 7000), 6999], [() => Math.floor(ahead + 3607200), 3607200],
    [() => Math.floor(ahead + 8000 + 5100), 8000], [now, 8000]]) {
    const target = { now: clock };
    assert.throws(() => follow(anchor, target, () => count), /Unusable clock reading/);
    assert.equal(target.now, clock);
  }
});

test("rule: another process reads the same counter, so its result holds here", () => {
  const module = new URL("./operator-clock.mjs", import.meta.url).href;
  const before = counter();
  const child = +execFileSync(process.execPath, ["--input-type=module", "-e",
    `import { counter } from ${JSON.stringify(module)}; console.log(counter());`], { encoding: "utf8" });
  const after = counter();
  assert.ok(before < child && child < after);
});
