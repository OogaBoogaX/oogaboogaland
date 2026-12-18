// Private operator adapter on the staging island side (#1482). Never bind the crowd
// controller to the island. No caller-supplied object names, writes, kicks or automatic retries.
const N = 32;
const roomWork = ["sockets", "connected", "held", "reserved", "pending", "joining",
  "releasing", "upgrading", "cleanup", "busy"];
const ownership = ["active", "held", "returning", "pending", "seats"];
const zero = (row, keys) => keys.every(k => row?.[k] === 0);

async function scan(env) {
  const start = Date.now();
  let next = 1, cancelled = false, timer;
  // At most three Room and three Motion reads in flight. A stuck peer cannot start
  // the second pass or clear a previous failure after the deadline.
  async function lane() {
    while (next <= N && !cancelled) {
      const home = next++;
      const [room, node] = await Promise.all([
        env.ROOM.getByName("island:" + home).islandOperations(),
        env.MOTION_CONTROL.drained(home)
      ]);
      if (room?.ok !== true || room.home !== home || room.draining !== true ||
          !Number.isSafeInteger(room.at) || room.at < start || room.at > Date.now() ||
          !zero(room, roomWork) || node?.ok !== true || node.active !== false ||
          node.incoming !== 0 || node.outgoing !== 0) throw new Error();
    }
  }
  async function check() {
    // Read both authoritative books before probing even an apparently empty shard.
    const [seats, movement] = await Promise.all(["socketCounts", "counts"].map(op =>
      env.MOVEMENT_CONTROL.command({ op })));
    if (cancelled || seats?.ok !== true || seats.total !== 0 || movement?.ok !== true ||
        movement.balancing?.enabled !== true || movement.balancing.repairs !== 0 ||
        !Array.isArray(seats.homes) || seats.homes.length !== N ||
        !Array.isArray(movement.owners) || movement.owners.length !== N) return false;
    for (let i = 0; i < N; i++) {
      if (seats.homes[i]?.home !== i + 1 || seats.homes[i].seats !== 0 ||
          movement.owners[i]?.owner !== i + 1 || !zero(movement.owners[i], ownership)) return false;
    }
    await Promise.all([lane(), lane(), lane()]);
    return !cancelled;
  }
  try {
    return await Promise.race([check(), new Promise(resolve => { timer = setTimeout(resolve, 4000, false); })]);
  } catch { return false; }
  finally { cancelled = true; clearTimeout(timer); }
}

// Run only after admissions have been fenced and generators stopped. Two independent
// empty scans separated by a pause, never a claim that a future admission is impossible.
export async function islandDrain(env, runId) {
  if (env?.ENVIRONMENT !== "staging" || env.MOVEMENT_HOST !== "drain" ||
      typeof runId !== "string" || !/^[a-f0-9]{32}$/.test(runId)) return null;
  const firstMs = Date.now();
  if (!await scan(env)) return null;
  await new Promise(resolve => setTimeout(resolve, 1000));
  if (!await scan(env)) return null;
  const confirmedMs = Date.now();
  if (confirmedMs - firstMs < 1000 || confirmedMs - firstMs > 10000) return null;
  return { runId, firstMs, confirmedMs, homes: N, passes: 2 };
}
