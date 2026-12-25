// Contract: both project hook commands must deliver the same revision and let an assistant
// recover the actual changes, even after a failed refresh, without publishing local data.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

for (const config of [".codex/hooks.json", ".claude/settings.json"]) {
  test("contract: " + config + " follows rock without changing the checkout", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "obl guidance "));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const write = (path, value) => writeFileSync(join(dir, path), value);
    const hooks = JSON.parse(readFileSync(config, "utf8")).hooks;
    execFileSync("git", ["init", "--quiet", dir]);
    mkdirSync(join(dir, "scripts"));
    mkdirSync(join(dir, "docs"));
    copyFileSync("scripts/agent-guidance.mjs", join(dir, "scripts/agent-guidance.mjs"));
    write("AGENTS.md", "local draft\n");
    write("CONTRIBUTING.md", "same\r\n");
    write("docs/guide.md", "old\n");
    write("docs/private.md", "private text");
    const fixture = join(dir, "github.mjs");
    const env = { ...process.env, CLAUDE_PROJECT_DIR: dir, NODE_OPTIONS: "--import=" + pathToFileURL(fixture).href };
    function publish(version, guide, extra = {}) {
      const head = version.length === 1 ? version.repeat(40) : version, tree = [];
      const api = "https://api.github.com/repos/OogaBoogaX/oogaboogaland";
      const responses = {
        [api + "/commits?sha=rock&per_page=1"]: [{ sha: head, commit: { tree: { sha: head } } }],
        [api + "/git/trees/" + head + "?recursive=1"]: { sha: head, tree }
      };
      for (const [path, text] of Object.entries({ "AGENTS.md": "upstream\n", "CONTRIBUTING.md": "same\n", "docs/guide.md": guide, ...extra })) {
        const sha = createHash("sha1").update("blob " + Buffer.byteLength(text) + "\0" + text).digest("hex");
        tree.push({ path, type: "blob", sha });
        responses["https://raw.githubusercontent.com/OogaBoogaX/oogaboogaland/" + head + "/" + path] = text;
      }
      write("github.mjs", "const responses = " + JSON.stringify(responses) + ";\n" + `
        globalThis.fetch = async (url, options) => {
          if (!Object.hasOwn(responses, url) || options.body || options.headers) process.exit(2);
          const body = responses[url];
          return typeof body === "string" ? new Response(body) : Response.json(body);
        };
      `);
    }
    function hook(event) {
      const command = hooks[event][0].hooks[0].command;
      const input = JSON.stringify({ hook_event_name: event, prompt: "private prompt" });
      const result = execFileSync("sh", ["-c", command], { cwd: join(dir, "docs"), input, env });
      const { hookSpecificOutput } = JSON.parse(result);
      assert.equal(hookSpecificOutput.hookEventName, event);
      assert.doesNotMatch(hookSpecificOutput.additionalContext, /private prompt|private text|local draft|upstream\n/);
      return hookSpecificOutput.additionalContext;
    }
    const offline = () => write("github.mjs", "globalThis.fetch = async () => { throw new Error('offline'); };");
    offline();
    assert.match(hook("SessionStart"), /unverified.*GitHub.*withhold unverified facts/);
    publish("a", "old\n");
    const first = hook("SessionStart");
    assert.match(first, /Different from checkout: AGENTS.md/);
    assert.doesNotMatch(first, /CONTRIBUTING.md|docs\/guide.md/);
    publish("b", "new\n");
    const next = hook("UserPromptSubmit");
    assert.match(next, /Changed on rock since the last check: docs\/guide.md/);
    assert.match(next, /Different from checkout: AGENTS.md, docs\/guide.md/);
    const copy = next.match(/docs\/guide\.md -> (untracked\/agent-guide-[a-f0-9]{40}\.md)/)[1];
    assert.equal(readFileSync(join(dir, copy), "utf8"), "new\n");
    assert.doesNotMatch(next, /new\n|docs\/private\.md ->/);
    write(copy, "corrupt");
    hook("UserPromptSubmit");
    assert.equal(readFileSync(join(dir, copy), "utf8"), "new\n");
    offline();
    const stale = hook("UserPromptSubmit");
    assert.match(stale, /Unverified.*bbbbbbbb/);
    assert.doesNotMatch(stale, / -> untracked/);
    const show = (mode) => execFileSync(process.execPath, ["scripts/agent-guidance.mjs", mode, "docs/guide.md"], { cwd: dir, env, encoding: "utf8" });
    assert.match(show("--read"), /new\n/);
    assert.match(show("--diff"), /-old\n\+new/);
    assert.equal(readFileSync(join(dir, "AGENTS.md"), "utf8"), "local draft\n");
    assert.doesNotMatch(readFileSync(join(dir, "untracked/agent-guidance.json"), "utf8"), /private|local draft/);
    publish("c", "old\n");
    hook("UserPromptSubmit");
    assert.ok(!existsSync(join(dir, copy)));
    // Regression: copy paths crowded out the per-turn changes and the last path was cut in half.
    const extra = {};
    for (let i = 0; i < 70; i++) extra["docs/reference-" + i + ".md"] = "reference " + i;
    publish("d", "new\n", extra);
    const long = hook("UserPromptSubmit");
    assert.ok(long.length <= 5500);
    assert.match(long, /Changed on rock since the last check: docs\/guide.md/);
    assert.match(long, /Different from checkout: AGENTS.md, docs\/guide.md/);
    assert.match(long, /Read changed rules/);
    assert.match(long, /More changes/);
    assert.ok(long.includes(copy));
    for (const line of long.split("\n").filter((line) => line.includes(" -> "))) {
      assert.ok(existsSync(join(dir, line.split(" -> ")[1])));
    }
    // The same guides on two commits don't prove a new branch started at the live tip.
    const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
    git("-c", "user.name=Fixture", "-c", "user.email=test@example.org", "commit", "--allow-empty", "--no-gpg-sign", "-m", "base");
    const base = () => execFileSync(process.execPath, ["scripts/agent-guidance.mjs", "--base"], { cwd: dir, env, encoding: "utf8" });
    assert.throws(base, e => e.status === 1 && e.stdout.includes("HEAD differs"));
    const head = git("rev-parse", "HEAD");
    publish(head, "new\n", extra);
    assert.match(base(), /HEAD matches official rock/);
    offline();
    assert.throws(base, e => e.status === 1 && e.stdout.includes("Unverified"));
    assert.equal(git("rev-parse", "HEAD"), head);
  });
}
