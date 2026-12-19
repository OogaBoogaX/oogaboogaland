// Contract: both project hook commands must deliver the same revision and let an assistant
// recover the actual changes, even after a failed refresh, without publishing local data.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    function publish(version, guide) {
      const head = version.repeat(40), tree = [];
      const api = "https://api.github.com/repos/OogaBoogaX/oogaboogaland";
      const responses = {
        [api + "/commits?sha=rock&per_page=1"]: [{ sha: head, commit: { tree: { sha: head } } }],
        [api + "/git/trees/" + head + "?recursive=1"]: { sha: head, tree }
      };
      for (const [path, text] of Object.entries({ "AGENTS.md": "upstream\n", "CONTRIBUTING.md": "same\n", "docs/guide.md": guide })) {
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
    publish("a", "old\n");
    const first = hook("SessionStart");
    assert.match(first, /Different from checkout: AGENTS.md/);
    assert.doesNotMatch(first, /CONTRIBUTING.md|docs\/guide.md/);
    publish("b", "new\n");
    const next = hook("UserPromptSubmit");
    assert.match(next, /Changed on rock since the last check: docs\/guide.md/);
    assert.match(next, /Different from checkout: AGENTS.md, docs\/guide.md/);
    write("github.mjs", "globalThis.fetch = async () => { throw new Error('offline'); };");
    assert.match(hook("UserPromptSubmit"), /Unverified.*bbbbbbbb/);
    const show = (mode) => execFileSync(process.execPath, ["scripts/agent-guidance.mjs", mode, "docs/guide.md"], { cwd: dir, env, encoding: "utf8" });
    assert.match(show("--read"), /new\n/);
    assert.match(show("--diff"), /-old\n\+new/);
    assert.equal(readFileSync(join(dir, "AGENTS.md"), "utf8"), "local draft\n");
    assert.doesNotMatch(readFileSync(join(dir, "untracked/agent-guidance.json"), "utf8"), /private|local draft/);
  });
}
