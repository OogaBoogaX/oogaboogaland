// Private per-run SFU owner. Only this Worker has the disposable app credentials.
// SQLite commits the intent *before* the external call and the handle before the
// broker sees it. An ambiguous open cannot be converted to a clean receipt.
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";
import { sfuClient, sessionGone } from "../src/sfu.js";

const allowed = ["ENVIRONMENT", "SITE_ORIGIN", "CROWD_RUN", "CROWD_SFU_APP", "CROWD_SFU_SECRET",
  "CROWD_REGISTRY", "CROWD_MACHINES"];
const sharedApps = ["c7ad1d5bf43116572f082ebe18011061", "7a612c25157c668f433c6167adb3887e"];
const ident = s => typeof s === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
const index = n => Number.isInteger(n) && n >= 0 && n < 200;
const same = (key, row) => key && row && key.slot === row.slot && key.machine === row.machine &&
  key.serial === row.serial && key.batch === row.batch && key.until === row.deadline;
const args = k => [k.slot, k.machine, k.serial, k.batch];
const valid = (k, run, now) => k?.run === run && index(k.slot) && index(k.machine) &&
  Number.isInteger(k.batch) && k.batch >= -1 && k.batch < 7 &&
  Number.isSafeInteger(k.serial) && k.serial > 0 &&
  Number.isSafeInteger(k.until) && k.until > now && k.until <= now + 10000;
export default { fetch: () => new Response(null, { status: 404 }) };

export class CrowdMediaRegistry extends DurableObject {
  #client;
  #run;
  #sql;
  #renewal;
  constructor(ctx, env) {
    super(ctx, env);
    if (env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
        !Object.keys(env).every(k => allowed.includes(k)) || !env.CROWD_MACHINES?.fence ||
        !/^[0-9a-f]{32}$/.test(env.CROWD_RUN) || ctx.id.name !== env.CROWD_RUN ||
        !/^[0-9a-f]{32}$/.test(env.CROWD_SFU_APP) || sharedApps.includes(env.CROWD_SFU_APP) ||
        typeof env.CROWD_SFU_SECRET !== "string" || !env.CROWD_SFU_SECRET)
      throw new Error("Private campaign app required");
    this.#run = env.CROWD_RUN;
    this.#client = sfuClient({ REALTIME_APP_ID: env.CROWD_SFU_APP, REALTIME_SECRET: env.CROWD_SFU_SECRET });
    this.#sql = (query, ...params) => ctx.storage.sql.exec(query, ...params);
    this.#sql("CREATE TABLE IF NOT EXISTS owner (app TEXT PRIMARY KEY, closed INTEGER)");
    this.#sql("INSERT OR IGNORE INTO owner SELECT ?,0 WHERE NOT EXISTS(SELECT 1 FROM owner)", env.CROWD_SFU_APP);
    if (this.#sql("SELECT app FROM owner").one().app !== env.CROWD_SFU_APP) throw new Error("Changed campaign app");
    this.#sql("CREATE TABLE IF NOT EXISTS peer(slot INTEGER,machine INTEGER,serial INTEGER,batch INTEGER," +
      "deadline INTEGER,id TEXT UNIQUE,state TEXT,attempts INTEGER DEFAULT 0,tracks INTEGER DEFAULT 0,PRIMARY KEY(slot,machine,serial,batch))");
    this.#sql("CREATE INDEX IF NOT EXISTS expiry ON peer(state,deadline)");
  }

  #closed() { return this.#sql("SELECT closed FROM owner").one().closed === 1; }
  #get(k) {
    return this.#sql("SELECT * FROM peer WHERE slot=? AND machine=? AND serial=? AND batch=?", ...args(k)).toArray()[0];
  }
  #ready(id) {
    return ident(id) && !this.#closed() &&
      this.#sql("SELECT id FROM peer WHERE id=? AND state='live' AND deadline>?", id, Date.now()).toArray().length === 1;
  }
  #schedule() {
    const next = this.#sql("SELECT min(deadline) AS due FROM peer WHERE state IN ('armed','opening','live')").one().due;
    const dirty = this.#sql("SELECT 1 FROM peer WHERE state='closing' AND attempts<8 LIMIT 1").toArray().length;
    const due = Math.min(next ?? Infinity, dirty ? Date.now() + 500 : Infinity);
    if (Number.isFinite(due)) return this.ctx.storage.setAlarm(due);
  }

  async arm(k) {
    if (!valid(k, this.#run, Date.now()) || this.#closed() || this.#get(k) ||
        this.#sql("SELECT count(*) AS n FROM peer").one().n >= 6400) return false;
    this.#sql("INSERT INTO peer(slot,machine,serial,batch,deadline,state) VALUES(?,?,?,?,?,'armed')", ...args(k), k.until);
    await this.#schedule();
    return !this.#closed() && k.until > Date.now();
  }

  async allocate(k) {
    if (!valid(k, this.#run, Date.now()) || this.#closed()) return null;
    const row = this.#get(k);
    if (!same(k, row) || row.state !== "armed") return null;
    this.#sql("UPDATE peer SET state='opening' WHERE slot=? AND machine=? AND serial=? AND batch=?", ...args(k));
    await this.ctx.storage.sync();
    if (this.#closed() || Date.now() >= k.until) {
      this.#sql("DELETE FROM peer WHERE slot=? AND machine=? AND serial=? AND batch=?", ...args(k));
      return null;
    }
    const result = await this.#client.newSession();
    const id = result?.sessionId;
    if (!ident(id)) return null;
    const ok = !this.#closed() && Date.now() < k.until && this.#get(k)?.state === "opening";
    this.#sql("UPDATE peer SET id=?,state=? WHERE slot=? AND machine=? AND serial=? AND batch=?",
      id, ok ? "live" : "closing", ...args(k));
    if (!ok) await this.#schedule();
    return ok ? { sessionId: id } : null;
  }

  register(k, id) {
    if (!valid(k, this.#run, Date.now()) || !this.#ready(id)) return false;
    const row = this.#get(k);
    return same(k, row) && row.id === id;
  }

  // The broker may send one round twice. The repeat must carry the same changes. It waits for the same
  // alarm and is held to the deadlines that swap replaced, never to newer ones.
  async renew(run, changes, round) {
    let swap = this.#renewal;
    if (!round || swap?.round !== round) {
      const rows = this.#swap(run, changes);
      if (!rows) return false;
      swap = this.#renewal = { round, changes, rows, armed: this.#schedule() };
    } else if (run !== this.#run || JSON.stringify(changes) !== JSON.stringify(swap.changes)) return false;
    await swap.armed;
    return !this.#closed() && swap.rows.every(r => r.deadline > Date.now());
  }

  // Every live session at once or none. Returns the rows as they were.
  #swap(run, changes) {
    if (run !== this.#run || this.#closed() || !Array.isArray(changes) || !changes.length || changes.length > 1600)
      return null;
    const rows = this.#sql("SELECT * FROM peer WHERE state!='closing'").toArray();
    if (rows.length !== changes.length) return null;
    const left = new Map(rows.map(row => [row.id, row]));
    for (const change of changes) {
      const row = left.get(change?.id), next = change?.next;
      if (!row || row.state !== "live" || change.previous?.run !== run || !same(change.previous, row) ||
          !valid(next, run, Date.now()) || next.slot !== row.slot || next.machine !== row.machine ||
          next.batch !== row.batch || next.serial <= row.serial || next.until <= row.deadline) return null;
      left.delete(change.id);
    }
    if (rows.some(r => r.deadline <= Date.now())) return null;
    this.ctx.storage.transactionSync(() => {
      for (const { id, next } of changes)
        this.#sql("UPDATE peer SET serial=?,deadline=? WHERE id=?", next.serial, next.until, id);
    });
    return rows;
  }

  async retire(k) {
    if (k?.run !== this.#run || !index(k.slot) || !index(k.machine) || !Number.isSafeInteger(k.serial)) return false;
    this.#sql("UPDATE peer SET state='closing' WHERE slot=? AND machine=? AND serial=? AND state='live'",
      k.slot, k.machine, k.serial);
    await this.#schedule();
    return true;
  }

  async release(id) {
    if (!ident(id)) return false;
    this.#sql("UPDATE peer SET state='closing' WHERE state='live' AND id=?", id);
    await this.#schedule();
    return true;
  }

  // A trusted broker only. Never give this namespace to a browser.
  async publish(id, offer) {
    if (!this.#ready(id) || !Array.isArray(offer?.tracks) || !offer.tracks.length || offer.tracks.length > 32 ||
        offer.tracks.some(t => t.trackName !== "tone" || (t.location === "local" ? !ident(t.mid) :
          t.location !== "remote" || !ident(t.sessionId)))) return null;
    const sources = offer.tracks.filter(t => t.location === "remote").map(t => t.sessionId);
    if (sources.length && this.#sql("SELECT count(*) AS n FROM peer WHERE state='live' AND deadline>? " +
        "AND batch=-1 AND id IN (" + sources.map(() => "?").join(",") + ")", Date.now(), ...sources).one().n !== sources.length)
      return null;
    this.#sql("UPDATE peer SET tracks=? WHERE id=?", offer.tracks.length, id);
    const reply = await this.#client.newTracks(id, offer);
    return this.#ready(id) ? reply : null;
  }
  // A transport without a track. A stub keeps the name `connect` for itself.
  async establish(id, sdp) {
    if (!this.#ready(id) || typeof sdp !== "string" || sdp.length > 131072) return null;
    const reply = await this.#client.establish(id, sdp);
    return this.#ready(id) ? reply : null;
  }
  async answer(id, sdp) {
    if (!this.#ready(id) || typeof sdp !== "string" || sdp.length > 131072) return false;
    await this.#client.renegotiate(id, sdp);
    return this.#ready(id);
  }

  counts(run) {
    if (run !== this.#run || this.#closed()) return null;
    return this.#sql("SELECT count(*) AS sessions, coalesce(sum(tracks),0) AS tracks, " +
      "coalesce(sum(state!='live'),0) AS unknown FROM peer").one();
  }
  async fence(run) {
    if (run !== this.#run) return null;
    if (this.#closed()) return this.status(run);
    this.#sql("UPDATE owner SET closed=1");
    this.#sql("DELETE FROM peer WHERE state='armed'");
    this.#sql("UPDATE peer SET state='closing' WHERE state='live'");
    await this.ctx.storage.setAlarm(Date.now() + 1);
    return this.status(run);
  }
  status(run) {
    if (run !== this.#run || !this.#closed() || this.#sql("SELECT count(*) AS n FROM peer").one().n) return null;
    return { run, fenced: true, sessions: 0, tracks: 0 };
  }

  // One final GET per exhausted handle after the machines are down. A missing
  // response, a live peer (even with zero tracks) or an unknown open stays dirty.
  async recheck(run) {
    if (run !== this.#run || !this.#closed()) return null;
    // Attempt 9 was the old foreground-timeout probe. Claim 10 before
    // yielding, including on registries that already spent that short probe.
    const pending = this.#sql("SELECT id FROM peer WHERE state='closing' AND attempts IN (8,9) AND id IS NOT NULL LIMIT 40").toArray();
    const report = { checked: 0, gone: 0, present: 0, failed: 0 };
    let i = 0;
    const lane = async () => {
      while (i < pending.length) {
        const id = pending[i++].id;
        if (!this.#sql("UPDATE peer SET attempts=10 WHERE id=? AND attempts IN (8,9) RETURNING id", id).toArray().length) continue;
        report.checked++;
        try {
          await this.#client.getSession(id, true);
          report.present++;
        } catch (e) {
          if (!sessionGone(e)) {
            report.failed++;
            report.lastFailure = e.status || (e.name === "TimeoutError" ? "timeout" : "network");
            continue;
          }
          this.#sql("DELETE FROM peer WHERE id=? AND attempts=10", id);
          report.gone++;
        }
      }
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
    const rows = this.#sql("SELECT count(*) AS remaining, coalesce(sum(id IS NULL),0) AS unknown FROM peer").one();
    return { ...report, ...rows };
  }

  async alarm() {
    if (!this.#closed() && this.#sql("SELECT 1 FROM peer WHERE deadline<=? AND state!='closing' LIMIT 1",
      Date.now()).toArray().length) await this.fence(this.#run);
    if (this.#closed()) {
      this.ctx.waitUntil(this.env.CROWD_MACHINES.fence(this.#run).catch(() => {}));
    }
    const pending = this.#sql("SELECT id,attempts FROM peer WHERE state='closing' AND attempts<8 ORDER BY attempts LIMIT 40").toArray();
    if (!pending.length) return;
    // A delayed provider can still report a closed browser's session at
    // 35 seconds. Save the final two reads for a later observation. Never
    // retire a peer by elapsed time or increase the eight-attempt budget.
    const retry = this.#closed() && pending.length < 40 ? (pending[0].attempts >= 5 ? 30000 : 5000) : 500;
    await this.ctx.storage.setAlarm(Date.now() + retry);
    let i = 0;
    const limit = Date.now() + 1500;
    const lane = async () => {
      while (i < pending.length && Date.now() < limit) {
        const id = pending[i++].id;
        this.#sql("UPDATE peer SET attempts=attempts+1 WHERE id=?", id);
        try {
          const state = await this.#client.getSession(id, true);
          const mids = state.tracks.filter(t => t.status !== "inactive" && ident(t.mid)).map(t => t.mid);
          if (mids.length) await this.#client.closeTracks(id, mids.slice(0, 32), true).catch(() => {});
        } catch (e) {
          if (sessionGone(e)) this.#sql("DELETE FROM peer WHERE id=?", id);
        }
      }
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
    if (!this.#closed()) await this.#schedule();
  }
}

export class MediaInventory extends WorkerEntrypoint {
  fence(run) { return this.env.CROWD_REGISTRY.getByName(this.env.CROWD_RUN).fence(run); }
  status(run) { return this.env.CROWD_REGISTRY.getByName(this.env.CROWD_RUN).status(run); }
}

// Use the registry as the issuer too. Broker cleanup retires a whole peer
// through the durable owner so a dropped browser reply cannot lose the handle.
export function mediaProvider(env) {
  const run = env.CROWD_RUN;
  if (env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
      !/^[0-9a-f]{32}$/.test(run) || !env.CROWD_REGISTRY?.getByName) return null;
  const get = () => env.CROWD_REGISTRY.getByName(run);
  return { run, environment: env.ENVIRONMENT, arm: k => get().arm(k), register: (k, id) => get().register(k, id),
    retire: k => get().retire(k), renew: (name, changes, round) => get().renew(name, changes, round),
    fence: name => get().fence(name), status: name => get().status(name),
    client: {
      newSession: k => get().allocate(k),
      newTracks: (id, offer) => get().publish(id, offer),
      establish: (id, sdp) => get().establish(id, sdp),
      async renegotiate(id, sdp) { if (!await get().answer(id, sdp)) throw new Error("Media answer refused"); },
      release: id => get().release(id)
    } };
}
