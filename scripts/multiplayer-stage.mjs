// Assemble an immutable staging candidate without executing any draft's code.
// The manual workflow alone switches its ephemeral checkout after verification.
// Keep the order identical to scripts/multiplayer-review.mjs on the motion draft.
import { execFileSync } from "node:child_process";

const [expected, ...extra] = process.argv.slice(2);
if (!/^[0-9a-f]{40}$/.test(expected || "") || extra.length) throw new Error("Expected the reviewed Git tree");
const branches = ["1483-roster", "1481-inspector", "1482-crowd", "1484-voice", "1485-ownership",
  "1486-motion", "1487-interactions", "1488-destinations", "1489-voice-egress", "1490-costs", "1491-rollout"];
const env = { ...process.env, GIT_AUTHOR_NAME: "Staging preview", GIT_COMMITTER_NAME: "Staging preview",
  GIT_AUTHOR_EMAIL: "preview@localhost.invalid", GIT_COMMITTER_EMAIL: "preview@localhost.invalid" };
const git = (...args) => execFileSync("git", args, { env, encoding: "utf8" }).trim();
const sha = ref => git("rev-parse", "--verify", "refs/remotes/origin/" + ref + "^{commit}");
let current = sha("rock");
for (const branch of branches) {
  const head = sha("codex/" + branch);
  const tree = git("merge-tree", "--write-tree", current, head).split("\n")[0];
  current = git("commit-tree", tree, "-p", current, "-p", head, "-m", "Staging preview of " + branch);
}
if (git("rev-parse", current + "^{tree}") !== expected)
  throw new Error("The base or a draft changed. Re-export and review the new tree before staging.");
process.stdout.write(current + "\n");
