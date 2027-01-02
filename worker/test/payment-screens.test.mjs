import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";
import { setImmediate as flush } from "node:timers/promises";

// Offline fixtures only. The TV response is the existing browser suite's sample.
const station = {"bolt11": "lnbc2100n1p4vzq52pp50dsaw0kxfc0urmtzl7ezwv4qemxs8ufx98cyjjsj9wkz7l3l7afsdpltfshqgpg2c69v2f6ypqkzun0dcsykmm9de5kwgpdyppxjarrda5kugzzv4skx6qcqzzsxqzuysp535fyv3fcdnf59stpn82fd6mypgd245r8n9zg6mcnx90a8ws68v2s9qxpqysgqxj432mzxnppe93v7fqxvs8hav584jgqfejc3mrpagrkheq0ythhse9ldk82lc0p43njn39dcs36m0djafxgug2aa374eczjfm3ew54qqt8zcnh", "sats": 210, "payment_hash": "7b61d73ec64e1fc1ed62ffb22732a0cecd03f12629f0494a122bac2f7e3ff753"};
const address = "tb1q" + "a".repeat(38);

// Read perfect, square, byte-mode QR symbols directly from the painted pixels, without the encoder or its
// matrix. Only the four ECC-M layouts used below. No camera detection or error correction in this test.
const decode = (canvas, version, left = 20, top = 42, width = 200, ink = version === 13 ? "#0a0c0a" : "#0b0d10") => {
  const [centres, lengths] = {
    5: [[6, 30], [43, 43]],
    7: [[6, 22, 38], [31, 31, 31, 31]],
    13: [[6, 34, 62], [...Array(8).fill(37), 38]],
    14: [[6, 26, 46, 66], [...Array(4).fill(40), ...Array(5).fill(41)]]
  }[version];
  const n = 17 + 4 * version, at = i => Math.floor((i + 4.5) * width / (n + 8));
  const pixel = (x, y) => canvas.pixels[(top + at(y)) * canvas.width + left + at(x)];
  const bit = (x, y) => Number(pixel(x, y) === ink);
  assert.equal(bit(0, 0), 1);
  assert.equal(bit(1, 1), 0);
  let format = 0;
  for (let i = 0; i < 15; i++) format |= (i < 8 ? bit(n - 1 - i, 8) : bit(8, n - 15 + i)) << i;
  const mask = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0].indexOf(format);
  assert.ok(mask >= 0, "intact ECC-M format");
  const near = i => centres.some(c => Math.abs(c - i) <= 2);
  const bits = [];
  for (let col = n - 1, up = true; col > 0; col -= 2, up = !up) {
    if (col === 6) col--;
    for (let row = 0; row < n; row++) for (const x of [col, col - 1]) {
      const y = up ? n - 1 - row : row;
      if (x === 6 || y === 6 || x < 9 && y < 9 || x >= n - 8 && y < 9 || y >= n - 8 && x < 9) continue;
      if (version >= 7 && (x >= n - 11 && y < 6 || y >= n - 11 && x < 6)) continue;
      // The three finder corners have no alignment pattern.
      if (near(x) && near(y) && !(x < 9 && y >= n - 9 || y < 9 && x >= n - 9)) continue;
      const p = x * y, sum = x + y;
      const flip = [sum % 2, y % 2, x % 3, sum % 3, ((y >> 1) + Math.floor(x / 3)) % 2,
        p % 6, (p % 2 + p % 3) % 2, (sum % 2 + p % 3) % 2][mask] === 0;
      bits.push(bit(x, y) ^ flip);
    }
  }
  const blocks = lengths.map(() => []);
  let offset = 0;
  for (let i = 0; i < Math.max(...lengths); i++) for (const [index, length] of lengths.entries()) {
    if (i < length) { blocks[index].push(...bits.slice(offset, offset + 8)); offset += 8; }
  }
  const data = blocks.flat().join("");
  assert.equal(data.slice(0, 4), "0100");
  const start = version < 10 ? 12 : 20, count = parseInt(data.slice(4, start), 2);
  assert.ok(start + count * 8 <= data.length);
  return Array.from({ length: count }, (_, i) => String.fromCharCode(parseInt(data.slice(start + i * 8, start + i * 8 + 8), 2))).join("");
};

// Only rectangles paint QR modules and bitmap letters. Ignore decorative strokes and paths.
const element = () => ({
  listeners: {}, dataset: {}, value: "", children: [], pixels: [], width: 400,
  addEventListener(type, fn) { this.listeners[type] = fn; }, removeEventListener() {},
  append(...children) { this.children.push(...children); }, appendChild(child) { this.append(child); },
  replaceChildren() { this.children = []; }, contains(child) { return this.children.some(c => c === child || c.contains(child)); },
  closest() { return this; }, querySelector() { return {}; }, showModal() { this.open = true; },
  setAttribute(name, value) { this[name] = value; }, removeAttribute(name) { delete this[name]; },
  get childElementCount() { return this.children.length; }, close() { this.open = false; }, focus() {}, blur() {}, scrollIntoView() {}, insertBefore() {},
  getContext() { return this; }, drawImage(source) { this.pixels = source.pixels.slice(); },
  fillRect(x, y, w, h) {
    for (let i = Math.round(y); i < Math.round(y + h); i++)
      for (let j = Math.round(x); j < Math.round(x + w); j++) this.pixels[i * this.width + j] = this.fillStyle;
  },
  save() {}, restore() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
  stroke() {}, arc() {}, translate() {}, scale() {}, bezierCurveTo() {}, setTransform() {}
});

const fixture = () => {
  const nodes = new Map(), copied = [];
  const get = id => { if (!nodes.has(id)) nodes.set(id, element()); return nodes.get(id); };
  let frame, now = 1000000, bolt = station.bolt11;
  const replies = {
    "/donations/invoice": () => ({ request: "order", invoice: { id: "tip", bolt11: bolt, expires: now / 1000 + 60 } }),
    "/donations/onchain": () => ({ address, sats: 231 }),
    "/api/search": () => ({ results: [{ title: "Request", source: "library", sats: station.sats }] }),
    "/api/play": () => station
  };
  const page = createContext({
    document: { getElementById: get, createElement: element, createElementNS: element, body: get("body") }, location: new URL("https://example.test/"),
    navigator: { clipboard: { writeText: async text => { copied.push(text); } } },
    fetch: async path => ({ ok: true, json: replies[new URL(path, "https://example.test").pathname] }),
    Date: { now: () => now }, performance: { now: () => now }, TextEncoder, URLSearchParams, AbortController,
    setTimeout() {}, clearTimeout() {}, requestAnimationFrame(fn) { frame = fn; }, cancelAnimationFrame() {}
  });
  runInContext("window = globalThis", page);
  for (const name of ["qr", "jumbotron-font", "donations", "factory-kiosk-core", "factory-kiosk", "donation-popup",
    "../ooga-chat/ooga-chat-donor", "dsb-tv", "profile-policy", "character-profile"]) {
    runInContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), page, { filename: name });
  }
  const { BL } = page;
  BL.hubModels = { SIGN_GLYPHS: { "?": ["0", "0", "0", "0", "0"] } };
  BL.bananaIcon = { paint() {} };
  BL.donations.useOrigin();
  return { BL, get, copied, draw: () => frame(now), expire() { now += 61000; bolt = "lntbs" + "q".repeat(317); return bolt; } };
};

for (const screen of ["Factory", "Island popup", "Ooga Chat popup"]) test(`${screen} paints and copies the payment service response`, async () => {
  const { BL, get, copied, draw, expire } = fixture(), d = BL.donations;
  const options = { link: () => "https://example.test/", login: () => "", price: () => 0, bananasFor: BL.oogaChatDonor.bananasFor };
  let key, paint, canvas, seen;
  if (screen === "Factory") {
    const flow = BL.factoryKiosk.create({ ...options, real: true, open: () => true, testNetwork: () => "",
      invoice: sats => d.invoice({ sats }), onchain: d.onchain, copy: value => copied.push(value), waitFor: d.waitFor });
    flow.start();
    key = key => flow.key({ key });
    key("Enter");
    paint = () => { flow.update(0); flow.paint(); };
    canvas = flow.canvas;
    seen = flow.seen;
  } else {
    const game = screen === "Ooga Chat popup" ? BL.oogaChatDonor.create({ storage: {}, key: "test" })
      : { state: { handle: "", message: "", recentHandles: [] }, setIdentity() {} };
    const popup = BL.donationPopup.create(game, null, options);
    popup.open();
    key = key => get("donation-popup").listeners.keydown({ key, preventDefault() {}, stopPropagation() {} });
    paint = draw;
    canvas = get("donation-screen");
    seen = popup.seen;
  }
  const amount = value => {
    // Read the white bitmap amount at x=232, y=60 from the payment face.
    for (const [i, digit] of String(value).split("").entries()) {
      const rows = BL.jumbotronFont.glyphOf(digit);
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++)
        assert.equal(canvas.pixels[(60 + 2 * y) * 400 + 232 + 12 * i + 2 * x] === "#f3efe4", !!(rows[y] & 16 >> x), String(value));
    }
  };
  for (const digit of String(station.sats)) key(digit);
  key("Enter"); await flush(); key("Enter"); paint();
  assert.equal(decode(canvas, 14), "lightning:" + station.bolt11.toUpperCase());
  amount(210);
  key("c"); assert.deepEqual(copied, [station.bolt11]);
  key("Escape"); key("o"); await flush(); paint();
  assert.equal(decode(canvas, 5), `bitcoin:${address}?amount=0.00000231`);
  amount(231);
  key("c"); assert.deepEqual(copied, [station.bolt11, address]);
  assert.equal(seen("tip", 100, 231, 131), true);
  paint(); amount(131);
  assert.equal(decode(canvas, 5), `bitcoin:${address}?amount=0.00000131`);
  const replacement = expire();
  paint(); key("c");
  assert.equal(copied.length, 2);
  assert.ok(!canvas.pixels.includes("#0b0d10"), "old QR cleared on expiry");
  key("r"); await flush(); paint();
  assert.equal(decode(canvas, 14), "lightning:" + replacement.toUpperCase());
  key("c"); assert.equal(copied.at(-1), replacement);
});

test("DSB TV shows the station invoice in the QR, wallet, amount and clipboard", async () => {
  const { BL, get, copied } = fixture(), el = name => get("dsb-tv-" + name);
  BL.dsbTv.create({}, {});
  el("query").value = "Request";
  await el("search").listeners.click();
  const results = el("results");
  results.listeners.click({ target: results.children[0].children[1] });
  await flush();
  const qr = el("invoice-qr");
  assert.equal(decode(qr, 13, 0, 0, qr.width), station.bolt11);
  assert.equal(el("invoice-text").value, station.bolt11);
  assert.equal(el("wallet").href, "lightning:" + station.bolt11);
  assert.equal(el("price").textContent, station.sats + " sats - Noderunners Radio");
  await el("copy").listeners.click();
  assert.deepEqual(copied, [station.bolt11]);
  el("cancel-invoice").listeners.click();
  await el("copy").listeners.click();
  assert.equal(el("wallet").href, undefined);
  assert.equal(el("invoice").hidden, true);
  assert.equal(copied.length, 1);
});

test("a player's tip dialog shows each of their addresses in the QR and the text, and copies it", async () => {
  const { BL, get, copied } = fixture();
  const tips = { handle: "grug", lnurl: "a.cave.painter.with.a.long.name.for.a.lightning.address@example.test", onchain: "bc1p" + "q".repeat(58), silent: "sp1q" + "q".repeat(112) };
  const dialog = BL.characterProfile.create({ load: async () => null });
  await dialog.openTips(tips);
  const all = [], walk = node => { if (!node.children) return; all.push(node); node.children.forEach(walk); };
  walk(get("body"));
  const of = name => all.find(node => node.className?.split(" ").includes(name)), canvas = of("profile-qr-code");
  const choices = all.filter(node => node.dataset.method);
  assert.deepEqual(choices.map(node => node.dataset.method), ["lnurl", "onchain", "silent"]);
  for (const [i, [key, scheme, version]] of [["lnurl", "lightning:", 5], ["onchain", "bitcoin:", 5], ["silent", "", 7]].entries()) {
    await choices[i].listeners.click();
    await flush();
    assert.equal(decode(canvas, version, 0, 0, canvas.width, "#0a0c0a"), scheme + tips[key], key);
    assert.equal(of("profile-qr-text").textContent, tips[key]);
    await of("profile-qr-text").listeners.click();
    await of("profile-qr-copy").listeners.click();
    assert.deepEqual(copied.splice(0), [tips[key], tips[key]]);
  }
  assert.match(of("profile-title").textContent, /@grug$/);
});
