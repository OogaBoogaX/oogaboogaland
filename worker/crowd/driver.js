// Trusted generator loop adapter. Only private Room stubs can open sockets.
// No public URL, login, identity or ticket leaves the isolated bindings.
import { copyOnce } from "./copy.js";
import { watchLease } from "../src/crowd-budget.js";
import { fixtureMedia } from "./media.js";
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";

const encoder = new TextEncoder();
// Only fixed labels may reach the operator. A fixture lease and a room seat expire independently.
const kicks = new Map([
  ["stale", "kick-stale"], ["replaced", "kick-replaced"], ["expired", "kick-expired"],
  ["revoked", "kick-revoked"], ["flood", "kick-flood"], ["fixture protocol", "kick-protocol"]
]);
export function fixtureDriver(controller, rooms, firstLease, micros, controllers) {
  if (!Number.isSafeInteger(micros) || micros < 0 || typeof rooms?.getByName !== "function")
    throw new Error("Invalid generator configuration");
  const { run, machine, first, end } = firstLease;
  const peers = new Map(), media = new Set();
  const continuing = new Map();
  let failure, stage, meter, lease, beat, busy = false, ended = false;
  let hereAt = firstLease.issued + 20000, group = 0;
  let opened = 0, closed = 0, frames = 0, bytes = 0, welcomes = 0;
  const copies = {};
  function count(kind, timing, n = 1) {
    if (ended) throw new Error("Generator stopped");
    copies[kind] = (copies[kind] || 0) + n;
    if (timing) timing[kind] = copies[kind];
  }

  function remove(slot) {
    const ws = peers.get(slot);
    if (!ws) return;
    peers.delete(slot);
    closed++;
    try { ws.close(1000, "fixture done"); } catch { /* Already closed. */ }
  }

  function fail(reason) {
    if (!ended) failure = reason;
    stop();
  }

  function expired() { fail("lease"); }

  function stop() {
    if (ended) return;
    ended = true;
    if (beat !== undefined) clearInterval(beat);
    for (const call of continuing.values()) call.close();
    continuing.clear();
    for (const slot of peers.keys()) remove(slot);
    meter?.cancel();
  }

  // A drain can fence tickets after the controller has issued another
  // spendable slice. Close first, then settle only that slice, within the
  // existing deadline. No new allowance or retry on a failed report.
  let finalReport;
  function refused(reason) {
    if (!ended && !meter.signal.aborted) {
      meter.signal.removeEventListener("abort", expired);
      finalReport = meter.retire();
    }
    fail(reason);
  }

  // Bound all RPC waits to the current slice. If a late upgrade succeeds
  // after cancellation its Room also fences the socket at the lease deadline.
  async function attach(next, replace, deadline, timing) {
    stage = "invalid-lease";
    if (ended || next?.run !== run || next.machine !== machine || next.first !== first || next.end !== end ||
        ![next.issued, next.until, next.serial, first, end].every(Number.isSafeInteger) ||
        first < 0 || end > 1000 || end <= first || next.serial <= (lease?.serial || 0) ||
        next.until <= next.issued || next.until - next.issued > 10000)
      throw new Error("Invalid lease");
    // Controller and generator clocks can briefly disagree after RPC.
    // Never spend early, shift an expiry or request another reservation.
    const before = Math.min(deadline, next.until);
    const ahead = next.issued - Date.now();
    stage = "early-lease";
    if (ahead > 100 || next.issued >= before) throw new Error("Lease outside slice");
    if (ahead > 0) await new Promise(resolve => setTimeout(resolve, ahead));
    const now = Date.now();
    if (now < next.issued) throw new Error("Lease not yet valid");
    stage = "expired-lease";
    if (ended || now >= before) throw new Error("Expired slice");
    const renewing = !!(controllers && lease);
    lease = next;
    media.clear();
    stage = "aborted-lease";
    meter = watchLease(lease);
    const signal = meter.signal;
    if (signal.aborted) throw new Error("Expired lease");
    signal.addEventListener("abort", expired, { once: true });
    // Retained sockets stay online during ticket and Room RPCs.
    if (!meter.occupancy(peers.size)) throw new Error("Expired lease");
    for (let i = first; i < end;) {
      const home = Math.floor(i / 32) + 1, items = [];
      while (i < Math.min(end, home * 32)) items.push({ slot: i++ });
      const name = "fixtures:" + run + ":" + home, room = rooms.getByName(name);
      stage = "issue";
      const issuedAt = timing && Date.now();
      const issue = { run, machine, serial: lease.serial, items };
      if (renewing) issue.delivery = crypto.randomUUID();
      const batch = renewing ? await copyOnce(
        copy => (copy ? controllers.getByName("campaign") : controller).issueFixtures(issue),
        before, () => count("issueCopies", timing)) : await controller.issueFixtures(issue);
      if (timing) timing.issueMs += Date.now() - issuedAt;
      if (!batch) refused("issue");
      if (ended) throw new Error("Ticket unavailable");
      const keep = [], pending = [];
      for (const { slot, ticket } of batch.items) {
        if (ended) throw new Error("Expired lease");
        if (replace?.(slot, next)) {
          if (continuing.has(slot)) throw new Error("Cannot replace a continuous media fixture");
          remove(slot);
          if (!meter.occupancy(peers.size)) throw new Error("Expired lease");
        }
        if (peers.has(slot)) { keep.push({ slot, ticket }); continue; }
        pending.push({ slot, ticket });
      }
      // Route and upgrade independent tickets in bounded lanes. Keep the
      // original home batch and lease, and close late arrivals on any failure.
      if (pending.length) {
        stage = "upgrade";
        let index = 0;
        async function lane() {
          try {
            while (index < pending.length && !ended) {
              const { slot, ticket } = pending[index++];
              const response = await room.fetch(new Request(CROWD_ORIGIN + "/fixture", { headers: {
                Upgrade: "websocket", "x-run": run, "x-machine": String(machine), "x-slot": String(slot),
                "x-serial": String(lease.serial), "x-ticket": ticket } }));
              const ws = response.webSocket;
              if (response.status !== 101 || !ws) {
                refused("upgrade");
                throw new Error("Fixture refused");
              }
              if (ended) { ws.accept(); ws.close(1000, "expired"); throw new Error("Expired lease"); }
              peers.set(slot, ws);
              opened++;
              ws.addEventListener("close", () => { if (peers.get(slot) === ws) fail("socket-close"); });
              ws.addEventListener("error", () => { if (peers.get(slot) === ws) fail("socket-error"); });
              ws.addEventListener("message", event => {
                if (typeof event.data !== "string") return;
                const message = JSON.parse(event.data);
                if (message.t === "welcome") welcomes++;
                rooms.observeFixture?.(slot, message);
                if (message.t === "kick") fail(kicks.get(message.reason) || "kick-other");
                else if (message.t === "refused") fail("socket-refused");
              });
              ws.accept();
              if (!meter.occupancy(peers.size)) throw new Error("Expired lease");
            }
          } catch (e) { fail("upgrade"); throw e; }
        }
        await Promise.all(Array.from({ length: Math.min(4, pending.length) }, lane));
        if (ended) throw new Error("Expired lease");
      }
      stage = "room-rpc";
      if (keep.length) {
        const request = { ...batch, items: keep }, start = timing && Date.now();
        // The caller can also stall. Measure its late ticks during a timed
        // call, including the tail if the reply beats a delayed tick.
        let reply, tick = start, stall = 0;
        if (timing) beat = setInterval(() => {
          const now = Date.now();
          stall = Math.max(stall, now - tick - 50);
          tick = now;
        }, 50);
        try {
          if (renewing) {
            request.delivery = crypto.randomUUID();
            request.before = before;
            const countRoom = () => count("roomCopies", timing);
            reply = rooms.renewFixture ? await rooms.renewFixture(request, countRoom) :
              await copyOnce(copy => (copy ? rooms.getByName(name) : room).renew(request, !!timing), before, countRoom);
          } else reply = timing ? await room.renew(request, true) : await room.renew(request);
        } finally {
          if (beat !== undefined) clearInterval(beat);
          beat = undefined;
        }
        if (renewing ? reply?.ok !== true || !Number.isSafeInteger(reply.redeemCopies) ||
            reply.redeemCopies < 0 || reply.redeemCopies > keep.length : timing ? reply?.ok !== true : !reply) {
          refused("room-refused");
          throw new Error("Renewal refused");
        }
        if (renewing && reply.redeemCopies) count("redeemCopies", timing, reply.redeemCopies);
        if (timing) {
          // Keep the slowest pair of caller and room intervals. Only
          // subtract timestamps taken on the same clock.
          const received = Date.now(), longest = timing.longest;
          if (!longest || received - start > longest.received - longest.sent)
            timing.longest = { sent: start, entered: reply.entered, left: reply.left, received,
              since: reply.since, alarms: reply.alarms, confirm: reply.confirm, confirming: reply.confirming,
              stall: Math.max(stall, received - tick - 50) };
          timing.roomMs += received - start;
          timing.redeemMs += reply.redeemMs;
          timing.saveMs += reply.saveMs;
          timing.alarmMs += reply.alarmMs;
        }
      }
    }
    stage = "occupancy";
    if (ended || !meter.occupancy(peers.size)) throw new Error("Generator stopped");
    // A lease is not a socket heartbeat. Silent listeners need the same
    // "here" as the page. Split the cohort across slices to bound the burst.
    if (Date.now() >= hereAt) {
      stage = "presence";
      const text = '{"t":"here"}';
      for (const [slot, ws] of peers) if ((slot & 1) === group) {
        if (!meter.take(slot, false, { frames: 1, bytes: text.length, micros })) throw new Error("Heartbeat refused");
        ws.send(text);
        frames++;
        bytes += text.length;
      }
      group ^= 1;
      hereAt = Date.now() + 20000;
    }
    if (continuing.size) {
      stage = "media";
      const renewals = [], started = timing && Date.now();
      for (const [slot, call] of continuing) {
        media.add(slot);
        renewals.push(call.renew(next, meter));
      }
      if (!(await Promise.all(renewals)).every(Boolean)) throw new Error("Media renewal failed");
      if (timing) timing.mediaMs = Date.now() - started;
    }
  }

  // Both calls have the same retired meter, request key and deadline.
  // Only the winning reply can reach attach and create a spendable meter.
  async function renew(request, expiry, deadline, timing) {
    if (!controllers || !request.want || expiry - Date.now() <= 1000)
      return Promise.race([controller.reserve(request), deadline]);
    request.renewal = crypto.randomUUID();
    const result = copyOnce(copy => (copy ? controllers.getByName("campaign") : controller).reserve(request),
      expiry, () => count("reserveCopies", timing));
    return Promise.race([result, deadline]);
  }

  // Only the isolated media supervisor requests durations. A machine can
  // span multiple homes, so accumulate sequential calls into fixed fields.
  async function advance(want, lagMs, replace, timing) {
    if (busy || ended) return false;
    busy = true;
    let timeout;
    try {
      const expiry = (lease || firstLease).until;
      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Slice timed out")), Math.max(0, expiry - Date.now()));
      });
      let next = firstLease;
      if (meter) {
        stage = "prepare";
        const start = timing && Date.now();
        const ready = await Promise.race([Promise.all(Array.from(continuing.values(), call => call.prepare())), deadline]);
        if (!ready.every(v => v === true)) throw new Error("Media not ready");
        meter.signal.removeEventListener("abort", expired);
        const request = { ...meter.retire(), want, lagMs };
        stage = "reserve";
        const prepared = timing && Date.now();
        next = await renew(request, expiry, deadline, timing);
        if (!next) { fail("reserve-refused"); return false; }
        if (timing) Object.assign(timing, { prepareMs: prepared - start, reserveMs: Date.now() - prepared, longest: null,
          issueMs: 0, roomMs: 0, redeemMs: 0, saveMs: 0, alarmMs: 0, mediaMs: 0 });
      }
      try {
        await Promise.race([attach(next, replace, expiry, timing), deadline]);
      } catch (error) {
        if (finalReport && finalReport.playerMs !== null && Date.now() < expiry &&
            (await Promise.race([controller.command?.(run, "status"), deadline]))?.phase === "drain")
          await Promise.race([controller.reserve({ ...finalReport, lagMs: lagMs ?? 0 }), deadline]);
        throw error;
      }
      return true;
    } catch (e) {
      fail(e?.overloaded ? "overloaded" : e?.disconnected ? "disconnected" : stage);
      return false;
    }
    finally { clearTimeout(timeout); busy = false; }
  }

  return {
    advance, stop,
    window() { return { issued: lease.issued, until: lease.until, phase: lease.phase }; },
    // The coordinator binds an endpoint to this exact lease. Give the
    // browser the slot capability alone. Retirement normally aborts the peer.
    async matrixAudio(slot, options, coordinator, browser) {
      if (ended || busy || !peers.has(slot) || media.has(slot) || !options) return null;
      const broker = coordinator.bind(lease, slot);
      if (!broker) return null;
      media.add(slot);
      const call = browser ? await browser.open(lease, meter, slot, { ...options, broker }) :
        await fixtureMedia(lease, meter, slot, { ...options, broker });
      if (call && options.continuous === true) continuing.set(slot, call);
      return call;
    },
    async audio(slot, options) {
      if (ended || busy || !peers.has(slot) || media.has(slot) || !options) return null;
      media.add(slot);
      return fixtureMedia(lease, meter, slot, options);
    },
    send(slot, text) {
      if (ended || busy || typeof text !== "string" || text.length > 16384 || !peers.has(slot)) return false;
      const n = encoder.encode(text).byteLength;
      if (!meter.take(slot, false, { frames: 1, bytes: n, micros })) { fail("frame-budget"); return false; }
      try { peers.get(slot).send(text); } catch { fail("send"); return false; }
      frames++;
      bytes += n;
      return true;
    },
    stats() {
      return { opened, closed, frames, bytes, welcomes, online: peers.size, ended, ...copies, ...(failure ? { failure } : {}) };
    }
  };
}
