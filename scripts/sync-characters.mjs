// OBL merges only: materialize missing Oogatron contributors before the site build.
// Existing handles AND GitHub aliases always win, including a just-merged custom file.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { characterSource, generatedRow } from "./character-default.mjs";
export { characterSource };
import { readCharacters } from "./characters.mjs";
import { MAX_CHARACTERS, contributorRows, readContributorSnapshot } from "../worker/src/contributor-policy.js";
import { checkCharacterIdentities, mergedPull } from "./contributor-pr.mjs";
import { declaredIdentity } from "./character-identity.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const missingCharacters = (rows, existing) => {
  const taken = new Set();
  for (const row of existing) {
    taken.add(row.handle.toLowerCase());
    if (row.github) taken.add(row.github.toLowerCase());
  }
  return rows.filter((row) => !taken.has(row.handle.toLowerCase()));
};
// Only untouched generated aliases may retire, and only when their confirmed
// owner already has a character. A custom look/voice/source is never removed.
export const retiredCharacters = (existing, sourceFor) => {
  const retired = [];
  for (const row of existing) {
    const owner = globalThis.BL.contributorIdentities.ownerOf(row.handle);
    if (owner === row.handle || !existing.some((c) => c !== row && [c.handle, c.github].some((key) => key?.toLowerCase() === owner.toLowerCase()))) continue;
    const file = `${row.handle.toLowerCase()}.js`, source = sourceFor(file);
    if (source === characterSource(row)) retired.push({ file, source });
  }
  return retired;
};

// The build job can describe a change but cannot supply a program or
// pathname for the writer. Reproduce each addition using trusted inputs.
const fingerprint = source => createHash("sha256").update(source).digest("hex");
export const defaultAdditions = (hashes, eligible) => {
  if (!Array.isArray(hashes) || hashes.length > MAX_CHARACTERS || new Set(hashes).size !== hashes.length)
    throw new Error("Invalid character additions");
  // Activity can advance while the writer waits. Use its fresh dates.
  const allowed = new Map(eligible.map(row => [fingerprint(row.handle), row]));
  return hashes.map(hash => {
    if (!allowed.has(hash)) throw new Error("Contributor snapshot or reserved identities changed, rebuild the page");
    return allowed.get(hash);
  });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(root, "untracked", "new-characters");
  const sourceFor = (file) => { const path = join(root, "src", "characters", file); return existsSync(path) ? readFileSync(path, "utf8") : null; };
  if (process.argv[2] === "--artifact") {
    const file = join(process.argv[3], "manifest.json");
    const plan = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { mappings: [], defaults: [], retired: [] };
    if (![plan.mappings, plan.defaults, plan.retired].every(list => Array.isArray(list) && list.length <= MAX_CHARACTERS &&
        list.every(hash => typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash)) && new Set(list).size === list.length))
      throw new Error("Invalid character plan");
    if (plan.mappings.length) {
      const pr = await mergedPull();
      if (!pr) throw new Error("No merged PR for character mappings");
      const changed = await checkCharacterIdentities(pr, true);
      if (changed.length !== plan.mappings.length || changed.some(name => !plan.mappings.includes(fingerprint(sourceFor(name)))))
        throw new Error("Character identity mappings changed");
    }
    // Read declarations as text. Only the checked-out generator writes JS.
    const identities = readdirSync(join(root, "src", "characters")).filter(name => name.endsWith(".js")).map(name => {
      const source = sourceFor(name), identity = declaredIdentity(source);
      return generatedRow(source, identity.handle) || identity;
    });
    const allowed = retiredCharacters(identities, sourceFor);
    const gone = new Set();
    for (const hash of plan.retired) {
      const old = allowed.find(row => fingerprint(row.source) === hash);
      if (!old) throw new Error("Retirement no longer matches an untouched alias");
      gone.add(old.file);
    }
    const eligible = plan.defaults.length ? missingCharacters(contributorRows(await readContributorSnapshot()), identities) : [];
    const additions = defaultAdditions(plan.defaults, eligible);
    if (additions.length > Math.max(0, MAX_CHARACTERS - identities.length + gone.size)) throw new Error("Cast limit");
    for (const row of additions) writeFileSync(join(root, "src", "characters", row.handle + ".js"), characterSource(row), { flag: "wx" });
    for (const name of gone) rmSync(join(root, "src", "characters", name));
    process.exit(0);
  }
  let changed = [];
  if (process.argv[2] === "--merge") {
    const pr = await mergedPull();
    if (!pr) { console.log("characters: not an OBL PR merge; no reconciliation"); process.exit(0); }
    changed = await checkCharacterIdentities(pr, true);
  }
  // A saved raw snapshot is useful for a reproducible build; the baked jumbotron
  // is not an onboarding source.
  const stats = process.argv[2] && process.argv[2] !== "--merge" ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await readContributorSnapshot();
  const existing = readCharacters(), missing = missingCharacters(contributorRows(stats), existing);
  const retired = retiredCharacters(existing, sourceFor);
  // The cast is the crew that lives on the island, bounded by its frame and NPC budgets. A contributor past it, the
  // newest first, needs no file: they sign in with a default Ooga of their own all the same (worker/src/open-joining.js).
  const room = Math.max(0, MAX_CHARACTERS - (existing.length - retired.length));
  if (missing.length > room) {
    console.log(`characters: the cast is full at ${MAX_CHARACTERS}; ${missing.length - room} newer contributors stay out of it`);
    missing.sort((a, b) => a.joined - b.joined).length = room;
  }
  for (const row of missing) {
    // Exclusive creation is a second guard: never overwrite even an unregistered file.
    writeFileSync(join(root, "src", "characters", `${row.handle}.js`), characterSource(row), { flag: "wx" });
  }
  for (const row of retired) rmSync(join(root, "src", "characters", row.file));
  changed = changed.filter((file) => !retired.some((row) => row.file === file));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "manifest.json"), JSON.stringify({
    mappings: changed.map(name => fingerprint(sourceFor(name))),
    defaults: missing.map(row => fingerprint(row.handle)),
    retired: retired.map(row => fingerprint(row.source))
  }) + "\n");
  console.log(`characters: added ${missing.length}, retired ${retired.length} untouched aliases, preserved custom profiles`);
}
