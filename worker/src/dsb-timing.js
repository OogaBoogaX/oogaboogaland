// One on-demand listener across all visitors. No URL, audio or player data
// crosses the timing API. A separate WorldWatch instance owns only this clock.
import { allowed, clientIp, fromSite, json, text } from "./http.js";
import { createDetector } from "./dsb-beat.js";

const STREAM = "https://stream.noderunnersradio.com/stream";
const IDLE = 10000, STALL = 8000;

export const handleDsbTiming = async (request, env) => {
  if (request.method !== "GET") return text("Method not allowed", 405, { allow: "GET" });
  if (!env.WORLD) return text("Not found", 404);
  if (!fromSite(request, env.SITE_ORIGIN)) return text("Forbidden", 403);
  if (!(await allowed(env.WORLD_LIMITER, "dsb:" + clientIp(request)))) return text("Too many requests", 429);
  try {
    return json(await env.WORLD.getByName("dsb-radio-timing").radioTiming());
  } catch {
    return text("Timing unavailable", 503);
  }
};

export function createStation() {
  let detector = null, wanted = 0, retry = 0;
  async function listen(meter) {
    const controller = new AbortController();
    let last = Date.now(), timer;
    function check() {
      const remaining = Math.min(wanted, last + STALL) - Date.now();
      if (remaining <= 0) controller.abort();
      else timer = setTimeout(check, remaining);
    }
    check();
    try {
      const response = await fetch(STREAM, { redirect: "error", cache: "no-store", signal: controller.signal });
      if (response.status !== 200 || !/^audio\/mpeg(?:;|$)/i.test(response.headers.get("content-type"))) {
        await response.body?.cancel();
        return;
      }
      const reader = response.body.getReader();
      try {
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          last = Date.now();
          if (last >= wanted) break;
          meter.push(value, last);
        }
      } finally { await reader.cancel(); }
    } catch {
      // Playback is a separate, direct connection. Let the client coast on
      // room time until a later visit or poll restarts the measuring stream.
    } finally {
      clearTimeout(timer);
      detector = null;
      retry = Date.now() + 5000;
    }
  }
  return () => {
    const now = Date.now();
    wanted = now + IDLE;
    if (!detector && now >= retry) {
      detector = createDetector();
      void listen(detector);
    }
    return { now, grid: detector?.read(now) ?? null };
  };
}
