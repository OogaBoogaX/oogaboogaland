// Only the read-only author job calls proposeHats. Fit one candidate at a time
// against the real generated registry so a bad hat cannot hold up its neighbours.
import { expandCast } from "./character-helpers.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkHandle, declaredIdentity } from "./character-identity.mjs";
import { authorEquipmentHats, checkEquipmentHatSources, hatHash, sourceDefinitions, writeEquipmentHats } from "./equipment-hats.mjs";

const read = (path) => readFileSync(path, "utf8");
const { formerOf } = globalThis.BL.contributorIdentities;
const handles = (row) => row.source.kind === "character" ? [row.source.handle, formerOf(row.source.handle)].filter(Boolean) : [];
const newHat = (owner, profile) => ({ id: owner.toLowerCase() + "-hat", label: owner + "'s hat", creator: owner,
  profile, parent: null, source: { kind: "character", handle: owner } });

const ownerOfHat = (text, handle) => {
  const identity = declaredIdentity(text, { requireHat: true });
  checkHandle(identity);
  if (identity.handle !== handle) throw new Error("Hat source does not match its filename");
  return identity.github && identity.github.toLowerCase() !== handle.toLowerCase() ? identity.github : handle;
};

const fitHat = (base) => {
  // Keep the physical bounds in one place. Refuse an empty run if a test is renamed.
  const result = execFileSync(process.execPath, ["--test", "--test-reporter=tap",
    "--test-name-pattern=^(apple fittings |closed apple hats |normal and slim recipients |unreviewed custom heads |hat sizing )",
    "worker/test/equipment-hats.test.mjs"], { cwd: base, timeout: 60000, encoding: "utf8", stdio: "pipe" });
  if (!/^# pass 5$/m.test(result)) throw new Error("Incomplete hat fitting run");
};

const attempt = (base, id, registration, fit) => {
  const dir = join(base, "src/equipment/hats"), index = join(dir, "catalog.json"), sources = join(dir, "sources.json");
  const catalog = read(index), registry = read(sources), before = new Set(readdirSync(dir));
  try {
    if (registration) {
      const next = JSON.parse(registry);
      next.items.push(registration);
      writeFileSync(sources, JSON.stringify(next, null, 2) + "\n");
    }
    authorEquipmentHats(base, [id]);
    fit(base);
    return JSON.parse(read(index)).items.find((row) => row.id === id).current;
  } catch (error) {
    // Only discard blobs created by this attempt, never a prior pass or retained version.
    writeFileSync(index, catalog);
    if (registration) writeFileSync(sources, registry);
    for (const name of readdirSync(dir)) if (!before.has(name) && /^[a-f0-9]{64}\.json$/.test(name)) unlinkSync(join(dir, name));
    writeEquipmentHats(base);
    throw error;
  }
};

export const proposeHats = (base, fit = fitHat) => {
  const definitions = sourceDefinitions(base), drift = checkEquipmentHatSources(base);
  const published = [], failed = [], brokenHats = [];
  const hold = (id, owners, reason) => {
    failed.push({ id, reason });
    brokenHats.push(...owners);
  };
  const ownersOf = (id) => handles(definitions.find((row) => row.id === id));
  for (const { id } of drift.failed) hold(id, ownersOf(id), "source or ownership check failed");
  for (const { id, current } of drift.geometryChanged) {
    try { published.push({ id, previous: current, version: attempt(base, id, null, fit) }); }
    catch { hold(id, ownersOf(id), "authoring or fitting failed"); }
  }

  // New hooks get a fresh item only. An old item removed from the source
  // registry still belongs to its wearers and must never be silently reused.
  const listed = new Set(definitions.flatMap(handles).map((name) => name.toLowerCase()));
  const directory = join(base, "src/characters");
  for (const file of readdirSync(directory).sort()) {
    if (!/^[A-Za-z0-9-]{1,39}\.js$/.test(file)) continue;
    const handle = file.slice(0, -3);
    if (listed.has(handle.toLowerCase())) continue;
    const text = expandCast(read(join(directory, file)));
    if (!/\b(hat|hatNodes)\s*(\(|:)/.test(text)) continue;
    try {
      const owner = ownerOfHat(text, handle);
      if (listed.has(owner.toLowerCase())) throw new Error("Ambiguous hat owner");
      const id = newHat(owner, "standard").id;
      if (JSON.parse(read(join(base, "src/equipment/hats/catalog.json"))).items.some((row) => row.id === id))
        throw new Error("Hat ID already published");
      // Try only the common fits. Hoods and special head shapes need an explicit definition.
      let version;
      for (const profile of ["closed-cap", "standard"]) {
        try { version = attempt(base, id, newHat(owner, profile), fit); break; }
        catch { /* Try the next fit after restoring this candidate. */ }
      }
      if (version) {
        published.push({ id, previous: null, version });
        listed.add(owner.toLowerCase());
      } else hold(handle, [handle], "new hat failed to build or fit");
    } catch { hold(handle, [handle], "check owner and register a unique hat ID"); }
  }
  return { published, failed, brokenHats };
};

// The writer checks the JSON against rock without executing a character file. Preserve every prior registration and published
// revision, including items that no longer have an active source.
export const checkHatUpdate = (base, previous, definitions) => {
  const next = sourceDefinitions(base), catalog = JSON.parse(read(join(base, "src/equipment/hats/catalog.json")));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(next.slice(0, definitions.length), definitions)) throw new Error("Existing hat definitions must not change");
  const listed = new Set(definitions.flatMap(handles).map((name) => name.toLowerCase()));
  for (const row of next.slice(definitions.length)) {
    if (!["closed-cap", "standard"].includes(row.profile) || !same(row, newHat(row.creator, row.profile))
      || previous.some((old) => old.id === row.id) || !catalog.items.some((item) => item.id === row.id))
      throw new Error("Unexpected new hat registration");
    const names = handles(row), path = (name) => join(base, "src/characters", name + ".js");
    const handle = names.find((name) => existsSync(path(name)));
    if (!handle || names.some((name) => listed.has(name.toLowerCase()))) throw new Error("Missing or already registered hat owner");
    const text = expandCast(read(path(handle)));
    if (ownerOfHat(text, handle) !== row.creator || catalog.sources[row.id] !== hatHash(text))
      throw new Error("Hat registration does not match its source on rock");
    for (const name of names) listed.add(name.toLowerCase());
  }
  for (const old of previous) {
    const row = catalog.items.find((item) => item.id === old.id);
    if (!row || row.creator !== old.creator || !same(row.parent, old.parent)
      || !same(row.versions.slice(0, old.versions.length), old.versions)) throw new Error("Lost hat ownership or history");
  }
  for (const row of catalog.items) {
    const old = previous.find((item) => item.id === row.id);
    if (same(row, old)) continue;
    const source = next.find((item) => item.id === row.id);
    if (!source || source.creator !== row.creator || source.label !== row.label || !same(row.parent, source.parent)
      || !same(row.versions, [...new Set([...(old?.versions || []), row.current])])) throw new Error("Unexpected hat catalog change");
    if (!/^[a-f0-9]{64}$/.test(row.current)) throw new Error("Invalid current hat revision");
    const revision = JSON.parse(read(join(base, "src/equipment/hats", row.current + ".json")));
    if (revision.format !== 2 || revision.profile !== source.profile) throw new Error("Hat fitting profile does not match registration");
  }
  return writeEquipmentHats(base);
};
