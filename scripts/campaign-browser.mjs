// Disposable private media machine. Use one process and one credential per
// approved machine. Only the one-slot loopback tunnels reach each fresh page.
import { createServer, request as loopbackRequest } from "node:http";
import { request } from "node:https";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { launch } from "../test/browser.mjs";

const markup = '<!doctype html><meta charset="utf-8"><title>Private audio fixture</title>' +
  '<button type="button" disabled>Join</button><script type="module" src="start.js"></script>';
const start = `import { browserAgent, WirePair } from "./browser-wire.js";
import { fixtureMedia } from "./media.js";
const button = document.querySelector("button");
button.onclick = async event => {
  if (button.disabled || !event.isTrusted || !navigator.userActivation.isActive) return;
  button.disabled = true;
  const wires = new WirePair(), opened = hosts.map(host => new Promise(resolve => {
    const socket = new WebSocket("ws://" + host + location.pathname + "signal");
    wires.add(socket);
    // One that never opens has left the pair by then.
    socket.onopen = socket.onerror = resolve;
  }));
  let audio;
  wires.addEventListener("close", () => {
    document.title = "Closed";
    if (audio && audio.state !== "closed") audio.close().catch(() => {});
  });
  try {
    // Start only the silent graph on this gesture. The state alone can
    // say running before Chrome has acknowledged resume on every page.
    audio = new AudioContext({ sampleRate: 48000 });
    await Promise.all([...opened, audio.resume()]);
    if (!wires.size || audio.state !== "running") return wires.close();
    browserAgent(wires, (...args) => fixtureMedia(...args, audio));
    document.title = "Attached";
  } catch { wires.close(); }
};
button.disabled = false;
button.focus();`;

export function machineClient(origin, run, machine, token) {
  const url = new URL(origin);
  if (url.origin !== origin || url.protocol !== "https:" || !/^[0-9a-f]{32}$/.test(run) ||
      !Number.isInteger(machine) || machine < 0 || machine >= 200 || !/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new Error("Invalid private media host");
  return transport(origin, run, machine, token, request);
}

// The private operations host can also tunnel through a Wrangler service
// binding on its own loopback port. No external HTTP target is accepted.
export function localMachineClient(port, run, machine, token) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid loopback port");
  machineClient("https://private.invalid", run, machine, token);
  return transport("http://127.0.0.1:" + port, run, machine, token, loopbackRequest);
}

// A machine's lease ends in the future, at most thirty seconds ahead and never past its claim.
export const leased = (until, deadline, now = Date.now()) =>
  Number.isSafeInteger(until) && until > now && until <= now + 30000 && until <= deadline;

function transport(origin, run, machine, token, connect) {
  const headers = { authorization: "Bearer " + token, "x-run": run, "x-machine": String(machine) };
  async function read(path, signal = AbortSignal.timeout(2000)) {
    const response = await fetch(origin + path, { method: path === "/closed" ? "POST" : "GET",
      redirect: "error", headers, signal });
    if (!response.ok) throw new Error("Host request denied");
    return response.json();
  }
  return { run, machine, probe: () => read("/probe"), claim: () => read("/claim"), watch: signal => read("/watch", signal), closed: () => read("/closed"),
    // Tell the caller how a connection ended: never opened, broken or closed.
    tunnel(slot, lane, client, key, stop, step) {
      // Forward only the handshake key. No cookies, browser origin or control
      // credentials cross into a media page. Chrome verifies the response.
      const req = connect(origin + "/peer/" + slot, { headers: { ...headers, "x-lane": String(lane),
        Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": key } });
      const timer = setTimeout(() => req.destroy(), 8000);
      req.once("error", () => stop("refused"));
      req.once("response", res => { res.destroy(); stop("refused"); });
      client.once("close", () => req.destroy());
      req.once("upgrade", (res, upstream, head) => {
        clearTimeout(timer);
        const accept = res.headers["sec-websocket-accept"];
        if (client.destroyed || res.statusCode !== 101 || !/^[a-zA-Z0-9+/]{27}=$/.test(accept)) {
          upstream.destroy();
          stop("refused");
          return;
        }
        upstream.on("error", () => stop("reset")).once("close", () => stop("closed"));
        client.once("close", () => upstream.destroy());
        client.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n" +
          "Sec-WebSocket-Accept: " + accept + "\r\n\r\n");
        if (head.length) client.write(head);
        client.pipe(upstream).pipe(client);
        if (step) {
          client.on("data", () => step("sent"));
          upstream.on("data", () => step("received"));
        }
      });
      req.once("close", () => clearTimeout(timer));
      req.end();
    } };
}

// Run on the initial blank document only. Chrome can already report running
// while resume is still waiting for the system sound service.
async function probeAudio() {
  if (location.href !== "about:blank") return false;
  const audio = new AudioContext({ sampleRate: 48000 });
  try {
    await audio.resume();
    while (audio.state === "running" && audio.currentTime === 0) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    return audio.state === "running" && audio.sampleRate === 48000 && audio.currentTime > 0;
  } catch { return false; }
  finally { await audio.close(); }
}

// Start every browser before a case is reserved, granted or launched. macOS
// can hold a program's start while it scans the application, for longer than
// the driver allows, and there is no page yet to report it.
export async function prepareBrowsers(count, openBrowser = launch, signal) {
  if (!Number.isInteger(count) || count < 1 || count > 200) throw new Error("Invalid local browser ceiling");
  const browsers = [];
  try {
    while (browsers.length < count) {
      signal?.throwIfAborted();
      browsers.push(await openBrowser({ w: 400, h: 300, perf: true }));
    }
    signal?.throwIfAborted();
    if (!await browsersReady(browsers)) throw new Error("Browser audio unavailable");
    signal?.throwIfAborted();
    return browsers;
  } catch (error) {
    await Promise.all(browsers.map(page => page.close(true)));
    throw error;
  }
}

// A prepared browser that has gone, has opened a page before or is listed
// twice cannot stand in for a fresh one. Nor can one without sound. A Mac's
// sound service can stop answering minutes after the browsers started, so
// ask again right before the reservation. Two seconds bound each answer.
export async function browsersReady(browsers) {
  if (new Set(browsers).size !== browsers.length) return false;
  const expression = "(" + probeAudio + ")()";
  try {
    const replies = await Promise.all(browsers.map(page => page.send("Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true, userGesture: true }, 2000)));
    return replies.every(reply => reply.result?.result?.value === true);
  } catch { return false; }
}

// The machine owns every browser handed to it, one per slot, from the claim
// to the receipt. It starts none of its own.
export async function runMachine(client, browsers, signal) {
  if (!browsers.length || browsers.length > 200 || signal.aborted)
    throw new Error("Invalid local browser ceiling");
  const files = new Map([["", markup]]);
  for (const file of ["browser-wire.js", "media.js", "syllables.js", "matrix.js"])
    files.set(file, readFileSync(new URL("../worker/crowd/" + file, import.meta.url)));
  // Report only synthetic slots and fixed stages. Browser errors can include
  // local URLs, profile paths and the one-use nonce.
  const progress = (slot, stage) => client.progress?.(slot, stage);
  progress(null, "claim");
  const claim = await client.claim(), slots = [new Map(), new Map()], pipes = new Set();
  // How many of each page's connections have not ended.
  const open = new Map(), bases = [];
  let expired, poll, stopped = false, end, pending = null;
  const done = new Promise(resolve => { end = resolve; });
  // The WebSocket protocol allows one connecting socket at a time to an
  // address and port. With a port each, a page opens both in the time of one.
  const servers = slots.map((_, lane) => createServer((req, res) => {
    if (req.url === "/favicon.ico") { res.writeHead(204).end(); return; }
    const path = req.url.split("/");
    if (req.headers.host !== bases[0] || req.method !== "GET" || path.length !== 3 ||
        !slots[0].has(path[1]) || !files.has(path[2])) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "Content-Type": path[2] ? "text/javascript" : "text/html", "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer", "Permissions-Policy": "microphone=(), camera=()",
      "Content-Security-Policy": "default-src 'none'; script-src 'self'; connect-src ws://" + bases.join(" ws://") });
    res.end(files.get(path[2]));
  }).on("upgrade", (...args) => connected(lane, ...args)));
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(expired);
    clearTimeout(poll);
    for (const pipe of pipes) pipe.destroy();
    for (const page of browsers) void page.close(true);
    end();
  }
  function lost(slot, stage) {
    if (stopped) return;
    stop();
    progress(slot, stage);
  }
  function arm(until) {
    const now = Date.now();
    if (!leased(until, claim.deadline, now)) throw new Error("Invalid host heartbeat");
    clearTimeout(expired);
    expired = setTimeout(() => lost(null, "lease-expired"), until - now);
    poll = setTimeout(async () => {
      try {
        const status = await client.watch();
        if (!stopped) arm(status.until);
      } catch { lost(null, "watch-failed"); }
    }, Math.min(4000, Math.max(500, until - now - 3000)));
  }
  function connected(lane, req, socket, head) {
    const path = req.url.split("/"), slot = slots[lane].get(path[1]), key = req.headers["sec-websocket-key"];
    if (stopped || req.headers.host !== bases[lane] || req.headers.origin !== "http://" + bases[0] ||
        path.length !== 3 || path[2] !== "signal" || slot === undefined || head.length ||
        !/^[a-zA-Z0-9+/]{22}==$/.test(key)) { socket.destroy(); return; }
    slots[lane].delete(path[1]);
    pipes.add(socket);
    // A page opens and goes on with its other connection. Nothing replaces
    // the lost one. Without another the machine ends.
    const ended = (how, stage) => {
      if (stopped || !pipes.delete(socket)) return;
      socket.destroy();
      progress(slot, "wire-" + lane + "-" + how);
      open.set(slot, open.get(slot) - 1);
      if (!open.get(slot)) lost(slot, stage);
    };
    // Note a page that ends its half first, before the far half follows it.
    const disconnected = () => ended("page", "page-disconnected");
    socket.on("error", disconnected).once("end", disconnected).once("close", disconnected);
    if (!lane) progress(slot, "tunnel");
    // A voice start has one total and many steps, any of which can wait at
    // the provider. Note the direction of the first few chunks on the first
    // connection, no more. The second carries the same ones.
    let steps = 0;
    client.tunnel(slot, lane, socket, key, how => ended(how, "tunnel-disconnected"),
      lane ? null : way => { if (steps++ < 24) client.step?.(slot, way); });
  }
  signal.addEventListener("abort", stop, { once: true });
  try {
    if (signal.aborted || claim.run !== client.run || claim.machine !== client.machine ||
        !Number.isInteger(claim.first) || claim.first < 0 || !Number.isInteger(claim.end) ||
        claim.end > 200 || claim.first >= claim.end || claim.end - claim.first > browsers.length ||
        !Number.isSafeInteger(claim.deadline)) throw new Error("Invalid browser assignment");
    arm(claim.until);
    for (const server of servers) {
      await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
      bases.push("127.0.0.1:" + server.address().port);
    }
    files.set("start.js", "const hosts = " + JSON.stringify(bases) + ";\n" + start);
    const joining = [];
    for (let slot = claim.first; slot < claim.end && !stopped; slot++) {
      pending = slot;
      const nonce = randomBytes(24).toString("hex"), page = browsers[slot - claim.first];
      for (const lane of slots) lane.set(nonce, slot);
      open.set(slot, slots.length);
      progress(slot, "navigate");
      await page.open("http://" + bases[0] + "/" + nonce + "/");
      const ready = async expression => {
        const deadline = Date.now() + 10000;
        while (!stopped && Date.now() < deadline) {
          // A neighbour can end the machine while this page answers.
          if (await page.evaluate(expression) && !stopped) return;
          await wait(50);
        }
        throw new Error("Browser unavailable");
      };
      // Chrome discards a key or click while it still holds back the first
      // paint, and the sender is not told. Wait for the page's own record.
      progress(slot, "button");
      await ready('document.activeElement?.matches("button:enabled") === true && ' +
        'performance.getEntriesByType("paint").length > 0');
      // One native Space press on the focused Join button. A pointer aimed
      // at a fixed pixel can miss while a fresh page is laying out.
      progress(slot, "gesture");
      const space = { key: " ", code: "Space", windowsVirtualKeyCode: 32 };
      await page.send("Input.dispatchKeyEvent", { ...space, type: "rawKeyDown" });
      await page.send("Input.dispatchKeyEvent", { ...space, type: "keyUp" });
      // What is left is the tunnel's handshake over the network. The next
      // page opens beside it: 16 pages in turn took a whole meter window more.
      const attached = ready('document.title === "Attached"').then(() => {
        progress(slot, "attached");
        client.attached?.(slot);
      });
      attached.catch(() => lost(slot, "setup-failed"));
      joining.push(attached);
    }
    await Promise.all(joining);
    await done;
  } catch (error) {
    lost(pending, "setup-failed");
    throw error;
  } finally {
    stop();
    signal.removeEventListener("abort", stop);
    for (const server of servers) {
      server.close();
      server.closeAllConnections();
    }
    // close(true) waits for process exit. Never return a zero receipt when
    // exit is uncertain, including a hung machine or interrupted launcher.
    await Promise.all(browsers.map(page => page.close(true)));
    const deadline = Date.now() + 5000;
    let accepted = false;
    do {
      try { accepted = (await client.closed()).accepted === true; } catch { /* bounded retry */ }
      if (!accepted) await wait(200);
    } while (!accepted && Date.now() < deadline);
    if (!accepted) throw new Error("No independent browser shutdown receipt");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [origin, run, machine, ceiling, ...extra] = process.argv.slice(2);
  const token = process.env.CROWD_MACHINE_TOKEN;
  delete process.env.CROWD_MACHINE_TOKEN;
  if (extra.length || !/^(0|[1-9]\d?|1\d\d)$/.test(machine)) throw new Error("Expected origin, run, machine and ceiling");
  const client = machineClient(origin, run, +machine, token), controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  process.once("SIGTERM", () => controller.abort());
  const browsers = await prepareBrowsers(+ceiling, launch, controller.signal);
  try { await runMachine(client, browsers, controller.signal); }
  finally { await Promise.all(browsers.map(page => page.close(true))); }
}
