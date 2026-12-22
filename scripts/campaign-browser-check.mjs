// One offline browser. A loopback handshake exercises the actual private
// page and user gesture without opening a provider session or a microphone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { browsersReady, prepareBrowsers, runMachine } from "./campaign-browser.mjs";

const controller = new AbortController();
const stages = [];
let attached = false, connected = false, exited = false, reported = false;
const run = "0".repeat(32);
const local = { run, machine: 0,
  progress(slot, stage) { stages.push([slot, stage]); },
  async claim() { return { run, machine: 0, first: 0, end: 1, deadline: Date.now() + 30000, until: Date.now() + 15000 }; },
  async watch() { return { until: Date.now() + 5000 }; },
  tunnel(slot, socket, key) {
    assert.equal(slot, 0);
    const accept = createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n" +
      "Sec-WebSocket-Accept: " + accept + "\r\n\r\n");
  },
  async closed() { reported = exited; return { accepted: true }; }
};
const [page] = await prepareBrowsers(1), blank = await browsersReady([page]);
const { close, evaluate, send } = page;
// Regression: Chrome discards a key while it holds back the first paint. Hide
// the paint record for three looks. No key may leave before the page shows it.
await send("Page.addScriptToEvaluateOnNewDocument", { source: `{
  const read = performance.getEntriesByType.bind(performance);
  let looks = 3;
  performance.getEntriesByType = type => looks-- > 0 ? [] : read(type);
  globalThis.paintShown = () => looks < 0;
  // Series 49 reached every page's broker but no browser opened a peer.
  // Hold Chrome's audio acknowledgement until the tunnel is already open.
  const gate = Promise.withResolvers(), resume = AudioContext.prototype.resume;
  globalThis.audioReady = false;
  globalThis.releaseAudio = gate.resolve;
  AudioContext.prototype.resume = function () {
    globalThis.gesture = navigator.userActivation.isActive;
    return resume.call(this).then(() => {
      globalThis.audioReady = this.state === "running";
      return gate.promise;
    });
  };
  globalThis.WebSocket = class extends WebSocket {
    constructor(...args) {
      super(...args);
      this.addEventListener("open", () => { globalThis.tunnelReady = true; });
    }
  };
}` });
page.send = async (method, ...rest) => {
  if (method === "Input.dispatchKeyEvent") assert.ok(await evaluate("paintShown()"), "A key left before the first paint");
  return send(method, ...rest);
};
page.evaluate = async expression => {
  const result = await evaluate(expression);
  // Regression: displacing Join after readiness used to lose the gesture.
  if (result && expression.includes("button") && !attached) {
    await evaluate('document.body.prepend("Private voice fixture ")');
    assert.ok(await evaluate('document.querySelector("button").getBoundingClientRect().left > 20'));
    await evaluate('document.querySelector("button").click()');
    assert.equal(await evaluate('document.querySelector("button").disabled'), false);
    assert.equal(await evaluate('typeof gesture'), "undefined");
  }
  if (result && expression === 'document.title === "Attached"') attached = true;
  return result;
};
page.close = async force => { await close(force); exited = true; };
const host = runMachine(local, [page], controller.signal);
const deadline = Date.now() + 15000;
try {
  while (!attached && Date.now() < deadline && (!stages.some(([, stage]) => stage === "tunnel") ||
      !await evaluate("globalThis.tunnelReady && globalThis.audioReady"))) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(await evaluate('document.title === "Attached"'), false, "Attachment preceded audio readiness");
  assert.equal(await evaluate("gesture && audioReady && tunnelReady"), true);
  await evaluate("releaseAudio()");
  while (!connected && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50));
    if (attached) connected = await page.evaluate('document.title === "Attached" && navigator.userActivation.hasBeenActive');
  }
  assert.ok(blank && connected);
  assert.equal(await browsersReady([page]), false, "A used browser passed for a fresh one");
  assert.deepEqual(page.logs, []);
} finally {
  controller.abort();
  await host;
}
assert.ok(reported);
assert.deepEqual(stages, [[null, "claim"], [0, "navigate"], [0, "button"],
  [0, "gesture"], [0, "tunnel"], [0, "attached"]]);
process.stdout.write("Passed private browser attachment, activation and confirmed exit on loopback.\n");
