// Browser-side profile commands use the current socket's public membership.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("contract: remote profile follows voice consent and revocation without creating a local duel target", () => {
  const calls = [], buttons = new Map(), listeners = [];
  const document = { createElement() {
    return { isConnected: true, append() {}, replaceChildren() {}, setAttribute() {},
      addEventListener(type, fn) { buttons.set(this.className.split(" ").at(-1), this); this.press = fn; } };
  } };
  const row = { id: 42, profile: "bea", zone: "emberden-aquarium", display: "Bea", audio: 1 };
  const rows = new Map([[42, row]]);
  let state = "asked";
  const net = {
    state: { me: { id: 1 }, siteRoster: { rows }, voiceLinks: true }, remotes: new Map(),
    ownCharacter: () => null, subscribe() {}, subscribeRoster(fn) { listeners.push(fn); }, subscribeDuel() {},
    toggleVoiceLink: id => calls.push(["link", id]), voiceLink: () => state
  };
  const dialog = { open(handle, options) { this.handle = handle; this.aside = options.aside; } };
  const BL = { net, characters: { get: () => null }, characterProfile: { create: () => dialog },
    audienceTiles: { profileControls: () => ({ update() {} }) },
    duel: { offered: () => true, challenge: () => assert.fail("remote challenge") },
    voice: { VOLUME_MAX: 2, subscribe() {}, mutedLocally: () => false, volumeOf: () => 1,
      muteLocal: (...args) => calls.push(["mute", ...args]), setVolume: (...args) => calls.push(["volume", ...args]) } };
  runInNewContext(readFileSync(new URL("../../src/js/profile-island.js", import.meta.url), "utf8"),
    { window: { BL }, document, location: { protocol: "file:" } });
  BL.profileOpen("different", { player: 42 });
  assert.equal(dialog.aside, null);
  BL.profileOpen("Bea", { player: 42 });
  assert.ok(dialog.aside);
  const mute = buttons.get("profile-voice-mute"), slider = buttons.get("profile-voice-range");
  const link = buttons.get("profile-link"), duel = buttons.get("profile-duel");
  assert.equal(link.textContent, "Cancel voice link request");
  state = "incoming";
  listeners[0]();
  assert.equal(link.textContent, "Accept voice link");
  assert.equal(duel.hidden, true);
  slider.value = "165";
  for (const b of [mute, slider, link, duel]) b.press();
  assert.deepEqual(calls, [["mute", 42, true], ["volume", 42, 1.65], ["link", 42]]);
  row.audio = 0;
  for (const b of [mute, slider, link]) b.press();
  assert.equal(calls.length, 3, "a stale button cannot issue another command");
  listeners[0]();
  assert.ok(slider.disabled && mute.disabled && link.hidden);
  net.remotes.set(42, { zone: row.zone, display: "Bea" });
  listeners[0]();
  assert.equal(duel.hidden, false);
  assert.equal(slider.disabled, false);
});
