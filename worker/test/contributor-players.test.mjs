// Who in the cast is a player and not a contributor, and how one becomes one (scripts/contributor-players.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyLists, characterOnly, promoted, reporters, withList } from "../../scripts/contributor-players.mjs";
import { contributorRows, excludedContributor } from "../src/contributor-policy.js";
import { castRows } from "../src/chat-public.js";
import CAST_ROWS from "../src/characters.gen.json" with { type: "json" };

const { PLAYERS, CREDITED, INVITED, invited } = globalThis.BL.contributorIdentities;
const now = Date.parse("2026-12-17T12:00:00Z"), seen = new Date(now - 3600000).toISOString();

test("every player owns an Ooga in the cast and is in no list of contributors", () => {
  const owners = new Set(CAST_ROWS.map((row) => String(row.github_login || row.handle).toLowerCase()));
  for (const login of PLAYERS) {
    assert.equal(login, login.toLowerCase());
    assert.ok(owners.has(login) && !INVITED.has(login) && invited(login), login);
  }
  assert.ok(!castRows(CAST_ROWS).some((row) => PLAYERS.has(row.github.toLowerCase())));
  const knownAutomation = CAST_ROWS.filter((row) => excludedContributor(row.github_login || row.handle));
  assert.ok(!castRows(CAST_ROWS).some((row) => excludedContributor(row.github)));
  assert.equal(castRows(CAST_ROWS).length, CAST_ROWS.length - PLAYERS.size - INVITED.size - knownAutomation.length);
});

test("work in any repository makes a player a contributor; a character alone does not", async () => {
  const row = (login, at = seen) => ({ login, last_seen_at: at });
  const stats = { repos: [
    { name: "oogaboogaland", contributors: [row("Looks"), row("builder"), row("merger"), row("crew")] },
    { name: "entropylab", contributors: [row("elsewhere"), row("commenter"), row("long-ago", "2026-11-01T00:00:00Z")] }] };
  const commit = (sha, parents = 1) => ({ sha, parents: Array(parents).fill({}) });
  const history = { looks: [commit("look")], builder: [commit("look"), commit("code")], merger: [commit("code", 2)], elsewhere: [commit("any")], commenter: [], "long-ago": [commit("any")], crew: [commit("code")] };
  const asked = [];
  const github = { commits: async (repo, login) => { asked.push(login); return history[login]; },
    files: async (_, sha) => sha === "look" ? ["src/characters/Looks.js", "src/characters-baked/looks.json"] : ["src/characters/builder.js", "src/js/crew.js"] };
  const players = new Set(["looks", "builder", "merger", "elsewhere", "commenter", "long-ago"]);
  assert.deepEqual(await promoted(players, stats, github, now), ["builder", "elsewhere"]);
  assert.ok(!asked.includes("crew") && !asked.includes("long-ago"), "only players seen lately are asked about");
  assert.ok(!characterOnly(["src/js/characters.js"]), "the registry is code");
});

test("an issue a merged pull request closed credits its reporter, whoever wrote the fix", () => {
  const issue = (login, merged, __typename = "User", databaseId) => ({ author: login && { login, __typename, databaseId }, closedByPullRequestsReferences: { nodes: merged.map((m) => ({ merged: m })) } });
  assert.deepEqual(reporters([issue("Finder", [false, true]), issue("finder", [true]), issue("asker", []), issue("unlucky", [false]),
    issue("dependabot", [true]), issue("CursorAgent", [true]), issue("renamed-agent", [true], "User", 199161495), issue("helper", [true], "Bot"), issue(null, [true])]), ["finder"]);
  const reporter = "100megasats", person = (login, commits) => ({ login, first_seen_at: seen, last_seen_at: seen, counts: { commits } });
  const stats = { meta: { org: "OogaBoogaX", schema_version: 3, generated_at: seen }, contributors: [person(reporter, 0), person("commenter", 0), person("coder", 1)] };
  const rows = contributorRows(stats, now), expected = [...[...CREDITED].filter(([, day]) => Date.parse(day) <= now).map(([login]) => login), "coder"].sort();
  assert.deepEqual(rows.map((row) => row.handle), expected, "credited, whether or not Oogatron has a row for them");
  assert.equal(rows.find((row) => row.handle === reporter).joined, Math.floor(Date.parse(seen) / 1000), "their own activity dates them");
  const unseen = rows.find((row) => row.handle === "bitcoinubuntu");
  assert.equal(unseen.joined, Date.parse(CREDITED.get("bitcoinubuntu")) / 1000);
  assert.equal(unseen.lastCommit, unseen.joined);
  assert.ok(!contributorRows({ ...stats, meta: { ...stats.meta, generated_at: "2026-12-01T00:00:00Z" }, contributors: [] }, Date.parse("2026-12-01T00:00:00Z")).length, "never before the day");
  for (const login of CREDITED.keys()) assert.ok(login === login.toLowerCase() && !invited(login), login);
});

test("rule: the job that writes takes logins from the build and nothing else", () => {
  const source = readFileSync(new URL("../../src/js/contributor-identities.js", import.meta.url), "utf8");
  const lists = { PLAYERS: [...PLAYERS].slice(1), INVITED: [...INVITED].slice(1), CREDITED: [...CREDITED, ["a-finder", "2026-12-18"]] };
  const window = {}; new Function("window", "globalThis", applyLists(source, lists))(window, { window });
  const after = window.BL.contributorIdentities;
  assert.deepEqual([[...after.PLAYERS], [...after.INVITED], after.CREDITED.get("a-finder")], [lists.PLAYERS, lists.INVITED, "2026-12-18"]);
  assert.ok(!after.invited([...INVITED][0]), "a guest whose work landed is a contributor");
  for (const bad of [null, {}, { ...lists, PLAYERS: [...PLAYERS, "stranger"] }, { ...lists, INVITED: ["stranger"] }, { ...lists, CREDITED: [] },
    { ...lists, CREDITED: [...CREDITED, ['x"], evil(), ["', "2026-12-18"]] }, { ...lists, CREDITED: [...CREDITED, ["a-finder", "soon"]] },
    { ...lists, CREDITED: [...CREDITED, [lists.INVITED[0], "2026-12-18"]] }]) assert.throws(() => applyLists(source, bad), /Invalid contributor lists/);
});

test("either list can be rewritten alone, and the file still runs", () => {
  const source = readFileSync(new URL("../../src/js/contributor-identities.js", import.meta.url), "utf8");
  const read = (text) => { const window = {}; new Function("window", "globalThis", text)(window, { window }); return window.BL.contributorIdentities; };
  assert.equal(withList(withList(source, "PLAYERS", [...PLAYERS]), "CREDITED", [...CREDITED]), source);
  for (const players of [[], [...PLAYERS].slice(1), [...PLAYERS].slice(0, -2)]) {
    const lists = read(withList(withList(source, "PLAYERS", players), "CREDITED", [...CREDITED, ["a-finder", "2026-12-18"]]));
    assert.deepEqual([...lists.PLAYERS], players);
    assert.deepEqual([...lists.CREDITED.keys()].sort(), [...CREDITED.keys(), "a-finder"].sort());
    assert.equal(lists.INVITED.size, INVITED.size);
  }
});
