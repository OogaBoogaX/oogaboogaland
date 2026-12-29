// Builds and stages the site (scripts/site.mjs into untracked/site) and serves it locally; --watch rebuilds
// on every change under src/, staging beside the site and swapping it in whole, so a page open meanwhile never
// finds a file gone and a failed build leaves the last good site in place. Everything outside `/src/` uses the Worker’s shared assets, so
// /rally answers from rally.html and an unknown path from 404.html; `/src/` is the unbundled source tree,
// which gives DevTools real file names while the same flags apply to both.
import { maxisRoom } from "./maxis-room.mjs";
import { previewResponse } from "./preview-response.mjs";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, renameSync, rmSync, statSync, watch } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const build = join(root, "scripts", "site.mjs");
const site = join(root, "untracked", "site"), next = `${site}-next`, old = `${site}-old`;
const src = join(root, "src");
const watching = process.argv.includes("--watch");
const port = Number(process.env.PORT) || 8080;
// Loopback only: `/src/` exposes the source tree, so reaching it from another machine is opt-in.
const host = process.env.HOST || "127.0.0.1";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".vtt": "text/vtt; charset=utf-8",
  ".ico": "image/x-icon",
};

// One build at a time; a change that lands mid-build queues exactly one more.
let building = null;
let queued = false;
function rebuild() {
  if (building) {
    queued = true;
    return building;
  }
  building = new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [build, next], { cwd: root, stdio: "inherit" });
    child.on("exit", (code) => {
      if (code !== 0) {
        rmSync(next, { recursive: true, force: true });
        console.log(`build failed (exit ${code}); serving the previous page`);
      } else {
        // Two renames, so the site is missing only between them, not for the whole build.
        rmSync(old, { recursive: true, force: true });
        if (existsSync(site)) renameSync(site, old);
        renameSync(next, site);
        rmSync(old, { recursive: true, force: true });
        console.log(`rebuilt in ${Date.now() - started} ms`);
      }
      building = null;
      if (queued) {
        queued = false;
        rebuild();
      }
      resolve(code === 0);
    });
  });
  return building;
}

function send(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type || "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

// A rebuild swaps the site in, so a file can be gone between the check and the read: that is a 404, never a crash.
function readOrNull(path) {
  try {
    return statSync(path).isFile() ? readFileSync(path) : null;
  } catch {
    return null;
  }
}

function respond(req, res, path, body) {
  const extension = extname(path), response = previewResponse(body, TYPES[extension] || "application/octet-stream", req, extension === ".mp4" || extension === ".webm" || extension === ".m4a");
  res.writeHead(response.status, response.headers);
  res.end(response.body);
}

function serveFile(req, res, path) {
  const body = readOrNull(path);
  if (!body) return send(res, 404, "not found");
  respond(req, res, path, body);
}

// Public, read-only totem feeds use the deployed Worker's edge cache. Never forward local cookies,
// credentials, query strings or arbitrary paths; sign-in and every write API remain unavailable here.
async function totemFeed(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "method not allowed");
  try {
    const headers = { Accept: "application/json" };
    if (req.headers["if-none-match"]) headers["If-None-Match"] = req.headers["if-none-match"];
    const response = await fetch(`https://oogabooga.land${pathname}`, { headers, redirect: "error", signal: AbortSignal.timeout(10000) });
    const outgoing = { "Content-Type": "application/json", "Cache-Control": "no-cache" };
    for (const name of ["etag", "retry-after"]) if (response.headers.has(name)) outgoing[name] = response.headers.get(name);
    if (response.status === 304) { res.writeHead(304, outgoing); res.end(); return; }
    if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("feed unavailable");
    const body = await response.text();
    res.writeHead(response.status, outgoing);
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(503, { "Content-Type": "application/json", "Retry-After": "60", "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : '{"error":"totem feed unavailable"}');
  }
}

// A lecture's recording (docs/lectures.md): the copy `npm run lecture:script -- --import` keeps in untracked/lectures/,
// else the one the production Worker serves from R2, asked for with the browser's range and nothing else of its request.
// Valhodl's music (scripts/keep-music.mjs) the same way, from untracked/keep-music/ or production's /media/keep/.
const lectureFile = /^\/media\/lectures\/([a-z]+-\d\d-[0-9a-f]{16}\.m4a)$/, keepFile = /^\/media\/keep\/([a-z]+-[0-9a-f]{16}\.mp3)$/;
async function lectureAudio(req, res, file, folder = "lectures", at = "lectures", type = "audio/mp4") {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "method not allowed");
  const kept = readOrNull(join(root, "untracked", folder, file));
  if (kept) return respond(req, res, file, kept);
  try {
    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;
    const response = await fetch(`https://oogabooga.land/media/${at}/${file}`, { method: req.method, headers, redirect: "error", signal: AbortSignal.timeout(30000) });
    if (response.headers.get("content-type") !== type) return send(res, 404, "not found");
    const outgoing = { "Content-Type": type, "Cache-Control": "no-store", "Accept-Ranges": "bytes" };
    for (const name of ["content-length", "content-range"]) if (response.headers.has(name)) outgoing[name] = response.headers.get(name);
    const body = req.method === "HEAD" ? null : Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, outgoing);
    res.end(body || undefined);
  } catch {
    send(res, 503, "recording unavailable");
  }
}

const screening = process.argv.includes("--maxis") && host === "127.0.0.1" ? maxisRoom() : null;
const server = createServer((req, res) => {
  // A malformed escape such as `/src/%` throws here; that is the request's fault, not the server's.
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    return send(res, 400, "bad request");
  }
  if (screening && pathname === "/__maxis") return void screening.serve(req, res);
  if (screening && pathname === "/__maxis/capture.js") return serveFile(req, res, join(root, "scripts/maxis-capture.js"));
  if (screening && pathname === "/maxis") {
    res.writeHead(302, { Location: "/?debug=1&net=0&nosim=1&chain=0&pos=0&scene=dsb&interior=maxis-club&screening=1&view=maxis-ticket" });
    return res.end();
  }
  if (pathname === "/api/repo-totems" || /^\/api\/totems\/[0-3]$/.test(pathname)) return void totemFeed(req, res, pathname);
  const lecture = lectureFile.exec(pathname);
  if (lecture) return void lectureAudio(req, res, lecture[1]);
  const track = keepFile.exec(pathname);
  if (track) return void lectureAudio(req, res, track[1], "keep-music", "keep", "audio/mpeg");
  if (pathname === "/")return serveFile(req, res, join(site, "index.html"));
  if (pathname === "/src" || pathname === "/src/") return serveFile(req, res, join(src, "index.html"));
  if (pathname.startsWith("/src/")) {
    // Resolve inside src/ only; a normalized path that escapes it is refused.
    const file = normalize(join(src, pathname.slice("/src/".length)));
    if (!file.startsWith(src + sep)) return send(res, 403, "forbidden");
    return serveFile(req, res, file);
  }
  const file = normalize(join(site, pathname));
  if (!file.startsWith(site + sep)) return send(res, 403, "forbidden");
  for (const candidate of [file, `${file}.html`]) {
    const body = readOrNull(candidate);
    if (body) return respond(req, res, candidate, body);
  }
  const missing = readOrNull(join(site, "404.html"));
  if (missing) send(res, 404, missing, TYPES[".html"]);
  else send(res, 404, "not found");
});

await rebuild();
server.on("error", (err) => {
  if (err.code !== "EADDRINUSE") throw err;
  console.error(`port ${port} is in use; pick another with PORT=<n>`);
  process.exit(1);
});
server.listen(port, host, () => {
  console.log(`serving http://${host}:${port}/ (the staged site; try /rally) and http://${host}:${port}/src/ (sources)`);
  if (!watching) return;
  let timer = null;
  // Watch the character and equipment sources, skipping the files the build writes itself.
  const generated = new Set([
    "characters.gen.js", "equipment-hats.gen.js", "equipment-hat-data.gen.js",
    "equipment-wardrobe.gen.js", "equipment-wardrobe-data.gen.js",
  ].map(name => join("js", name)));
  watch(src, { recursive: true }, (_, file) => {
    if (generated.has(file)) return;
    if (file) console.log(`changed ${file}`);
    clearTimeout(timer);
    timer = setTimeout(rebuild, 100);
  });
  console.log(`watching ${src} for changes`);
});
