// Which docs may describe what a branch changed: `npm run docs:stale`, before a PR is marked ready and after each fix.
// Compares the working tree with where the branch left rock (or `-- <ref>`) and prints the doc lines to read again.
// It finds lines by the names in them, so it can't tell whether a line is wrong: read each, then fix it or leave it.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });
const base = git("merge-base", process.argv[2] || "origin/rock", "HEAD").trim();
const list = (text) => text.split("\n").filter(Boolean);

// Dated records of one measurement or milestone: they say how things were, so they don't go stale.
const RECORD = /^docs\/(acceptance|covered-movement|performance|profiling|playtests|concepts|terrain-compaction|visibility|verification|dsb-.*(milestone|validation|review))/;
const CODE = /^(src|worker|scripts|server|test|\.github)\/.*\.(js|mjs|css|html|yml|json|sql)$/;
const BUILT = /-data\.js$|\.gen\.|^src\/characters\/|package-lock/;
// A name worth looking up: camelCase, snake_case, CONSTANT, kebab-case, a dotted path or a route.
const NAME = /[A-Za-z_$][\w$]*(?:[-.][A-Za-z_$][\w$]*)*|\/(?:api|auth)\/[\w/-]+/g;
const telling = (name) => name.length > 4 && /[a-z][A-Z]|_|-|\.|^\/|^[A-Z][A-Z0-9]{4,}$/.test(name);
const names = (text) => new Set((text.match(NAME) || []).flatMap((n) => [n, ...n.split(".")]).filter(telling));

const added = new Set(list(git("diff", "--name-only", "--diff-filter=A", base)).concat(list(git("ls-files", "-o", "--exclude-standard"))));
const changed = [...new Set([...list(git("diff", "--name-only", "--no-renames", base)), ...added])].filter((f) => CODE.test(f) && !BUILT.test(f));

// What each file's change took out or rewrote, and the names no code holds any more.
const touched = new Map();
const removed = new Set();
for (const file of changed) {
  if (added.has(file)) continue;
  const lines = git("diff", "--no-renames", "-U0", base, "--", file).split("\n");
  const minus = names(lines.filter((l) => /^-(?!--)/.test(l)).join("\n"));
  touched.set(file, minus);
  for (const name of minus) removed.add(name);
}
const code = list(git("ls-files", "-co", "--exclude-standard")).filter((f) => CODE.test(f) && existsSync(f));
const alive = new Set();
for (const file of code) for (const name of names(readFileSync(file, "utf8"))) if (removed.has(name)) alive.add(name);
const gone = [...removed].filter((name) => !alive.has(name));

const docs = list(git("ls-files", "-co", "--exclude-standard", "*.md")).filter((f) => !RECORD.test(f) && existsSync(f));
const edited = new Set();
for (const doc of docs) {
  let at = 0;
  for (const line of git("diff", "-U0", base, "--", doc).split("\n")) {
    const hunk = line.match(/^@@ -\S+ \+(\d+)/);
    if (hunk) at = +hunk[1];
    else if (/^\+(?!\+\+)/.test(line)) edited.add(`${doc}:${at++}`);
  }
}
const holds = (line, name) => {
  for (let i = line.indexOf(name); i >= 0; i = line.indexOf(name, i + 1))
    if (!/[\w$-]/.test(line[i - 1] || " ") && !/[\w$-]/.test(line[i + name.length] || " ")) return true;
  return false;
};

const stale = [], read = [], named = new Set();
for (const doc of docs) {
  readFileSync(doc, "utf8").split("\n").forEach((line, i) => {
    const at = `${doc}:${i + 1}`, mark = edited.has(at) ? " (edited)" : "";
    const dead = gone.filter((name) => holds(line, name));
    if (dead.length) stale.push(`  ${at}${mark}  ${dead.slice(0, 6).join(", ")}`);
    for (const file of changed) {
      if (!holds(line, basename(file))) continue;
      named.add(file);
      const said = [...(touched.get(file) || [])].filter((name) => !dead.includes(name) && name !== basename(file) && holds(line, name));
      // A module's own row (its table's first cell) is read whatever the names say: most of it is behaviour, in words.
      const own = line.startsWith("|") && holds(line.split("|")[1], basename(file));
      if (said.length || own) read.push(`  ${at}${mark}  ${basename(file)}${own ? ", its own row" : ""}${said.length ? `: ${said.slice(0, 6).join(", ")}${said.length > 6 ? `, and ${said.length - 6} more` : ""}` : ""}`);
    }
  });
}
const show = (title, rows) => rows.length && console.log(`${title}\n${rows.join("\n")}\n`);
show("Names no code holds any more, still in the docs. Fix these:", stale);
show("Docs on a changed file: its own row, and lines naming something its change rewrote. Read each against the new code:", read);
show("New files no doc mentions (docs/modules.md lists the modules):", [...added].filter((f) => changed.includes(f) && /^(src|worker\/src|scripts)\//.test(f) && !named.has(f)).map((f) => `  ${f}`));
if (!stale.length && !read.length) console.log("No doc names what this branch changed.\n");
console.log("By hand: numbers and behaviour the docs state in words, the changed files' header comments, and the PR's title and description.");
