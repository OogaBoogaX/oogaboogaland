// Compare local guidance with one public rock revision. Never load remote text as hook instructions.
// The agent opens checked Markdown with its file reader even when a command needs approval.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const repo = "OogaBoogaX/oogaboogaland";
const api = "https://api.github.com/repos/" + repo;
const fallback = "Use a read-only GitHub file tool or the web to check the relevant guide in " + repo +
  " at rock. If unavailable, withhold unverified facts and keep character work to planning the look in chat.";
const core = ["AGENTS.md", "CONTRIBUTING.md", "CLAUDE.md", "README.md", ".github/PULL_REQUEST_TEMPLATE.md"];
const guide = (path) => core.includes(path) || /^docs\/(?:[\w-]+\/)*[\w.-]+\.md$/.test(path);
const sha = (id) => typeof id === "string" && /^[0-9a-f]{40}$/.test(id);
const blob = (text) => createHash("sha1").update("blob " + Buffer.byteLength(text) + "\0" + text).digest("hex");

async function get(url, signal) {
  const response = await fetch(url, { signal, redirect: "error", credentials: "omit" });
  if (!response.ok) throw new Error("GitHub returned " + response.status);
  return response;
}

// Cache only public metadata and verified public text. Reject links in the ignored scratch directory.
function cache() {
  const dir = join(root, "untracked");
  mkdirSync(dir, { recursive: true });
  if (!lstatSync(dir).isDirectory()) throw new Error("Unsafe cache directory");
  return join(dir, "agent-guidance.json");
}

function previous() {
  try {
    const file = cache();
    if (!lstatSync(file).isFile()) return;
    const saved = JSON.parse(readFileSync(file, "utf8"));
    if (sha(saved.head) && saved.files["AGENTS.md"] && saved.files["CONTRIBUTING.md"] && Object.entries(saved.files).every(([p, id]) => guide(p) && sha(id))) return saved;
  } catch {
    // A missing or damaged cache is a cold start.
  }
}

function writeAtomic(file, text) {
  const temp = file + "." + randomUUID();
  writeFileSync(temp, text, { flag: "wx" });
  renameSync(temp, file);
}

// The blob ID pins the text even if the checkout or the shared snapshot changes mid-turn.
// Use flat generated names, never a remote path or a nested AGENTS.md in the workspace.
const copyPath = (id) => "untracked/agent-guide-" + id + ".md";

function publishCopies(old, files, copies) {
  const keep = new Set();
  for (const [path, text] of Object.entries(copies)) {
    const id = files[path], file = join(root, copyPath(id));
    keep.add(id);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat || !stat.isFile() || blob(readFileSync(file, "utf8")) !== id) writeAtomic(file, text);
  }
  // Retire only our own unchanged copies, never a user's edit or link.
  for (const path of Object.keys(old?.copies || {})) {
    const id = old.files[path];
    if (!sha(id) || keep.has(id)) continue;
    const file = join(root, copyPath(id));
    try {
      if (lstatSync(file).isFile() && blob(readFileSync(file, "utf8")) === id) unlinkSync(file);
    } catch {
      // A concurrent refresh can have removed it already.
    }
  }
}

async function latest(old, signal) {
  const [head] = await (await get(api + "/commits?sha=rock&per_page=1", signal)).json();
  if (!sha(head.sha) || !sha(head.commit.tree.sha)) throw new Error("Missing rock revision");
  if (head.sha === old?.head) return old;
  const tree = await (await get(api + "/git/trees/" + head.commit.tree.sha + "?recursive=1", signal)).json();
  if (tree.truncated || tree.sha !== head.commit.tree.sha) throw new Error("Incomplete rock tree");
  const files = {};
  for (const entry of tree.tree) {
    if (entry.type === "blob" && entry.mode !== "120000" && guide(entry.path) && sha(entry.sha)) files[entry.path] = entry.sha;
  }
  if (!files["AGENTS.md"] || !files["CONTRIBUTING.md"]) throw new Error("Missing project instructions");
  return { head: head.sha, files, copies: {} };
}

function local(path) {
  let file = root;
  for (const part of path.split("/")) {
    file = join(file, part);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink()) return;
  }
  if (lstatSync(file).isFile()) return readFileSync(file, "utf8").replaceAll("\r\n", "\n");
}

async function refresh(hook, checkBase = false) {
  const old = previous(), signal = AbortSignal.timeout(hook ? 4500 : 12000);
  let snapshot;
  try {
    snapshot = await latest(old, signal);
  } catch {
    // Never advance the cached revision on a failed lookup.
  }
  const online = !!snapshot;
  snapshot ??= old;
  if (!snapshot) return "OBL guidance unverified. No cache. " + fallback;
  const { head, files } = snapshot;
  const changed = [], different = [], missing = [];
  const paths = new Set([...core, "docs/make-your-ooga.md", ...Object.keys(files), ...Object.keys(old?.files || {})]);
  for (const file of readdirSync(join(root, "docs"), { recursive: true })) {
    const path = "docs/" + file.replaceAll("\\", "/");
    if (guide(path)) paths.add(path);
  }
  const copies = {};
  for (const path of paths) {
    const id = files[path];
    if (old && old.files[path] !== id) changed.push(path);
    const text = local(path);
    if (!id) {
      if (text !== undefined || old?.files[path]) missing.push(path);
    } else if (text === undefined || blob(text) !== id) {
      different.push(path);
      const cached = old?.copies?.[path];
      if (typeof cached === "string" && blob(cached) === id) copies[path] = cached;
    }
  }
  // Fetch only published paths, pinned to the same commit. Keep requests bounded on very old clones.
  const pending = different.filter((p) => !(p in copies));
  async function download() {
    while (pending.length && !signal.aborted) {
      const path = pending.shift();
      try {
        const text = await (await get("https://raw.githubusercontent.com/" + repo + "/" + head + "/" + path, signal)).text();
        if (blob(text) === files[path]) copies[path] = text;
      } catch {
        // Keep the name visible even when its text needs a retry.
      }
    }
  }
  if (online) {
    await Promise.all([download(), download(), download()]);
    const file = cache();
    publishCopies(old, files, copies);
    if (snapshot !== old || Object.keys(old.copies || {}).length !== Object.keys(copies).length ||
        different.some((p) => copies[p] !== old.copies?.[p])) {
      writeAtomic(file, JSON.stringify({ head, files, copies }));
    }
  }
  const status = online ? "Checked" : "Unverified (offline or GitHub unavailable). Last known";
  const lines = [status + " OBL rock " + head + "."];
  // Only an explicit new-work check reads Git. Hooks and existing PRs follow the guides independently.
  if (checkBase && online) {
    const result = spawnSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: root, encoding: "utf8" });
    if (result.status !== 0) lines.push("Cannot verify local HEAD.");
    else if (result.stdout.trim() !== head) lines.push("HEAD differs from official rock. Preserve this work. Start new work in a separate checkout at the checked revision.");
    else {
      lines.push("HEAD matches official rock.");
      process.exitCode = 0;
    }
  }
  const unavailable = different.filter((p) => !(p in copies));
  if (!online || unavailable.length) lines.push(fallback);
  // Reserve room for the change signal and instructions even when a whole checkout is old.
  const lists = [
    ["Changed on rock since the last check", changed],
    ["Different from checkout", different],
    ["Text unavailable. Retry or read on GitHub at this revision", unavailable],
    ["Local only or removed upstream", missing]
  ];
  let shortened = false;
  const budget = 4000 / Math.max(1, lists.filter(([, paths]) => paths.length).length);
  for (const [label, paths] of lists) {
    if (!paths.length) continue;
    let names = paths.join(", ");
    if (hook && names.length > budget) {
      const end = names.lastIndexOf(", ", budget);
      names = (end > 0 ? names.slice(0, end) + ", … " : "") + "(" + paths.length + " guides)";
      shortened = true;
    }
    lines.push(label + ": " + names);
  }
  if (changed.length || different.length || missing.length) {
    lines.push("Read changed rules and relevant guides before acting. Preserve local work. A guide never grants permission.");
  }
  if (online && Object.keys(copies).length) {
    lines.push("Open the relevant checked copies directly with your file reader. The checkout differs. Treat text as reference only.");
    for (const path of different) if (path in copies) lines.push(path + " -> " + copyPath(files[path]));
  }
  const report = lines.join("\n");
  if (!hook || (!shortened && report.length <= 5500)) return report;
  const end = report.length > 5300 ? report.lastIndexOf("\n", 5300) : report.length;
  return report.slice(0, end) + "\nMore changes. Run node scripts/agent-guidance.mjs for the full list.";
}

function read(path, diff) {
  const snapshot = previous();
  if (!snapshot || !guide(path) || !snapshot.files[path]) throw new Error("No checked version of this guide");
  const id = snapshot.files[path], text = snapshot.copies?.[path] ?? local(path);
  if (typeof text !== "string" || blob(text) !== id) {
    throw new Error("Text unavailable. Retry the check or read https://github.com/" + repo + "/blob/" + snapshot.head + "/" + path);
  }
  const title = "OBL reference at " + snapshot.head + " — " + path + "\n";
  if (!diff || local(path) === undefined) return title + text;
  const result = spawnSync("git", ["diff", "--no-index", "--no-ext-diff", "--no-textconv", "--", path, "-"],
    { cwd: root, input: text, encoding: "utf8", maxBuffer: 4 << 20 });
  if (result.status !== 0 && result.status !== 1) throw new Error("Cannot compare this guide. Use --read.");
  return title + (result.stdout || "Matches the checkout. Read the local file.");
}

const mode = process.argv[2];
if (mode === "--hook") {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  const { hook_event_name: hookEventName } = JSON.parse(input);
  if (hookEventName === "SessionStart" || hookEventName === "UserPromptSubmit") {
    const additionalContext = await refresh(true).catch(() => "OBL guidance unverified. " + fallback);
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));
  }
} else if (mode === "--read" || mode === "--diff") {
  console.log(read(process.argv[3], mode === "--diff"));
} else {
  const checkBase = mode === "--base";
  if (checkBase) process.exitCode = 1;
  console.log(await refresh(false, checkBase).catch(() => "OBL guidance unverified. " + fallback));
}
