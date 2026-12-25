// Private, local operations host. No live credentials in configs, logs,
// browser pages or results. Wrangler forwards only to the two private bindings.
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { browsersReady, leased, localMachineClient, runMachine } from "./campaign-browser.mjs";
import { MOST, PARTS } from "../worker/src/fresh-call.js";

const valid = x => Number.isSafeInteger(x) && x >= 0;
const gaugeKeys = ["since", "confirm", "confirmSlow", "confirmLast", "confirmAt", "confirmPending", "gap", "gapSlow", "gapLast", "gapAt",
  "alarmSets", "alarmEarlier"];
const check = (ok, reason) => { if (!ok) throw new Error(reason); };
const credential = x => typeof x === "string" && /^[A-Za-z0-9_-]{43}$/.test(x);
const id = x => typeof x === "string" && /^[a-f0-9]{32}$/.test(x);
const read = new Set(["status", "alerts", "inspect", "result", "verify", "admission", "finalTimings"]);
const refusals = /^(directory|home|usage|stats|labels|seat|owner|changed|aged)$/;
// How long each kind of call may take. A machine's keep-alive must leave its browsers' lease time to spare.
const bound = op => op === "audio" ? 9500 : op === "watch" ? 2000 : 3500;
// When to ask again. The calls inside a voice renewal are themselves repeated after one second, so the
// operator gives it two. Neither one of those nor sixteen slow voices then costs a second copy.
const pause = kind => kind === "renew" ? 2000 : 1000;
// Asked twice, none of these acts twice. The controller answers a repeated cost reading, and a repeated
// heartbeat for that reading, as it did the first time. The voice supervisor runs each numbered step once.
const repeatable = new Set(["status", "alerts", "inspect", "observe", "heartbeat", "watch",
  "renew", "sample", "rotate", "quiet"]);
// Of these, what the private service may also ask again itself, inside the same limit. A voice step has time
// enough without, and a keep-alive never reaches it.
const fresh = new Set(["status", "alerts", "inspect", "observe", "heartbeat"]);
// What a run in its hold answers. The case's own gates judge the first answer, this only the slower one.
function sound(run, op, reply, data) {
  if (op === "watch") return leased(reply?.until, data.deadline);
  if (op === "observe") return reply === true;
  if (op === "alerts") return reply?.run === run && reply.attempts === 0 && reply.cleanupPending === false;
  if (op === "inspect") return reply?.run === run && sound(run, "status", reply.state) && sound(run, "alerts", reply.guard);
  return reply?.plan?.run === run && reply.reason === null && reply.phase !== "drain";
}

// The calls a reply says were added, in the order of PARTS. Keep these counts and nothing else from it.
function added(counts, reason) {
  check(Array.isArray(counts) && counts.length === PARTS.length && counts.every(valid) &&
    counts.reduce((a, b) => a + b) <= MOST, reason);
  return Object.fromEntries(PARTS.map((part, i) => [part, counts[i]]));
}

// Node timers may fire one millisecond early. Read the clock again rather
// than assuming the requested sleep elapsed. Never change a provider time.
async function observationEnd(target, start) {
  const begin = performance.now();
  let now = Date.now();
  const deadline = Math.min(start + 5000, now + 250);
  check(valid(target) && target <= deadline, "Snapshot beyond observation deadline");
  while (now < target) {
    const left = 250 - (performance.now() - begin);
    check(left > 0, "Snapshot clock timeout");
    await wait(Math.min(left, target - now));
    const next = Date.now();
    check(next >= now && performance.now() - begin <= 250, "Snapshot clock unstable");
    now = next;
  }
  return now;
}

// Count attempted ingress before dispatch, including failures. Keep
// capacity for two stops, browser exits and both cleanup challenges.
export function requestBudget() {
  let calls = 0, limit = 0, remaining = 0, spare = 0;
  return {
    set(n, pulses = 0, repeats = 0) {
      check(!limit && valid(n) && valid(pulses) && valid(repeats) && n > calls + 256, "Bad request ceiling");
      limit = n;
      remaining = pulses;
      spare = repeats;
    },
    // Charge the most calls a request may add before it leaves. Its answer gives
    // back what it did without, a lost one nothing. With too few left it adds none.
    repeat(n) {
      if (n > spare) return false;
      spare -= n;
      return true;
    },
    // Charge every machine before a grouped call, including lost replies.
    pulse(n) {
      check(valid(n) && n > 0 && n <= remaining, "Generator pulse ceiling");
      remaining -= n;
    },
    take(final = false) {
      check(!limit || calls < limit - (final ? 0 : 256), "Private request ceiling");
      calls++;
    },
    calls: () => calls
  };
}

// The reader can operate in the absence of a launch grant or control key.
export function connect({ port, protocol, media, reader, operator, machines }) {
  check(valid(port) && port >= 1024 && port <= 65535 && id(protocol) && id(media) && protocol !== media &&
    credential(reader) && (operator === undefined || credential(operator)) &&
    Array.isArray(machines) && machines.length > 0 && machines.length <= 16 && machines.every(credential) &&
    new Set([reader, operator, ...machines]).size === machines.length + 2, "Bad private connection");
  const requests = requestBudget();
  const clients = machines.map((token, i) => {
    const client = localMachineClient(port, media, i, token);
    let deadline = Infinity;
    const call = key => async signal => {
      requests.take(key === "closed");
      return client[key](signal);
    };
    return { ...client, probe: call("probe"), closed: call("closed"),
      async claim() {
        const claim = await call("claim")();
        deadline = claim?.deadline;
        return claim;
      },
      watch: () => ask(media, "watch", { machine: i, deadline }, call("watch")),
      tunnel(slot, lane, socket, key, stop, step) {
        try { requests.take(); } catch { socket.destroy(); stop("refused"); return; }
        client.tunnel(slot, lane, socket, key, stop, step);
      } };
  });
  let failed = [];
  // Local evidence only. A receipt cannot satisfy an observation or request
  // any work from the provider. Consume each once after stopping the campaign.
  async function inspectionReceipt() {
    let response;
    for (const nonce of failed) {
      response = await fetch("http://127.0.0.1:" + port + "/inspection", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(1000),
        headers: { authorization: "Bearer " + reader, "x-inspection-key": nonce }
      });
      // A local miss can mean this inspection is still in flight.
      if (!response.ok) continue;
      failed = failed.filter(key => key !== nonce);
      break;
    }
    if (!response?.ok) return null;
    const [start, end, status, rows, parts, again] = await response.json();
    check(valid(start) && valid(end) && end >= start && (status === 200 || status === 503) &&
      Array.isArray(rows) && rows.length <= 32, "Invalid inspection receipt");
    const homes = rows.map(row => {
      const [home, sent, at, received, confirm, gap, confirmPending, confirmLast, confirmAt] = row;
      check(Array.isArray(row) && row.length === 9 && valid(home) && home >= 1 && home <= 32 &&
        valid(sent) && valid(received) && start <= sent && sent <= received && received <= end &&
        [at, confirm, gap, confirmPending, confirmLast, confirmAt].every(v => v === null || valid(v)), "Invalid inspection timing");
      return { home, sent, at, received, confirm, gap, confirmPending, confirmLast, confirmAt };
    });
    check(new Set(homes.map(r => r.home)).size === homes.length, "Duplicate inspection timing");
    const label = response.headers.get("x-refusal") || "";
    const refusal = refusals.test(label) ? label : null;
    const receipt = { start, end, status, refusal, homes };
    if (parts !== undefined) {
      check(Array.isArray(parts) && parts.length === 3 &&
        parts.every(at => status === 503 && at === null || valid(at) && start <= at && at <= end), "Invalid inspection timing");
      const [controller, guard, placement] = parts;
      receipt.finished = { controller, guard, placement };
    }
    if (again) receipt.again = added(again, "Invalid inspection timing");
    return receipt;
  }
  // With a deadline the private service asks a silent object again itself. Record each request that needed
  // it, and each whose answer never came.
  const repeats = [];
  async function invoke(run, op, data, nonce, signal, sent = Date.now(), until) {
    if (until === undefined || !requests.repeat(MOST)) return dispatch(run, op, data, nonce, signal, sent);
    const at = Date.now(), row = { op, lane: run === protocol ? "protocol" : "media", at, ms: null, again: null };
    let used = MOST;
    try {
      return await dispatch(run, op, data, nonce, signal, sent, until, again => {
        row.again = added(PARTS.map(part => again?.[part]), "Unexpected repeat count");
        row.ms = Date.now() - at;
        used = Object.values(row.again).reduce((a, b) => a + b);
        requests.repeat(used - MOST);
      });
    } finally { if (used) repeats.push(row); }
  }
  async function dispatch(run, op, data, nonce, signal, sent, until, onRepeats) {
    const token = read.has(op) ? reader : operator;
    check((run === protocol || run === media) && token, "Wrong operation scope");
    const url = "http://127.0.0.1:" + port + (run === protocol ? "/protocol" : "/media");
    requests.take(op === "stop" || op === "verify" || op === "drain" || op === "alerts");
    const response = await fetch(url, { method: "POST", redirect: "error",
      headers: { authorization: "Bearer " + token, "content-type": "application/json",
        ...(nonce ? { "x-inspection-key": nonce } : {}) },
      // A read carries the time it was sent. The private service waits for its own
      // clock to reach it, so a reply is never stamped before the question.
      body: JSON.stringify({ run, op, data, sent: read.has(op) ? sent : undefined, until }),
      signal: signal ?? AbortSignal.timeout(bound(op)) });
    // Print only a label from the private service's fixed table.
    const refusal = response.headers.get("x-refusal") || "";
    if (!response.ok) {
      const error = new Error("Private operation failed " + op + " (" + response.status +
        (refusals.test(refusal) ? " " + refusal : "") + ")");
      // Staging refuses a home's view over three seconds old, and names it so only when nothing else is wrong.
      // The same label on any other reply explains nothing.
      error.aged = run === protocol && op === "inspect" && response.status === 503 && refusal === "aged";
      throw error;
    }
    const reply = await response.json();
    check(reply.run === run && reply.op === op && Object.hasOwn(reply, "result"), "Unexpected operation receipt");
    onRepeats?.(reply.again);
    return reply.result;
  }
  // During the timed hold only, send a repeatable call still unanswered after its pause once more, unchanged
  // and inside the first send's limit. The first answer decides. Follow the slower send to that deadline.
  // It must be sound too, a voice step's the same as the first, with two exceptions that only lateness causes:
  // a cost reading, heartbeat or voice step overtaken by a newer one, and a home's view refused for its age.
  // Anything else stops the case.
  const copies = [], followed = [], newest = {};
  let minutes = 0, steps = 0, broken;
  const asks = {
    copies, repeats,
    // The hold's length in minutes is also the most copies of one operation, over both lanes.
    open(length) { minutes = length; },
    close() { minutes = 0; },
    async finish() {
      await Promise.all(followed);
      if (broken) throw broken;
    }
  };
  function ask(run, op, data, call = (signal, sent, until) => invoke(run, op, data, undefined, signal, sent, until)) {
    const { ordinal, machine } = data || {}, kind = op === "audio" ? data.action : op, span = bound(op), wait = pause(kind);
    if (op === "observe") newest[run] = data.at;
    if (!minutes || !repeatable.has(kind)) return call();
    if (broken) return Promise.reject(broken);
    const sent = Date.now(), stop = new AbortController(), until = fresh.has(op) ? sent + span : undefined;
    const row = { op: kind, lane: run === protocol ? "protocol" : "media", ...(op === "audio" ? { ordinal } : {}),
      ...(op === "watch" ? { machine } : {}), sent, copyAfter: null, originalMs: null, copyMs: null, winner: null };
    return new Promise((resolve, reject) => {
      let waiting = 0, first, ended, second = setTimeout(copy, wait);
      const expire = () => stop.abort(new Error("No reply " + kind));
      const limit = setTimeout(expire, span);
      const agrees = reply => op === "audio" ? JSON.stringify(reply) === first : sound(run, op, reply, data);
      const overtaken = reply => op === "audio" ?
        steps > ordinal && JSON.stringify(reply) === JSON.stringify({ ordinal, stale: true }) :
        data?.at < newest[run] && reply === (op === "observe" ? false : null);
      async function send(way) {
        const at = Date.now();
        let reply, error;
        waiting++;
        try { reply = await call(stop.signal, sent, until); }
        catch (e) { error = e; }
        // A late timer cannot admit a late answer.
        if (Date.now() - sent >= span) expire();
        const { aborted, reason } = stop.signal;
        if (!error && !aborted) row[way + "Ms"] = Date.now() - at;
        if (!row.winner) {
          if (error || aborted) {
            reject(aborted ? reason : error);
            stop.abort();
          } else {
            row.winner = way;
            if (op === "audio") first = JSON.stringify(reply);
            resolve(reply);
          }
        } else if (!aborted && (error || !agrees(reply))) {
          if (error?.aged) row.late = "aged";
          else if (!error && overtaken(reply)) row.late = "superseded";
          else broken = error || new Error("Unsound late reply " + kind);
        }
        clearTimeout(second);
        if (--waiting) return;
        clearTimeout(limit);
        ended?.();
      }
      function copy() {
        const elapsed = Date.now() - sent;
        if (!minutes || elapsed >= span) return;
        if (elapsed < wait) { second = setTimeout(copy, wait - elapsed); return; }
        if (copies.filter(c => c.op === kind).length >= minutes) return stop.abort(new Error("Copy ceiling " + kind));
        row.copyAfter = elapsed;
        copies.push(row);
        followed.push(new Promise(done => { ended = done; }));
        send("copy");
      }
      send("original");
    });
  }
  function links(run) {
    const command = (key, op, data) => {
      check(run === key, "Run mismatch");
      return ask(run, op, data);
    };
    return {
      controller: { command, observe: row => command(row.run, "observe", row) },
      guard: { alerts: key => command(key, "alerts") },
      async inspect() {
        if (run !== protocol) return command(run, "inspect");
        const nonces = [];
        const call = (signal, sent, until) => {
          nonces.push(randomUUID());
          return invoke(run, "inspect", undefined, nonces.at(-1), signal, sent, until);
        };
        try { return await ask(run, "inspect", undefined, call); }
        catch (error) { if (!failed.length) failed = nonces; throw error; }
      },
      async admission(machines, challenge) {
        const result = await command(run, "admission", { machines, challenge });
        for (const entry of [result?.campaign, result?.watch]) {
          if (entry?.state !== "ready") continue;
          const hash = value => createHash("sha256").update(value).digest("hex");
          check(operator && entry.proof === hash(challenge + hash(operator)), "Wrong operator scope");
        }
        return result;
      },
      async cleanup() {
        const challenge = randomUUID(), before = Date.now();
        const receipt = await command(run, "verify", { challenge });
        const end = await observationEnd(receipt?.at, before);
        check(receipt?.run === run && receipt.challenge === challenge && receipt.fenced === true &&
          valid(receipt.at) && receipt.at >= before && receipt.at <= end &&
          end - before < 5000, "Unverified cleanup");
        return receipt;
      }
    };
  }
  const p = links(protocol), m = links(media);
  p.generator = { start: config => invoke(protocol, "generator", config), pulse: (run, machine) => {
    check(run === protocol, "Generator scope");
    requests.pulse(1);
    return invoke(run, "pulse", { machine });
  } };
  p.generator.tick = (run, machines, ordinal, signal, until) => {
    check(run === protocol && valid(machines) && machines > 0 && machines <= 7, "Generator scope");
    requests.pulse(machines);
    return invoke(run, "tick", { machines, ordinal }, undefined, signal, undefined, until);
  };
  m.browser = { step: (run, action, config) => {
    check(run === media, "Media scope");
    return ask(run, "audio", { action, config, ordinal: ++steps });
  } };
  async function probe() {
    const seats = await Promise.all(clients.map(c => c.probe()));
    check(seats.every((s, i) => s.run === media && s.machine === i && s.count === seats.length), "Machine scope");
    const [a, b] = await Promise.all([p.inspect(), m.inspect()]);
    check(a?.run === protocol && b?.run === media && !a.state && !b.state && !a.guard && !b.guard &&
      a.counters?.players === 0 && a.counters.homes === 0 && a.counters.repairs === 0 &&
      b.counters?.sessions === 0 && b.counters.tracks === 0 && b.counters.unknown === 0, "Unclean preflight");
    return { protocol: a, media: b, authenticatedMachines: seats.length, controlKey: !!operator };
  }
  return { p, m, protocol, media, clients, probe, inspectionReceipt, asks, requests: requests.calls, setLimit: requests.set };
}

// Keep per-slot attachment local to the managed hosts. The independent
// CampaignHosts object owns the final process-exit receipt.
export function fleet(link, browsers) {
  const abort = new AbortController();
  let started = false, ready = 0, failure = false;
  const tasks = [];
  return {
    async attach(run, size) {
      const count = link.clients.length;
      check(!started && run === link.media && size >= count && size <= 16 && browsers.length === size, "Wrong fleet");
      started = true;
      link.clients.forEach((client, i) => {
        const local = { ...client, attached() { ready++; } };
        const own = browsers.slice(Math.floor(i * size / count), Math.floor((i + 1) * size / count));
        tasks.push(runMachine(local, own, abort.signal)
          .catch(() => { failure = true; abort.abort(); }));
      });
      const deadline = Date.now() + 28000;
      while (ready < size && !abort.signal.aborted && Date.now() < deadline) await wait(50);
      return ready === size && !abort.signal.aborted;
    },
    async close() {
      abort.abort();
      await Promise.all(tasks);
      await Promise.all(browsers.map(page => page.close(true)));
      check(!failure, "Unconfirmed browser shutdown");
    },
    failed: () => failure
  };
}

export async function reconcile(link) {
  const deadline = Date.now() + 125000;
  const sides = [[link.p, link.protocol], [link.m, link.media]];
  while (Date.now() < deadline) {
    const alerts = await Promise.all(sides.map(([side, run]) => side.guard.alerts(run)));
    check(alerts.every((a, i) => a?.run === sides[i][1] && !a.cleanupBlocked), "Cleanup unavailable");
    if (alerts.every(a => a.confirmedMs > 0)) {
      const [protocol, media] = await Promise.all(sides.map(([side]) => side.cleanup()));
      return { protocol, media };
    }
    await wait(2000);
  }
  throw new Error("Unconfirmed cleanup");
}

// Deployment metadata alone cannot prove that each live object sees
// the new plan. Poll the four authorities before reserving or starting.
export async function awaitAdmission(link, profile) {
  const sides = [[link.p, profile.protocol], [link.m, profile.media]];
  const deadline = Math.min(...sides.map(([, h]) => h.plan.startBefore)) - 3000;
  const match = (a, b) => !!a && !!b && Object.keys(a).length === Object.keys(b).length &&
    Object.keys(b).every(k => b[k] && typeof b[k] === "object" ?
    match(a[k], b[k]) : a[k] === b[k]);
  let status = [];
  while (Date.now() < deadline) {
    const challenge = randomUUID(), before = Date.now();
    const results = await Promise.all(sides.map(([side, h]) => side.admission(h.plan.machines, challenge)));
    status = [];
    for (const [i, result] of results.entries()) {
      const { plan, config } = sides[i][1];
      check(result?.idle === true, "Previous machine activity");
      for (const [name, receipt] of [["campaign", result.campaign], ["guard", result.watch]]) {
        check(receipt?.name === name && receipt.challenge === challenge && receipt.run === plan.run &&
          receipt.empty === true && receipt.alarm === null && valid(receipt.at) &&
          receipt.at >= before - 1000 && receipt.at <= Date.now() + 1000, "Unverified admission state");
        status.push(receipt.state);
        if (receipt.state === "ready") {
          check(match(receipt.plan, plan) && (i ? match(receipt.media, { ...config.media, players: plan.players }) : !receipt.media),
            "Wrong deployed grant");
        } else check(receipt.state === "absent" || receipt.state === "early",
          "Grant refused by " + (i ? "media " : "protocol ") + name + " (" + receipt.state + ")");
      }
    }
    if (status.every(s => s === "ready") && Date.now() < deadline) return;
    // Avoid continually waking an object on its previous grant binding.
    await wait(Math.min(deadline - Date.now(), status.includes("absent") ? 15000 : 750));
  }
  throw new Error("Grant visibility timeout (" + status.join(", ") + ")");
}

// The trusted operator obtains the reviewed digest from the independent
// review record. Hash the exact submitted JSON and every prior ledger byte.
export function reviewDigest(spec, profile, ledger) {
  return createHash("sha256").update(JSON.stringify({ spec, profile })).update("\n")
    .update(readFileSync(ledger)).digest("hex");
}

// The operator authenticates the review record out of band. Its digest
// covers the ordered profiles, prior allowance, billing window and build.
// Only the absolute opening time is selected at deployment. Both run IDs
// and each relative deadline are fixed by the review.
export function seriesDigest(series) {
  return createHash("sha256").update(JSON.stringify(series)).digest("hex");
}

export function authorizeCase(series, review, spec, ledger, opens) {
  check(review?.decision === "approve" && review.digest === seriesDigest(series) &&
    review.reviewer && review.reviewer !== series.operator && valid(review.through) &&
    review.through <= 19 && series.rows.length === 19 && valid(opens) &&
    opens >= series.from && valid(series.until), "Series not approved");
  const runs = new Set();
  const policy = series.policy, twoBlocks = policy === "reviewed60-two-blocks";
  const prepaid = policy === "prepaid200";
  const longer = twoBlocks || policy === "reviewed60";
  const extended = prepaid || longer || policy === "reviewed48";
  const hold = prepaid ? 200000000 : twoBlocks ? 54000000 : extended ? 40000000 : 20000000;
  const drain = prepaid ? 200000000 : longer ? 56000000 : extended ? 44000000 : 22000000;
  const stop = prepaid ? 200000000 : longer ? 60000000 : 48000000;
  check(policy === undefined || extended, "Unknown campaign policy");
  let expected = JSON.stringify({ kind: "setup", usage: series.setup, policy }) + "\n";
  for (let i = 0; i < review.through; i++) {
    const row = series.rows[i], profile = structuredClone(row.profile);
    const { protocol: p, media: m } = profile;
    check(profile.operator === series.operator && profile.tree === series.tree &&
      profile.budget.policy === policy && valid(row.before) && row.before < hold &&
      valid(row.peak) && row.peak < drain &&
      (i === 0 || series.rows[i - 1].peak === row.before), "Campaign threshold");
    for (const { plan } of [p, m]) {
      check((!extended || plan.limit?.micros === stop) && id(plan.run) && !runs.has(plan.run) && plan.opens === 0 &&
        valid(plan.startBefore) && plan.startBefore <= 45000 &&
        plan.deadline === row.spec.minutes * 60000 + 120000, "Wrong private plan");
      runs.add(plan.run);
      plan.opens = opens;
      plan.startBefore += opens;
      plan.deadline += opens;
    }
    if (spec.id === row.spec.id) {
      check(JSON.stringify(spec) === JSON.stringify(row.spec) &&
        p.plan.deadline + 180000 <= series.until &&
        readFileSync(ledger, "utf8") === expected, "Wrong case, ledger or billing window");
      const digest = reviewDigest(spec, profile, ledger);
      check(readFileSync(ledger, "utf8") === expected, "Concurrent ledger update");
      return { profile, review: { reviewer: review.reviewer, digest } };
    }
    const run = p.plan.run, maximum = profile.budget.maximum;
    expected += JSON.stringify({ kind: "reserve", run, maximum, peak: row.peak }) + "\n";
    expected += JSON.stringify({ kind: "settle", run, usage: maximum }) + "\n";
  }
  throw new Error("Case outside approved prefix");
}

// The voice supervisor's fixed names for what ended its run first.
const causes = new Set(["page", "step", "room", "lapse", "alarm", "wake", "fence", "drain"]);
function current(snapshot, run, start, end, side) {
  const { state, guard, at } = snapshot;
  const stale = (field, delta) => {
    const detail = Number.isSafeInteger(delta) ? " (" + delta + " ms)" : "";
    throw new Error("Stale " + side + " " + field + detail);
  };
  if (snapshot.run !== run || state?.plan?.run !== run) stale("controller identity");
  if (!valid(at) || at < start || at > end) stale("snapshot time", at - (at < start ? start : end));
  if (state.reason !== null) stale("controller stopped" + (causes.has(state.stoppedBy) ? " by " + state.stoppedBy : ""));
  if (!(state.heartbeatUntil > end)) stale("heartbeat", state.heartbeatUntil - end);
  if (state.phase === "drain") stale("controller draining");
  if (guard?.run !== run) stale("guard identity");
  if (!(guard.until > end)) stale("guard expiry", guard.until - end);
  if (guard.attempts !== 0 || guard.cleanupPending !== false) stale("guard cleanup");
  if (!valid(state.monitor?.samples)) stale("monitor count");
  if (state.monitor.samples && state.monitor.at !== start) stale("monitor timestamp", state.monitor.at - start);
  const expected = state.monitor.samples ? start : 0;
  if (!valid(guard.lastCostMs) || guard.lastCostMs !== expected) stale("guard timestamp", guard.lastCostMs - expected);
  return snapshot.counters;
}

// A private renewal refusal may name a driver stage. Keep arbitrary error
// text out of the stop record, even when a reply also claims success.
const missingFailures = new Set();
for (const kind of ["gap", "recent", "late", "track", "context", "unknown", "mixed"])
  for (const extent of ["one", "some", "all"]) missingFailures.add("missing-" + kind + "-" + extent);
const renewalFailures = new Set(["renew-prepare", "renew-reserve", "renew-reserve-refused", "renew-issue",
  "renew-room-rpc", "renew-room-refused", "renew-occupancy", "renew-presence", "renew-media", "renew-lease",
  "renew-early-lease", "renew-expired-lease", "renew-aborted-lease", "renew-invalid-lease", "renew-overloaded",
  "renew-disconnected", "renew-socket-close", "renew-socket-error", "renew-socket-refused", "renew-kick-stale",
  "renew-kick-replaced", "renew-kick-expired", "renew-kick-revoked", "renew-kick-flood", "renew-kick-protocol",
  "renew-kick-other", "renew-browser-closed"]);

// The observed columns are cumulative lower bounds. All unobserved usage,
// including provider overhead, stays charged to the reviewed reservation.
// The operator prepares one browser per receiver before the grants.
export function liveHost(link, input, review, warn, browsers) {
  const profile = structuredClone(input);
  const { protocol, media, budget, evidence } = profile;
  const devices = fleet(link, browsers);
  let spec, bytes = 0, sessions = 0, streaming = false, started = null, moved = -1;
  const browser = { async step(run, action, config) {
    const reply = await link.m.browser.step(run, action, config);
    if (action === "begin" && reply?.result === true) sessions = 2;
    if (action === "join" && reply?.result) {
      sessions = reply.result.joined + 2;
      streaming = sessions === spec.receivers + 2 && reply.result.late === 0;
    }
    if (action === "renew" && reply && Object.hasOwn(reply, "failure")) {
      check(renewalFailures.has(reply.failure), "Media lease rejected during renew");
      throw new Error("Voice renewal rejected " + reply.failure.slice(6));
    }
    if (action === "sample") {
      const row = reply?.result;
      const failure = reply?.failure;
      if (missingFailures.has(failure) || ["clock", "unprimed", "rtp", "missing", "concealed", "wrong", "unexpected",
        "wrong-near", "wrong-publisher", "wrong-other", "wrong-mixed"].includes(failure))
        throw new Error("Voice sample rejected " + failure);
      check(streaming && row && !failure && [row.concealed, row.lost, row.buffered].every(valid),
        "Missing media sample receipt");
      check(row.concealed < 8192, "Voice sample rejected concealed");
      check(valid(row.rtpBytes) && row.rtpBytes >= bytes && row.rtpBytes <= budget.maximum.mediaBytes,
        "Invalid media byte counter");
      check(row.unknown === 0 && row.sessions === spec.receivers + 2 && row.tracks === 2 * spec.receivers,
        "Media inventory changed");
      bytes = row.rtpBytes;
    }
    return reply;
  } };
  return {
    protocol: { ...protocol, ...link.p }, media: { ...media, ...link.m, browser },
    budget: { ...budget, prepaid: true, owners: ["protocol", "media", "operator"] },
    evidence, reviewed: !!review, warn, attach: devices.attach, close: devices.close, asks: link.asks,
    reconcile: () => reconcile(link),
    async verify(target, file) {
      check(!spec && protocol.plan.run === link.protocol && media.plan.run === link.media &&
        protocol.config.x === 0 && protocol.config.z === 0 && protocol.config.arrivalMs === 0 &&
        typeof warn === "function" && /^[a-f0-9]{40}$/.test(profile.tree) &&
        evidence.isolated === true && evidence.shadowWriteBindings === 0 &&
        !!review?.reviewer && !!profile.operator && review.reviewer !== profile.operator &&
        !!evidence.priorReceipt && !!evidence.reviewedReserve &&
        review.digest === reviewDigest(target, profile, file), "Unreviewed job or ledger");
      link.setLimit(budget.maximum.workerRequests, budget.pulses, budget.repeats);
      const seat = await link.probe();
      check(seat.controlKey && seat.authenticatedMachines === media.plan.machines, "Unarmed pair");
      await awaitAdmission(link, profile);
      check(browsers.length === target.receivers && await browsersReady(browsers), "Unprepared browsers");
      check(review.digest === reviewDigest(target, profile, file), "Ledger changed during preflight");
      spec = target;
    },
    async window(run, start, requested, rows, holding, preparing = false) {
      check(spec && run === link.protocol && requested > start, "Unverified window");
      const [p, m] = await Promise.all([link.p.inspect(), link.m.inspect()]);
      // Keep the unmodified remote timestamps. Allow the operator clock to
      // reach them before closing a window, without extending its 5 s limit.
      const end = await observationEnd(Math.max(p.at, m.at), start);
      const a = current(p, run, start, end, "protocol"), b = current(m, link.media, start, end, "media");
      check(p.at >= requested && m.at >= requested && end - start <= 5000 &&
        ["players", "homes", "owners", "outside", "moving", "inner", "outer", "duplicates", "excess",
          "failures", "hedges", "viewHedges", "repairs", "assigned", "tracked", "notified", "served", "poses", "homeStarted", "directoryStarted",
          "directorySlowest", "directoryCopies", "directoryFaults"].every(k => valid(a[k])) && typeof a.inspect === "boolean" &&
        (a.failures ? /^(reconcile|renew|topology|input|view|resync|batches|picks|mixed)$/.test(a.stage) : a.stage === "none") &&
        a.inner + a.outer === a.moving && a.moving <= a.outside && a.outside <= a.players &&
        [b.sessions, b.tracks, b.unknown, ...[p, m].flatMap(s => [s.state.since, s.guard.since])].every(valid), "Missing live counters");
      check(Array.isArray(a.used) && a.used.length === a.homes && a.homes <= 32 &&
        a.used.every(u => valid(u?.home) && u.home >= 1 && u.home <= 32 && valid(u.batches) && valid(u.picks) &&
          valid(u.hedges) && valid(u.viewHedges) && valid(u.controlHedges) && valid(u.topologyCopies) &&
          valid(u.motionReady) && valid(u.propsFrame) &&
          gaugeKeys.every(k => valid(u.gauges?.[k])) && valid(u.outbound?.propsReads) && valid(u.outbound?.propsSends) &&
          Array.isArray(u.owners) && u.owners.length <= 32 && u.owners.every(o => valid(o) && o >= 1 && o <= 64)) &&
        new Set(a.used.map(u => u.home)).size === a.homes &&
        a.used.reduce((n, u) => n + u.hedges, 0) === a.hedges &&
        a.used.reduce((n, u) => n + u.viewHedges, 0) === a.viewHedges, "Missing motion usage");
      // A restarted directory or home forgets its failure counters. Refuse the
      // window instead of reading a clean zero from a new object.
      if (holding && started) check(a.directoryStarted === started.directory && a.homeStarted <= started.home,
        "Restarted " + (a.directoryStarted !== started.directory ? "directory" : "home") + " during hold");
      started = { directory: a.directoryStarted, home: a.homeStarted };
      // A player counts as moving after one accepted pose. A hold keeps moving:
      // the poses its homes have accepted rise in every window.
      const was = moved, stalled = holding && a.poses <= was;
      moved = a.poses;
      const observed = { upgrades: 0, received: 0 };
      for (const row of rows) {
        check(valid(row.frames) && valid(row.opened), "Missing generator counters");
        observed.upgrades += row.opened;
        observed.received += row.frames;
      }
      const reading = (owner, at, observed) => ({ owner, run, media: link.media, start, end, at, observed });
      const readings = [reading("protocol", p.at, observed), reading("media", m.at, { mediaBytes: bytes }),
        reading("operator", end, { workerRequests: link.requests() })];
      // During preparation only the two publishers and exactly the
      // acknowledged listeners may own sessions. Each publisher listens
      // to the other, so the first pair adds two tracks, later pairs four.
      const expected = preparing ? sessions : streaming ? spec.receivers + 2 : 0;
      const tracks = expected ? Math.max(2, 2 * (expected - 2)) : 0;
      const badMedia = b.sessions !== expected || b.tracks !== tracks;
      const hazards = {
        unauthorizedMedia: b.unknown + Number(badMedia), duplicateOwners: a.duplicates,
        lostSettlements: Number([p, m].some(s => !valid(s.state.actual?.micros) || !valid(s.state.reserved?.micros))),
        unboundedQueues: a.excess + Number(rows.some(r => r.saturated)), shadowWrites: evidence.shadowWriteBindings,
        overloadErrors: a.failures + a.repairs + a.directoryFaults, ordinaryAudioRestarts: Number(devices.failed()),
        leftoverResources: Number(preparing ? !!(rows.length || a.players || badMedia || b.unknown) :
          !rows.length && !!(a.players || b.sessions || b.tracks))
      };
      // Players walk from their actual spawn under collision authority.
      // Never count that approach as time spent in the requested layout.
      // A packed group can reach the target before it has served a single view.
      const ready = !preparing && streaming && a.served > 0 && a.players === spec.players && a.moving > 0 && a.moving === a.outside &&
        (spec.layout === "cross" || a.outside === spec.players) &&
        (spec.radius === 14 ? a.outer > a.inner : a.inner > a.outer);
      // Let watchCampaign classify a hazard in this same window, even when
      // its effects include a lost layout or a stalled pose count.
      const unsafe = Object.values(hazards).some(Boolean);
      if (!unsafe && holding && !ready) throw new Error("Unobserved layout " + spec.layout +
        " players=" + a.players + " outside=" + a.outside + " moving=" + a.moving +
        " inner=" + a.inner + " outer=" + a.outer + " owners=" + a.owners +
        " active=" + a.assigned + " tracked=" + a.tracked + " stage=" + a.stage + " streaming=" + streaming);
      check(!stalled || unsafe, "Movement stalled poses=" + a.poses + " was=" + was);
      return { readings, end, hazards, placement: { ...a, at: p.at, run, streaming, ready, layout: ready ? spec.layout : null,
        controllerStarted: [p.state.since, m.state.since], guardStarted: [p.guard.since, m.guard.since] } };
    }
  };
}
