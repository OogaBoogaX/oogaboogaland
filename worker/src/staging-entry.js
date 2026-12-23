// Staging has the v7 pilot namespace. Keep its stored data dormant while rock serves the island.
import { DurableObject } from "cloudflare:workers";
import island from "./index.js";
import { syncChatHosts } from "./chat-host-roster.js";

// Staging only. Report the step and HTTP status, never GitHub data or exception text.
async function checkRefresh(env) {
  let step = "initialization";
  try {
    if (!/^github_pat_[A-Za-z0-9_]{82}$/.test(env.CHAT_MEMBERS_TOKEN || "")) {
      step = "credential format";
      throw new Error();
    }
    await syncChatHosts(env, async (url, init) => {
      const phase = url.endsWith("/graphql") ? "organization" : "self";
      step = phase + " request";
      try {
        const response = await fetch(url, init);
        step = phase + " HTTP " + response.status;
        return response;
      } catch (error) {
        step = phase + (error instanceof TypeError ? " type error" : " network error");
        if (/redirect/i.test(error.message)) step = phase + " redirect error";
        throw error;
      }
    });
  } catch {
    throw new Error("Staging chat refresh failed at " + step);
  }
}
export default {
  ...island,
  async scheduled(controller, env, ctx) {
    if (controller.cron !== "3,13,23,33,43,53 * * * *") return island.scheduled(controller, env, ctx);
    ctx.waitUntil(checkRefresh(env));
  }
};
export * from "./index.js";
export class SiteRoster extends DurableObject {}
