// Equipment proposals from rock (.github/workflows/equipment-pieces.yml). --author <dir> extracts wardrobe pieces and fits hats in the read-only job.
// --apply <equipment dir> selects one change from the JSON
// from that job, validates it and regenerates the browser and Worker files without running character code.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
    lines.push("", "A generic name (\"X's shirt\") can be replaced in `src/equipment/wardrobe/labels.json`, keyed `<slot>:<handle>`, through a separate PR.", "");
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

// Select one catalog entry on the trusted writer, never a path supplied by the
// report. Apply the next entry from a fresh extraction after this one merges.
const archive = (from, to, version) => {
  const name = version + ".json";
  if (!PIECE.test(name)) throw new Error("Invalid equipment archive name");
  const file = join(from, name), dest = join(to, name);
  if (!existsSync(dest)) copyFileSync(file, dest);
  else if (read(dest) !== read(file)) throw new Error(`Immutable equipment file changed: ${name}`);
  return JSON.parse(read(dest));
};
const catalog = dir => JSON.parse(read(join(dir, "catalog.json")));
const save = (dir, name, data) => writeFileSync(join(dir, name), JSON.stringify(data, null, 2) + "\n");

export const applyEquipment = (base, from) => {
  const hats = join(base, "src/equipment/hats"), incoming = join(from, "hats");
  const before = catalog(hats), after = catalog(incoming);
  const hat = after.items.find(row => row.current !== before.items.find(old => old.id === row.id)?.current);
  if (hat) {
    const previous = before.items.slice(), definitions = sourceDefinitions(base);
    const index = before.items.findIndex(row => row.id === hat.id);
    if (index === -1) before.items.push(hat);
    else before.items[index] = hat;
    if (!definitions.some(row => row.id === hat.id)) {
      const sources = JSON.parse(read(join(incoming, "sources.json")));
      const added = sources.items.find(row => row.id === hat.id);
      if (!added) throw new Error("Missing new hat registration");
      save(hats, "sources.json", { format: 1, items: [...definitions, added] });
    }
    const revision = archive(incoming, hats, hat.current);
    archive(incoming, hats, revision.content);
    before.sources[hat.id] = after.sources[hat.id];
    save(hats, "catalog.json", before);
    checkHatUpdate(base, previous, definitions);
    return { kind: "hat", id: hat.id, version: hat.current };
  }
  const dir = join(base, "src/equipment/wardrobe"), proposed = join(from, "wardrobe");
  const current = catalog(dir), rows = catalogOf(proposed);
  const { added, credited, renamed, retired } = wardrobeChanges(current.items, rows);
  const change = added[0] || credited[0] || renamed[0] || retired[0];
  if (!change) return null;
  const row = rows.find(item => item.version === change.version);
  const index = current.items.findIndex(item => item.version === row.version);
  if (index !== -1 && (current.items[index].id !== row.id || current.items[index].slot !== row.slot))
    throw new Error("Existing wardrobe identity changed");
  // Insert in authored order even when a new label changes the position.
  // Other pending renames will move too, so only anchor on settled rows.
  if (index !== -1) current.items.splice(index, 1);
  const moving = new Set([...added, ...renamed, ...retired].map(item => item.version));
  const following = new Set(rows.slice(rows.indexOf(row) + 1).map(item => item.version));
  const next = current.items.findIndex(item => following.has(item.version) && !moving.has(item.version));
  current.items.splice(next === -1 ? current.items.length : next, 0, row);
  archive(proposed, dir, row.version);
  save(dir, "catalog.json", current);
  writeWardrobe(base);
  return { kind: "wardrobe", id: row.id, version: row.version };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, dir] = process.argv.slice(2);
  if (!["--author", "--apply"].includes(mode) || !dir)
    throw new Error("Usage: node scripts/equipment-pieces.mjs --author <report dir> | --apply <authored equipment dir>");
  console.log(JSON.stringify(mode === "--author" ? author(dir) : applyEquipment(root, dir)));
}
