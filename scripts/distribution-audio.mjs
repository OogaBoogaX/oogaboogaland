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
  if (!Array.isArray(data.voices) || data.voices.length !== 4 || typeof data.music !== "string") throw new Error("distribution: invalid DSB recordings");
  mkdirSync(join(out, "audio"), { recursive: true });
  const asset = (encoded) => {
    const bytes = Buffer.from(encoded, "base64"), name = `dsb-${hash(bytes, "hex")}.mp3`;
    writeFileSync(join(out, "audio", name), bytes);
    return `/audio/${name}`;
  };
  const descriptor = { external: true, voices: data.voices.map(asset), music: asset(data.music) };
  const replacement = `window.BL.dsbAudioData = ${JSON.stringify(descriptor)};`;
  const updated = script[1].replace(source, replacement);
  const oldPolicy = `script-src 'sha256-${hash(script[1], "base64")}'`;
  if (html.split(oldPolicy).length !== 2) throw new Error("distribution: script hash not found");
  return html.replace(script[0], () => `<script>${updated}</script>`)
    .replace(oldPolicy, `script-src 'sha256-${hash(updated, "base64")}'`);
}

// Keep the deferred playlist descriptors small. The hosted recording is byte-identical to its reviewed AAC source.
export function externalizeLoungeTrack(src, text, out) {
  const key = /^js\/lounge-track-([a-z]+)\.js$/.exec(src)[1];
  const context = { window: {} };
  vm.runInNewContext(text, context);
  const bytes = Buffer.from(context.window.BL.loungeMusic[key], "base64");
  if (bytes.toString("ascii", 4, 8) !== "ftyp") throw new Error("Invalid lounge recording: " + key);
  const name = `lounge-${key}-${hash(bytes, "hex").slice(0, 16)}.m4a`;
  writeFileSync(join(out, "audio", name), bytes);
  return `(window.BL.loungeMusic ||= {}).${key} = "/audio/${name}";`;
}

// The losslessly remuxed AAC has a VOD index of contiguous fMP4 byte ranges.
// Publish each range as its own asset so a late listener can start at any passage
// even on a static host that answers Range with the entire file.
export function stageQuartet(root, out) {
  const source = join(root, "src/audio/quartet");
  const bytes = readFileSync(join(source, "concert.mp4"));
  const index = readFileSync(join(source, "concert.m3u8"), "utf8");
  const name = "quartet-" + hash(Buffer.concat([bytes, Buffer.from(index)]), "hex").slice(0, 16);
  const dir = join(out, "audio", name);
  mkdirSync(dir, { recursive: true });
  let cursor = 0, seconds = 0;
  const starts = [];
  function extract(file, size, offset) {
    if (+offset !== cursor || +size <= 0 || cursor + +size > bytes.length) throw new Error("Invalid quartet byte range: " + file);
    writeFileSync(join(dir, file), bytes.subarray(cursor, cursor + +size));
    cursor += +size;
  }
  const playlist = index.replace(/#EXT-X-MAP:URI="concert\.mp4",BYTERANGE="(\d+)@(\d+)"/, (_, size, offset) => {
    extract("init.mp4", size, offset);
    return '#EXT-X-MAP:URI="init.mp4"';
  }).replace(/#EXTINF:([\d.]+),\n#EXT-X-BYTERANGE:(\d+)@(\d+)\nconcert\.mp4/g, (_, duration, size, offset) => {
    const file = starts.length + ".m4s";
    extract(file, size, offset);
    starts.push(Math.round(seconds * 1000));
    seconds += Number(duration);
    return "#EXTINF:" + duration + ",\n" + file;
  });
  if (!starts.length || cursor !== bytes.length) throw new Error("Incomplete quartet index");
  writeFileSync(join(dir, "concert.m3u8"), playlist);
  return "\nwindow.BL.pokerMusicSpace.recordings = " + JSON.stringify({
    url: "/audio/" + name + "/", starts, duration: seconds
  }) + ";";
}

// The table pack has a tiny deferred descriptor; only the enabled table/room player fetches its recordings.
export function externalizePokerFoley(text, out) {
  const context = { window: {} };
  vm.runInNewContext(text, context);
  const data = context.window.BL.pokerFoleyData, clips = {};
  mkdirSync(join(out, "audio"), { recursive: true });
  for (const [key, encoded] of Object.entries(data.clips)) {
    const bytes = Buffer.from(encoded, "base64");
    if (!/^[a-z]+$/.test(key) || bytes.toString("ascii", 0, 3) !== "ID3") throw new Error("Invalid poker recording: " + key);
    const name = `poker-${key}-${hash(bytes, "hex").slice(0, 16)}.mp3`;
    writeFileSync(join(out, "audio", name), bytes);
    clips[key] = `/audio/${name}`;
  }
  return `window.BL.pokerFoleyData ||= ${JSON.stringify({ external: true, clips })};`;
}
