// Shared readings: what every page reads on a timer and finds the same (worn looks, HQ rooms, the moderation stamp, the contribution
// stats, Merge Rock's merges, the casino lobbies), taken from the island's room when it offers them (net.js
// `state.feeds`, worker/src/room-feeds.js) instead of asked of the Worker by each page. The room sends a new reading to
// everyone who asked for its kind lately, so a page's own timer mostly finds one already here and asks for nothing.
//
// `read(kind, age)` resolves to the newest reading when it is under `age` ms old, else asks the room for one. Undefined
// when the room offers none, holds only an older one, fails or says nothing for WAIT_MS: the caller then asks the Worker, as every page did.
// The stats poller can take an unsolicited reading early. Its opener can only read that message, never ask the room.
// A long reading comes gzipped and is opened only when read. `at(data)` is when, on this page's clock, the reading `read`
// gave was taken: one that carries the server's time is that old by now.
(() => {
  "use strict";
  const BL = window.BL;
  const WAIT_MS = 8000;
  const held = new Map(), asking = new Map(), taken = new WeakMap();

  const open = async (reading) => {
    if (reading.z) {
      const bytes = Uint8Array.from(atob(reading.z), (c) => c.charCodeAt(0));
      reading.data = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
      reading.z = "";
    }
    taken.set(reading.data, reading.at);
    return reading.data;
  };
  const settle = (kind) => {
    const ask = asking.get(kind);
    if (!ask) return;
    asking.delete(kind);
    clearTimeout(ask.timer);
    ask.resolve();
  };
  const fresh = (kind, age) => {
    const reading = held.get(kind);
    return reading && Date.now() - reading.at < age ? reading : null;
  };
  const read = async (kind, age) => {
    if (BL.net.state.room !== "live" || !BL.net.state.feeds) return undefined;
    if (!fresh(kind, age)) {
      let ask = asking.get(kind);
      if (!ask) {
        ask = { done: null, resolve: null, timer: setTimeout(settle, WAIT_MS, kind) };
        ask.done = new Promise((resolve) => { ask.resolve = resolve; });
        asking.set(kind, ask);
        BL.net.askFeed(kind);
      }
      await ask.done;
    }
    const reading = fresh(kind, age);
    // A browser that cannot open a gzipped reading asks the Worker.
    return reading && !reading.failed ? open(reading).catch(() => undefined) : undefined;
  };
  BL.net.subscribeFeeds((msg) => {
    if (!msg.no) {
      const reading = { at: Date.now() - msg.age, data: msg.d, z: msg.z || "" };
      held.set(msg.k, reading);
      if (msg.k === "stats" && !asking.has(msg.k) && BL.net.state.room === "live" && BL.net.state.feeds)
        BL.oogatronLive?.sharedStats(reading.at, () => open(reading).catch(() => { reading.failed = true; }));
    }
    settle(msg.k);
  });
  BL.roomFeeds = { read, at: (data) => taken.get(data) };
})();
