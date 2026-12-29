// Combined-tree check of the browser machines. The page's scripts come from
// worker/crowd. No Chrome, provider or network beyond the machine's loopback port.
import test from "node:test";
import assert from "node:assert/strict";
import childProcess, { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { syncBuiltinESMExports } from "node:module";
import { createServer, request } from "node:http";
import { fileURLToPath } from "node:url";
import { prepareBrowsers } from "./campaign-browser.mjs";
import { connect, fleet } from "./phase-live.mjs";

test("regression: an updater inheriting Chrome stderr cannot hold the operator open after browser exit", async t => {
  // The helper keeps the writing end open. Startup errors still reach the operator.
  const chrome = Object.assign(new EventEmitter(), { kill() {}, stderr: new EventEmitter() });
  let exited = false, held = true;
  chrome.stderr.unref = () => { if (exited) held = false; };
  let flags;
  const mock = t.mock.method(childProcess, "spawn", (_, args) => {
    flags = args;
    queueMicrotask(() => {
      chrome.stderr.emit("data", "startup diagnostic");
      exited = true;
      chrome.emit("exit", 7);
    });
    return chrome;
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(prepareBrowsers(1), /exit 7\nstartup diagnostic/);
    assert.equal(held, false);
    assert.equal(flags.includes("--disable-features=UnexportableKeyDeletion"), process.platform === "darwin");
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
});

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

test("regression: a failed audio resume on one fresh browser refuses the whole set before launch", async () => {
  const pages = [], resumed = [], closed = [];
  await assert.rejects(prepareBrowsers(3, async () => {
    const slot = pages.length, page = browser(slot);
    pages.push(page);
    page.send = async (method, params, timeout) => {
      assert.equal(method, "Runtime.evaluate");
      assert.ok(params.userGesture && params.awaitPromise && params.returnByValue);
      assert.equal(timeout, 2000);
      class Audio {
        constructor({ sampleRate }) { Object.assign(this, { sampleRate, state: "running", currentTime: 1 }); }
        async resume() { resumed.push(slot); if (slot === 1) throw new Error("Unavailable"); }
        async close() { closed.push(slot); this.state = "closed"; }
      }
      const probe = Function("location", "AudioContext", "return " + params.expression);
      const value = await probe({ href: "about:blank" }, Audio);
      return { result: { result: { value } } };
    };
    return page;
  }), /audio unavailable/);
  assert.deepEqual(resumed, [0, 1, 2]);
  assert.deepEqual(closed.sort(), [0, 1, 2]);
  assert.ok(pages.every(page => !page.running && !page.opened.length));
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

test("regression: a machine opens its next page while the one before connects, and a page lost there ends them all", async () => {
  // Eight pages in turn took 3.4 of a start's 30 seconds, most of it one network handshake after another.
  const media = "d".repeat(32), stages = [];
  const machine = pages => fleet({ media, clients: [{ run: media, machine: 0, progress: (...row) => stages.push(row),
    claim: async () => ({ run: media, machine: 0, first: 0, end: pages.length, deadline: Date.now() + 60000, until: Date.now() + 20000 }),
    closed: async () => ({ accepted: true }) }] }, pages);
  const pages = [0, 1, 2].map(browser), named = stage => stages.filter(row => row[1] === stage).map(row => row[0]);
  // No handshake is answered before the last page has opened.
  for (const page of pages) {
    const { evaluate } = page;
    page.evaluate = async expression => !(expression.includes("Attached") && !pages[2].opened.length) && evaluate(expression);
  }
  const devices = machine(pages);
  assert.equal(await devices.attach(media, 3), true);
  assert.deepEqual(named("navigate"), [0, 1, 2]);
  assert.deepEqual(named("attached").sort(), [0, 1, 2]);
  await devices.close();

  // The first page goes while the second waits for its paint, then the last one with none behind it.
  for (const gone of [0, 2]) {
    stages.length = 0;
    const lost = [0, 1, 2].map(browser), { evaluate } = lost[gone];
    lost[gone].evaluate = async expression => {
      if (!expression.includes("Attached")) return evaluate(expression);
      if (gone === 2 || lost[1].opened.length) throw new Error("Chrome is gone");
    };
    // The second page's paint shows just as the machine ends. No key may follow.
    let late = false;
    if (!gone) Object.assign(lost[1], { async send() { late = true; }, async evaluate() {
      for (let look = 0; look < 200 && !named("setup-failed").length; look++) await new Promise(resolve => setTimeout(resolve, 10));
      return true;
    } });
    const broken = machine(lost);
    assert.equal(await broken.attach(media, 3), false);
    await assert.rejects(broken.close(), /Unconfirmed browser shutdown/);
    assert.deepEqual(named("setup-failed"), [gone]);
    assert.equal(lost[2].opened.length, gone ? 1 : 0);
    assert.equal(late, false);
    assert.ok(lost.every(page => !page.running));
  }
});

// The provider's end of every connection, by page and lane, and a machine of
// pages that open both of theirs as the page's own script does.
async function tunnels(t, count, answer) {
  const media = "c".repeat(32), far = new Map(), steps = [], stages = [];
  const room = createServer().on("upgrade", (req, socket) => {
    const name = req.url.slice(6) + "/" + req.headers["x-lane"];
    // It never closes its own half because the page has closed the other.
    far.set(name, socket.on("error", () => {}).resume());
    if (answer?.(name, socket) === false) return socket.end("HTTP/1.1 404 Not Found\r\n\r\n");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n" +
      "Sec-WebSocket-Accept: " + "a".repeat(27) + "=\r\n\r\n");
  });
  await new Promise(resolve => room.listen(0, "127.0.0.1", resolve));
  const link = connect({ port: room.address().port, protocol: "a".repeat(32), media, reader: "r".repeat(43), machines: ["m".repeat(43)] });
  Object.assign(link.clients[0], { step: (...row) => { steps.push(row); }, progress: (...row) => stages.push(row),
    claim: async () => ({ run: media, machine: 0, first: 0, end: count, deadline: Date.now() + 60000, until: Date.now() + 20000 }),
    closed: async () => ({ accepted: true }) });
  const pages = Array.from({ length: count }, (_, slot) => {
    const page = { slot, wires: [], joined: false, running: true, async send() {},
      async close() { page.running = false; for (const wire of page.wires) wire?.destroy(); },
      evaluate: async expression => !expression.includes("Attached") || page.joined,
      async open(url) {
        const [, hosts] = /^const hosts = (.*);$/m.exec(await (await fetch(url + "start.js")).text());
        const policy = (await fetch(url)).headers.get("content-security-policy");
        const { host, pathname } = new URL(url), ports = JSON.parse(hosts);
        assert.equal(ports[0], host);
        assert.equal(new Set(ports).size, 2);
        assert.ok(ports.every(port => policy.includes(" ws://" + port)));
        await Promise.all(ports.map((port, lane) => new Promise(resolve => {
          request("http://" + port + pathname + "signal", { headers: { Connection: "Upgrade", Upgrade: "websocket", Origin: "http://" + host,
            "Sec-WebSocket-Key": "e".repeat(22) + "==" } }).on("upgrade", (res, opened) => {
            page.wires[lane] = opened.on("error", () => {});
            resolve();
          }).on("error", resolve).end();
        })));
        await page.used?.();
        page.joined = page.wires.some(Boolean);
      } };
    return page;
  });
  const devices = fleet(link, pages);
  t.after(async () => {
    await devices.close().catch(() => {});
    for (const socket of far.values()) socket.destroy();
    room.close();
  });
  return { far, steps, stages, pages, devices, attach: () => devices.attach(media, count) };
}
const next = socket => new Promise(done => socket.once("data", text => done(String(text))));
async function until(ready) {
  for (let i = 0; i < 400 && !ready(); i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(ready());
}

test("regression: a voice start leaves the direction of its first chunks for each page, and passes every one whole", async t => {
  // The far end answers every chunk, as the voice room does. Each page
  // asks 20 times, so 40 chunks pass and only the first 24 are noted.
  const heard = [], { steps, stages, pages, devices, attach } = await tunnels(t, 2, (name, socket) => {
    socket.on("data", text => socket.write("answer " + text));
  });
  for (const page of pages) page.used = async () => {
    for (const [lane, wire] of page.wires.entries()) for (let i = 0; i < 20; i++) {
      const answer = next(wire);
      wire.write(page.slot + "/" + lane + "/" + i);
      heard.push(await answer);
    }
  };
  assert.equal(await attach(), true);
  await devices.close();
  assert.deepEqual(heard, [0, 1].flatMap(slot => [0, 1].flatMap(lane =>
    Array.from({ length: 20 }, (_, i) => "answer " + slot + "/" + lane + "/" + i))));
  // The second connection carries copies. It leaves no notes of its own.
  assert.deepEqual(steps, [0, 1].flatMap(slot => Array.from({ length: 24 }, (_, i) => [slot, i % 2 ? "received" : "sent"])));
  assert.equal(stages.length, 11);
});

test("regression: a page that has joined outlives one of its connections, and only its last one ends the machine", async t => {
  // Series 55 case 2. The provider ended one page's only connection after 560
  // seconds and the machine closed its eight browsers within 40 milliseconds.
  const { far, stages, pages, devices, attach } = await tunnels(t, 3), lost = () => stages.slice(16);
  assert.equal(await attach(), true);
  assert.equal(stages.length, 16);
  assert.deepEqual([...far.keys()].sort(), ["0/0", "0/1", "1/0", "1/1", "2/0", "2/1"]);
  const gone = [];
  for (const { slot, wires } of pages) for (const [lane, wire] of wires.entries()) wire.once("close", () => gone.push(slot + "/" + lane));
  // Reset in the middle of a frame, closed in good order, and dropped by the page itself.
  const part = next(pages[0].wires[0]);
  far.get("0/0").write(Buffer.from([0x81, 0x7e, 0x02]));
  assert.equal((await part).length, 3);
  far.get("0/0").resetAndDestroy();
  await until(() => lost().length === 1);
  far.get("1/1").end();
  await until(() => lost().length === 2);
  pages[2].wires[0].destroy();
  await until(() => lost().length === 3 && far.get("2/0").readableEnded && gone.length === 3);
  assert.deepEqual(lost(), [[0, "wire-0-reset"], [1, "wire-1-closed"], [2, "wire-0-page"]]);
  assert.deepEqual(gone.sort(), ["0/0", "1/1", "2/0"]);
  assert.ok(pages.every(page => page.running));
  // Every page's other connection still passes both ways.
  for (const [slot, lane] of [[0, 1], [1, 0], [2, 1]]) for (const [from, to] of [[far.get(slot + "/" + lane), pages[slot].wires[lane]],
    [pages[slot].wires[lane], far.get(slot + "/" + lane)]]) {
    const heard = next(to);
    from.write("still here");
    assert.equal(await heard, "still here");
  }
  far.get("1/0").end();
  await until(() => pages.every(page => !page.running));
  assert.deepEqual(lost().slice(3), [[1, "wire-0-closed"], [1, "tunnel-disconnected"]]);
  await devices.close();
});

test("rule: a page joins with either of its connections when the other never opens, and ends its machine without any", async t => {
  const second = stages => stages.filter(([slot, stage]) => slot === 1 && /wire|disconnected|attached/.test(stage)).map(row => row[1]);
  for (const lane of [0, 1]) {
    const { far, stages, pages, devices, attach } = await tunnels(t, 2, name => name !== "1/" + lane);
    assert.equal(await attach(), true);
    assert.deepEqual(second(stages), ["wire-" + lane + "-refused", "attached"]);
    assert.ok(pages.every(page => page.running));
    // It has none to spare.
    far.get("1/" + (1 - lane)).end();
    await until(() => pages.every(page => !page.running));
    assert.deepEqual(second(stages).slice(2), ["wire-" + (1 - lane) + "-closed", "tunnel-disconnected"]);
    await devices.close();
  }
  const { stages, pages, devices, attach } = await tunnels(t, 2, name => name[0] !== "1");
  assert.equal(await attach(), false);
  await assert.rejects(devices.close(), /Unconfirmed browser shutdown/);
  assert.deepEqual(second(stages).sort(), ["tunnel-disconnected", "wire-0-refused", "wire-1-refused"]);
  assert.ok(pages.every(page => !page.running));
});
