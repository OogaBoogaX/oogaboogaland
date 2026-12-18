// Private run-specific shutdown service. No operator token, start permission,
// route, user-supplied resource name, live provider or island namespace.
import { WorkerEntrypoint } from "cloudflare:workers";
import { CROWD_ORIGIN } from "./crowd-fixtures.js";

const allowed = new Set(["ENVIRONMENT", "SITE_ORIGIN", "CROWD_GUARD", "CROWD_ROOMS", "CROWD_MACHINES", "CROWD_MEDIA"]);
const count = n => Number.isSafeInteger(n) && n >= 0;
const matches = (row, run) => row?.run === run && row.fenced === true;

// Isolate a hung provider and keep attempting every unrelated shutdown. A late
// operation must itself be idempotent and limited to the same permanently fenced run.
async function bounded(call, deadline) {
  const left = deadline - Date.now();
  if (left <= 0) return null;
  let timer;
  try {
    return await Promise.race([call(), new Promise(resolve => { timer = setTimeout(resolve, left, null); })]);
  } catch { return null; }
  finally { clearTimeout(timer); }
}

async function sweep(env, run, challenge) {
  if (env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
      !Object.keys(env).every(k => allowed.has(k)) || typeof run !== "string" || !/^[a-f0-9]{32}$/.test(run))
    return null;
  const deadline = Date.now() + 2700;
  const authority = await bounded(() => env.CROWD_GUARD.getByName("guard").cleanupAuthority(run), deadline);
  if (!matches(authority, run)) return null;

  let next = 1, empty = true;
  async function lane() {
    while (next <= 32) {
      const id = next++;
      const row = await bounded(() => {
        const room = env.CROWD_ROOMS.getByName("fixtures:" + run + ":" + id);
        return challenge ? room.fixtureCounts(run) : room.stopFixtures(run);
      }, deadline);
      if (!matches(row, run) || row.players !== 0 || row.sockets !== 0) empty = false;
    }
  }
  const read = provider => bounded(() => challenge ? provider.status(run) : provider.fence(run), deadline);
  const [hosts, media] = await Promise.all([read(env.CROWD_MACHINES), read(env.CROWD_MEDIA),
    lane(), lane(), lane(), lane()]);
  if (!empty || !matches(hosts, run) || !matches(media, run) || Date.now() >= deadline) return null;
  const remaining = { grants: authority.grants, leases: authority.leases, machines: hosts.machines,
    sessions: media.sessions, tracks: media.tracks };
  if (!Object.values(remaining).every(count)) return null;
  return { run, fenced: true, remaining, ...(challenge ? { challenge, at: Date.now() } : {}) };
}

export class CrowdCleanup extends WorkerEntrypoint {
  release(run) { return sweep(this.env, run, null); }
  verify(run, challenge) {
    if (typeof challenge !== "string" || !/^[0-9a-f-]{36}$/.test(challenge)) return null;
    return sweep(this.env, run, challenge);
  }
}
