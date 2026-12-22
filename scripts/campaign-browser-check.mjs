// One offline browser. A loopback handshake exercises the actual private
// page and user gesture without opening a provider session or a microphone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { runMachine } from "./campaign-browser.mjs";
import { launch } from "../test/browser.mjs";

const controller = new AbortController();
const stages = [];
let page, attached = false, connected = false, exited = false, reported = false;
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
const host = runMachine(local, 1, controller.signal, async options => {
  page = await launch(options);
  const { close, evaluate } = page;
  page.evaluate = async expression => {
    const result = await evaluate(expression);
    // Regression: displacing Join after readiness used to lose the gesture.
    if (result && expression.includes("button") && !attached) {
      await evaluate('document.body.prepend("Private voice fixture ")');
      assert.ok(await evaluate('document.querySelector("button").getBoundingClientRect().left > 20'));
      await evaluate('document.querySelector("button").click()');
      assert.equal(await evaluate('document.querySelector("button").disabled'), false);
    }
    if (result && expression === 'document.title === "Attached"') attached = true;
    return result;
  };
  page.close = async force => { await close(force); exited = true; };
  return page;
});
const deadline = Date.now() + 15000;
try {
  while (!connected && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50));
    if (attached) connected = await page.evaluate('document.title === "Attached" && navigator.userActivation.hasBeenActive');
  }
  assert.ok(connected);
  assert.deepEqual(page.logs, []);
} finally {
  controller.abort();
  await host;
}
assert.ok(reported);
assert.deepEqual(stages, [[null, "claim"], [0, "launch"], [0, "navigate"], [0, "button"],
  [0, "gesture"], [0, "tunnel"], [0, "attached"]]);
process.stdout.write("Passed private browser attachment, activation and confirmed exit on loopback.\n");
