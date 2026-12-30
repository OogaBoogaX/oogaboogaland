// The Durable Object inspector's page (inspect.js serves it with a fresh nonce in place of __NONCE__). Plain HTML, one
// style and one script, no requests but its socket to /api/inspect/ws: a snapshot of every object and the kept log,
// then updates as objects report (inspector.js). Everything it shows arrived from the objects themselves, and its CPU
// figures are the estimate cpu-model.js makes of their rates. Light or dark in the Hum app's palette, as /map is.
import { CPU_MODEL } from "./cpu-model.js";
import { SCRIPT, STYLE, THEME, THEME_BOOT } from "./inspect-shell.js";

export const PAGE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Object Inspector</title>
<script nonce="__NONCE__">
${THEME_BOOT}</script>
<style nonce="__NONCE__">
${STYLE}.card.busy { box-shadow: 0 0 0 1.5px var(--accent), 0 10px 28px -18px light-dark(rgba(20, 27, 45, 0.14), rgba(0, 0, 0, 0.5)); }
.card.stale { box-shadow: 0 0 0 1.5px var(--warn), 0 10px 28px -18px light-dark(rgba(20, 27, 45, 0.14), rgba(0, 0, 0, 0.5)); }
.card h3 { margin: 0; padding: 12px 16px; font: 600 15px var(--mono); display: flex; justify-content: space-between; gap: 8px; align-items: center; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
.fields { padding: 10px 16px; font-family: var(--mono); font-size: 13px; display: grid; grid-template-columns: auto 1fr; gap: 2px 14px; }
.fields dt { color: var(--soft); } .fields dd { margin: 0; overflow-wrap: anywhere; }
.bars { padding: 4px 16px 12px; display: grid; gap: 7px; }
.bar { font-size: 12px; } .bar .t { display: flex; justify-content: space-between; color: var(--soft); font-family: var(--mono); gap: 8px; }
.bar .track { height: 6px; background: var(--accent-soft); border-radius: 3px; overflow: hidden; } .bar .fill { height: 100%; background: var(--accent); }
.bar .fill.warn { background: var(--warn); } .bar .fill.bad { background: var(--bad); }
.bar.cpu .t span:first-child { color: var(--accent-text); font-weight: 600; }
.foot { padding: 8px 16px; border-top: 1px solid var(--line); color: var(--soft); font-size: 12px; }
.room { margin: 16px 0 24px; }
.room h3 { margin: 0; font: 600 15px var(--mono); overflow-wrap: anywhere; }
.sample { margin: 4px 0 10px; color: var(--soft); font-size: 13px; }
.zones { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 16px; }
.zone { background-color: var(--card); background-image: var(--card-img); box-shadow: var(--shadow-card); border-radius: 16px; overflow: hidden; }
.zone h4 { margin: 0; padding: 9px 14px; font: 600 13px var(--mono); border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; }
.sock { padding: 7px 14px; border-bottom: 1px solid var(--line); font-size: 12.5px; }
.sock:last-child { border-bottom: 0; }
.sock.you { background: var(--you); }
.sock.moved { animation: moved 3s ease-out; }
@keyframes moved { from { background: var(--accent-soft); } }
.sock .who { font-weight: 600; font-family: var(--mono); }
.sock .meta { color: var(--soft); }
</style>
</head>
<body>
<main>
  <header><div class="head"><h1>Durable Objects · Ooga Booga Land</h1><span id="feed" class="pill mute">Connecting</span></div>
    <div class="head"><a href="/topology">Topology</a>${THEME}</div></header>
  <section class="tiles" id="tiles"></section>
  <p class="sample">Counts use each object’s latest report and exclude stale samples. Room accounts include held players. Connected accounts exclude holds. Both count each ID once across Rooms. A dash means there’s too little detail to count. Admission includes holds and extra seats reserved for incoming players.</p>
  <section id="authorities" hidden>
    <h2>Staging membership and seats</h2>
    <div class="controls"><button id="read-owners" type="button">Read owner counts</button><span id="read-age" class="sample"></span></div>
    <div class="cards" id="owners"></div>
  </section>
  <h2>Objects</h2>
  <section class="cards" id="cards"></section>
  <h2>Room players by zone</h2>
  <section id="zones"></section>
  <h2>Log</h2>
  <div class="controls">
    <input type="search" id="filter" placeholder="Filter by login, zone or kind" aria-label="Filter the log">
    <label><input type="checkbox" id="drops"> Drops and failures only</label>
  </div>
  <section class="log" id="log"></section>
  <p class="note">Each object reports what it is doing to the Inspector, so this is the app's view, not Cloudflare's. An object only appears once it has reported since this was turned on. Sleep is inferred: a wake is the object's constructor running, and one that wakes with fewer sockets than it reported closed them while it slept or was reset. Rates are averaged since the object's previous report (every second while this page is open, every four minutes otherwise). Busy objects that go quiet for 5 minutes are marked stale. The log keeps the last 500 lines for 24 hours. Estimated CPU is a model, not a measurement: each message in costed at 1/600 s and each send out at 1/1000 s of the object's one thread, from Cloudflare's published throughput for a Durable Object (the World Map at /map shows the same). Measured CPU, memory and billing: the Cloudflare dashboard's Durable Objects metrics.</p>
</main>
<script nonce="__NONCE__">
"use strict";
${SCRIPT}S.previous = new Map();
var CPU = ${JSON.stringify(CPU_MODEL)};

// The estimated CPU of an object's messages in and sends out a second (cpu-model.js), against its one thread.
function cpuBar(r) {
  var ms = (r.in || 0) * CPU.inMs + (r.out || 0) * CPU.outMs;
  return bar("est. CPU", ms, CPU.budgetMs, "≈ " + num(ms, ms < 10 ? 1 : 0) + " ms/s of " + CPU.budgetMs + " · " + num(ms / CPU.budgetMs * 100, 1) + "% · estimate").replace('class="bar"', 'class="bar cpu"');
}

function bar(name, value, max, text) {
  var pct = max > 0 && value >= 0 ? Math.min(100, value / max * 100) : 0;
  var cls = pct >= 85 ? " bad" : pct >= 60 ? " warn" : "";
  return '<div class="bar"><div class="t"><span>' + esc(name) + '</span><span>' + esc(text) + '</span></div><div class="track"><div class="fill' + cls + '" data-w="' + pct.toFixed(1) + '"></div></div></div>';
}
function fields(list) {
  var out = "";
  for (var i = 0; i < list.length; i++) if (list[i][1] !== undefined) out += "<dt>" + esc(list[i][0]) + " =</dt><dd>" + esc(list[i][1]) + "</dd>";
  return '<dl class="fields">' + out + "</dl>";
}
function watchFields(m, at) {
  if (!m) return "";
  var types = Object.keys(m.messages).sort().map(function (k) { return k + " " + m.messages[k] + " (" + m.bytes[k] + " B)"; });
  return fields([["watched totals", clock(m.from) + " · " + dur(at - m.from)],
    ["inbound", types.join(", ") || "none"],
    ["outbound", m.sends + " sends · " + m.sentBytes + " B · " + m.failedSends + " failed"],
    ["state sends", m.snapshots + " · " + m.snapshotBytes + " B"],
    ["per state send", m.snapshots ? num(m.snapshotBytes / m.snapshots) + " B avg · " + m.largest + " B max" : "—"],
    ["pose updates", m.coalesced + " coalesced · " + m.refusedPoses + " refused"],
    ["changed records", m.pending + " since flush · " + m.highWater + " peak"],
    ["pose to flush", (m.pending ? num(at - m.oldest) + " ms waiting · " : "") + m.waited + " ms worst"],
    ["flushes", m.ticks + (m.lastTick ? " · last " + dur(at - m.lastTick) + " before sample" : "")],
    ["late p50/95/99", m.samples ? [num(m.p50, 1), num(m.p95, 1), num(m.p99, 1)].join(" / ") + " ms · last " + m.samples : "—"],
    ["churn", m.joins + " joined · " + m.holds + " held · " + m.resumes + " resumed · " + m.leaves + " left · " + m.full + " full"],
    ["player checks", m.accountReads + " D1 attempts · " + m.readFailures + " failed · " + m.sweeps + " sweeps"]]);
}
function roomCard(row) {
  var st = row.state || {}, r = row.rates || {}, pk = row.peaks || {}, L = S.limits;
  var seats = st.seats;
  var zones = st.zones ? Object.keys(st.zones).map(function (z) { return z + " " + st.zones[z]; }).join(", ") : "";
  var sfuAvg = r.sfu ? (r.sfuMs || 0) / r.sfu : 0;
  var body = fields([["sockets", st.sockets],
    ["connected", seats && seats.connected + " players · " + seats.activeBodies + " driving"],
    ["other sockets", seats && seats.commons + " Commons · " + seats.otherSockets + " closing or pending"],
    ["seats", seats && seats.held + " held · " + seats.occupied + " occupied"],
    ["routing joins", seats && seats.joiningAccounts], ["in hub", st.hub], ["hidden tabs", st.hidden], ["driving", st.driving],
    ["npc host", st.host ? st.host + " · " + st.followers + " following" : "none"], ["voice", (st.speaking || 0) + " speaking · " + (st.listening || 0) + " listening"],
    ["doors", st.doors], ["zones", zones || "—"], ["flush", st.flushPending ? "pending" : "idle"], ["next alarm", st.alarmAt ? "in " + dur(st.alarmAt - now()) : "none"],
    ["reports lost", row.failed || 0], ["cleanup running", st.cleanupBusy || 0],
    ["cleanup attempt", st.cleanupAttempt ? st.cleanupAttempt.operation + " · " + dur(now() - st.cleanupAttempt.at) + " ago · " + (st.cleanupAttempt.finished ? "finished" : "pending") + " · status " + st.cleanupAttempt.status : "none"],
    ["alarm started", st.alarmStarted ? dur(now() - st.alarmStarted) + " ago" : "none"],
    ["alarm finished", st.alarmFinished ? dur(now() - st.alarmFinished) + " ago" : "none"],
    ["alarm registered", st.alarmRegisteredAt ? (st.alarmRegisteredAt < now() ? "overdue " + dur(now() - st.alarmRegisteredAt) : "in " + dur(st.alarmRegisteredAt - now())) : "none"]]);
  if (seats && seats.venue) {
    var free = st.maxPlayers - seats.occupied;
    body += fields([["venue", "one Room · " + seats.locks + " room locks · " +
      (free < 0 ? (-free) + " over capacity" : free + " unoccupied seats")]]);
    var wire = seats.wire;
    if (wire) body += fields([["outbound since wake", wire.sends + " sends · " + wire.sentBytes + " B · " + wire.failed + " failures"],
      ["welcome", wire.welcome + " sends · " + wire.welcomeBytes + " B"],
      ["individual changes", wire.legacy + " sends · " + wire.legacyBytes + " B"],
      ["venue roster", wire.roster + " sends · " + wire.rosterBytes + " B"],
      ["site roster", wire.site + " sends · " + wire.siteBytes + " B"],
      ["voice control", wire.voice + " sends · " + wire.voiceBytes + " B"]]);
    var delivered = seats.motion;
    if (delivered) body += fields([["motion since wake", delivered.ticks + " ticks · " +
      delivered.receivers + " receiver updates · " + delivered.bytes + " B"],
      ["motion rows", delivered.rows + " sent · " + delivered.deferred + " deferred · " + delivered.failures + " failures"]]);
  }
  var c = st.crossing, relay = st.relay;
  if (c) body += fields([["crossing now", c.upgrading + " upgrading · " + c.pending + " new seats · " + c.releasing + " releasing"],
    ["since wake", c.attempts + " arrival attempts · " + c.recovered + " recovered"],
    ["admission", c.reconciled + " releases confirmed after failure · " + c.conflicts + " conflicts · " + c.failed + " errors"]]);
  if (relay) body += fields([["roster relay", (relay.ready ? "ready" : "local only") + " · revision " + relay.revision],
    ["since wake", relay.checks + " checks · " + relay.repairs + " repair requests · " + relay.outages + " outage notices"]]);
  if (st.draining !== undefined)
    body += fields([["placement", st.draining ? "draining · no new arrivals" : "accepting eligible arrivals"]]);
  var p = st.pressure;
  if (p) body += fields([["socket home pressure", dur(now() - p.at) + " ago · " + (now() - p.at > 5000 ? "stale" : "budget ratios")],
    ["measured CPU", p.partial ? "unavailable" : num(p.cpu, 2) + "×"],
    ["socket bytes", num(p.incoming, 2) + "× in · " + num(p.outgoing, 2) + "× out"],
    ["flush pressure", num(p.tickLate, 2) + "× late · " + num(p.backlog, 2) + "× queued · " + num(p.snapshotAge, 2) + "× age"]]);
  body += watchFields(st.sample, row.sampled || row.lastSeen);
  var used = seats ? seats.occupied : st.players;
  var bars = cpuBar(r) + bar(seats ? "admission" : "player records", used, st.maxPlayers, num(used) + " / " + num(st.maxPlayers))
    + bar("messages in", r.in || 0, L.requestsPerSecond, num(r.in, 1) + "/s of ~" + L.requestsPerSecond)
    + bar("snapshots", r.snapshots || 0, st.tickHz, num(r.snapshots, 1) + " of " + st.tickHz + " Hz · worst " + num(pk.late) + " ms late")
    + bar("sent", r.out || 0, L.requestsPerSecond * 4, num(r.out, 1) + " msg/s · " + num((r.outBytes || 0) / 1024, 1) + " KB/s")
    + bar("npc frames in", r.npc || 0, 20, num(r.npc, 1) + "/s · relayed " + num(r.npcOut, 1) + "/s · " + num((r.npcBytes || 0) / 1024, 1) + " KB/s of the sent")
    + bar("pulled voices", st.maxPulled || 0, st.pullCap, (st.pulled || 0) + " total · max " + (st.maxPulled || 0) + " / " + st.pullCap)
    + bar("voice cleanup", st.cleanup || 0, st.cleanupCap, (st.cleanup || 0) + " / " + st.cleanupCap)
    + (st.attachMax !== undefined ? bar("attachment JSON", st.attachMax, L.attachmentBytes, num(st.attachMax / 1024, 1) + " / " + (L.attachmentBytes / 1024) + " KB") : "")
    + bar("sfu", sfuAvg, 5000, num(r.sfu, 2) + " calls/s · avg " + num(sfuAvg) + " ms · worst " + num(pk.sfuMax) + " ms · " + num(r.sfuFail, 2) + " failed/s")
    + bar("voice requests", r.voiceRefused || 0, Math.max(r.voiceOps || 0, 0.01), num(r.voiceOps, 2) + "/s · " + num(r.voiceRefused, 2) + " refused/s");
  return body + '<div class="bars">' + bars + "</div>";
}
function gameCard(row) {
  var st = row.state || {}, r = row.rates || {}, pk = row.peaks || {};
  return fields([["running", st.running ? "yes" : "no"], ["ticks", num(r.ticks, 1) + "/s · worst " + num(pk.late) + " ms late"],
    ["last save", st.savedAt ? dur(now() - st.savedAt) + " ago" : "—"], ["reports lost", row.failed || 0]])
    + '<div class="bars">' + cpuBar(r) + bar("sockets", st.sockets, st.maxSockets, (st.sockets || 0) + " / " + st.maxSockets)
    + bar("messages in", r.in || 0, S.limits.requestsPerSecond, num(r.in, 1) + "/s") + "</div>";
}
// Ooga Chat's audience (#669): one object for both zones, its counts and caps, and the media cleanup it owes.
function audienceCard(row) {
  var st = row.state || {}, r = row.rates || {}, pk = row.peaks || {}, z = st.zones || {}, lim = st.limits || {}, cl = st.cleanup || {}, md = st.media || {};
  var fl = st.flags || {}, on = Object.keys(fl).filter(function (k) { return fl[k]; }).join(", ");
  var sfuAvg = r.sfu ? (r.sfuMs || 0) / r.sfu : 0;
  var fails = (r.sfu429 || 0) + (r.sfu5xx || 0) + (r.sfu4xx || 0) + (r.sfuTimeout || 0);
  var body = fields([["connections", (st.connections || 0) + " / " + (lim.connections || 0)], ["switches", on || "none"],
    ["media", "sfu " + (md.sfu || "—") + " · cleanup " + (md.cleanup || "—")], ["island panels watching", st.panels || 0],
    ["admitted", num(r.admitGithub, 2) + "/s GitHub · " + num(r.admitX, 2) + "/s X"],
    ["refused", num(r.refuseFull, 2) + "/s full · " + num(r.refuseIdentity, 2) + "/s too many tabs · " + num(r.refusePrincipal, 2) + "/s bad principal"],
    ["closed", num(r.closeAuth, 2) + "/s auth · " + num(r.closeBad, 2) + "/s bad · " + num(r.closeProtocol, 2) + "/s protocol · " + num(r.closeOff, 2) + "/s switched off · " + num(r.gone, 2) + "/s by clients · " + num(r.silent, 2) + "/s silent"],
    ["speakers", num(r.speakerGranted, 2) + "/s granted · " + num(r.speakerRefused, 2) + "/s refused"],
    ["reactions", num(r.reactions, 2) + "/s · " + num(r.reactionsLimited, 2) + "/s over the limit"],
    ["resyncs", num(r.resync, 2) + "/s"], ["reports lost", row.failed || 0]]);
  var bars = "";
  ["main", "dsb"].forEach(function (k) {
    var q = z[k] || {};
    bars += bar(k + " listeners", q.listeners || 0, lim.listeners, (q.listeners || 0) + " / " + lim.listeners + " · rev " + (q.rev || 0))
      + bar(k + " speakers", q.chatSpeakers || 0, lim.chatSpeakers, (q.chatSpeakers || 0) + " / " + lim.chatSpeakers + " cloud · " + (q.worldSpeakers || 0) + " island");
  });
  bars += bar("sent", r.deltaFrames || 0, S.limits.requestsPerSecond * 4, num(r.deltaFrames, 1) + " deltas/s · " + num(r.snapshots, 2) + " snapshots/s · largest " + num((pk.snapshotBytesMax || 0) / 1024, 1) + " KB")
    + bar("sfu", sfuAvg, 5000, num(r.sfu, 2) + " calls/s · avg " + num(sfuAvg) + " ms · worst " + num(pk.sfuMsMax) + " ms · " + num(fails, 2) + " failed/s (" + num(r.sfu429, 2) + " 429)")
    + bar("media cleanup", cl.jobs || 0, 64, (cl.jobs || 0) + " / 64 · oldest " + dur(cl.oldestMs || 0) + " · " + num(r.cleanupExpired, 3) + " given up/s")
    + bar("media requests", r.mediaRefused || 0, Math.max((r.media || 0) + (r.mediaRefused || 0) + (r.mediaBusy || 0), 0.01), num(r.media, 2) + "/s · " + num(r.mediaBusy, 2) + " busy/s · " + num(r.mediaRefused, 2) + " refused/s");
  return body + '<div class="bars">' + bars + "</div>";
}
function edgeCard(row) {
  var since = now() - 3600000, n = 0;
  for (var i = 0; i < S.events.length; i++) if (S.events[i].key === row.key && S.events[i].at >= since) n++;
  return fields([["refusals, last hour", n]]);
}

function renderCards(rows, t) {
  if (!rows.length) { $("cards").innerHTML = '<div class="empty">No object has reported yet.</div>'; return; }
  var html = "";
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var inner = row.cls === "Worker" ? edgeCard(row) : !row.state ? '<div class="empty">State unavailable.</div>'
      : row.cls === "Room" ? roomCard(row) : row.cls === "GameHost" ? gameCard(row) : audienceCard(row);
    html += '<article class="card' + (stale(row, t) ? " stale" : BUSY[row.status] ? " busy" : "") + '"><h3><span>' + esc(label(row.key)) + "</span>" + statusPill(row, t) + "</h3>" + inner
      + '<div class="foot">seen ' + dur(t - row.lastSeen) + " ago · known for " + dur(t - row.firstSeen)
      + (row.wakes ? " · woke " + row.wakes + "×, last after " + dur(row.slept) + " asleep" : "") + (row.version ? " · version " + esc(row.version.slice(0, 8)) : "") + "</div></article>";
  }
  $("cards").innerHTML = html;
  // Widths through the style object: the content policy allows no style attributes.
  var fills = $("cards").querySelectorAll("[data-w]");
  for (var j = 0; j < fills.length; j++) fills[j].style.width = fills[j].getAttribute("data-w") + "%";
}

function roomZones(room, t, current) {
  var st = room.state, rows = st && st.rows;
  if (!st) return '<div class="empty">State unavailable.</div>';
  if (st.players === 0) return '<div class="empty">No players at last report.</div>';
  if (!rows || !rows.length) return '<div class="empty">Player detail unavailable · ' + num(st.players) + ' reported.</div>';
  var groups = Object.create(null);
  for (var i = 0; i < rows.length; i++) {
    var s = rows[i];
    (groups[s.zone] = groups[s.zone] || []).push(s);
  }
  var html = rows.length === st.players ? "" : '<div class="empty">Partial detail · ' + rows.length + ' of ' + num(st.players) + ' players.</div>';
  html += '<div class="zones">';
  Object.keys(groups).sort().forEach(function (z) {
    var list = groups[z].sort(function (a, b) { return a.login === b.login ? a.id - b.id : a.login < b.login ? -1 : 1; });
    html += '<div class="zone"><h4><span>' + esc(z) + "</span><span>" + list.length + "</span></h4>";
    for (var i = 0; i < list.length; i++) {
      var s = list[i], heard = t - s.heard, you = S.you && s.id === S.you.id;
      // Two reports can include the same account during travel. Only highlight moves within this Room.
      var key = room.key + ":" + s.id, prev = S.previous.get(key);
      var movedAt = prev && prev.zone !== z ? t : prev && prev.movedAt;
      current.set(key, { zone: z, movedAt: movedAt });
      var moved = t - movedAt < 3000;
      html += '<div class="sock' + (you ? " you" : "") + (moved ? " moved" : "") + '"><span class="who">' + esc(s.login) + "</span>"
        + (s.host ? ' <span class="pill ok">npc host</span>' : "") + (you ? ' <span class="pill mute">you</span>' : "")
        + (s.held ? ' <span class="pill warn">held</span>' : "")
        + '<div class="meta">' + esc((s.body || "no Ooga") + " · " + (s.hub ? "hub" : "away from hub") + (s.visible ? "" : " · tab hidden")
        + " · voice " + s.voice + (s.voice !== "off" && s.muted ? " (muted)" : "") + (s.pulled ? " · hears " + s.pulled : "")
        + (s.home ? " · seated by " + s.home : "")
        + (s.here === undefined ? "" : " · sent " + s.here + " here" + (s.linked ? " + " + s.across + " from other homes" : ""))
        + " · on for " + dur(room.lastSeen - s.since) + " at report · heard " + dur(heard) + " ago") + "</div></div>";
    }
    html += "</div>";
  });
  return html + "</div>";
}

function renderZones(rows, t) {
  var html = "", current = new Map();
  rows.forEach(function (room) {
    if (room.cls !== "Room") return;
    var at = room.sampled || room.lastSeen;
    html += '<article class="room"><h3>' + esc(room.key) + " " + statusPill(room, t) + '</h3><p class="sample">' + (room.sampled ? "Sampled " : "Received ")
      + clock(at) + " · " + dur(Math.max(0, t - at)) + " ago · build " + esc(room.version ? room.version.slice(0, 8) : "unavailable")
      + "</p>" + roomZones(room, t, current) + "</article>";
  });
  S.previous = current;
  $("zones").innerHTML = html || '<div class="empty">No Room has reported yet.</div>';
}

function markMass() {
  var leaves = S.events.filter(function (e) { return e.kind === "leave"; });
  for (var i = 0; i < leaves.length; i++) {
    var n = 0;
    for (var j = 0; j < leaves.length; j++) if (leaves[j].key === leaves[i].key && Math.abs(leaves[j].at - leaves[i].at) <= 2000) n++;
    if (n >= 3) { leaves[i].fields = leaves[i].fields || {}; leaves[i].fields.mass = n; }
  }
}

function renderLog() {
  S.events = S.events.filter(function (e) { return e.at > now() - 86400000; });
  var q = $("filter").value.trim().toLowerCase(), drops = $("drops").checked, html = "", shown = 0;
  for (var i = S.events.length - 1; i >= 0 && shown < 500; i--) {
    var e = S.events[i], d = describe(e);
    if (drops && d[0] !== "drop" && d[0] !== "system" && d[0] !== "voice") continue;
    if (q && (e.kind + " " + d[2]).toLowerCase().indexOf(q) < 0) continue;
    html += '<div class="line ' + d[0] + '"><span class="when">' + clock(e.at) + '</span><span class="k">' + esc(d[1]) + '</span><span class="text">' + esc(d[2]) + "</span></div>";
    shown++;
  }
  $("log").innerHTML = html || '<div class="empty">No lines' + (q || drops ? " match." : " yet.") + "</div>";
}

function renderTiles(t) {
  var busy = 0, rooms = 0, sockets = 0, games = 0, gameSockets = 0, voice = 0, drops = 0, hour = t - 3600000;
  var accounts = new Set(), connected = new Set(), complete = true, holdsKnown = true;
  S.objects.forEach(function (row) {
    if (stale(row, t)) return;
    if (BUSY[row.status]) busy++;
    var st = row.state || {};
    if (row.cls === "GameHost") { games++; gameSockets += st.sockets; }
    if (row.cls !== "Room") return;
    rooms++;
    sockets += st.sockets;
    voice += st.speaking + st.listening;
    if (st.players === 0) return;
    if (!st.rows || st.rows.length !== st.players) { complete = false; return; }
    st.rows.forEach(function (s) {
      accounts.add(s.id);
      if (s.held === undefined) holdsKnown = false;
      else if (!s.held) connected.add(s.id);
    });
  });
  for (var i = 0; i < S.events.length; i++) if (S.events[i].kind === "leave" && S.events[i].at >= hour) drops++;
  $("tiles").innerHTML = [["busy objects", busy + " / " + S.objects.size], ["Room accounts", rooms && complete ? accounts.size : "—"],
    ["connected accounts", rooms && complete && holdsKnown ? connected.size : "—"],
    ["Room sockets", rooms && Number.isFinite(sockets) ? sockets : "—"], ["Room voice records", rooms && Number.isFinite(voice) ? voice : "—"],
    ["game sockets", games && Number.isFinite(gameSockets) ? gameSockets : "—"], ["drops, last hour", drops], ["log lines", S.events.length]]
    .map(function (t) { return '<div class="tile"><b>' + esc(t[1]) + "</b><span>" + esc(t[0]) + "</span></div>"; }).join("");
}

function renderOwners(data) {
  var r = data.roster, m = data.movement;
  var membership = [["directory", r.status]], seats = [["movement", m.status]];
  if (r.owners) {
    membership.push(["revision", r.revision], ["completed", clock(r.at)], ["accounts", r.accounts], ["additional chat", r.chatOnline]);
    r.owners.forEach(function (o) {
      membership.push([o.name, o.connected + " connected · " + o.held + " held · " + o.pending + " transferring · " + clock(o.sampled)]);
      var room = S.objects.get("Room:" + o.name), relay = room && room.state && room.state.relay;
      if (relay) {
        var state = stale(room, now()) ? "stale sample" : !relay.ready ? "local only" :
          relay.revision === r.revision ? "same revision" : relay.revision < r.revision ? "earlier revision" : "later revision";
        membership.push(["relay at read", state + " · " + relay.revision + " · " + clock(room.sampled || room.lastSeen)]);
      }
    });
  }
  if (m.owners) m.owners.forEach(function (o) {
    seats.push(["owner " + o.owner, o.seats + " seats · " + o.active + " active · " + o.held + " held · " + o.returning + " returning · " + o.pending + " reserved"]);
  });
  var physical = data.sockets, homes = [];
  if (physical && physical.status !== "disabled") {
    homes.push(["socket directory", physical.status]);
    if (physical.homes) {
      homes.push(["allocated", physical.total + " seats · " + (physical.draining ? "draining" : "partitioned")]);
      physical.homes.forEach(function (o) {
        homes.push(["island:" + o.home, o.seats + " / 32"]);
      });
    }
  }
  var b = m.balancing, balance = [["status", b && b.status]];
  if (b && b.owners) {
    var target = b.target || b.limit, occupied = 0, empty = 0, retiring = 0;
    m.owners.forEach(function (o) {
      if (o.seats) occupied++;
      if (o.owner <= target && !o.seats) empty++;
      if (o.owner > target) retiring += o.seats;
    });
    balance.push(["occupied owners", occupied + " / " + b.limit], ["placement limit", target],
      ["empty within limit", empty], ["seats draining above limit", retiring],
      ["moves", b.moves], ["repairs", b.repairs], ["overflows", b.overflows]);
    m.owners.forEach(function (seat) {
      var sample = b.owners.find(function (o) { return o.owner === seat.owner; });
      var detail = "no sample";
      if (sample) {
        var age = Math.max(0, data.at - sample.at);
        detail = sample.decision + " · " + num(sample.peak, 2) + "× peak pressure · " + dur(age) + " old at read";
      }
      balance.push(["owner " + seat.owner, detail]);
    });
  }
  $("owners").innerHTML = '<article class="card"><h3>Site roster</h3>' + fields(membership)
    + '</article><article class="card"><h3>Outside pilot</h3>' + fields(seats) + '</article>'
    + (homes.length ? '<article class="card"><h3>Socket homes</h3>' + fields(homes) + '</article>' : "")
    + (b ? '<article class="card"><h3>Density balancing</h3>' + fields(balance) + '</article>' : "");
  S.readAt = data.at;
  readAge();
}
function readAge() {
  if (!S.readAt) return;
  var age = Math.max(0, now() - S.readAt);
  $("read-age").textContent = (age >= 60000 ? "Old sample · " : "") + "Read " + dur(age) + " ago · independent snapshots";
}
function render() {
  var t = now(), rows = Array.from(S.objects.values()).sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
  renderTiles(t); renderCards(rows, t); renderZones(rows, t); renderLog(); readAge();
}

function apply(msg) {
  S.offset = msg.now - Date.now();
  if (msg.t === "owner-counts") { renderOwners(msg.counts); return; }
  if (msg.t === "snapshot") {
    $("authorities").hidden = !msg.ownerCounts;
    S.readAt = 0;
    $("read-age").textContent = $("owners").innerHTML = "";
    S.previous.clear();
  }
  merge(msg);
  markMass();
  render();
}

closed = function () { $("authorities").hidden = true; };
$("filter").addEventListener("input", renderLog);
$("drops").addEventListener("change", renderLog);
$("read-owners").addEventListener("click", function () {
  if (socket.readyState !== 1) return;
  socket.send("owner-counts");
});
setInterval(function () { if (!document.hidden) render(); }, 1000);
render();
connect();
</script>
</body>
</html>
`;
