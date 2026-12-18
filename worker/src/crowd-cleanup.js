// Private run-specific shutdown service. No operator token, start permission,
// route, user-supplied resource name, live provider or island namespace.
import { WorkerEntrypoint } from "cloudflare:workers";
import { CROWD_ORIGIN } from "./crowd-fixtures.js";

const allowed = new Set(["ENVIRONMENT", "SITE_ORIGIN", "CROWD_GUARD", "CROWD_ROOMS", "CROWD_MACHINES", "CROWD_MEDIA", "CROWD_RUN", "MOVEMENT_CONTROL", "MOTION_CONTROL", "MOVEMENT_OWNER_LIMIT"]);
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
  if (env.CROWD_RUN !== undefined && env.CROWD_RUN !== run || env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
      !Object.keys(env).every(k => allowed.has(k)) || typeof run !== "string" || !/^[a-f0-9]{32}$/.test(run))
    return null;
  const deadline = Date.now() + 2700;
  const authority = await bounded(() => env.CROWD_GUARD.getByName("guard").cleanupAuthority(run), deadline);
  if (!matches(authority, run)) return null;
  const privateHomes = env.CROWD_RUN === run;
  if (privateHomes !== !!authority.protocolMachines || privateHomes &&
      (env.CROWD_MEDIA || !env.MOVEMENT_CONTROL || !env.MOTION_CONTROL)) return null;

  const owners = Number(env.MOVEMENT_OWNER_LIMIT ?? 32);
  if (!Number.isInteger(owners) || owners < 32 || owners > 64) return null;
  let next = 1, empty = true;
  async function lane() {
    while (next <= owners) {
      const id = next++;
      if (id <= 32) {
        const row = await bounded(() => {
          const room = env.CROWD_ROOMS.getByName(env.CROWD_RUN ? "island:" + id : "fixtures:" + run + ":" + id);
          return challenge ? room.fixtureCounts(run) : room.stopFixtures(run);
        }, deadline);
        if (!matches(row, run) || row.players !== 0 || row.sockets !== 0) empty = false;
      }
      if (privateHomes) {
        const links = await bounded(() => env.MOTION_CONTROL.drained(id), deadline);
        if (!links?.ok || links.active !== false || links.incoming !== 0 || links.outgoing !== 0) empty = false;
      }
    }
  }
  const read = provider => bounded(() => challenge ? provider.status(run) : provider.fence(run), deadline);
  // The protocol-only deployment has no audio service, media API or
  // publisher slots. Verify that restriction against the original guard.
  const [hosts, media] = await Promise.all([read(env.CROWD_MACHINES), privateHomes ? null : read(env.CROWD_MEDIA),
    lane(), lane(), lane(), lane()]);
  if (!empty || !matches(hosts, run) || Date.now() >= deadline) return null;
  if (privateHomes) {
    if (hosts.checked !== authority.protocolMachines) return null;
    for (const op of ["socketCounts", "counts"]) {
      const reply = await bounded(() => env.MOVEMENT_CONTROL.command({ op }), deadline);
      if (!reply?.ok || (op === "socketCounts" ? reply.total !== 0 :
          reply.balancing?.repairs !== 0 || reply.owners?.length !== owners ||
          !reply.owners.every(o => o.seats === 0))) return null;
    }
  } else if (!matches(media, run)) return null;
  const remaining = { grants: authority.grants, leases: authority.leases, machines: hosts.machines,
    sessions: privateHomes ? 0 : media.sessions, tracks: privateHomes ? 0 : media.tracks };
  if (!Object.values(remaining).every(count)) return null;
  return { run, fenced: true, remaining, ...(challenge ? { challenge, at: Date.now() } : {}) };
}

export default { fetch: () => new Response(null, { status: 404 }) };

export class CrowdCleanup extends WorkerEntrypoint {
  release(run) { return sweep(this.env, run, null); }
  verify(run, challenge) {
    if (typeof challenge !== "string" || !/^[0-9a-f-]{36}$/.test(challenge)) return null;
    return sweep(this.env, run, challenge);
  }
}
