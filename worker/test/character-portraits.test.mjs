import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { handlePublic, contributorsSnapshot, forgetPublic } from "../chat/src/public.js";
import { routeFixture } from "./routes.mjs";

test("contract: legacy island and Chat URLs keep the embedded fallback without fetching a catalog", async () => {
  const { worker } = routeFixture();
  const env = { OBL: { fetch: () => assert.fail("Chat forwarded a retired request") } };
  for (const prefix of ["/api/characters/", "/api/chat/public/"]) {
    const chat = prefix.includes("/chat/");
    for (const path of [chat ? "characters/catalog" : "catalog", "portraits/" + "a".repeat(64) + "/" + "b".repeat(64) + ".png"]) {
      const url = new URL("https://example.test" + prefix + path + "?baseline=" + "c".repeat(40) + "&engine=island-character-data-v1");
      const read = method => {
        const req = new Request(url, { method });
        return chat ? handlePublic(req, env, url, {}) : worker.fetch(req, env, {});
      };
      const reply = await read("GET");
      assert.equal(reply.status, 404);
      assert.equal(reply.headers.get("cache-control"), "no-store");
      assert.deepEqual(await reply.json(), { error: "catalog_disabled" });
      const head = await read("HEAD");
      assert.equal(head.status, 404); assert.equal(await head.text(), "");
      assert.equal((await read("POST")).status, 405);
    }
  }
});

test("concurrent Chat public reads cannot mix casts across environments", async () => {
  forgetPublic(); let release;
  const first = new Promise((resolve) => { release = resolve; });
  const row = (name) => ({ ok: true, result: { rows: [{ handle: name }], revision: name } });
  const production = { ENVIRONMENT: "production", OBL: { call: () => first } };
  const staging = { ENVIRONMENT: "staging", OBL: { call: async () => row("staging") } };
  const now = Date.now(), fetcher = async () => Response.json({ meta: { org: "OogaBoogaX", schema_version: 3, generated_at: new Date(now).toISOString() }, contributors: [] });
  const waiting = contributorsSnapshot(production, { fetcher, now });
  assert.equal((await contributorsSnapshot(staging, { fetcher, now })).sources.cast.revision, "staging");
  release(row("production"));
  assert.equal((await waiting).sources.cast.revision, "production");
  assert.equal((await contributorsSnapshot(staging, { fetcher, now })).sources.cast.revision, "staging");
});

const portraitClient = () => {
  const clock = { at: 1000000 }, images = [];
  class Image extends EventTarget {
    constructor() { super(); images.push(this); }
    load(width = 640, height = 80) { this.naturalWidth = width; this.naturalHeight = height; this.dispatchEvent(new Event("load")); }
    fail() { this.naturalWidth = 0; this.dispatchEvent(new Event("error")); }
  }
  const canvas = () => {
    const value = { getContext: () => ({ drawImage: (...args) => { value.drawn = args; } }),
      toDataURL: () => `${value.drawn[0].src}:${value.drawn[1]},${value.drawn[2]}` };
    return value;
  };
  const document = new EventTarget();
  document.createElement = canvas;
  const window = { BL: { oogaChatFaces: { cells: { alice: 0, zoe: 1 }, size: 80, columns: 8, fallback: 2 } } };
  const context = { window, document, Image, Date: { now: () => clock.at }, AbortController };
  runInNewContext(readFileSync(new URL("../../src/js/character-fits.js", import.meta.url), "utf8"), context);
  runInNewContext(readFileSync(new URL("../../src/ooga-chat/ooga-chat-portraits.js", import.meta.url), "utf8"), context);
  return { clock, images, canvas, context, document, BL: window.BL, portraits: window.BL.oogaChatPortraits };
};
const drain = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

test("contract: a mounted Chat portrait follows the installed Ooga, a hold and a withdrawal", async () => {
  const { BL, portraits, images, context, clock } = portraitClient();
  let current, publish, paints = 0;
  context.window.navigator = { deviceMemory: 4 };
  runInNewContext(readFileSync(new URL("../../src/js/character-loads.js", import.meta.url), "utf8"), context);
  BL.oogaChatChunks = { load: async group => assert.equal(group, "live") };
  BL.characterLive = { subscribe(fn) { publish = fn; }, portrait() {}, observedRevision: () => current?.revision };
  BL.characters = { get: () => current, traitsFor: handle => handle };
  BL.models = { caveman: name => name };
  BL.characterPortrait = { renderFaceIcon(out, name) { paints++; out.name = name; } };
  const face = () => portraits.canvas("Alice");
  face(); images[0].load();
  const fallback = face();
  let mounted;
  portraits.onChange(() => { mounted = face(); });
  const lane = BL.characterLoads, body = {}, stage = {}, resumed = [];
  BL.characterLive.retire = name => lane.release(name);
  BL.characterLive.revisit = name => resumed.push(name);
  lane.measure(body, { bytes: 1, faces: 1, verts: 1 });
  for (let i = 0; i < lane.stats().limits.bodies; i++) assert.ok(lane.admit("other" + i, body));
  assert.equal(lane.admit("alice", body), false);
  portraits.enable();
  portraits.visible(stage, new Map([[{}, "Alice"]]));
  face(); await drain();
  assert.deepEqual(resumed, ["alice"]);
  clock.at += 5000;
  assert.ok(lane.admit("alice", body), "a slow visible tile outranks an offscreen body");
  const full = {};
  lane.measure(full, { bytes: lane.stats().limits.bytes, faces: 1, verts: 1 });
  portraits.profile("NewProfile");
  clock.at += 5000;
  assert.ok(lane.admit("newprofile", full), "priority predates the first profile request");
  assert.ok(lane.isParked("alice"));
  for (let i = 0; i < 10; i++) portraits.visible(stage, new Map([[{}, "Alice"]]));
  assert.deepEqual(resumed, ["alice"], "an unchanged visible set never retries a parked tile");
  portraits.profile(null);
  assert.deepEqual(resumed, ["alice", "alice"], "closing the profile restores a displaced tile without scrolling");
  assert.ok(lane.admit("alice", body));
  portraits.visible(stage, null);
  portraits.profile("Next");
  assert.ok(lane.admit("next", full), "neither the old tile nor the closed profile is still pinned");
  portraits.profile(null);
  current = { handle: "Alice", revision: "initial" };
  publish("Alice");
  assert.equal(mounted.name, "Alice");
  assert.equal(mounted, face());
  assert.equal(paints, 1);
  const old = mounted;
  current = { handle: "Alice", revision: "replacement" };
  publish("Alice");
  assert.notEqual(mounted, old);
  current = { handle: "Alice", filtered: true };
  publish("Alice");
  assert.equal(paints, 3);
  current = undefined;
  publish("Alice");
  assert.equal(mounted, fallback);
});

test("rule: Chat caches bundled face crops and bounds retries after a sheet fails", () => {
  const f = portraitClient(), face = () => f.portraits.canvas("Alice");
  assert.equal(face(), null);
  f.images[0].fail();
  f.clock.at += 119999;
  for (let i = 0; i < 100; i++) face();
  assert.equal(f.images.length, 1);
  f.clock.at++; face();
  assert.equal(f.images[1].src, "art/ooga-faces.png");
  f.images[1].load();
  assert.equal(face().drawn[0], f.images[1]); assert.equal(face().drawn[1], 0);
  assert.equal(face(), f.portraits.canvas("ALICE"));
  assert.equal(f.portraits.canvas("Zoe").drawn[1], 80);
  assert.equal(f.portraits.canvas("unknown", false), null);
  assert.equal(f.portraits.canvas("unknown").drawn[1], 160);
  assert.equal(f.images.length, 2);
});

test("a stalled contributors body stays inside the HTTP deadline and cannot block later reads", async () => {
  const f = portraitClient(), timers = new Map();
  let serial = 0, requests = 0, stalled = true;
  Object.assign(f.context, {
    setTimeout: (fn, ms) => { const id = ++serial; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => timers.delete(id)
  });
  f.BL.oogaChatConfig = {};
  runInNewContext(readFileSync(new URL("../../src/ooga-chat/ooga-chat-http.js", import.meta.url), "utf8"), f.context);
  const adapter = f.BL.oogaChatHttp.create({ fetch: async (path, init) => {
    requests++; assert.equal(path, "/api/chat/public/contributors");
    return { ok: true, status: 200, headers: { get: () => "application/json" }, json: () => stalled
      ? new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }))
      : Promise.resolve({ cast: [] }) };
  } });
  const first = adapter.contributors(); await drain();
  assert.equal(requests, 1); assert.equal(adapter.pending, 1, "receiving headers does not finish the bounded read");
  assert.equal(timers.size, 1); assert.equal([...timers.values()][0].ms, 8000);
  [...timers.values()][0].fn(); assert.equal(await first, null);
  assert.equal(adapter.pending, 0); assert.equal(timers.size, 0);
  stalled = false;
  assert.deepEqual(await adapter.contributors(), { cast: [] }); assert.equal(requests, 2);
  stalled = true;
  const pending = adapter.contributors(); await drain();
  assert.equal(adapter.pending, 1);
  adapter.dispose(); assert.equal(await pending, null);
  assert.equal(adapter.pending, 0); assert.equal(timers.size, 0);
});

test("rule: Listen paints bundled speaker and account portraits without polling", async () => {
  const f = portraitClient(), { document, BL } = f, timers = new Map(), frames = new Map(), observers = [], drawn = new Map();
  let serial = 0;
  class Element extends EventTarget {
    constructor(tag) { super(); this.tagName = tag; this.children = []; this.dataset = {}; this.attributes = new Map(); this.hidden = false; this.ownerDocument = document; }
    classList = { toggle: (name, on) => {
      const names = new Set((this.className || "").split(" ").filter(Boolean));
      if (on) names.add(name); else names.delete(name);
      this.className = [...names].join(" ");
      return on;
    } };
    append(...children) { for (const child of children) if (child && typeof child === "object") { child.parentElement = this; this.children.push(child); } }
    replaceChildren(...children) { this.children.length = 0; this.append(...children); }
    setAttribute(key, value) { this.attributes.set(key, String(value)); }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    closest() { for (let node = this; node; node = node.parentElement) if (node.hidden) return node; return null; }
    getClientRects() { return this.closest("[hidden]") ? [] : [{}]; }
    contains(node) { return node === this || this.children.some((child) => child.contains(node)); }
    remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this); this.parentElement = null; }
    focus() { document.activeElement = this; }
  }
  document.createElement = (tag) => tag === "canvas" ? f.canvas() : new Element(tag);
  document.createElementNS = (_, tag) => new Element(tag);
  f.context.window = Object.assign(new EventTarget(), { BL });
  document.body = new Element("body"); document.hidden = false;
  Object.assign(f.context, {
    MutationObserver: class {
      constructor(fn) { this.fn = fn; observers.push(this); }
      observe(target) { this.target = target; }
      disconnect() { this.target = null; }
    },
    setInterval: (fn, ms) => { const id = ++serial; timers.set(id, { fn, ms }); return id; }, clearInterval: (id) => timers.delete(id),
    requestAnimationFrame: (fn) => { const id = ++serial; frames.set(id, fn); return id; }, cancelAnimationFrame: (id) => frames.delete(id)
  });
  const render = () => { for (const [id, fn] of [...frames]) { frames.delete(id); fn(); } };
  const noop = () => {};
  BL.signGlyphs = { letter: noop }; BL.oogaChatAuth = { gates: () => ({ joinVoice: false }) }; BL.nativeIcons = { label: (el, text) => { el.textContent = text; } };
  // Exercise the shared footer and volume controls. Only intercept the tiles to observe their cached portraits.
  runInNewContext(readFileSync(new URL("../../src/js/audience-tiles.js", import.meta.url), "utf8"), f.context);
  let starts = 0, stops = 0;
  f.context.window.IntersectionObserver = class {
    observe(target) { starts++; }
    unobserve(target) { stops++; }
    disconnect() { stops++; }
  };
  BL.audienceTiles.create = host => {
    const listener = new Element("li");
    listener.dataset.role = "listener";
    let people = [];
    const paint = (describe) => { for (const person of people) { const tile = {}; describe(person, tile); drawn.set(person.id, tile); } };
    return { draw(list, describe) {
      people = list;
      if (list.length === 1 && list[0].role === "listener") {
        listener.dataset.id = list[0].id;
        host.replaceChildren(listener);
      } else host.replaceChildren();
      paint(describe);
    }, repaint: paint, pop: noop, dispose: noop };
  };
  runInNewContext(readFileSync(new URL("../../src/js/microphone-picker.js", import.meta.url), "utf8"), f.context);
  runInNewContext(readFileSync(new URL("../../src/ooga-chat/ooga-chat-views.js", import.meta.url), "utf8"), f.context);
  const voice = { role: "listener", phase: "idle", talking: [] }, state = {
    mode: "live", boot: { features: {} }, auth: "signed-in", busy: null, device: { online: true }, zone: "main", voice,
    session: { identity: { principal: "listener", participant: "gh:1", display: "Listener", login: "listener" } },
    audience: { version: 1, status: "live", list: [{ id: "gh:2", display: "Alice", role: "speaker", source: "world", character: "Alice", muted: false }] }
  };
  const view = BL.oogaChatViews.chat({ actions: {}, media: { state: voice, available: true, VOLUME_MAX: 2, mutedLocally: () => false, mutedByDuel: () => false, level: () => 0, ownLevel: () => 0, subscribeLevels: () => () => {} },
    reactions: { bars: { mount: noop, refresh: noop }, onPop: () => noop } });
  const panel = new Element("section"); document.body.append(panel); panel.append(view.node);
  view.update(state); await drain(); render();
  f.images.at(-1).load(); render();
  const original = drawn.get("gh:2").face;
  // A listener waiting for a roster row gets the apple by GitHub login alone.
  const apple = { ...state.session.identity, login: "w-s-bitcoin", avatar: "/avatars/listener.png" };
  view.update({ ...state, session: { identity: { ...apple, participant: "gh:3" } } }); render();
  assert.equal(drawn.get("gh:3").face, "art/w-s-bitcoin.png");
  view.update({ ...state, session: { identity: { ...apple, participant: "x:3" } } }); render();
  assert.equal(drawn.get("x:3").face, apple.avatar);
  view.update(state); render();
  assert.ok(original.includes("art/ooga-faces.png"));
  // A participant's avatar must not freeze an already mounted room message.
  runInNewContext(readFileSync(new URL("../../src/js/commons-log.js", import.meta.url), "utf8"), f.context);
  const row = new Element("li"), log = new Element("ol");
  row.querySelector = () => new Element("span");
  row.prepend = el => row.children.unshift(el);
  const line = { login: "Alice", participantId: "gh:2", name: "A", face: "/avatars/2.png" };
  const paint = el => el.replaceChildren(new Element("canvas"));
  BL.commonsLog.decorate(row, line, null, paint);
  const author = row.children[0].children[0], face = author.children[0], avatar = face.children[0];
  log.querySelectorAll = () => [face];
  assert.equal(avatar.src, line.face);
  BL.characters = { ownedBy: () => ({ handle: "Alice" }), get: () => ({}) };
  BL.characterLive = { observedRevision: () => "published" };
  assert.equal(BL.audienceTiles.portraitHandle({ id: "gh:2", login: "Alice" }), "Alice");
  assert.equal(BL.audienceTiles.portraitHandle({ id: "x:2", login: "Alice" }), "");
  BL.commonsLog.repaint(log, paint, "alice");
  assert.equal(face.children[0].tagName, "canvas");
  BL.characterLive.observedRevision = () => undefined;
  BL.commonsLog.repaint(log, paint, "alice");
  assert.equal(face.children[0], avatar);
  assert.equal(row.children[0].children[0], author);
  for (let i = 0; i < 50; i++) view.update(state);
  for (let i = 0; i < 10; i++) {
    const me = { id: "gh:1", role: "listener", display: "Alice", login: "Alice", hand: i % 2 ? "hand" : "" };
    view.update({ ...state, audience: { ...state.audience, version: i + 2, list: [me] } });
    render();
  }
  assert.equal(starts, 1, "new roster versions reuse the same observer for the same listener");
  assert.equal(stops, 0);
  view.update(state); render();
  assert.equal(stops, 1, "a removed tile is no longer observed");
  assert.equal(timers.size, 0);
  view.dispose(); assert.equal(timers.size, 0); assert.equal(frames.size, 0);
  assert.ok(observers.every((observer) => !observer.target));
  document.dispatchEvent(new Event("visibilitychange")); assert.equal(timers.size, 0, "disposed listeners cannot restart polling");
});
