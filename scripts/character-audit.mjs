// Read-only cast survey. Keep publication differences separate from the
// export gate. A player's later design is never a migration input.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compareCast } from "./character-migration.mjs";

// Literal references are leads for manual review. Some are identity or
// permissions, some are artwork. Never transfer them to the player's repo.
const references = rows => {
  const names = new Map(), found = new Map();
  for (const { handle, github_login: login } of rows) {
    const hits = new Set();
    found.set(handle, hits);
    for (const name of [handle, login, globalThis.BL.contributorIdentities.formerOf(login || handle)])
      if (name) names.set(name.toLowerCase(), hits);
  }
  for (const dir of ["src/js", "src/ooga-chat", "worker/src"]) {
    const base = new URL("../" + dir + "/", import.meta.url);
    for (const file of readdirSync(base).sort()) {
      if (!file.endsWith(".js") || file.endsWith(".gen.js")) continue;
      const content = readFileSync(new URL(file, base), "utf8");
      for (const match of content.matchAll(/(["'])([a-z0-9-]{1,39})\1/gi))
        names.get(match[2].toLowerCase())?.add(dir + "/" + file);
    }
  }
  return found;
};

// A publication list has no checkout inventory. Distinguish applicable
// backups from confirmed gaps and never infer that a repository is empty.
export const ownerGuide = (row, record, packageNotes) => {
  const { handle, kind, candidate, publication, differences, status } = record;
  const login = row.github_login || handle, named = publication?.handle || handle;
  const lines = ["# " + handle + " · personal Ooga review", "",
    "GitHub owner **" + login + "** · " + status, "",
    "Keep your current design and unpublished work. Check your linked repository and its default branch before changing anything."];
  if (packageNotes) lines.push("", "Keep this folder outside your repository. Run commands in a built OBL checkout.",
    "Set `checkout` to your complete local repository and `package` to the folder containing this guide.",
    "Save a current public list at `untracked/published.json`.");
  if (!candidate || differences.length)
    return lines.concat("", "Stop and review the island comparison before migrating. " + differences.join(", "), "").join("\n");
  lines.push("", "## Compare your Ooga", "", "Each sheet shows the island cast above the comparison.", "",
    "![Island comparison](" + handle + "-" + kind + ".png)");
  if (publication) {
    lines.push("", "![Published comparison](" + handle + "-published.png)", "",
      "Published body in this snapshot `" + publication.digest + "`.");
    if (publication.differences.length)
      lines.push("", "Review the differences with the owner. A later personal edit can be intentional.");
    if (named !== handle) lines.push("", "The published file uses **" + named + "**. Preserve its declared spelling and folder.");
  } else lines.push("", status === "unchecked" ? "No publication list was supplied." :
    "No body was listed in this snapshot. Check for a repository or work in progress before starting a migration.");
  const checked = record.checkout;
  if (checked?.standard) {
    lines.push("", "## Your checkout", "", "Your declared body matches the supplied publication. Keep its current bytes.");
    if (checked.standard === 1 && !packageNotes) lines.push("", "Review the move to standard 2 first. Keep the declared folder name and verify the move before adding backups.", "",
      "```sh", 'node scripts/personal-ooga.mjs upgrade ' + login + ' "$checkout" untracked/' + handle + '-move',
      "# After the approved folder and manifest move",
      'node scripts/personal-ooga.mjs verify-upgrade ' + login + ' "$checkout" untracked/' + handle + '-move', "```");
    if (packageNotes) lines.push("", ...packageNotes);
    if (checked.review.length) lines.push("", "Keep these existing files. Review differences with the owner.",
      ...checked.review.map(path => "- `" + path + "`"));
    if (checked.missing.length) {
      lines.push("", "Optional files missing at the usual paths", ...checked.missing.map(path => "- `" + path + "`"));
      if (checked.missing.includes("src/" + named + ".js"))
        lines.push("", "Look for your original authoring source elsewhere. Never substitute a different cast builder.");
      if (!row.offline && checked.missing.includes("src/" + named + ".js")) {
        if (!publication.source) lines.push("", "No published source stamp. Set `fresh` to a separate stamped export from the original author. Keep the live file.");
        lines.push("", "After any layout upgrade, set `source` to a file from your history. Check its stamp without running it.", "",
          "```sh", 'node scripts/personal-ooga.mjs recover-source ' + login + ' "$checkout" untracked/published.json "$source" untracked/' + handle + '-source' +
          (publication.source ? "" : ' "$fresh"'), "```");
      }
      if (!row.offline && !packageNotes) lines.push("", "After any move, review only missing additions. Keep your existing files.", "",
        "```sh", 'node scripts/personal-ooga.mjs complete ' + login + ' "$checkout" untracked/' + handle + '-review', "```");
    }
    if (!checked.missing.length && !checked.review.length) lines.push("", "The checked files match their references.");
  } else if (checked?.status === "check publication") {
    lines.push("", "Stop here. Reconcile your checkout with the public body before reviewing backups.");
    return lines.join("\n") + "\n";
  } else lines.push("", "## Files to check", "",
    "Use the character folder declared in your checkout. These are possible backups. Only a local check can identify missing files.", "",
    "- `src/" + named + ".js` or your existing editable source", ...row.migration_files.map(path => "- `" + path + "`"));
  if (row.helpers.length) lines.push("", "Keep shared helpers in OBL. Preserve the references in your source.");
  if (row.offline) lines.push("", "Keep the pinned offline copies. Use the reviewed offline importer for changes.");
  if (publication) lines.push("", packageNotes ? "After review, verify against a fresh public list." :
    "From a built OBL checkout, set `checkout` to your local repository and use a fresh public list.", "",
    "```sh", 'node scripts/personal-ooga.mjs verify-migration ' + login + ' "$checkout" untracked/published.json', "```");
  else if (!row.offline && status === "unlisted") lines.push("",
    "If you already have a checkout, set `checkout` to its path and preview from a built OBL checkout using a new output folder.", "",
    "```sh", 'node scripts/personal-ooga.mjs migrate ' + login + ' "$checkout" untracked/' + handle + '-review', "```", "",
    "Only after confirming that you have no linked repository or unpublished work, prepare a new local proposal instead.", "",
    "```sh", "node scripts/personal-ooga.mjs migrate " + login + " --new untracked/" + handle + "-new", "```");
  lines.push("", "Keep reports local. Get the owner's approval before publishing. A bedroom is optional and needs its own door choice.", "");
  return lines.join("\n");
};

export const auditCast = async (rows, out, snapshot, inspect, prepare) => {
  const packages = [];
  mkdirSync(out);
  const write = (name, data) => writeFileSync(join(out, name), data, { flag: "wx" });
  const files = references(rows), records = [], byName = new Map(rows.map(row => [row.handle, row]));
  const lines = [
    "# Personal Ooga migration review", "",
    "Compare the reviewed cast on top with the candidate below. Offline copies are withdrawn and restored. Other candidates are freshly baked.",
    "Sampled checks cover portraits, actions, hat fits, wardrobe support, height changes where supported, cleanroom suits, signature actions and keys, and voice.",
    "Keep existing owner edits. A missing publication does not imply an empty repository. All offline fallbacks stay in OBL.",
    "See audit.json for exact differences, body digests, available wardrobe slots, shared helpers and literal references to review in OBL.",
    "", "| Character | Candidate | Publication | Checkout | Offline Chat | Wardrobe slots (candidate / published) | Shared helpers |",
    "| --- | --- | --- | --- | --- | --- | --- |"
  ];
  await compareCast(rows, (handle, differences, text, result, existing) => {
    const row = byName.get(handle);
    if (!differences) throw new Error("Missing offline source for " + handle);
    const sample = (label, data, body) => {
      const path = handle + "-" + label;
      write(path + ".png", Buffer.from(data.sheet.split(",")[1], "base64"));
      write(path + "-portrait.png", Buffer.from(data.portrait.split(",")[1], "base64"));
      const { character, parts, made } = JSON.parse(body);
      return {
        handle: character.handle, digest: data.digest, differences: data.differences,
        source: made?.source || null, worn: Object.keys(made?.worn || {}), companion: Number.isInteger(parts.dog),
        shell: character.look?.shell || null, hats: data.hats, wardrobe: data.wardrobe, signature: data.signature,
        resize: data.resize, reset: data.reset, samples: data.samples, signatureKey: data.signatureKey
      };
    };
    const kind = row.offline ? "offline" : "fresh";
    const candidate = result && sample(kind, result, text);
    const publication = existing && sample("published", existing, row.personal);
    const status = !result ? "blocked" : !snapshot ? "unchecked" : !publication ? "unlisted"
      : publication.digest === candidate.digest ? "identical body"
      : publication.differences.length ? "review differences" : "different body, samples match";
    if (result?.archived) write(handle + "-chat.png", Buffer.from(result.archived.split(",")[1], "base64"));
    const artwork = row.offline ? "pinned" : !result ? "unchecked" : !result.archived ? "generic"
      : result.archived === result.portrait ? "same" : "separate";
    const record = { handle, artwork, source: row.source, helpers: row.helpers, references: [...files.get(handle)],
      kind, differences, candidate, status, publication };
    if (inspect && publication && !differences.length)
      record.checkout = inspect(row, result.archived, existing.portrait);
    if (prepare && record.checkout?.standard && record.checkout.status !== "files match")
      packages.push({ row, record, archived: result.archived, portrait: existing.portrait,
        candidate: result.sheet, published: existing.sheet });
    records.push(record);
    write(handle + "-review.md", ownerGuide(row, record));
    const link = (label, title) => "[" + title + "](" + handle + "-" + label + ".png)";
    const check = candidate ? link(kind, kind + (differences.length ? " review" : " match")) : differences.join(", ");
    const slots = candidate ? candidate.wardrobe.length + (publication ? " / " + publication.wardrobe.length : "") : "–";
    lines.push("| " + ["[" + handle + "](" + handle + "-review.md)", check, publication ? link("published", status) : status,
      record.checkout?.status || "unchecked", result?.archived ? link("chat", artwork) : artwork, slots, row.helpers.length].join(" | ") + " |");
    if (differences.length) process.exitCode = 1;
    console.log(handle, kind, differences.length ? differences.join(", ") : "matches", status);
  });
  const counts = new Map();
  for (const record of records) {
    const stage = !record.candidate || record.differences.length ? "review cast" :
      record.checkout?.status || (record.publication ? "inspect local files" : record.status);
    counts.set(stage, (counts.get(stage) || 0) + 1);
  }
  lines.push("", "## Next steps", "", ...Array.from(counts, ([stage, count]) => "- " + stage + " · " + count),
    "", "Open the owner guide in the first column. An unlisted character was absent from this snapshot. Confirm the repository with its owner.", "");
  write("audit.json", JSON.stringify(records, null, 2) + "\n");
  write("README.md", lines.join("\n") + "\n");
  // Keep the audit available even if a later move plan needs owner review.
  // A failed comparison anywhere withholds all handoffs. Never build a
  // package from a saved report or unverified checkout inventory.
  if (packages.length && records.every(r => r.candidate && !r.differences.length)) {
    const root = join(out, "packages");
    mkdirSync(root, { mode: 0o700 });
    for (const entry of packages) prepare(root, entry);
  }
};
