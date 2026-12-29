// Compare two local personal-ooga audits. The current island supplies the
// roster. Never treat a new owner publication as an island regression.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { digest, read } from "./character-archive.mjs";
import { auditRows } from "./personal-ooga.mjs";
import { LOGIN } from "../worker/src/contributor-policy.js";

const hash = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const readAudit = dir => {
  const rows = JSON.parse(read(join(dir, "audit.json"), 4 * 1024 * 1024));
  if (!Array.isArray(rows) || !rows.length) throw new Error("Expected a nonempty cast audit");
  const result = new Map(), seen = new Set();
  for (const row of rows) {
    const name = row?.handle;
    if (typeof name !== "string" || !LOGIN.test(name) || seen.has(name.toLowerCase()))
      throw new Error("Invalid or duplicate audit handle");
    seen.add(name.toLowerCase());
    if (!["fresh", "offline"].includes(row.kind) || !hash(row.source) || row.candidate?.handle !== name ||
      !Array.isArray(row.differences) || row.differences.length || row.candidate.differences?.length ||
      !Array.isArray(row.helpers) || !Array.isArray(row.references) ||
      !["separate", "same", "pinned", "generic"].includes(row.artwork))
      throw new Error("Incomplete island comparison for " + name);
    const image = suffix => digest(read(join(dir, name + "-" + suffix + ".png"), 4 * 1024 * 1024, null));
    const sample = (body, label) => {
      if (!hash(body?.digest) || !hash(body.samples) || typeof body.handle !== "string" || !LOGIN.test(body.handle) || !Array.isArray(body.differences))
        throw new Error("Missing " + label + " evidence for " + name);
      return { ...body, sheet: image(label), portrait: image(label + "-portrait") };
    };
    const absent = row.status === "unlisted" || row.status === "unchecked";
    if (absent ? row.publication != null : !row.publication ||
      !["review differences", "different body, samples match", "identical body"].includes(row.status))
      throw new Error("Inconsistent publication for " + name);
    result.set(name, {
      candidate: sample(row.candidate, row.kind),
      publication: absent ? null : sample(row.publication, "published"),
      chat: ["same", "separate"].includes(row.artwork) ? image("chat") : null,
      row
    });
  }
  return result;
};

export const compareAudits = (before, after, handles, followUp = false) => {
  const baseline = readAudit(before), current = readAudit(after);
  const expected = new Set(handles);
  const report = { cast: expected.size, images: 0, review: [], publications: [], maintenance: [] };
  for (const handle of new Set([...expected, ...baseline.keys(), ...current.keys()])) {
    const a = baseline.get(handle), b = current.get(handle);
    if (!expected.has(handle) || !a || !b) {
      report.review.push({ handle, reason: !expected.has(handle) ? "outside current cast" : !a ? "missing baseline" : "missing current audit" });
      continue;
    }
    const compare = (label, old, fresh) => {
      const fields = [...new Set([...Object.keys(old), ...Object.keys(fresh)])].filter(k => !isDeepStrictEqual(old[k], fresh[k]));
      if (fields.length) report.review.push({ handle, reason: label, fields });
      report.images += 2;
    };
    compare("island", a.candidate, b.candidate);
    if (a.row.artwork !== b.row.artwork || a.chat !== b.chat) report.review.push({ handle, reason: "offline Chat artwork" });
    if (a.chat && b.chat) report.images++;
    if (a.publication && a.publication.digest === b.publication?.digest) {
      compare("unchanged publication", a.publication, b.publication);
    } else if (a.publication || b.publication || a.row.status !== b.row.status) {
      const images = a.publication && b.publication
        ? ["sheet", "portrait"].filter(key => a.publication[key] !== b.publication[key]) : undefined;
      report.publications.push({ handle, before: a.publication?.digest || a.row.status,
        after: b.publication?.digest || b.row.status, images });
    }
    const fields = ["source", "kind", "helpers", "references", "checkout"].filter(k => !isDeepStrictEqual(a.row[k], b.row[k]));
    if (fields.length) report.maintenance.push({ handle, fields });
  }
  if (followUp && !report.review.length) report.followUp = followUpList(baseline, current);
  return report;
};

// This is a private reading list. Only use checkout evidence tied to the
// listed body. Never infer a withdrawal, ownership or intent to publish.
const nextStep = ({ row, publication }) => {
  if (!publication) return row.status === "unchecked" ? "supply a public snapshot" : "confirm intent with owner";
  const check = row.checkout;
  if (!check || (check.status === "not supplied" && check.standard === undefined)) return "inspect checkout";
  if (check.status === "check publication" && check.standard === undefined) return "reconcile published body";
  const { standard, named, missing, review } = check;
  const paths = new Set(["src/" + publication.handle + ".js", "portrait.png", "legacy/voxel.js",
    "legacy/fit.json", "legacy/shell.json", "legacy/portrait.png"]);
  if (![1, 2].includes(standard) || named !== publication.handle || !Array.isArray(missing) || !Array.isArray(review) ||
    ![...missing, ...review].every(path => paths.delete(path)))
    throw new Error("Invalid checkout evidence for " + row.handle);
  const status = standard === 1 ? "upgrade layout" : review.length ? "review files" : missing.length ? "optional files" : "files match";
  if (status !== check.status) throw new Error("Inconsistent checkout status for " + row.handle);
  if (standard === 1) return "upgrade to standard 2";
  if (review.length) return "review existing files with owner";
  if (missing.includes("src/" + named + ".js")) return "locate original source";
  return missing.length ? "offer missing backups" : "checked files match";
};

const followUpList = (baseline, current) => {
  const groups = new Map();
  let listed = 0, unchecked = 0, changed = 0;
  for (const [handle, entry] of current) {
    const prior = baseline.get(handle), before = nextStep(prior), step = nextStep(entry);
    const { publication, row } = entry;
    if (publication) listed++;
    if (row.status === "unchecked") unchecked++;
    const item = { handle, guide: handle + "-review.md" };
    if (before !== step) item.previous = before;
    if (publication?.differences.length) item.reviewAppearance = true;
    if (publication && !prior.publication) item.publication = prior.row.status === "unchecked" ? "first checked" : "newly listed";
    else if (publication && publication.digest !== prior.publication.digest) item.publication = "updated";
    else if (!publication && prior.publication) item.publication = row.status === "unchecked" ? "no snapshot" : "no longer listed";
    if (publication && row.checkout?.standard) {
      const { named, missing, review } = row.checkout;
      if (named !== handle) item.folder = named;
      if (missing.length) item.missing = missing;
      if (review.length) item.review = review;
      const old = prior.row.checkout;
      if (prior.publication && old?.standard) {
        if (old.named !== named) item.previousFolder = old.named;
        else {
          const changes = [];
          const state = (check, path) => check.missing.includes(path) ? "missing" : check.review.includes(path) ? "review" : "clear";
          for (const path of new Set([...old.missing, ...old.review, ...missing, ...review])) {
            const from = state(old, path), to = state(row.checkout, path);
            if (from !== to) changes.push({ path, from, to });
          }
          if (changes.length) item.files = changes;
        }
      }
    }
    if (item.previous || item.publication || item.files || item.previousFolder) changed++;
    if (!groups.has(step)) groups.set(step, []);
    groups.get(step).push(item);
  }
  return { listed, unchecked, changed, groups: Object.fromEntries(groups) };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [before, after, option] = process.argv.slice(2);
  if (!before || !after || process.argv.length > 5 || (option !== undefined && option !== "--follow-up"))
    throw new Error("Expected <previous audit directory> <current audit directory> [--follow-up]");
  const result = compareAudits(before, after, (await auditRows()).map(row => row.handle), !!option);
  console.log(JSON.stringify(result, null, 2));
  if (result.review.length) process.exitCode = 1;
}
