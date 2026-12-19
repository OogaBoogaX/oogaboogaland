// Record the Genesis Museum shows' read-aloud clips: every caption of every show (src/js/timechain-genesis-shows*.js)
// said by Kokoro-82M's two voices at about a lecturer's pace, a piece at a time with the lecture's pauses between
// (src/js/lecture-kit.js `PACE`), brought to one loudness and written as MP3 (mono, 24 kHz, 40 kbps) to
// src/media/genesis-voice/<voice>/<show>-<hash>.mp3. An authoring tool, never part of a build: the game gains no
// dependency. The model's runner and the MP3 encoder are installed somewhere outside this repository and found by
// the folder passed in:
//   mkdir ~/genesis-voice-tools && cd ~/genesis-voice-tools && npm install kokoro-js@1.2.1 @breezystack/lamejs@1.2.7
//   node scripts/genesis-voice.mjs --tools ~/genesis-voice-tools            (or GENESIS_VOICE_TOOLS=<folder>)
// The first run downloads the model (onnx-community/Kokoro-82M-v1.0-ONNX, full 32-bit weights, about 330 MB) into that folder.
// A clip already there is kept (its name is the hash of its caption, so a changed caption is a new clip) and a clip
// no caption names any more is deleted; with nothing to say the tools are not needed.
//   --voice george|heart   one voice alone        --only <show>   one show alone (nothing deleted)
//   --force                say them again         --list          write what would be said, and stop
//   --out <folder>         write there instead of src/media/genesis-voice
// `npm run test:unit` (the `genesis voice` check) then says whether every caption has its clip in each voice.
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { EAR, pieces, spoken } from "./genesis-voice-speech.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const VOICES = { george: "bm_george", heart: "af_heart" };
// 40 kbps, not less: under it lamejs resamples 24 kHz to 22.05 kHz, and its resampler leaves the line all but silent
// (every clip made at 32 kbps decoded to a peak of a few steps in 32767). A clip whose frames are not at `RATE` is refused.
// The full 32-bit weights, not the 8-bit ones: those sound grainier and flatter.
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX", DTYPE = "fp32", RATE = 24000, KBPS = 40;
// Each voice's speed (the model's own is 1), slowed to about a lecturer's 135 to 145 words a minute while speaking.
const SPEED = { george: 0.86, heart: 0.74 };
// Silence under `floor` is cut from both ends of each piece, `lead` and `tail` seconds kept (`inner` where another
// piece follows), the line's last tail faded over `fade` and each join over `join`.
const TRIM = { floor: 0.012, lead: 0.03, tail: 0.12, inner: 0.06, fade: 0.03, join: 0.01 };
// Every line is brought to the same loudness, `LUFS` (ITU-R BS.1770 integrated, K-weighted and gated), its loudest
// sample never over `CEILING` of full scale (-1.5 dBFS): one level from line to line, as one speaker's.
const LUFS = -18, CEILING = 0.841;
const FILES = ["timechain-genesis-shows.js", "timechain-genesis-shows-keys.js", "timechain-genesis-shows-cash.js", "timechain-genesis-shows-chain.js"];
const USAGE = "usage: node scripts/genesis-voice.mjs --tools <folder with kokoro-js and @breezystack/lamejs installed> [--voice george|heart] [--only <show>] [--force] [--list] [--out <folder>]";

const fail = (message) => { console.error(message); process.exit(1); };
const args = process.argv.slice(2), VALUED = ["--tools", "--voice", "--only", "--out"], FLAGS = ["--force", "--list"];
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] || ""; };
for (let i = 0; i < args.length; i++) {
  if (VALUED.includes(args[i])) { if (!args[++i]) fail(`${args[i - 1]} needs a value\n${USAGE}`); }
  else if (!FLAGS.includes(args[i])) fail(`Unknown argument "${args[i]}"\n${USAGE}`);
}

// The shows' captions, the engine's `said` clean-up and its clip names, read from the game's own sources (which
// only build their tables until a show is played, so stand-ins for the page are enough).
const captions = () => {
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any });
  const BL = { scene: any, models: any, math: any }, context = { window: { BL }, location: { pathname: "/", protocol: "https:" } };
  for (const file of FILES) runInNewContext(readFileSync(join(root, "src/js", file), "utf8"), context, { filename: file });
  const { SHOWS, VOICE, clipOf, said } = BL.timechainGenesisShows, lines = [];
  if (VOICE.voices.join() !== Object.keys(VOICES).join()) fail(`The engine's voices (${VOICE.voices}) are not this script's (${Object.keys(VOICES)})`);
  for (const [show, script] of Object.entries(SHOWS)) for (const [, text, marks] of script.captions) lines.push({ show, text, marks: marks || null, say: spoken(text, said), name: clipOf("v", show, text).split("/v/")[1] });
  return { shows: SHOWS, lines };
};
// The lecture kit's pace, moods and limits (src/js/lecture-kit.js, read as scripts/lecture-check.mjs reads it), so
// the museum's voices pause as the lecturer does. Between a line's pieces: a sentence's gap, a longer beat before a
// sentence that turns the argument, a shorter one at a colon. A caption's optional third element marks
// how it is said: `m` a mood (a speed of its own, `MOOD`), `p` seconds of silence held before it, `land: true` its
// last sentence (at most `LIMITS.land` words) said slowly (`PACE.slow`, not under `SLOWEST`) after `PACE.land` more
// silence.
const lecture = () => { const context = { window: {} }; runInNewContext(readFileSync(join(root, "src/js/lecture-kit.js"), "utf8"), context, { filename: "lecture-kit.js" }); return context.window.BL.lectures; };
const { PACE, MOODS, LIMITS } = lecture();
const PAUSE = { start: 0, sentence: PACE.gap, turn: PACE.beat, clause: PACE.gap * 0.6 };
const MOOD = { plain: 1, warm: 1, wry: 1, grave: 0.92, hushed: 0.92, firm: 0.96, excited: 1.05 }, SLOWEST = 0.65, HELD = 3;
if (Object.keys(MOOD).sort().join() !== [...MOODS].sort().join()) fail(`The lecture kit's moods (${MOODS}) are not this script's (${Object.keys(MOOD)})`);
const { shows, lines } = captions();
// Every wording for the ear is some caption's, and every mark one the lecture kit knows.
const written = new Set(lines.map((l) => l.text));
for (const text of Object.keys(EAR)) if (!written.has(text)) fail(`EAR in scripts/genesis-voice-speech.mjs has a wording for a caption no show has: "${text}"`);
for (const l of lines) {
  const k = l.marks, cut = pieces(l.say), where = `${l.show} "${l.text}"`;
  if (!cut.length) fail(`${where} has nothing to say`);
  if (!k) continue;
  if (typeof k !== "object" || Object.keys(k).some((key) => !["m", "p", "land", "wait"].includes(key))) fail(`${where}: a caption's marks are m, p, land and wait`);
  if (k.m !== undefined && !MOODS.includes(k.m)) fail(`${where}: mood ${k.m} is not one of ${MOODS}`);
  if (k.p !== undefined && !(k.p > 0 && k.p <= HELD)) fail(`${where}: p holds 0 to ${HELD} seconds`);
  if (k.wait !== undefined && !(k.wait > 0)) fail(`${where}: wait is the seconds the show slows by, more than 0`);
  if (k.land !== undefined && (k.land !== true || cut[cut.length - 1].text.split(/\s+/).length > LIMITS.land)) fail(`${where}: a line that lands ends with one sentence of at most ${LIMITS.land} words, marked land: true`);
}
const only = opt("--only"), force = args.includes("--force"), voices = opt("--voice") ? [opt("--voice")] : Object.keys(VOICES);
for (const voice of voices) if (!VOICES[voice]) fail(`No voice "${voice}": ${Object.keys(VOICES).join(" or ")}`);
if (only && !Object.hasOwn(shows, only)) fail(`No show "${only}": ${Object.keys(shows).join(", ")}`);
if (args.includes("--list")) { for (const l of lines) if (!only || l.show === only) console.log(`${l.name}\t${pieces(l.say).map((p) => p.text).join(" | ")}${l.marks ? `\t${JSON.stringify(l.marks)}` : ""}`); process.exit(0); }

const out = opt("--out") ? resolve(opt("--out")) : join(root, "src/media/genesis-voice");
const todo = [];
for (const voice of voices) for (const l of lines) if ((!only || l.show === only) && (force || !existsSync(join(out, voice, l.name)))) todo.push({ voice, ...l });

// The tools, from outside the repository: a package's own entry for `import`, read from its package.json.
const entry = (folder, name) => {
  const at = join(folder, "node_modules", name), file = join(at, "package.json");
  if (!existsSync(file)) fail(`${name} is not installed in ${folder}. There: npm install kokoro-js@1.2.1 @breezystack/lamejs@1.2.7`);
  const pkg = JSON.parse(readFileSync(file, "utf8"));
  let e = pkg.exports && (pkg.exports["."] || pkg.exports) || pkg.module || pkg.main;
  while (e && typeof e === "object") e = e.node || e.import || e.default;
  if (typeof e !== "string") fail(`${name} in ${folder} names no entry to import`);
  return pathToFileURL(join(at, e)).href;
};
let say = null;
if (todo.length) {
  const tools = opt("--tools") || process.env.GENESIS_VOICE_TOOLS;
  if (!tools) fail(`${todo.length} clips to record, and no tools: pass --tools <folder> or set GENESIS_VOICE_TOOLS to a folder outside this repository where kokoro-js and @breezystack/lamejs are installed (npm install kokoro-js@1.2.1 @breezystack/lamejs@1.2.7).\n${USAGE}`);
  const folder = resolve(tools);
  if (!existsSync(folder)) fail(`No tools folder ${folder}`);
  if (`${folder}/`.startsWith(root)) fail(`Install the tools outside this repository (${folder} is inside it): the game takes no dependency`);
  const { KokoroTTS } = await import(entry(folder, "kokoro-js")), { Mp3Encoder } = await import(entry(folder, "@breezystack/lamejs"));
  const tts = await KokoroTTS.from_pretrained(MODEL, { dtype: DTYPE, device: "cpu" });
  const trim = (pcm, tail) => {
    let a = 0, b = pcm.length - 1;
    while (a < b && Math.abs(pcm[a]) < TRIM.floor) a++;
    while (b > a && Math.abs(pcm[b]) < TRIM.floor) b--;
    a = Math.max(0, a - Math.round(TRIM.lead * RATE)); b = Math.min(pcm.length - 1, b + Math.round(tail * RATE));
    return pcm.slice(a, b + 1);
  };
  const fadeOut = (pcm, seconds) => { const n = Math.min(pcm.length, Math.round(seconds * RATE)); for (let i = 0; i < n; i++) pcm[pcm.length - 1 - i] *= i / n; };
  const fadeIn = (pcm, seconds) => { const n = Math.min(pcm.length, Math.round(seconds * RATE)); for (let i = 0; i < n; i++) pcm[i] *= i / n; };
  // Integrated loudness (ITU-R BS.1770-4) of mono samples at `RATE`: K-weighted (a high shelf, then a high pass, their
  // coefficients made for this rate), mean square over 400 ms blocks overlapping by 75%, gated at -70 LUFS and then
  // 10 LU under the mean of what passed.
  const loudness = (pcm) => {
    const biquad = (x, [b0, b1, b2, a1, a2]) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
    let K = Math.tan(Math.PI * 1681.974450955533 / RATE), Q = 0.7071752369554196;
    const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
    const shelf = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
    K = Math.tan(Math.PI * 38.13547087602444 / RATE); Q = 0.5003270373238773;
    const h0 = 1 + K / Q + K * K, pass = [1, -2, 1, 2 * (K * K - 1) / h0, (1 - K / Q + K * K) / h0];
    const y = biquad(biquad(pcm, shelf), pass), size = Math.round(0.4 * RATE), step = Math.round(0.1 * RATE), blocks = [];
    for (let at = 0; at + size <= y.length; at += step) { let sum = 0; for (let i = at; i < at + size; i++) sum += y[i] * y[i]; blocks.push(sum / size); }
    const lufs = (z) => -0.691 + 10 * Math.log10(z), mean = (list) => list.reduce((n, z) => n + z, 0) / list.length;
    const heard = blocks.filter((z) => lufs(z) > -70);
    if (!heard.length) return -Infinity;
    const gate = lufs(mean(heard)) - 10, kept = heard.filter((z) => lufs(z) > gate);
    return lufs(mean(kept));
  };
  const mp3 = (pcm) => {
    let top = 0;
    for (let i = 0; i < pcm.length; i++) top = Math.max(top, Math.abs(pcm[i]));
    if (top < 0.01) fail(`Kokoro said a line all but silently (peak ${top})`);
    const level = Math.min(10 ** ((LUFS - loudness(pcm)) / 20), CEILING / top) * 32767, ints = new Int16Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) ints[i] = Math.max(-32768, Math.min(32767, Math.round(pcm[i] * level)));
    const encoder = new Mp3Encoder(1, RATE, KBPS), parts = [];
    for (let i = 0; i < ints.length; i += 1152) { const part = encoder.encodeBuffer(ints.subarray(i, i + 1152)); if (part.length) parts.push(Buffer.from(part)); }
    const last = encoder.flush();
    if (last.length) parts.push(Buffer.from(last));
    const data = Buffer.concat(parts);
    // MPEG-2 Layer III's sampling rates: 22.05, 24 and 16 kHz.
    if (data[0] !== 0xff || (data[1] & 0xfe) !== 0xf2 || [22050, 24000, 16000][(data[2] >> 2) & 3] !== RATE) fail(`The encoder wrote frames that are not MPEG-2 Layer III at ${RATE} Hz`);
    return data;
  };
  // A line: each piece said on its own at the voice's speed (its mood's, and slower for a landing last sentence),
  // trimmed, and laid end to end with the pause each piece asks for before it.
  say = async (l, voice) => {
    const k = l.marks || {}, cut = pieces(l.say), parts = [];
    for (let i = 0; i < cut.length; i++) {
      const last = i === cut.length - 1, land = last && k.land === true, speed = Math.max(SLOWEST, SPEED[voice] * MOOD[k.m || "plain"] / (land ? PACE.slow : 1));
      const audio = await tts.generate(cut[i].text, { voice: VOICES[voice], speed });
      if (audio.sampling_rate !== RATE) fail(`Kokoro spoke at ${audio.sampling_rate} Hz, not ${RATE}`);
      const pcm = trim(audio.audio, last ? TRIM.tail : TRIM.inner);
      if (i) fadeIn(pcm, TRIM.join);
      if (!last) fadeOut(pcm, TRIM.join);
      const quiet = (i ? PAUSE[cut[i].before] : k.p || 0) + (land && cut.length > 1 ? PACE.land : 0);
      parts.push(new Float32Array(Math.round(quiet * RATE)), pcm);
    }
    fadeOut(parts[parts.length - 1], TRIM.fade);
    const pcm = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { pcm.set(p, at); at += p.length; }
    return { data: mp3(pcm), seconds: pcm.length / RATE };
  };
}
for (const voice of voices) {
  const folder = join(out, voice);
  mkdirSync(folder, { recursive: true });
  let made = 0, bytes = 0, seconds = 0;
  for (const l of todo) {
    if (l.voice !== voice) continue;
    const clip = await say(l, voice);
    writeFileSync(join(folder, l.name), clip.data);
    made++; bytes += clip.data.length; seconds += clip.seconds;
    console.log(`${voice}\t${l.name}\t${clip.seconds.toFixed(2)}\t${clip.data.length}\t${l.say}`);
  }
  let removed = 0;
  if (!only) { const want = new Set(lines.map((l) => l.name)); for (const file of readdirSync(folder)) if (file.endsWith(".mp3") && !want.has(file)) { unlinkSync(join(folder, file)); removed++; console.log(`${voice}\tremoved ${file}`); } }
  console.error(`${voice}: ${made} said (${seconds.toFixed(0)} s, ${(bytes / 1024).toFixed(0)} KB), ${lines.filter((l) => !only || l.show === only).length - made} kept, ${removed} removed`);
}
