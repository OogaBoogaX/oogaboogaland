// Players met on the island (src/js/character-live.js `meet`): how often a page asks what they published.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const BAKED = JSON.parse(readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8"));
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((done) => setImmediate(done)); };

test("rule: a player met is asked about once while the room stays, again when it returns, and a body that failed is fetched again", async () => {
  const asked = [], subscribers = [], published = new Map([["ann", "a".repeat(64)]]);
  let loads = true, tell = null, poll, stamp = "first";
  const net = { characterRepos: true, room: "connecting" };
  const context = createContext({ setInterval: fn => { poll = fn; }, crypto, TextDecoder, TextEncoder, URLSearchParams, AbortController, AbortSignal, setTimeout: (fn, ms, ...args) => { queueMicrotask(() => fn(...args)); },
    fetch: async (url) => {
      const handles = new URL(url, "https://site.test").searchParams.get("handles");
      if (handles) asked.push(handles);
      return Response.json({ stamp, characters: (handles || "").split(",").filter((h) => published.has(h)).map((handle) => ({ handle, digest: published.get(handle), movements: null, pets: null })) });
    } });
  context.window = context;
  context.BL = { models: { templateFor: () => ({}), forgetBaked() {}, forgetCharacter() {} },
    net: { remotes: new Map(), ownCharacter: () => null, subscribe: (fn) => subscribers.push(fn), subscribeCharacters: (fn) => { tell = fn; } } };
  for (const name of ["math", "contributor-identities", "characters", "character-baked", "character-loads", "character-movements", "equipment-wardrobe"])
    runInContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  context.BL.characterBaked = { ...context.BL.characterBaked, read: async (_pack, _json, own) => {
    if (!loads) throw new Error("no");
    return { ...BAKED, character: { ...BAKED.character, handle: own.handle } };
  } };
  runInContext(readFileSync(new URL("../../src/js/character-live.js", import.meta.url), "utf8"), context);
  const { characters, characterLive } = context.BL;
  const room = async (state) => { net.room = state; for (const fn of subscribers) fn(net); await settle(); };
  const meet = async (...handles) => { for (const h of handles) characterLive.meet(h); await settle(); };
  await room("live");
  await meet("ann", "bob");
  assert.deepEqual(asked, ["ann,bob"]);
  assert.equal(characters.get("ann").digest, published.get("ann"));
  // Their bodies are built anew as they come and go from view.
  for (let i = 0; i < 4; i++) await meet("ann", "bob");
  await poll(); await settle();
  assert.equal(asked.length, 1);
  stamp = "changed";
  await poll(); await settle();
  assert.deepEqual(asked, ["ann,bob", "ann,bob"]);
  await poll(); await settle();
  assert.equal(asked.length, 2);
  // The room tells of a change; a body that will not load leaves the one they had, and is fetched again as they are met.
  loads = false;
  published.set("ann", "b".repeat(64));
  tell([{ handle: "ann", digest: published.get("ann") }]); await settle();
  assert.equal(characters.get("ann").digest, "a".repeat(64));
  loads = true;
  await meet("ann");
  assert.equal(characters.get("ann").digest, published.get("ann"));
  // While the room was away nobody told this page anything.
  published.set("bob", "c".repeat(64));
  await room("connecting"); await room("live");
  await meet("ann", "bob");
  assert.equal(characters.get("bob").digest, published.get("bob"));
  // Chat can open the mixed-case GitHub profile before seeing its first
  // room tile. An open-joining file has the exact lower-case handle.
  published.set("carol", "d".repeat(64));
  characterLive.portrait("CaRol");
  await settle();
  assert.equal(characters.get("carol").handle, "carol");
  assert.equal(characters.get("carol").digest, published.get("carol"));
});
