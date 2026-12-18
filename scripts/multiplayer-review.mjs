// Export the eleven reviewed PR heads as a source tree. No fetch, checkout,
// ref updates or deployment. Keep merge objects outside the user's repository.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const branches = [
  "1483-roster", "1481-inspector", "1482-crowd", "1484-voice", "1485-ownership",
  "1486-motion", "1487-interactions", "1488-destinations", "1489-voice-egress",
  "1490-costs", "1491-rollout"
];
const cwd = fileURLToPath(new URL("..", import.meta.url));
const env = { ...process.env };
const git = (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
const sha = ref => git("rev-parse", "--verify", ref + "^{commit}");
const base = sha("origin/rock");
const heads = branches.map(name => {
  const branch = "origin/codex/" + name;
  return { branch, commit: sha(branch) };
});
const dir = mkdtempSync(join(tmpdir(), "ooga-multiplayer-"));
const source = join(dir, "source"), objects = join(dir, "objects");
mkdirSync(source);
mkdirSync(objects);
env.GIT_ALTERNATE_OBJECT_DIRECTORIES = [git("rev-parse", "--path-format=absolute", "--git-path", "objects"),
  env.GIT_ALTERNATE_OBJECT_DIRECTORIES].filter(Boolean).join(":");
env.GIT_OBJECT_DIRECTORY = objects;
env.GIT_AUTHOR_NAME = env.GIT_COMMITTER_NAME = "Offline review";
env.GIT_AUTHOR_EMAIL = env.GIT_COMMITTER_EMAIL = "review@localhost.invalid";
let current = base;
for (const { branch, commit } of heads) {
  const result = spawnSync("git", ["merge-tree", "--write-tree", current, commit], { cwd, env, encoding: "utf8" });
  if (result.status !== 0) throw new Error("Cannot combine " + branch + "\n" + result.stdout + result.stderr);
  const tree = result.stdout.split("\n")[0];
  current = git("commit-tree", tree, "-p", current, "-p", commit, "-m", "Offline review of " + branch);
}
writeFileSync(join(dir, "heads.json"), JSON.stringify({ base, heads, tree: git("rev-parse", current + "^{tree}") }, null, 2) + "\n");
// Extract the Git tree directly. A temporary index avoids holding the bundled
// artwork in memory and keeps the invoking checkout's index untouched.
env.GIT_INDEX_FILE = join(dir, "index");
git("read-tree", current);
git("checkout-index", "--all", "--prefix=" + source + "/");
process.stdout.write(source + "\n");
