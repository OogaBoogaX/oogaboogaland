// Local-only contract for the browser fixtures. Two independent Chrome
// processes exchange complete SDP in memory. No STUN, TURN, SFU or microphone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../test/browser.mjs";

const server = createServer((req, res) => {
  if (req.url === "/") return res.end("<!doctype html><button>Start</button>");
  if (!["/media.js", "/syllables.js", "/matrix.js"].includes(req.url)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": "text/javascript" });
  res.end(readFileSync(new URL("../worker/crowd" + req.url, import.meta.url)));
});
const pages = [];
async function device(machine) {
  const page = await launch({ w: 400, h: 300, perf: true });
  pages.push(page);
  await page.open("http://127.0.0.1:" + server.address().port + "/");
  const until = Date.now() + 5000;
  while (!await page.evaluate('!!document.querySelector("button")')) {
    assert.ok(Date.now() < until);
    await wait(50);
  }
  await page.click(20, 15);
  assert.ok(await page.evaluate(`(async () => {
    window.fixture = (await import("/media.js")).fixtureMedia;
    window.controller = new AbortController();
    window.budget = { take: () => true, signal: controller.signal };
    window.broker = { protocol: "isolated-sfu-v1", environment: "crowd-staging",
      begin: async () => true, close() {}, ready: async () => true, renew: async () => true };
    window.lease = { run: "e".repeat(32), machine: ${machine}, serial: 1, until: Date.now() + 18000 };
    return navigator.userActivation.hasBeenActive;
  })()`));
}

async function wire(slot) {
  const a = pages[slot], b = pages[1 - slot];
  const offer = await a.evaluate(`new Promise(resolve => {
    window.tx = fixture(lease, budget, ${slot}, { publish: true, listen: [], speech: true, continuous: true,
      reserve: { micros: 1 }, broker: { ...broker, publish: k => new Promise(done => {
        window.answer = sdp => done({ ...k, sdp });
        resolve({ sdp: k.sdp, mid: k.mid });
      }) } });
    tx.then(call => { if (!call) resolve(null); });
  })`);
  assert.ok(offer);
  // Signaling may finish before any inbound RTP appears. Keep the answer
  // back so the receiver has a negotiated track but cannot receive a packet.
  const sdp = await b.evaluate(`(async () => {
    let answer;
    const ready = new Promise(resolve => { answer = resolve; });
    window.rx = await fixture(lease, budget, ${1 - slot}, { publish: false, listen: [${slot}], continuous: true,
      reserve: { micros: 1 }, broker: { ...broker,
        pull: async k => ({ ...k, sdp: ${JSON.stringify(offer.sdp)}, mids: [${JSON.stringify(offer.mid)}] }),
        accept: async k => { answer(k.sdp); return true; } } });
    if (!rx) throw Error("Receiver failed");
    window.subscribed = false;
    window.negotiated = rx.subscribe(true);
    window.joined = negotiated.then(ok => ok && rx.prime()).then(ok => window.subscribed = ok);
    return Promise.race([ready, joined.then(() => null)]);
  })()`);
  assert.ok(sdp);
  assert.ok(await b.evaluate(`(async () => await negotiated && rx.prepare() &&
    await rx.renew({ ...lease, serial: 2, until: lease.until + 1000 }, budget))()`),
    "the first renewal must finish while the sender is still waiting for the answer");
  assert.equal(await b.evaluate("subscribed"), false, "negotiation alone cannot certify RTP readiness");
  assert.ok(await a.evaluate(`(async () => {
    answer(${JSON.stringify(sdp)});
    window.sender = await tx;
    return sender && await sender.subscribe();
  })()`));
  assert.ok(await b.evaluate("joined"));
  assert.ok(await b.evaluate("rx.rtpBytes()") > 0, "a silent publisher must already have an inbound counter");
}

// A small group's listener connects first, by its own offer and without a
// track. The other device stands in for the provider. It answers that offer
// and later offers a sound over the same connection.
async function join(slot) {
  const a = pages[slot], b = pages[1 - slot];
  const offer = await b.evaluate(`new Promise(resolve => {
    window.asked = Promise.withResolvers();
    window.replied = Promise.withResolvers();
    window.early = fixture(lease, budget, ${1 - slot}, { publish: false, listen: [${slot}], continuous: true, early: true,
      reserve: { micros: 1 }, broker: { ...broker,
        establish: k => new Promise(done => {
          window.answer = sdp => done({ ...k, sdp });
          resolve(k.sdp);
        }),
        pull: k => new Promise(done => {
          window.offered = row => done({ ...k, ...row });
          asked.resolve(true);
        }),
        accept: async k => { replied.resolve(k.sdp); return true; } } });
    early.then(call => { if (!call) resolve(null); });
  })`);
  assert.ok(offer);
  const own = await a.evaluate(`(async () => {
    window.provider = new RTCPeerConnection();
    window.described = async description => {
      await provider.setLocalDescription(description);
      while (provider.iceGatheringState !== "complete") await new Promise(resolve => setTimeout(resolve, 10));
      return provider.localDescription.sdp;
    };
    await provider.setRemoteDescription({ type: "offer", sdp: ${JSON.stringify(offer)} });
    return described(await provider.createAnswer());
  })()`);
  assert.ok(await b.evaluate(`(async () => {
    answer(${JSON.stringify(own)});
    window.early = await early;
    if (!early) return false;
    window.subscribed = early.subscribe(true);
    return Promise.race([asked.promise, subscribed.then(() => false)]);
  })()`), "a listener's own transport must connect before it asks for a track");
  const tracks = await a.evaluate(`(async () => {
    const audio = new AudioContext(), tone = audio.createOscillator(), out = audio.createMediaStreamDestination();
    window.retire = async () => {
      provider.close();
      tone.stop();
      await audio.close();
      return provider.connectionState === "closed" && audio.state === "closed";
    };
    await audio.resume();
    tone.connect(out);
    tone.start();
    const sender = provider.addTransceiver(out.stream.getAudioTracks()[0], { direction: "sendonly" });
    const sdp = await described(await provider.createOffer());
    return { sdp, mids: [sender.mid] };
  })()`);
  const sdp = await b.evaluate(`(offered(${JSON.stringify(tracks)}), Promise.race([replied.promise, subscribed.then(() => null)]))`);
  assert.ok(sdp);
  assert.ok(await a.evaluate(`provider.setRemoteDescription({ type: "answer", sdp: ${JSON.stringify(sdp)} }).then(() => true)`));
  assert.ok(await b.evaluate("(async () => await subscribed && await early.prime())()"), "its track must arrive over that transport");
  assert.ok(await a.evaluate("retire()"));
}

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
try {
  for (const n of [0, 1]) await device(n);
  await join(0);
  for (const n of [0, 1]) await wire(n);
  for (const active of [0, 1, -1]) {
    for (const [i, page] of pages.entries()) assert.ok(await page.evaluate("sender.speak(" + (i === active) + ")"));
    await wait(1600);
    for (const [i, page] of pages.entries()) {
      const wanted = 1 - i === active ? [active] : [];
      const row = await page.evaluate(`(async () => ({
        ...rx.sample(${JSON.stringify(wanted)}), bytes: await rx.rtpBytes()
      }))()`);
      assert.equal(row.matching, wanted.length);
      assert.equal(row.wrong + row.unexpected + row.missing, 0);
      assert.ok(row.bytes > 0);
    }
    if (active === 0) for (const page of pages) assert.ok(await page.evaluate(`(async () => {
      const calls = [sender, rx];
      if (!calls.every(c => c.prepare())) return false;
      lease = { ...lease, serial: 3, until: Date.now() + 22000 };
      return (await Promise.all(calls.map(c => c.renew(lease, budget)))).every(Boolean);
    })()`));
  }
  for (const [n, p] of pages.entries()) assert.ok(await p.evaluate(
    `controller.abort(); [sender, rx${n ? ", early" : ""}].every(c => c.sample([]) === null)`));
} finally {
  await Promise.all(pages.map(p => p.close(true)));
  server.close();
  server.closeAllConnections();
}
console.log("Passed two local WebRTC devices, a listener that connects first, speaker rotation, lease renewal, silence and shutdown.");
