// Renames an Ooga in the cast to its owner's GitHub login, after the owner renames their account or to mend a handle
// that never matched: `npm run character:rename -- <handle> <login>`. Maintainers only. It asks GitHub that the login is
// a person's account (and, where the Ooga's login has changed, that its old login no longer is another's), then changes
// the character file, what its hashed looks come from (`FORMER`), the hash its baked looks were made from (`SOURCES`), the hats and wardrobe pieces credited to it, and
// writes the migration for the handles D1 keeps. It runs no git. docs/account-rename-operator-path.md says how it lands.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LOGIN } from "../worker/src/contributor-policy.js";
import { expandCast } from "./character-helpers.mjs";
import { sourceOf } from "./character-bake.mjs";
import { declaredIdentity } from "./character-identity.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CREDITS = ["src/equipment/hats/catalog.json", "src/equipment/hats/sources.json", "src/equipment/wardrobe/catalog.json", "src/equipment/wardrobe/labels.json"];
// The tables that keep a handle, and their columns (worker/migrations).
const KEPT = [["character_published", "handle"], ["character_update_notices", "handle"], ["player_profiles", "character"]];

/** A character file's source under its new handle, with no separate `github` line. */
export const renameSource = (source, login) => {
  const out = source.replace(/^([ \t]+handle:[ \t]*)(["'])[A-Za-z0-9-]+\2/m, `$1$2${login}$2`).replace(/^[ \t]+github:[ \t]*(["'])[A-Za-z0-9-]+\1,?[ \t]*\r?\n/m, "");
  const now = declaredIdentity(out);
  if (now.handle !== login || now.github) throw new Error("Write `handle` and `github` each on a line of its own, then run this again");
  return out;
};

// Keep the references in the file, but link bakes by the same expanded
// source that the cast registers, including every earlier rename.
export const renamedSources = (sources, source, renamed) => {
  const was = sourceOf(expandCast(source)), now = sourceOf(expandCast(renamed));
  const next = { ...sources, [now]: [was, ...(sources[was] || [])] };
  delete next[was];
  return next;
};

/** The SQL that moves the handles the Worker's tables keep. */
export const renameSql = (pairs) => pairs.flatMap(([from, to]) => KEPT.map(([table, column]) =>
  `UPDATE ${table} SET ${column} = '${to}' WHERE ${column} = '${from}' COLLATE NOCASE;`)).join("\n");

const account = async (path) => {
  const reply = await fetch(`https://api.github.com/${path}`, { headers: { accept: "application/vnd.github+json", "user-agent": "oogaboogaland" }, signal: AbortSignal.timeout(15000) });
  if (reply.status === 404) return null;
  if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`);
  return reply.json();
};

const rename = async (from, to) => {
  const file = join(root, "src/characters", `${from}.js`), next = join(root, "src/characters", `${to}.js`);
  if (!existsSync(file) || !readdirSync(dirname(file)).includes(`${from}.js`)) throw new Error(`There is no src/characters/${from}.js`);
  if (!LOGIN.test(to || "") || to.includes("--")) throw new Error("Name the owner's GitHub login");
  const source = readFileSync(file, "utf8"), { github = from } = declaredIdentity(source);
  const taken = readdirSync(dirname(file)).some((f) => f.toLowerCase() === `${to}.js`.toLowerCase() && f !== `${from}.js`);
  if (taken) throw new Error(`src/characters/${to}.js is already somebody's`);
  const owner = await account(`users/${to}`);
  if (owner?.type !== "User" || owner.login !== to) throw new Error(`${to} is not a person's GitHub login, spelled as GitHub spells it`);
  if (github.toLowerCase() !== to.toLowerCase()) {
    // A changed login is the same account only if its old one is free or, as GitHub redirects it, still leads to it.
    const old = await account(`users/${github}`);
    if (old && old.id !== owner.id) throw new Error(`${github} is another account now; check who owns this Ooga before renaming it`);
    console.log(`${github} is now ${to} (account ${owner.id}). Check that number is the owner's, in the island's players table, before this merges.`);
  }
  const renamed = renameSource(source, to);
  // What its looks are hashed from stays its first name.
  const identities = join(root, "src/js/contributor-identities.js"), text = readFileSync(identities, "utf8");
  const { FORMER } = globalThis.BL.contributorIdentities, first = FORMER[github.toLowerCase()] || from;
  const rows = { ...FORMER };
  delete rows[github.toLowerCase()];
  rows[to.toLowerCase()] = first;
  const list = Object.keys(rows).sort().map((login) => `    ${JSON.stringify(login)}: ${JSON.stringify(rows[login])}`).join(",\n");
  // And the looks its owner baked from the file stay theirs to change.
  const sources = renamedSources(globalThis.BL.contributorIdentities.SOURCES, source, renamed);
  const hashes = Object.keys(sources).sort().map((hash) => `    ${JSON.stringify(hash)}: Object.freeze(${JSON.stringify(sources[hash])})`).join(",\n");
  writeFileSync(identities, text.replace(/(const FORMER = Object\.freeze\(\{\n)[\s\S]*?(\n  \}\);)/, (_, a, b) => a + list + b)
    .replace(/(const SOURCES = Object\.freeze\(\{\n)[\s\S]*?(\n?  \}\);)/, (_, a, b) => a + hashes + (b.startsWith("\n") ? b : "\n" + b)));
  rmSync(file);
  writeFileSync(next, renamed);
  for (const path of CREDITS) {
    const at = join(root, path), before = readFileSync(at, "utf8");
    writeFileSync(at, before.replaceAll(`"${from}"`, `"${to}"`).replace(new RegExp(`"([a-z]+):${from}"`, "g"), `"$1:${to}"`));
  }
  const migrations = join(root, "worker/migrations"), last = Math.max(...readdirSync(migrations).map((f) => parseInt(f, 10) || 0));
  const name = `${String(last + 1).padStart(4, "0")}_rename_${to.toLowerCase().replace(/-/g, "_")}.sql`;
  writeFileSync(join(migrations, name), `-- ${from}'s Ooga is named by its owner's GitHub login, ${to} (scripts/character-rename.mjs).\n${renameSql([[from, to]])}\n`);
  console.log(`${from} is now ${to}, with worker/migrations/${name}. Look for what else names it: git grep -niw -- ${from}`);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await rename(...process.argv.slice(2)); } catch (error) { console.error(error.message); process.exit(1); }
}
