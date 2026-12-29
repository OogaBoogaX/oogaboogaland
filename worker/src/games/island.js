// The island's world as the server runs it, hosted by game-host.js as kind "island" at the venue "crew": every Ooga
// nobody drives, on its passive routine (src/js/island-sim.js, imported unchanged), so every signed-in page on the
// island sees the same crew at the same moment. Pages only listen; they send nothing this reads.
//
// The world sleeps between updates, so its object is not billed while it does. Every `PERIOD_MS` while a page follows it
// (the host's alarm, `wakeAt`), it reads who is active and how big the pile is, runs the routine on to `LEAD_MS` from now,
// takes the readings in there and sends the whole world as it then stands (island-sim.js `save`). Every page runs the
// same routine from that world on the server's clock (island-world.js), so between updates nobody needs to hear a thing,
// and each update, there before the page reaches the moment it stands for, sets right whatever drifted. The world is
// kept with the object's record, since sleeping loses its memory, and nothing but an update changes its course: run on
// to any moment, it is the same world.
//
// The cast is the Worker's own (characters.gen.json, as the room's ownership rules are), in join order. Who works,
// chills, sleeps or is away, and at which caves, comes from Oogatron's stats (contributor-policy.js's reader through
// the OOGATRON binding), read at every update, as a page polls them. Until the first reading, the world starts from the
// snapshot every deploy bakes into the page (jumbotron-data.js), as a page does, so a world that cannot reach Oogatron
// shows what a page would. Each Ooga's state is the windows of roster-panel.js (island-sim.js `stateAt`), its caves the
// ones it was active at within the hour (`sitesFor`).
//
// The banana pile's size (its ring, reload fan and where workers turn up) comes from bananapayserver, read through the
// DONATIONS binding every few minutes (`readPile`).
//
// Venue `main` was the world that sent its rows ten times a second. A page from before this one still asks for it, and is
// told it is closed (index.js), so it runs its own world until it is loaded again.
import "../../../src/js/math.js";
import "../../../src/js/npc-paths.js";
import "../../../src/js/island-layout.js";
import "../../../src/js/island-sim.js";
import "./lend-window.js";
import "../../../src/js/jumbotron-data.js";
import "./return-window.js";
import { oogatron, readContributorSnapshot } from "../contributor-policy.js";
import CAST_ROWS from "../characters.gen.json" with { type: "json" };

const SIM = globalThis.BL.islandSim, LAYOUT = globalThis.BL.islandLayout, IDENTITIES = globalThis.BL.contributorIdentities;
// An update every `PERIOD_MS`, for a moment `LEAD_MS` on; a step of the routine in whole ms; the most
// of the time a world nobody followed makes up.
const PERIOD_MS = 60000, LEAD_MS = 1000, STEP_MS = Math.round(SIM.STEP * 1000), CATCH_UP_MS = 10 * 60000, MAX_REPOS = 64;
const ENTROPY = "oogaboogax/entropylab";
const PILE_MS = 5 * 60000, PILE_WAIT_MS = 5000, HOUR_MS = 3600e3;
const finite = (v) => typeof v === "number" && Number.isFinite(v);

/** One reading of the banana pile from bananapayserver, through the DONATIONS binding: a short socket to its
 * /donations/socket (as donations.js passes a page's on), its first `pile` message, then closed. Resolves
 * { bananas, at, eatPerHour } (bananapayserver's docs/protocol.md), or null with no reading within `PILE_WAIT_MS`. */
export const readPile = async (donations, origin) => {
  const key = new Uint8Array(16);
  crypto.getRandomValues(key);
  const res = await donations.fetch(new Request(new URL("/donations/socket", origin), { headers: { upgrade: "websocket", connection: "Upgrade",
    "sec-websocket-version": "13", "sec-websocket-key": btoa(String.fromCharCode(...key)), "x-client": "island-world" } }));
  const ws = res.webSocket;
  if (!ws) return null;
  ws.accept();
  return new Promise((resolve) => {
    let timer = 0;
    const done = (pile) => {
      clearTimeout(timer);
      try { ws.close(1000, "read"); } catch { /* closed */ }
      resolve(pile);
    };
    timer = setTimeout(() => done(null), PILE_WAIT_MS);
    ws.addEventListener("message", (e) => {
      let m = null;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m && m.type === "pile" && finite(m.bananas) && finite(m.eatPerHour))
        done({ bananas: Math.max(0, m.bananas), at: finite(m.at) ? m.at : Date.now(), eatPerHour: Math.max(0, m.eatPerHour) });
    });
    ws.addEventListener("close", () => done(null));
    ws.addEventListener("error", () => done(null));
  });
};
/** The pile a reading gives at `at`: its bananas less what has been eaten since, never below none. */
export const bananasAt = (pile, at) => Math.max(0, pile.bananas - pile.eatPerHour * Math.max(0, at - pile.at) / HOUR_MS);
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** The cast as the island world runs it, from the Worker's cast rows: join order, each with its owner's login. An
 * invited guest's Ooga (contributor-identities.js) is no NPC, in the world only while its owner drives it, so it is left
 * out, as the page leaves it out of its crew. */
export const castFrom = (rows) => rows
  .filter((row) => !IDENTITIES.invited(row.github_login || row.handle))
  .map((row) => ({ name: row.handle, login: String(row.github_login || row.handle).toLowerCase(), joined: Date.parse(row.joined_at),
    lastCommitAt: Date.parse(row.last_commit_at) || 0, maintainer: !!(row.look && row.look.maintainer), seen: 0,
    activity: new Map([[ENTROPY, Date.parse(row.last_commit_at) || 0]]) }))
  .sort((a, b) => a.joined - b.joined || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

/** Folds an Oogatron stats snapshot (schema 3) into the cast's activity, as contributors.js `applySnapshot` does: the
 * org's latest sighting (`seen`) and each repository's (`activity`, repository to stamp), by the login that owns the
 * Ooga, never rewinding a newer one; a repository's first reading replaces the bundled stamp for it (`readRepos`
 * remembers which have been read). Returns how many readings it took. */
export const applyStats = (cast, stats, at, readRepos = new Set()) => {
  const snapshot = IDENTITIES.normalizeStats(stats, at);
  if (!snapshot || !snapshot.meta || snapshot.meta.schema_version !== 3 || String(snapshot.meta.org).toLowerCase() !== "oogaboogax") return 0;
  const byLogin = new Map(cast.map((c) => [c.login, c]));
  const stamp = (row) => row && typeof row.login === "string" && typeof row.last_seen_at === "string" && ISO.test(row.last_seen_at)
    ? Date.parse(row.last_seen_at) : NaN;
  let taken = 0;
  for (const row of Array.isArray(snapshot.contributors) ? snapshot.contributors : []) {
    const c = byLogin.get(String(row && row.login).toLowerCase()), seen = stamp(row);
    if (c && seen > 0 && seen <= at) { c.seen = Math.max(c.seen, seen); taken++; }
  }
  // Like the page, read fork times after upstream OBL, without adding
  // anybody to the repository's contributor list or changing the snapshot.
  let repos = Array.isArray(snapshot.repos) ? snapshot.repos : [];
  if (Array.isArray(snapshot.obl_fork_activity)) repos = [...repos, { name: "oogaboogaland", contributors: snapshot.obl_fork_activity }];
  for (const repo of repos) {
    if (!repo || typeof repo.name !== "string" || !Array.isArray(repo.contributors)) continue;
    const key = `oogaboogax/${repo.name}`.toLowerCase(), first = !readRepos.has(key);
    for (const row of repo.contributors) {
      const c = byLogin.get(String(row && row.login).toLowerCase()), seen = stamp(row);
      if (!c || !(seen > 0 && seen <= at)) continue;
      if (first) c.activity.delete(key);
      if (!c.activity.has(key) && c.activity.size >= MAX_REPOS || seen <= (c.activity.get(key) || 0)) continue;
      c.activity.set(key, seen);
      taken++;
    }
    readRepos.add(key);
  }
  return taken;
};

/** Hands every cast member's state and caves to the sim, as of `at`. */
export const applyActivity = (sim, cast, at) => {
  for (const c of cast) {
    let latest = c.seen;
    for (const stamp of c.activity.values()) latest = Math.max(latest, stamp);
    const state = SIM.stateAt(latest, at);
    sim.setActivity(c.name, c.maintainer && state !== 3 ? 0 : state, SIM.sitesFor(LAYOUT.sites, c.activity, c.maintainer, at));
  }
};

const parse = (m) => m && typeof m === "object" && !Array.isArray(m) && typeof m.t === "string" ? null : false;

// Rows kept with the world: each Ooga's latest sighting and the repositories it was active at within the hour, which are
// all `applyActivity` reads, so a world that wakes and cannot reach Oogatron still knows them.
const keepSeen = (cast, at) => cast.map((c) => [c.name, Math.max(c.seen, ...c.activity.values()),
  [...c.activity].filter(([, stamp]) => at - stamp < HOUR_MS)]);
const takeSeen = (cast, rows) => {
  const byName = new Map(cast.map((c) => [c.name, c]));
  for (const [name, seen, activity] of rows) {
    const c = byName.get(name);
    if (c) { c.seen = seen; c.activity = new Map(activity); }
  }
};

const create = (now, env) => {
  const sim = SIM.create({ seed: now >>> 0 });
  const cast = castFrom(CAST_ROWS);
  sim.setCast(cast);
  const readRepos = new Set();
  applyStats(cast, globalThis.BL.jumbotronData, now, readRepos);
  applyActivity(sim, cast, now);
  // `at` is the server's time the world stands at, `dueAt` its next update's, `asked` whether that one's readings are
  // still to be handed to the host. Without the DONATIONS binding (donations simulated, the checks) there is no `pile`,
  // and the world keeps island-sim.js's own nominal one.
  let pages = 0, at = now, dueAt = now, asked = false, pile = null, pileAt = 0;
  const runTo = (to) => {
    if (to - at > CATCH_UP_MS) at = to - CATCH_UP_MS;
    const steps = Math.max(0, Math.floor((to - at) / STEP_MS));
    sim.advance(steps);
    at += steps * STEP_MS;
  };
  const ask = (to) => { if (to >= dueAt) { dueAt = to + PERIOD_MS; asked = true; } };
  return {
    // (run on to now, so the page that joins has little to catch up)
    join(p, to) { pages++; runTo(to); ask(to); },
    leave() { pages = Math.max(0, pages - 1); },
    message() { return false; },
    // Never on the host's timer, which would keep the object awake: `wakeAt` alone.
    running: () => false,
    wakeAt: () => pages > 0 ? dueAt : 0,
    step(to) { ask(to); return false; },
    jobs() {
      if (!asked) return [];
      asked = false;
      return [{ pile: dueAt - PERIOD_MS >= pileAt }];
    },
    ran(job, { stats, pile: reading }, to) {
      if (stats) applyStats(cast, stats, to, readRepos);
      if (reading) { pile = reading; pileAt = to + PILE_MS; }
      runTo(to + LEAD_MS);
      applyActivity(sim, cast, at);
      if (pile) sim.setBananas(bananasAt(pile, at));
      return true;
    },
    state: () => ({ v: 2, at, world: sim.save() }),
    save: () => ({ at, dueAt, pile, pileAt, seen: keepSeen(cast, at), world: sim.save() }),
    restore(saved) {
      ({ at, dueAt, pile, pileAt } = saved);
      takeSeen(cast, saved.seen);
      sim.restore(saved.world);
      // (a deploy since may have changed the cast: whoever stays keeps their place)
      sim.setCast(cast);
    },
    sim
  };
};

// An update's readings, each null when it cannot be had: the world goes on with what it last knew.
const run = async (env, job) => {
  const fetcher = oogatron(env), donations = job.pile && typeof env?.DONATIONS?.fetch === "function" ? env.DONATIONS : null;
  const [stats, pile] = await Promise.all([
    fetcher ? readContributorSnapshot(fetcher).catch(() => null) : null,
    donations ? readPile(donations, env.SITE_ORIGIN || "https://oogaboogaland.invalid").catch(() => null) : null
  ]);
  return { stats, pile };
};

export const island = {
  id: "island", code: SIM.KIND, version: 1, venues: ["crew"], closedVenues: ["main"], tickMs: PERIOD_MS, stateEvery: 1,
  limits: { sockets: 160, chars: 64 },
  buckets: { any: { rate: 1, burst: 4 } },
  bucketOf: () => "any",
  parse, create, run
};
