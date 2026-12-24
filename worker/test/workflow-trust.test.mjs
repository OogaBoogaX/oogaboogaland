// A changed action or credential boundary needs an explicit policy review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const dir = new URL("../../.github/workflows/", import.meta.url);
const workflow = name => readFileSync(new URL(name, dir), "utf8");

test("rule: workflow actions are immutable and checkout credentials and package caches stay out of later steps", () => {
  for (const name of readdirSync(dir).filter(file => /\.ya?ml$/.test(file))) {
    const source = workflow(name).replace(/^ *#.*$/gm, "");
    assert.match(source, /^permissions:/m, name);
    for (const step of source.split(/^      - /m)) {
      for (const [, action] of step.matchAll(/^\s*uses:\s*(\S+)/gm)) {
        if (action.startsWith("./.github/workflows/")) continue;
        assert.match(action, /^[\w.\/-]+@[a-f0-9]{40}$/, name + " " + action);
        if (action.startsWith("actions/checkout@")) assert.match(step, /persist-credentials: false/, name);
        if (action.startsWith("actions/setup-node@")) assert.match(step, /package-manager-cache: false/, name);
      }
    }
  }
});

test("rule: unit checks and equipment authors run without publication credentials", () => {
  for (const [name, job] of [["equipment-pieces.yml", "author"], ["site-artifact.yml", "unit"]]) {
    const body = workflow(name).replace(/^ *#.*$/gm, "").split("\n  " + job + ":\n")[1].split(/^  [\w-]+:\s*$/m)[0];
    assert.match(body, /contents: read/);
    assert.doesNotMatch(body, /: write|secrets\.|create-github-app-token|actions\/cache/);
  }
});
