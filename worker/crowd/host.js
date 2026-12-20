// Private generator namespace. The operations host calls pulse every 100 ms.
// A wake cannot recreate sockets or recover an already-issued first lease.
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { Room } from "../src/room.js";
import { orderedTicks } from "./generator.js";
import { partitionedGenerator } from "./partitioned.js";
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";

export default { fetch: () => new Response(null, { status: 404 }) };

const named = (env, run, machine) => env.ENVIRONMENT === "crowd-staging" && env.SITE_ORIGIN === CROWD_ORIGIN &&
  env.CROWD_RUN === run && typeof run === "string" && /^[0-9a-f]{32}$/.test(run) &&
  Number.isSafeInteger(machine) && machine >= 0 && machine < 200 && machine < Number(env.CROWD_GENERATORS);

// Only local, fixed labels cross the binding. Never forward error text.
const pulseCodes = new Map([
  ["Generator not available", "unavailable"], ["Generator clock or lease lost", "lease"],
  ["Generator saturated", "saturated"], ["Lease unavailable", "lease"],
  ["Run unavailable", "run"], ["Reservation refused", "reservation"],
  ["Admission failed", "admission"], ["Expired generator", "expired"],
  ["Invalid collision result", "collision"], ["Delivery stopped", "delivery"]
]);

export class GeneratorMachine extends DurableObject {
  #generator;
  #ticks;
  #stopped = false;
  async unused(run, count) {
    const index = Number(this.ctx.id.name.split(":")[1]);
    return named(this.env, run, index) && this.ctx.id.name === "generator:" + index &&
      count === Number(this.env.CROWD_GENERATORS) && !this.#stopped && !this.#generator &&
      (await this.ctx.storage.get("state")) === undefined && (await this.ctx.storage.getAlarm()) === null;
  }
  async start(config) {
    const { machine, plan } = config;
    const { GENERATORS, CROWD_GENERATORS, ...env } = this.env;
    if (String(plan.machines) !== CROWD_GENERATORS || plan.publishers !== 0 || !named(this.env, plan.run, machine) || this.ctx.id.name !== "generator:" + machine || this.#stopped ||
        machine >= plan.machines || !Room.propSurface?.sweep) return false;
    return this.ctx.blockConcurrencyWhile(async () => {
      if (await this.ctx.storage.get("state")) return false;
      const driver = partitionedGenerator(env, config, Room.propSurface);
      await this.ctx.storage.put("state", "started");
      await this.ctx.storage.setAlarm(plan.deadline);
      this.#generator = driver;
      this.#ticks = orderedTicks(plan.run, machine, () => this.pulse(plan.run));
      return true;
    });
  }
  #lost(run, failure) {
    return { run, machine: Number(this.ctx.id.name.slice(10)), stopped: true, failure };
  }
  tick(run, ordinal) {
    if (this.#ticks) return this.#ticks(run, ordinal);
    // Keep the receipt tied to its tick even when a wake lost the driver.
    if (!Number.isSafeInteger(ordinal) || ordinal < 1) return null;
    return this.pulse(run).then(row => row && { ...row, ordinal });
  }
  async pulse(run) {
    if (run !== this.env.CROWD_RUN) return null;
    if (this.#stopped || !this.#generator) {
      const state = this.#stopped ? "fenced" : await this.ctx.storage.get("state");
      const failure = state === "started" ? "restarted" : state === "fenced" ? "fenced" : "unstarted";
      return this.#lost(run, failure);
    }
    try {
      const row = await this.#generator.pulse();
      if (row.stopped && !row.failure) row.failure = "drained";
      return row;
    } catch (error) {
      // Send only a fixed stage code. A failed pulse still fences the
      // machine and can never count toward the active cohort.
      const failure = this.#generator?.stats().failure || pulseCodes.get(error?.message) || "pulse";
      await this.fence(run);
      return this.#lost(run, failure);
    }
  }
  async alarm() { await this.fence(this.env.CROWD_RUN); }
  async fence(run) {
    if (run !== this.env.CROWD_RUN) return false;
    this.#stopped = true;
    this.#generator?.stop();
    this.#generator = null;
    this.#ticks = null;
    await this.ctx.storage.put("state", "fenced");
    return true;
  }
  async fenced(run) { return run === this.env.CROWD_RUN && await this.ctx.storage.get("state") === "fenced"; }
}

// No fetch routes. Call only over the private, run-specific service binding.
export class GeneratorControl extends WorkerEntrypoint {
  start(config) {
    if (!named(this.env, config?.plan?.run, config?.machine)) return false;
    return this.env.GENERATORS.getByName("generator:" + config.machine).start(config);
  }
  pulse(run, machine, ordinal) {
    if (!named(this.env, run, machine)) return null;
    const stub = this.env.GENERATORS.getByName("generator:" + machine);
    return ordinal === undefined ? stub.pulse(run) : stub.tick(run, ordinal);
  }
  stop(run, machine) {
    if (!named(this.env, run, machine)) return false;
    return this.env.GENERATORS.getByName("generator:" + machine).fence(run);
  }
}

// The generator D.O.s are the full protocol-only machine inventory. No
// provisioner or media service is present. A new cold instance must still
// read the per-run fence from durable storage before allowing any start.
export class MachineInventory extends WorkerEntrypoint {
  async #scan(run, stop) {
    const checked = Number(this.env.CROWD_GENERATORS);
    if (!named(this.env, run, 0) || !Number.isInteger(checked) || checked > 200) return null;
    let index = 0, machines = 0;
    async function lane(env) {
      while (index < checked) {
        const stub = env.GENERATORS.getByName("generator:" + index++);
        if (stop) await stub.fence(run);
        if (!await stub.fenced(run)) machines++;
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, checked) }, () => lane(this.env)));
    return { run, checked, machines, fenced: machines === 0 };
  }
  fence(run) { return this.#scan(run, true); }
  status(run) { return this.#scan(run, false); }
}
