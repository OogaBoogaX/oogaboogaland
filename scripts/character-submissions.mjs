import { createHash } from "node:crypto";
import { checkHandle, declaredIdentity } from "./character-identity.mjs";
import { isOperator } from "./character-operators.mjs";
import { CharacterRejection, characterPath, touchesCharacters, scanCharacter, checkOwner, isGitHubDisplayRename } from "./character-safety.mjs";

export const digest = (source) => createHash("sha256").update(source).digest("hex");
const reject = (reason) => { throw new CharacterRejection(reason); };
// The cast through #1175, including Nobyar. The tree is cached by the GitHub client.
// Later onboarding creates default files on rock, never new permission to host a design.
export const HOSTED_CAST = "8d1ee3e1c97ffc552ddeb073b0cd0f8d529b2937";
// FORMER keeps the first handle across successive account renames. These five
// already had a different filename at the cutoff (migration 0029).
const atCutoff = new Map([
  ["Bitcoin-Bill", "Bitclank-Bill"], ["joecarlasare", "jcarlasare2186"], ["itsLiran", "LiranCohen"],
  ["NickDaGreek", "nickdagreek1"], ["bc1gui", "ottoz0r"]
]);
const hostedName = (first) => atCutoff.get(first) || first;
export const OWN_REPOSITORY = "Custom Oogas and changes to them are published from your own <login>/ooga repository, not by pull request (existing ooga-characters repos still work). See docs/make-your-ooga.md, section 10.";
export const checkHosting = async (gh, row) => {
  const { FORMER, formerOf } = globalThis.BL.contributorIdentities;
  const login = (row.github || row.handle).toLowerCase(), first = formerOf(login);
  // A login vacated by a rename cannot confer the same exception a second time.
  const vacated = !first && Object.values(FORMER).some((name) => hostedName(name).toLowerCase() === login);
  const cast = await gh.tree(HOSTED_CAST);
  if (vacated || login !== row.handle.toLowerCase() || !cast.has(`src/characters/${first ? hostedName(first) : row.handle}.js`))
    reject(OWN_REPOSITORY);
};

export const isMaintainer = async (gh, login) => {
  const permission = await gh.api(`collaborators/${encodeURIComponent(login)}/permission`, "GET", undefined, true);
  return permission?.permission === "admin" || permission?.role_name === "maintain";
};
const regular = (file) => {
  if (!characterPath(file.filename) || !["added", "modified"].includes(file.status) || file.previous_filename) reject("Character deletion, rename or irregular path requires separate maintainer review.");
};

// Examine every character revision in the submission, not only its final diff.
// GitHub's authenticated PR author is the ownership authority; commit email is not.
export const inspectSubmission = async (gh, submission, rock) => {
  if (!submission.pr) reject("Character changes require a pull request.");
  const pr = await gh.api(`pulls/${submission.pr}`);
  if (pr.base.ref !== "rock" || pr.head.sha !== submission.head) throw new Error("Submission changed; retry its latest head");
  const author = pr.user.login;
  const comparison = await gh.api(`compare/${rock}...${submission.head}`);
  if (!comparison.merge_base_commit?.sha) throw new Error("Cannot establish submission base");
  // Compare's files are capped at 300. Refuse the boundary rather than lose files.
  if (!Array.isArray(comparison.files) || comparison.files.length >= 300) throw new Error("Submission diff too large for safe inspection");
  const changed = comparison.files.filter(touchesCharacters);
  if (!changed.length) return { entries: [], hasCharacters: false, mixed: comparison.files.length > 0, author };
  if (!author) reject("Character changes require an authenticated PR author.");
  const maintainer = await isMaintainer(gh, author);
  const operator = maintainer && isOperator(pr.user);
  if (changed.length > 16) reject("At most 16 character files may be submitted together.");
  for (const file of changed) regular(file);
  const commits = await gh.list(`pulls/${pr.number}/commits`, 1);
  if (!Array.isArray(commits) || commits.length > 100 || comparison.total_commits > 100) throw new Error("Submission history too large for safe inspection");
  const lanes = new Map(), touched = new Set(), notRename = new Set();
  for (const item of commits) {
    const revision = await gh.api(`commits/${item.sha}?per_page=100`);
    let parent = revision.parents?.[0]?.sha, changes = revision.files;
    // Update branch reports everything brought in from rock against the
    // player's first parent. Only trust a second parent already on rock.
    // Comparing from that parent still checks any manual conflict edits.
    if (revision.parents?.length === 2) {
      const side = revision.parents[1].sha;
      if (side === rock || ["ahead", "identical"].includes((await gh.api(`compare/${side}...${rock}?per_page=1`)).status)) {
        const delta = await gh.api(`compare/${side}...${item.sha}`);
        if (delta.merge_base_commit?.sha !== side) throw new Error("Cannot establish the branch update base");
        parent = side;
        changes = delta.files;
      }
    }
    if (!Array.isArray(changes) || changes.length >= 100) throw new Error("Commit file list may be truncated; review manually");
    const files = changes.filter(touchesCharacters);
    if (!files.length) continue;
    const committer = revision.author?.login;
    if (!committer || committer.toLowerCase() !== author.toLowerCase() && !await isMaintainer(gh, committer)) reject("A character-changing commit is attributed to another GitHub user or an unresolved author.");
    for (const file of files) {
      regular(file);
      const blob = await gh.file(item.sha, file.filename);
      if (!blob) reject("Character revision is missing.");
      const scanned = scanCharacter(blob.source);
      const previous = parent ? await gh.file(parent, file.filename) : null;
      checkOwner(scanned.row, previous ? declaredIdentity(previous.source) : null, author, maintainer);
      if (!operator || !previous || !isGitHubDisplayRename(previous.source, blob.source)) notRename.add(file.filename);
      if (scanned.lane === "manual") lanes.set(file.filename, "manual");
      touched.add(file.filename);
    }
  }
  const entries = [];
  for (const file of changed) {
    if (!touched.has(file.filename)) reject("Cannot attribute the character change to a submitted commit.");
    const { source } = await gh.file(submission.head, file.filename), scanned = scanCharacter(source);
    const base = await gh.file(comparison.merge_base_commit.sha, file.filename);
    checkOwner(scanned.row, base ? declaredIdentity(base.source) : null, author, maintainer);
    const current = await gh.file(rock, file.filename);
    const lane = operator && !notRename.has(file.filename) && base && isGitHubDisplayRename(base.source, source)
      ? "rename" : lanes.get(file.filename) || scanned.lane;
    // Manual code must already declare its alias; never rewrite unparsed code.
    const literal = declaredIdentity(source);
    if ((scanned.row.github || scanned.row.handle).toLowerCase() !== (literal.github || literal.handle).toLowerCase()) reject("Custom character code must explicitly declare its owning github login.");
    // A previously merged identical contribution is a no-op, not a new change.
    if (current?.source === source) continue;
    if ((current?.sha || null) !== (base?.sha || null)) throw new Error("Character changed on rock since this submission; update the branch before review");
    const joining = !current && lane === "daily" && Object.keys(scanned.row).every((key) => ["handle", "joined", "lastCommit"].includes(key))
      && file.filename === `src/characters/${scanned.row.handle}.js`;
    if (joining && process.env.CHARACTER_OPEN_JOINING === "true")
      reject("You don't need a pull request to join. Sign in at https://oogabooga.land and publish your look in your own ooga repository (existing ooga-characters repos still work) (docs/make-your-ooga.md, section 10).");
    // Only a maintainer still edits the hosted cast here; its owners publish from their repositories.
    if (!joining && !maintainer) reject(OWN_REPOSITORY);
    if (!joining) await checkHosting(gh, scanned.row);
    entries.push({ path: file.filename, lane, source });
  }
  return { entries, hasCharacters: true, mixed: comparison.files.some((file) => !touchesCharacters(file)), author };
};

// One identity per path, named by its owner's login; no handle or GitHub owner may appear in two files.
export const checkIdentities = (rows) => {
  const owners = new Map();
  if (rows.size > 128) reject("Character capacity exceeded.");
  for (const row of rows.values()) try { checkHandle(row); } catch (error) { reject(error.message); }
  for (const [path, row] of rows) for (const name of new Set([row.handle, row.github].filter(Boolean).map((key) => key.toLowerCase()))) {
    if (owners.has(name)) reject("A handle or GitHub owner already has a different character file.");
    owners.set(name, path);
  }
};

export const checkRegistry = async (gh, rock, entries) => {
  const rows = new Map();
  for (const [path] of await gh.tree(rock)) if (characterPath(path)) rows.set(path, declaredIdentity((await gh.file(rock, path)).source));
  for (const entry of entries) rows.set(entry.path, declaredIdentity(entry.source));
  checkIdentities(rows);
};

// Watchtower posts a COMMENTED review as the pinned maintainer. Keep it separate
// from human decisions so a clean report cannot clear a request for changes.
export const cleanReview = async (gh, pr) => {
  const latest = new Map();
  let report;
  for (const review of await gh.list(`pulls/${pr.number}/reviews`)) {
    if (review.user.login === "w-s-bitcoin" && isOperator(review.user)
      && review.body?.includes("watchtower:reviewed=")) report = review;
    if (["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(review.state)) latest.set(review.user.login, review);
  }
  for (const [login, review] of latest) {
    if (login !== pr.user.login && review.state === "CHANGES_REQUESTED" && isOperator(review.user) && await isMaintainer(gh, login)) return false;
  }
  const verdict = report?.body.match(/^\*\*Verdict:\*\*.*$/gm)?.join("\n").trim();
  return report?.state === "COMMENTED" && report.commit_id === pr.head.sha
    && report.body.split(/\r?\n/).includes(`<!-- watchtower:reviewed=${pr.head.sha} -->`)
    && (verdict === "**Verdict:** `No required fixes`" || verdict === "**Verdict:** No required fixes")
    && ["**Security:** `Nothing suspicious`", "**Security:** Nothing suspicious"]
      .includes(report.body.match(/^\*\*Security:\*\*.*$/gm)?.join("\n").trim())
    && await isMaintainer(gh, report.user.login);
};
