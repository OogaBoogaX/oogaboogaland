// Trusted, private, operator-clocked generator. No public transport or credentials.
// Supply one pump per machine and call pulse() every 100 ms. Never replay late
// ticks in a burst. A slow machine invalidates its run instead of masking lag.
import { fixtureDriver } from "./driver.js";
import { HZ, pose, roster } from "./paths.js";
import { validPlan } from "../src/crowd-budget.js";
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";

const within = (v, limit) => Number.isSafeInteger(v) && v >= 0 && v <= limit;
const tick = 1000 / HZ;

// One grouped tick may arrive twice, even after later ticks. Only the next
// ordinal can run. A delayed request cannot advance or fence the machine.
// The receipt says when this machine began the ordinal, so a copied tick
// shows whether the request or the reply was the slow leg.
export function orderedTicks(run, machine, pulse) {
  let last = 0, reply, busy = false;
  return (key, ordinal) => {
    if (key !== run || !Number.isSafeInteger(ordinal) || ordinal < 1) return null;
    if (ordinal < last) return { run, machine, ordinal, stale: true };
    if (ordinal === last) return reply;
    if (busy || ordinal !== last + 1) return null;
    last = ordinal;
    busy = true;
    const at = Date.now();
    reply = (async () => {
      try { return { ...await pulse(), ordinal, at }; }
      finally { busy = false; }
    })();
    return reply;
  };
}

// Independent of visual ticks. Keep all interactions on the same metered
// socket as the pose. No claimed damage, shot origin, prop impulse or reward.
export function actions(p, phase, at, frame, send) {
  if (p.zone !== "outside") return;
  if (phase === "cross" && p.role === "traveller") {
    if (at % 60 === 0) frame.landmark = at % 120 === 0 ? "arcade" : "pile";
  }
  if (phase !== "hold") return;
  if (p.role === "prop" && at % 30 === 15) send({ t: "prop", k: "k", a: [0, 0, 0, 0, 0, 0] });
  if (p.role !== "duel" || !p.pair) return;
  const cycle = at % 120, challenge = p.id < p.pair;
  if (cycle === (challenge ? 5 : 15))
    send({ t: "duel", op: challenge ? "challenge" : "accept", to: 2 ** 40 + p.pair - 1 });
  if (cycle >= 50 && cycle < 100 && cycle % 10 === 0) {
    if (cycle % 20) send({ t: "shot", aim: [frame.yaw, 0] });
    else { send({ t: "swing" }); send({ t: "duel", op: "hit", kind: "swing" }); }
  }
  if (challenge && cycle === 110) send({ t: "duel", op: "forfeit" });
}

export function generator(env, config, constrain) {
  const { plan, machine, want, micros, arrivalMs, latencyTicks, lossPerThousand, x, z, radius } = config;
  if (env?.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
      !Object.keys(env).every(k => ["ENVIRONMENT", "SITE_ORIGIN", "CROWD_ROOMS", "CROWD_CONTROLLER"].includes(k)) ||
      !env.CROWD_ROOMS?.getByName || !env.CROWD_CONTROLLER?.getByName || typeof constrain !== "function" ||
      !validPlan(plan) || !within(machine, plan.machines - 1) || !within(arrivalMs, 60000) ||
      !within(latencyTicks, 20) || !within(lossPerThousand, 1000) || !within(micros, want?.micros) || !micros ||
      ![x, z, radius].every(Number.isFinite) || Math.abs(x) > 1000 || Math.abs(z) > 1000 || radius < 2 || radius > 100 ||
      !["frames", "bytes", "micros"].every(k => within(want?.[k], plan.limit[k]) && want[k]))
    throw new Error("Private generator configuration required");
  const { run, seed, players, machines, maxLagMs } = plan;
  const controller = env.CROWD_CONTROLLER.getByName("campaign");
  const first = Math.floor(machine * players / machines), end = Math.floor((machine + 1) * players / machines);
  const crowd = roster({ seed, players }).slice(first, end);
  const queue = Array.from({ length: latencyTicks + 1 }, () => []);
  let client, previous, due, busy = false, stopped = false, saturated = false;
  let sequence = 0, lost = 0, lag = 0, peakLag = 0, phaseTick = 0, renewals = 0;
  let random = (seed ^ machine) >>> 0, attempts = 0;
  const gameplay = config.gameplay === true;

  function stats() {
    return { run, machine, sequence, lost, peakLag, renewals, saturated, stopped, attempts, ...client?.stats() };
  }
  function stop() {
    stopped = true;
    client?.stop();
  }
  function send(slot, frame) {
    if (!client.send(slot, frame)) throw new Error("Delivery stopped");
  }

  async function pulse() {
    if (busy || stopped) throw new Error("Generator not available");
    busy = true;
    try {
      const now = Date.now();
      if (client) {
        if (client.stats().ended || now < client.window().issued) throw new Error("Generator clock or lease lost");
        if (now < due) return stats();
        lag = Math.max(lag, now - due);
        peakLag = Math.max(peakLag, lag);
        if (lag > maxLagMs) {
          saturated = true;
          await client.advance(want, lag);
          throw new Error("Generator saturated");
        }
        due = now + tick;
        if (now >= client.window().until - 4000) {
          const phase = previous;
          if (!await client.advance(want, lag, (slot, next) =>
            next.phase === "reconnect" && phase !== next.phase && (slot + 1) % 10 === 0)) {
            const result = await controller.command(run, "status");
            if (result?.plan?.run !== run || result.phase !== "drain" && result.reason !== "drained")
              throw new Error("Lease unavailable");
            stop();
            return stats();
          }
          renewals++;
          lag = 0;
        }
      } else {
        const state = await controller.command(run, "status");
        if (state?.plan?.run !== run || state.reason || !state.monitor?.samples || state.phase === "drain" ||
            !Object.keys(state.plan).every(k => k === "limit" ?
              Object.keys(state.plan.limit).every(key => state.plan.limit[key] === plan.limit[key]) : state.plan[k] === plan[k]))
          throw new Error("Run unavailable");
        if (now < state.started + Math.floor(arrivalMs * machine / machines)) return stats();
        const lease = await controller.reserve({ run, machine, serial: 0, want, lagMs: 0 });
        if (!lease || lease.first !== first || lease.end !== end) throw new Error("Reservation refused");
        client = fixtureDriver(controller, env.CROWD_ROOMS, lease, micros, env.CROWD_CONTROLLER);
        if (!await client.advance()) throw new Error("Admission failed");
        due = Date.now() + tick;
      }
      const { phase, until } = client.window();
      if (Date.now() >= until - 500 || client.stats().ended || stopped) throw new Error("Expired generator");
      if (phase !== previous) {
        phaseTick = 0;
        for (const list of queue) list.length = 0;
        for (const p of crowd) p.last = "";
      }
      const current = queue[sequence % queue.length], delayed = queue[(sequence + latencyTicks) % queue.length];
      for (const p of crowd) {
        const slot = p.id - 1;
        if (!sequence || phase === "reconnect" && phaseTick === 0 && p.id % 10 === 0) {
          const prefix = p.role === "gorilla" ? "gorilla:" : "";
          send(slot, JSON.stringify({ t: "body", name: prefix + "fixture-" + p.id }));
          if (gameplay) send(slot, '{"t":"hub","on":true,"props":true}');
        }
        // Establish an authoritative outdoor pose before crossing. A sustained
        // drill also exercises the return path and repeated transfers.
        const away = phase === "cross" && p.role === "traveller" && phaseTick % (12 * HZ) >= 2 * HZ &&
          phaseTick % (12 * HZ) < 6 * HZ;
        // The lab shares the outdoor connection. Casino entry instead needs
        // a separate authenticated destination socket.
        const zone = !gameplay && away ? "lab" : "outside";
        if (zone !== p.zone) send(slot, JSON.stringify({ t: "zone", name: p.zone = zone }));
        if (phase === "hold" && phaseTick === 5 * HZ) send(slot, '{"t":"react","e":"👍"}');
        if (phase === "quiet") continue;
        const moving = phaseTick >= 8 * HZ && (phase === "gather" || phase === "scatter") ? "hold" : phase;
        p.radius = Math.max(3, Math.min(16, p.radius));
        const frame = pose(p, moving, sequence, true);
        frame.x = x + frame.x * radius / 8;
        frame.z = z + frame.z * radius / 8;
        if (gameplay && phase === "hold" && p.role === "prop") {
          frame.x = -13.16;
          frame.z = -14.55;
        }
        if (gameplay && phase === "hold" && p.role === "duel") {
          frame.x = x + (p.id < p.pair ? -1.25 : 1.25);
          frame.z = z;
          frame.yaw = p.id < p.pair ? Math.PI / 2 : -Math.PI / 2;
        }
        if (constrain(frame, p.role, p.zone, slot) === false) continue;
        if (gameplay) actions(p, phase, phaseTick, frame, msg => {
          send(slot, JSON.stringify(msg));
          attempts++;
        });
        if (frame.t !== "pose" || ![frame.x, frame.y, frame.z, frame.yaw].every(Number.isFinite))
          throw new Error("Invalid collision result");
        const text = JSON.stringify(frame);
        if (text === p.last) continue;
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        if (random % 1000 < lossPerThousand) { lost++; continue; }
        p.last = text;
        delayed.push({ slot, text });
      }
      for (const item of current) send(item.slot, item.text);
      current.length = 0;
      previous = phase;
      phaseTick++;
      sequence++;
      return stats();
    } catch (error) {
      stop();
      throw error;
    } finally { busy = false; }
  }
  return { pulse, stats, stop, audio: (slot, options) => client?.audio(slot, options) };
}
