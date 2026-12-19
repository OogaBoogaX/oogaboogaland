// Equipment batches from rock (.github/workflows/equipment-pieces.yml). --author <dir> extracts wardrobe pieces and fits hats in the read-only job.
// --labels <base> <branch> preserves names edited on the open PR. --apply <equipment dir> takes only JSON
// from that job, validates it and regenerates the browser and Worker files without running character code.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { authorWardrobe, writeWardrobe } from "./equipment-wardrobe.mjs";
import { sourceDefinitions } from "./equipment-hats.mjs";
import { proposeHats, checkHatUpdate } from "./equipment-hat-batch.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wardrobe = join(root, "src/equipment/wardrobe");
const PIECE = /^[a-f0-9]{64}\.json$/;
const read = (file) => readFileSync(file, "utf8");
const catalogOf = (dir) => existsSync(join(dir, "catalog.json")) ? JSON.parse(read(join(dir, "catalog.json"))).items : [];

// A reviewed name for a piece: `<slot>:<handle>` to a short name.
const checkLabels = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 512) throw new Error("Invalid wardrobe labels");
  for (const [key, label] of Object.entries(value))
    if (!/^[a-zA-Z]+:[A-Za-z0-9-]{1,39}$/.test(key) || typeof label !== "string" || !label.trim() || label.length > 80) throw new Error(`Invalid wardrobe label ${key}`);
  return value;
};

export const wardrobeChanges = (previous, after) => {
  const before = new Map(previous.map((row) => [row.version, row]));
  const added = after.filter((row) => !row.retired && (!before.has(row.version) || before.get(row.version).retired));
  const retired = after.filter((row) => row.retired && before.has(row.version) && !before.get(row.version).retired);
  const renamed = after.filter((row) => before.has(row.version) && before.get(row.version).label !== row.label)
    .map((row) => ({ ...row, was: before.get(row.version).label }));
  const credited = after.filter((row) => before.has(row.version) && before.get(row.version).creators.join(",") !== row.creators.join(","))
    .map((row) => ({ ...row, was: before.get(row.version).creators }));
  const waiting = new Set([...added, ...retired, ...renamed, ...credited].map((row) => row.version)).size;
  return { added, retired, renamed, credited, waiting };
};

const author = (out) => {
  const before = catalogOf(wardrobe), { published, failed, brokenHats } = proposeHats(root);
  // Save failures even if a whole character file later prevents wardrobe extraction.
  const hatLines = [];
  if (failed.length) {
    hatLines.push("**Hats held for manual review**", "");
    for (const { id, reason } of failed) hatLines.push(`- ${id} — ${reason}. Check the character hook and its fitting profile before publishing.`);
    hatLines.push("");
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "hats.md"), hatLines.length ? ["## Hats waiting on a maintainer", "", ...hatLines.slice(2)].join("\n") + "\n" : "");
  authorWardrobe(root, brokenHats);
  const changes = wardrobeChanges(before, catalogOf(wardrobe)), { added, retired, renamed, credited } = changes;
  const report = { ...changes, waiting: changes.waiting + published.length, hats: { published, failed } };
  const who = (row) => row.creators.join(", ");
  const lines = ["## Equipment pieces from rock", ""];
  if (added.length) {
    lines.push("**New wardrobe pieces**", "", "| Slot | Name | From |", "|---|---|---|");
    for (const row of added) lines.push(`| ${row.slot} | ${row.label} | ${who(row)} |`);
    lines.push("", "A generic name (\"X's shirt\") can be replaced on this branch in `src/equipment/wardrobe/labels.json`, keyed `<slot>:<handle>`, and the next run keeps it.", "");
  }
  if (retired.length) {
    lines.push("**Retired** (no character makes these any more; whoever wears one keeps it)", "", "| Slot | Name | From |", "|---|---|---|");
    for (const row of retired) lines.push(`| ${row.slot} | ${row.label} | ${who(row)} |`);
    lines.push("");
  }
  if (renamed.length) {
    lines.push("**Renamed**", "");
    for (const row of renamed) lines.push(`- ${row.slot}: ${row.was} → ${row.label}`);
    lines.push("");
  }
  if (credited.length) {
    lines.push("**Wardrobe creator credits**", "");
    for (const row of credited) lines.push(`- ${row.slot}: ${row.label} — ${row.was.join(", ")} → ${who(row)}`);
    lines.push("");
  }
  if (published.length) {
    lines.push("**Hats that passed fitting**", "");
    for (const { id, previous, version } of published) lines.push(`- ${id} (${previous ? "update" : "new"}) — ${version}`);
    lines.push("");
  }
  lines.push(...hatLines);
  if (lines.length === 2) lines.push("Nothing new: every piece the characters make is published.");
  writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  writeFileSync(join(out, "report.md"), lines.join("\n") + "\n");
  return report;
};

const mergeLabels = (baseFile, branchFile) => {
  const file = join(wardrobe, "labels.json"), rock = existsSync(file) ? checkLabels(JSON.parse(read(file))) : {};
  const base = checkLabels(JSON.parse(read(baseFile))), branch = checkLabels(JSON.parse(read(branchFile)));
  // A name added, changed or taken away on the branch since it was cut is the maintainer's; every other entry is rock's.
  for (const key of new Set([...Object.keys(base), ...Object.keys(branch)])) {
    if (base[key] === branch[key]) continue;
    if (Object.hasOwn(branch, key)) rock[key] = branch[key]; else delete rock[key];
  }
  writeFileSync(file, JSON.stringify(checkLabels(rock), null, 2) + "\n");
  return { labels: Object.keys(rock).length };
};

const copyData = (from, to, extra) => {
  for (const name of readdirSync(from)) {
    const file = join(from, name), dest = join(to, name);
    if (name === extra) {
      if (name === "labels.json") checkLabels(JSON.parse(read(file)));
    } else if (PIECE.test(name)) {
      if (existsSync(dest)) {
        if (read(dest) !== read(file)) throw new Error(`Immutable equipment file changed: ${name}`);
        continue;
      }
    } else if (name !== "catalog.json") throw new Error(`Unexpected equipment file: ${name}`);
    copyFileSync(file, dest);
  }
};

export const applyEquipment = (base, from) => {
  const hats = join(base, "src/equipment/hats"), previous = catalogOf(hats), definitions = sourceDefinitions(base);
  copyData(join(from, "hats"), hats, "sources.json");
  copyData(join(from, "wardrobe"), join(base, "src/equipment/wardrobe"), "labels.json");
  return { hats: checkHatUpdate(base, previous, definitions), wardrobe: writeWardrobe(base) };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, dir, other] = process.argv.slice(2);
  if (!["--author", "--apply", "--labels"].includes(mode) || !dir || mode === "--labels" && !other)
    throw new Error("Usage: node scripts/equipment-pieces.mjs --author <report dir> | --labels <base labels> <branch labels> | --apply <authored equipment dir>");
  console.log(JSON.stringify(mode === "--author" ? author(dir) : mode === "--labels" ? mergeLabels(dir, other) : applyEquipment(root, dir)));
}
