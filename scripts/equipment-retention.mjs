// Read-only release checks: retain all publicly offered versions before migrations, then recheck distinct
// saved D1 versions before deployment. Neither source contains account IDs or other player data.
import { createHash } from "node:crypto";
import { appendFileSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";

const MAX_RESULT_BYTES = 128 * 1024, MAX_VERSIONS = 256;
const HASH = /^[a-f0-9]{64}$/, ITEM = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ORIGINS = { staging: "https://oogaboogaland-staging.wickedsmartbitcoin.workers.dev", production: "https://oogabooga.land" };
const schema = readFileSync(new URL("../src/js/equipment-hats.js", import.meta.url), "utf8");
const fail = message => { throw new Error(`Equipment retention: ${message}`); };
const read = (root, relative, limit) => {
  const path = join(root, relative);
  let stat, actual;
  try { stat = lstatSync(path); actual = realpathSync(path); } catch { fail("required target file is missing"); }
  if (!stat.isFile() || !actual.startsWith(root + sep) || stat.size > limit) fail("invalid target file");
  const bytes = readFileSync(path);
  if (bytes.byteLength > limit) fail("target file exceeds its bound");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { fail("invalid target encoding"); }
};
const parse = (text, message) => { try { return JSON.parse(text); } catch { fail(message); } };

// Read JSONC without evaluating it. Preserve strings while removing comments and trailing commas.
const parseWranglerConfig = (source) => {
  let clean = "", quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) { clean += c; if (c === "\\") clean += source[++i] || ""; else if (c === '"') quoted = false; continue; }
    if (c === '"') { quoted = true; clean += c; continue; }
    if (c === "/" && source[i + 1] === "/") { while (i < source.length && source[i] !== "\n") i++; clean += "\n"; continue; }
    if (c === "/" && source[i + 1] === "*") { const end = source.indexOf("*/", i + 2); if (end < 0) throw new Error("Unclosed config comment"); i = end + 1; clean += " "; continue; }
    if (c === "," && /^\s*[}\]]/.test(source.slice(i + 1))) continue;
    clean += c;
  }
  // Comments can separate a final comma from its closing token; repeat with the comment-free input once.
  if (clean !== source && /,\s*[}\]]/.test(clean)) return parseWranglerConfig(clean);
  return JSON.parse(clean);
};
const enabledFor = (root, environment) => {
  if (!Object.hasOwn(ORIGINS, environment)) fail("explicit valid environment required");
  let config;
  try { config = parseWranglerConfig(read(root, `wrangler.${environment}.jsonc`, MAX_RESULT_BYTES)); } catch { fail("invalid target environment config"); }
  if (config.name !== `oogaboogaland-${environment}` || config.vars?.ENVIRONMENT !== environment || config.vars.SITE_ORIGIN !== ORIGINS[environment])
    fail("target environment differs");
  const enabled = config.vars?.EQUIPMENT_ENABLED;
  if (enabled === undefined || enabled === "0") return false;
  if (enabled !== "1") fail("invalid feature flag");
  return true;
};
const targetRegistry = root => {
  // An older target cannot silently opt into equipment without the retention-aware release tools.
  read(root, "scripts/equipment-retention.mjs", MAX_RESULT_BYTES);
  const catalog = parse(read(root, "src/equipment/hats/catalog.json", MAX_RESULT_BYTES), "invalid target catalog");
  if (![1, 2].includes(catalog.format) || !Array.isArray(catalog.items) || catalog.items.length > 32) fail("invalid target catalog");
  // Only the approved tool's shared validator executes; target catalog/archive inputs stay JSON.
  const context = vm.createContext({ rows: JSON.stringify(catalog.items) });
  vm.runInContext(schema, context, { timeout: 1000 });
  const archives = new Map(), revisions = {};
  let count = 0;
  for (const item of catalog.items) {
    if (!item || typeof item.id !== "string" || !ITEM.test(item.id) || item.id.length > 64
      || !Array.isArray(item.versions) || (count += item.versions.length) > MAX_VERSIONS) fail("invalid target registry");
    for (const version of item.versions) {
      if (!HASH.test(version || "")) fail("invalid target version");
      const text = read(root, `src/equipment/hats/${version}.json`, context.BL.equipmentHats.MAX_BYTES);
      if (createHash("sha256").update(text).digest("hex") !== version) fail("saved hat archive digest differs");
      context.archive = text; context.item = item.id;
      let archive;
      try {
        archive = vm.runInContext("BL.equipmentHats.validate(JSON.parse(archive),item)", context, { timeout: 1000 });
        if (context.BL.equipmentHats.encode(archive) !== text) fail("saved hat archive is not canonical");
      } catch { fail("saved hat archive is invalid or noncanonical"); }
      archives.set(version, archive);
      revisions[version] = { item: item.id, content: archive.format === 2 ? archive.content
        : createHash("sha256").update(context.BL.equipmentHats.encode(context.BL.equipmentHats.contentOf(archive))).digest("hex"),
      profile: archive.format === 2 ? archive.profile : context.BL.equipmentHats.legacyProfile(item.id), parent: archive.format === 2 ? archive.parent : null };
    }
  }
  context.revisions = JSON.stringify(revisions);
  try { vm.runInContext("BL.equipmentHats.register(JSON.parse(rows),JSON.parse(revisions))", context, { timeout: 1000 }); }
  catch { fail("invalid target registry"); }
  return { context, archives };
};
const retain = (root, { context, archives }, rows) => {
  const seen = new Set(), contents = new Set();
  for (const row of rows) {
    if (!row || typeof row !== "object" || Object.keys(row).sort().join(",") !== "item,version"
      || typeof row.item !== "string" || row.item.length > 64 || row.item === "none" || !ITEM.test(row.item) || !HASH.test(row.version || ""))
      fail("expected only item/version pairs");
    const key = row.item + ":" + row.version;
    if (seen.has(key)) fail("version pairs are not distinct");
    seen.add(key);
    if (!context.BL.equipmentHats.has(row.item, row.version)) fail("target omits a retained hat version");
    const archive = archives.get(row.version);
    if (archive.format !== 2 || contents.has(archive.content)) continue;
    // A retained revision is usable only with its complete geometry. The manifest hash also pins
    // item, fit profile and parent, so a shared blob cannot silently refit or reparent a saved choice.
    const text = read(root, `src/equipment/hats/${archive.content}.json`, context.BL.equipmentHats.MAX_BYTES);
    if (createHash("sha256").update(text).digest("hex") !== archive.content) fail("saved hat content digest differs");
    context.content = text;
    try {
      if (vm.runInContext("BL.equipmentHats.encode(BL.equipmentHats.validateContent(JSON.parse(content)))", context, { timeout: 1000 }) !== text)
        fail("saved hat content is not canonical");
    } catch { fail("saved hat content is invalid or noncanonical"); }
    contents.add(archive.content);
  }
  return seen.size;
};

// The wardrobe's pieces are immutable and every one ever published stays in its catalog, retired or not
// (src/equipment/wardrobe). A release keeps every piece the live site lists, each whole and matching its hash.
const WARDROBE_MAX = 1024, wardrobeSchema = readFileSync(new URL("../src/js/equipment-wardrobe.js", import.meta.url), "utf8");
const retainWardrobe = (root, rows) => {
  let catalog;
  try { catalog = parse(read(root, "src/equipment/wardrobe/catalog.json", 1024 * 1024), "invalid target wardrobe catalog"); }
  catch { if (rows.length) fail("target has no wardrobe for a published piece"); return 0; }
  if (catalog.format !== 1 || !Array.isArray(catalog.items) || catalog.items.length > WARDROBE_MAX) fail("invalid target wardrobe catalog");
  // Wardrobe IDs start with the exact slot name (including hairColor and eyeColor). Use the game's registry.
  const context = vm.createContext({ rows: JSON.stringify(catalog.items) });
  vm.runInContext(wardrobeSchema, context, { timeout: 1000 });
  try { vm.runInContext("BL.equipmentWardrobe.register(JSON.parse(rows))", context, { timeout: 1000 }); }
  catch { fail("invalid target wardrobe catalog"); }
  const target = context.BL.equipmentWardrobe;
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== "object" || Object.keys(row).sort().join(",") !== "id,version" || typeof row.id !== "string"
      || row.id.length > 64 || typeof row.version !== "string" || !HASH.test(row.version) || seen.has(row.id)) fail("expected only wardrobe id/version pairs");
    seen.add(row.id);
    if (!target.has(row.id, row.version)) fail("target omits a published wardrobe piece");
    const text = read(root, `src/equipment/wardrobe/${row.version}.json`, target.MAX_BYTES);
    if (createHash("sha256").update(text).digest("hex") !== row.version) fail("wardrobe piece digest differs");
    context.content = text; context.slot = target.get(row.id).slot;
    try {
      if (vm.runInContext("BL.equipmentWardrobe.encode(BL.equipmentWardrobe.validateContent(JSON.parse(content), slot))", context, { timeout: 1000 }) !== text)
        fail("wardrobe piece is not canonical");
    } catch { fail("wardrobe piece is invalid or noncanonical"); }
  }
  return seen.size;
};
const publishedWardrobe = async (fetcher, origin, signal, deadline) => {
  const response = await Promise.race([fetcher(`${origin}/api/equipment/wardrobe/catalog`, {
    credentials: "omit", cache: "no-store", redirect: "error", headers: { accept: "application/json" }, signal }), deadline]);
  // A Worker from before the wardrobe has nothing published to keep.
  if (response.status === 404) { await response.body?.cancel(); return []; }
  if (!response.ok || !(response.headers.get("content-type") || "").startsWith("application/json")) fail("published wardrobe unavailable");
  const text = await Promise.race([response.text(), deadline]);
  if (Buffer.byteLength(text) > MAX_RESULT_BYTES) fail("published wardrobe exceeds its bound");
  const value = parse(text, "invalid published wardrobe");
  if (!value || Object.keys(value).sort().join(",") !== "format,items" || value.format !== 1 || !Array.isArray(value.items) || value.items.length > WARDROBE_MAX)
    fail("invalid published wardrobe");
  return value.items;
};

export const validateEquipmentRetention = (releaseDir, environment, resultJSON) => {
  const root = realpathSync(releaseDir);
  if (!enabledFor(root, environment)) return { enabled: false, retained: 0 };
  const context = targetRegistry(root);
  if (typeof resultJSON !== "string" || Buffer.byteLength(resultJSON) > MAX_RESULT_BYTES) fail("invalid or oversized D1 result");
  const result = parse(resultJSON, "invalid D1 result");
  if (!Array.isArray(result) || result.length !== 1 || result[0]?.success !== true || !Array.isArray(result[0].results)
    || result[0].results.length > MAX_VERSIONS) fail("incomplete or oversized D1 result");
  return { enabled: true, retained: retain(root, context, result[0].results) };
};

export const preflightEquipmentRetention = async ({ releaseDir, environment, fetcher = fetch, timeoutMs = 4000 }) => {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 10000) fail("explicit valid environment required");
  const root = realpathSync(releaseDir);
  const enabled = enabledFor(root, environment), context = enabled ? targetRegistry(root) : null, controller = new AbortController();
  let timer, reader = null;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => {
    controller.abort(); reader?.cancel().catch(() => {}); reject(new Error("Equipment retention: public catalog deadline exceeded"));
  }, timeoutMs); });
  try {
    const response = await Promise.race([fetcher(`${ORIGINS[environment]}/api/equipment/catalog`, {
      credentials: "omit", cache: "no-store", redirect: "error", headers: { accept: "application/json" }, signal: controller.signal
    }), deadline]);
    // The first equipment deployment follows an older Worker that has no registry endpoint.
    if (response.status === 404) { await response.body?.cancel(); return { enabled, retained: 0, bootstrap: true }; }
    if (!response.ok || !(response.headers.get("content-type") || "").startsWith("application/json")
      || Number(response.headers.get("content-length")) > MAX_RESULT_BYTES || !response.body) fail("published catalog unavailable");
    reader = response.body.getReader();
    const chunks = []; let size = 0;
    for (;;) {
      const part = await Promise.race([reader.read(), deadline]); if (part.done) break;
      size += part.value.byteLength; if (size > MAX_RESULT_BYTES) fail("published catalog exceeds its bound"); chunks.push(part.value);
    }
    const value = parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)), "invalid published catalog");
    if (!value || Object.keys(value).sort().join(",") !== "format,items" || value.format !== 1 || !Array.isArray(value.items) || value.items.length > 32)
      fail("invalid published registry");
    const rows = [], ids = new Set();
    for (const item of value.items) {
      if (!item || Object.keys(item).sort().join(",") !== "id,versions" || typeof item.id !== "string" || ids.has(item.id)
        || !Array.isArray(item.versions) || !item.versions.length || item.versions.length > MAX_VERSIONS || rows.length + item.versions.length > MAX_VERSIONS)
        fail("invalid published versions");
      ids.add(item.id);
      for (const version of item.versions) rows.push({ item: item.id, version });
    }
    // Disabling wearers does not retire immutable archives. The public registry stays available while off,
    // so losing its history here would make a subsequent re-enable unable to recover unpublished selections.
    const retained = retain(root, context || targetRegistry(root), rows);
    return { enabled, retained, wardrobe: retainWardrobe(root, await publishedWardrobe(fetcher, ORIGINS[environment], controller.signal, deadline)) };
  } finally { clearTimeout(timer); if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); } }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [operation, environment, releaseDir, ...extra] = process.argv.slice(2);
    if (!releaseDir || extra.length || !["preflight", "saved"].includes(operation)) fail("expected preflight|saved staging|production DIR");
    const result = operation === "preflight" ? await preflightEquipmentRetention({ environment, releaseDir })
      : validateEquipmentRetention(releaseDir, environment, process.env.EQUIPMENT_RETENTION_RESULT);
    if (operation === "preflight" && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `enabled=${result.enabled}\n`);
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) { process.stderr.write(error.message + "\n"); process.exitCode = 1; }
}
