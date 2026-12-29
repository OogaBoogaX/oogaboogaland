// Site staging (Cloudflare and `npm run serve`): keep the portable page embedded, serve exact MP3 bytes on demand.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const hash = (bytes, encoding) => createHash("sha256").update(bytes).digest(encoding);
export function externalizeAudio(html, root, out) {
  const source = readFileSync(join(root, "src/js/dsb-audio-data.js"), "utf8").trim().replace(/\r\n/g, "\n").replace(/<\/script/gi, "<\\/script");
  const script = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!script || script[1].split(source).length !== 2) throw new Error("distribution: expected one embedded DSB audio module");
  const context = { window: {} };
  vm.runInNewContext(source, context);
  const data = context.window.BL.dsbAudioData;
  if (!Array.isArray(data.voices) || data.voices.length !== 4) throw new Error("distribution: invalid DSB recordings");
  mkdirSync(join(out, "audio"), { recursive: true });
  const asset = (encoded) => {
    const bytes = Buffer.from(encoded, "base64"), name = `dsb-${hash(bytes, "hex")}.mp3`;
    writeFileSync(join(out, "audio", name), bytes);
    return `/audio/${name}`;
  };
  const descriptor = { external: true, voices: data.voices.map(asset) };
  const replacement = `window.BL.dsbAudioData = ${JSON.stringify(descriptor)};`;
  const updated = script[1].replace(source, replacement);
  const oldPolicy = `script-src 'sha256-${hash(script[1], "base64")}'`;
  if (html.split(oldPolicy).length !== 2) throw new Error("distribution: script hash not found");
  return html.replace(script[0], () => `<script>${updated}</script>`)
    .replace(oldPolicy, `script-src 'sha256-${hash(updated, "base64")}'`);
}

// A hunt track is the only module in its group. Give the deferred loader the MP3
// itself so it can fetch the current and next tracks without parsing megabytes of JS.
// The page's markup picks the file, so it is read as text and never run: a deploy's build runs reviewed files only.
export function stageHuntTrack(group, parts, out) {
  const key = group.slice("halloween-track-".length);
  if (parts.length !== 1 || !/^[a-z]+$/.test(key)) throw new Error("Invalid hunt group: " + group);
  // Site builds keep the assignment on its own line. In the packed portable
  // page the same statement follows the BL declaration on a single line.
  const found = [...parts[0].matchAll(/(?:^ *|(?<=;))\(BL\.ghostMusic *= *BL\.ghostMusic *\|\| *\{\}\)\.([a-z]+) *= *"([A-Za-z0-9+/=]+)";(?=$|\})/gm)];
  if (found.length !== 1 || found[0][1] !== key) throw new Error("Invalid hunt recording: " + key);
  const encoded = found[0][2], bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("ascii", 0, 3) !== "ID3" || bytes.toString("base64") !== encoded) throw new Error("Invalid hunt recording: " + key);
  const name = `${group}-${hash(bytes, "hex").slice(0, 16)}.mp3`;
  mkdirSync(join(out, "audio"), { recursive: true });
  writeFileSync(join(out, "audio", name), bytes);
  return "/audio/" + name;
}

// Split an ADTS program without re-encoding it.
export function splitMusic(audio) {
  const packets = 282, preroll = 4, secondsPerPacket = 1024 / 48000;
  const offsets = [];
  for (let i = 0; i < audio.length;) {
    const size = ((audio[i + 3] & 3) << 11) | (audio[i + 4] << 3) | (audio[i + 5] >> 5);
    // 48 kHz stereo AAC-LC, one 1024-sample block per ADTS packet.
    if (audio[i] !== 255 || audio[i+1] !== 241 || audio[i+2] !== 0x4c ||
        audio[i+3] >> 6 !== 2 || (audio[i+6] & 3) || size <= 7 || i + size > audio.length)
      throw new Error("Invalid music AAC packet at " + i);
    offsets.push(i);
    i += size;
  }
  const total = offsets.length;
  if (total < packets) throw new Error("Incomplete music program");
  offsets.push(audio.length);
  const parts = [];
  for (let i = 0; i < total; i += packets) {
    // Give each decoder the previous four packets for AAC overlap, including at
    // the loop. The player skips this preroll when scheduling the audible part.
    const lead = i || total;
    const part = Buffer.concat([audio.subarray(offsets[lead-preroll], offsets[lead]),
      audio.subarray(offsets[i], offsets[Math.min(i+packets, total)])]);
    parts.push(part);
  }
  return { parts, segment: packets * secondsPerPacket, preroll: preroll * secondsPerPacket,
    count: parts.length, duration: total * secondsPerPacket };
}

function publishMusic(out, prefix, { parts, ...metadata }) {
  const digest = createHash("sha256").update(JSON.stringify(metadata));
  for (const part of parts) digest.update(part);
  const name = prefix + "-" + digest.digest("hex").slice(0, 16);
  const dir = join(out, "audio", name);
  mkdirSync(dir, { recursive: true });
  parts.forEach((part, i) => writeFileSync(join(dir, i + ".aac"), part));
  return JSON.stringify({ ...metadata, url: "/audio/" + name + "/" });
}

export function stageQuartet(root, out) {
  // The original two movements share a master. Join at packet boundaries
  // before splitting so the decoder preroll follows the complete program.
  const files = ["concert.aac", "minuetto.aac", "lento.aac", "lark.aac", "adagio.aac"];
  const program = splitMusic(Buffer.concat(files.map(file => readFileSync(join(root, "src/audio/quartet", file)))));
  // Offline score alignment belongs only to the hosted concert. Keep its
  // timeline out of the portable Minuet, out of the AAC cache key and out of the room's script.
  const score = Buffer.from(JSON.stringify(JSON.parse(readFileSync(join(root, "src/audio/quartet/performance.json"), "utf8"))));
  // It and the recorded violin and cello tuning between pieces (CREDITS.md) are fetched once the quartet starts. They go in the
  // program's own hashed folder, under its one immutable _headers rule (Cloudflare reads at most 100).
  const recordings = publishMusic(out, "quartet", program), folder = JSON.parse(recordings).url;
  const scoreName = `score-${hash(score, "hex").slice(0, 16)}.json`, tuning = {};
  writeFileSync(join(out, folder, scoreName), score);
  for (const take of ["violin", "cello"]) {
    const bytes = readFileSync(join(root, "src/audio/quartet", `tuning-${take}.mp3`));
    const name = `tuning-${take}-${hash(bytes, "hex").slice(0, 16)}.mp3`;
    writeFileSync(join(out, folder, name), bytes);
    tuning[take] = folder + name;
  }
  return "\nwindow.BL.pokerMusicSpace.recordings = " + recordings + ";" +
    "\nwindow.BL.pokerMusicSpace.score = " + JSON.stringify(folder + scoreName) + ";" +
    "\nwindow.BL.pokerMusicSpace.tuning = " + JSON.stringify(tuning) + ";";
}

export function stageJazz(text, out) {
  const scope = { window: { BL: {} } };
  vm.runInNewContext(text, scope);
  const jazz = scope.window.BL.pokerJazzProgram;
  return "window.BL.pokerJazzProgram = " + publishMusic(out, "jazz", {
    ...jazz, parts: jazz.parts.map(s => Buffer.from(s, "base64"))
  }) + ";";
}

// The table pack has a tiny deferred descriptor; only the enabled table player fetches its recordings, which share one
// hashed folder and so one _headers rule.
export function externalizePokerFoley(text, out) {
  const context = { window: {} };
  vm.runInNewContext(text, context);
  const data = context.window.BL.pokerFoleyData, digest = createHash("sha256"), files = [], clips = {};
  for (const [key, encoded] of Object.entries(data.clips)) {
    const bytes = Buffer.from(encoded, "base64");
    if (!/^[a-z]+$/.test(key) || bytes.toString("ascii", 0, 3) !== "ID3") throw new Error("Invalid poker recording: " + key);
    digest.update(key).update("\0").update(bytes);
    files.push([key, bytes]);
  }
  const folder = `poker-${digest.digest("hex").slice(0, 16)}`;
  mkdirSync(join(out, "audio", folder), { recursive: true });
  for (const [key, bytes] of files) {
    writeFileSync(join(out, "audio", folder, `${key}.mp3`), bytes);
    clips[key] = `/audio/${folder}/${key}.mp3`;
  }
  return `window.BL.pokerFoleyData ||= ${JSON.stringify({ external: true, clips })};`;
}

// Stage a flat map of base64 MP3 clips into one content-hashed folder under audio/<prefix>-<hash>/ so
// Cloudflare's _headers needs only one wildcard rule for the entire bundle.
export function externalizeClipBundle(text, out, prop, prefix) {
  const context = { window: {} };
  vm.runInNewContext(text, context);
  const data = context.window.BL?.[prop];
  if (!data || typeof data !== "object") throw new Error(`distribution: missing BL.${prop}`);
  const entries = Object.entries(data).sort(([a], [b]) => a.localeCompare(b));
  const digest = createHash("sha256");
  const files = [];
  for (const [key, encoded] of entries) {
    if (!/^[A-Za-z0-9]+$/.test(key) || typeof encoded !== "string") throw new Error(`Invalid ${prefix} clip: ${key}`);
    const bytes = Buffer.from(encoded, "base64");
    digest.update(key).update("\0").update(bytes);
    files.push([key, bytes]);
  }
  const folder = `${prefix}-${digest.digest("hex").slice(0, 16)}`;
  const dir = join(out, "audio", folder);
  mkdirSync(dir, { recursive: true });
  const clips = {};
  for (const [key, bytes] of files) {
    writeFileSync(join(dir, `${key}.mp3`), bytes);
    clips[key] = `/audio/${folder}/${key}.mp3`;
  }
  return `window.BL = window.BL || {}; window.BL.${prop} = ${JSON.stringify(clips)};`;
}
