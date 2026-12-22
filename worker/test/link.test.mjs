// The private link that carries a repeated call (worker/crowd/link.js). Sockets here are plain objects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, either, linkTo, readHome } from "../crowd/link.js";

function socket() {
  const on = { message: [], close: [], error: [] };
  return { sent: [], closed: 0, accept() {}, addEventListener(type, f) { on[type].push(f); },
    send(data) { this.sent.push(JSON.parse(data)); }, close() { this.closed++; },
    emit(type, event) { for (const f of on[type]) f(event); } };
}

test("rule: answers find their own call in any order, and a lost or silent link rejects what it still owes", async t => {
  let now = 100000;
  t.mock.method(Date, "now", () => now);
  const sockets = [], link = linkTo(async () => { sockets.push(socket()); return { webSocket: sockets.at(-1) }; });
  assert.equal(link.ask("a"), null);
  await link.open();
  const [ws] = sockets, first = link.ask("a", 1), second = link.ask("b", 2);
  assert.deepEqual(ws.sent, [[1, "a", 1], [2, "b", 2]]);
  ws.emit("message", { data: "[2,\"two\"]" });
  assert.equal(await second, "two");
  assert.ok(link.waiting);
  // The next call finds the first a second old. The link goes, and both are the caller's to ask by RPC.
  now += 1000;
  assert.equal(link.ask("c"), null);
  await assert.rejects(first, /connection lost/);
  assert.equal(ws.closed, 1);
  await link.open();
  assert.equal(sockets.length, 1);
  now += 4000;
  await link.open();
  assert.ok(link.ready);
  // A late close of the old socket leaves the new one alone.
  ws.emit("close");
  assert.ok(link.ready);
  const last = link.ask("d");
  sockets[1].emit("close");
  await assert.rejects(last, /connection lost/);
});

test("rule: a socket that opens after its link was dropped is closed, and a refused one leaves RPC", async () => {
  let arrive;
  const ws = socket(), late = linkTo(() => new Promise(resolve => { arrive = resolve; }));
  const opening = late.open();
  late.drop();
  arrive({ webSocket: ws });
  await opening;
  assert.equal(ws.closed, 1);
  assert.equal(late.ready, false);
  for (const connect of [async () => ({ status: 404 }), async () => { throw new Error("offline"); }]) {
    const link = linkTo(connect);
    await link.open();
    assert.equal(link.ask("a"), null);
  }
});

test("rule: a linked call and its copies never make more than one RPC, and all get its answer", async () => {
  let calls = 0, fail, stalls = 0;
  const rpc = async () => "rpc " + ++calls;
  const send = either(() => new Promise((_, reject) => { fail = reject; }), () => { stalls++; fail(new Error("closed")); }, rpc);
  const first = send(false), copy = send(true);
  assert.deepEqual(await Promise.all([first, copy]), ["rpc 1", "rpc 1"]);
  assert.equal(stalls, 1);
  const lost = either(() => Promise.reject(new Error("closed")), () => {}, rpc);
  assert.equal(await lost(false), "rpc 2");
  assert.equal(await lost(true), "rpc 2");
  // Without a link both sends are RPCs, as before.
  const plain = either(() => null, () => {}, rpc);
  assert.deepEqual([await plain(false), await plain(true)], ["rpc 3", "rpc 4"]);
});

test("rule: the answering side runs only the calls it names and closes on anything else", async () => {
  const calls = { double: async n => n * 2, fail() { throw new Error("private detail"); } };
  const ask = async data => {
    const ws = { readyState: 1, out: [], close(code, reason) { this.out.push(code, reason); }, send(text) { this.out.push(text); } };
    await answer(ws, data, calls);
    return ws.out;
  };
  assert.deepEqual(await ask('[7,"double",4]'), ["[7,8]"]);
  for (const data of ['[1,"constructor",4]', '[1,"other"]', '[1,"fail"]', "{}", "not json"])
    assert.deepEqual(await ask(data), [1011, "failed"]);
});

test("rule: a home's read stops at a bad revision and returns an owner's refusal whole", async () => {
  const groups = new Map([[1, ["a"]], [2, ["b"]]]);
  let picks = 0;
  const pick = async (owner, group, revision) => { picks++; return { ok: true, views: [[owner, ...group, revision]] }; };
  for (const r of [{ ok: false }, { ok: true, revision: 0 }, { ok: true }])
    assert.equal((await readHome(async () => r, groups, pick)).code, "directory");
  assert.equal(picks, 0);
  const revision = async () => ({ ok: true, revision: 5 });
  assert.deepEqual((await readHome(revision, groups, pick)).views, [[1, "a", 5], [2, "b", 5]]);
  const refused = await readHome(revision, groups, async owner => owner === 2 ? { ok: false, code: "stale" } : pick(owner, [], 5));
  assert.equal(refused.code, "stale");
});
