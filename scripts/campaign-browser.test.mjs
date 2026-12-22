// Combined-tree check of the browser machines. The page's scripts come from
// worker/crowd. No Chrome, provider or network beyond the machine's loopback port.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prepareBrowsers } from "./campaign-browser.mjs";
import { fleet } from "./phase-live.mjs";

// One running Chrome. It answers the driver's own expressions from a page
// whose first paint only shows at the third look, and later ones exit later.
function browser(id) {
  let looks = 0, keys = 0, exit;
  const page = { running: true, opened: [], async open(url) { page.opened.push(url); },
    evaluate: async expression => Function("document", "performance", "return " + expression)(
      { activeElement: { matches: () => true }, title: keys === 2 ? "Attached" : "" },
      { getEntriesByType: () => ++looks > 2 ? [{}] : [] }),
    async send(method) {
      assert.equal(method, "Input.dispatchKeyEvent");
      assert.ok(looks > 2, "Chrome discards a key sent before the first paint");
      keys++;
    },
    close: () => exit ??= new Promise(resolve => setTimeout(resolve, 10 * id)).then(() => { page.running = false; }) };
  return page;
}

test("regression: a start the system holds, or an interrupt, ends the preparation and leaves none running", async () => {
  const opened = [];
  await assert.rejects(prepareBrowsers(16, async () => {
    if (opened.length === 15) throw new Error("Chrome did not start");
    opened.push(browser(opened.length));
    return opened.at(-1);
  }), /did not start/);
  assert.equal(opened.length, 15);
  assert.ok(opened.every(page => !page.running));

  const interrupt = new AbortController(), begun = [];
  await assert.rejects(prepareBrowsers(200, async () => {
    begun.push(browser(begun.length));
    if (begun.length === 3) interrupt.abort();
    return begun.at(-1);
  }, interrupt.signal), { name: "AbortError" });
  assert.equal(begun.length, 3);
  assert.ok(begun.every(page => !page.running));
});

test("regression: the command refuses a bad origin or a missing token before it starts a browser", () => {
  const command = fileURLToPath(new URL("./campaign-browser.mjs", import.meta.url)), run = "0".repeat(32);
  for (const [origin, token] of [["http://machines.invalid", "a".repeat(43)], ["https://machines.invalid", ""]]) {
    const { status, stderr } = spawnSync(process.execPath, [command, origin, run, "0", "1"],
      { encoding: "utf8", env: { ...process.env, CHROME: "/nonexistent", CROWD_MACHINE_TOKEN: token } });
    assert.equal(status, 1);
    assert.doesNotMatch(stderr, /Chrome/);
  }
});

test("regression: a page joins after its first paint, and a machine reports only once its unused browsers have exited", async () => {
  const media = "b".repeat(32), attached = [], receipts = [];
  const four = () => Array.from({ length: 4 }, (_, i) => browser(i));
  const link = browsers => ({ media, clients: [0, 1].map(machine => {
    const own = browsers.slice(2 * machine, 2 * machine + 2);
    return { run: media, machine, progress(slot, stage) { if (stage === "attached") attached.push(slot); },
      claim: async () => ({ run: media, machine, first: 2 * machine, end: 2 * machine + 2,
        deadline: Date.now() + 60000, until: Date.now() + 20000 }),
      async closed() { receipts.push([machine, own.some(page => page.running)]); return { accepted: true }; } };
  }) });
  const browsers = four(), devices = fleet(link(browsers), browsers);
  assert.equal(await devices.attach(media, 4), true);
  assert.deepEqual(attached.sort(), [0, 1, 2, 3]);
  assert.equal(new Set(browsers.flatMap(page => page.opened)).size, 4);
  assert.ok(browsers.every(page => page.opened.length === 1 && page.running));
  await devices.close();
  assert.deepEqual(receipts.splice(0).sort(), [[0, false], [1, false]]);

  // The third browser dies as it opens its page. The fourth never gets one.
  const broken = four(), partial = fleet(link(broken), broken);
  broken[2].open = async () => { throw new Error("Chrome is gone"); };
  assert.equal(await partial.attach(media, 4), false);
  await assert.rejects(partial.close(), /Unconfirmed browser shutdown/);
  assert.equal(broken[3].opened.length, 0);
  assert.deepEqual(receipts.sort(), [[0, false], [1, false]]);
  assert.ok(broken.every(page => !page.running));
});
