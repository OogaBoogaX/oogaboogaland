// Staging has the v7 pilot namespace. Keep its stored data dormant while rock serves the island.
import { DurableObject } from "cloudflare:workers";
import worker from "./index.js";
import { syncRevisionModerators } from "./revision-moderators.js";
export * from "./index.js";
export class SiteRoster extends DurableObject {}

// Short-lived, staging-only dry read. Never write a grant, log headers or
// forward a response. The real ten-minute schedule is unchanged.
async function checkRoster(env, at) {
  if (!env.REVISION_MODERATORS_TOKEN) throw new Error("Roster check missing");
  let status = 0;
  const probe = { REVISION_MODERATORS_TOKEN: env.REVISION_MODERATORS_TOKEN,
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) } };
  try {
    await syncRevisionModerators(probe, at, async (url, options) => {
      const reply = await fetch(url, options);
      status = reply.status;
      return reply;
    });
  } catch {
    throw new Error("Roster check HTTP " + status);
  }
}

export default {
  ...worker,
  async scheduled(controller, env, ctx) {
    await worker.scheduled(controller, env, ctx);
    if (controller.cron === "*/2 * * * *" && Date.now() < Date.parse("2026-12-23T03:30:00Z"))
      await checkRoster(env, controller.scheduledTime);
  }
};
