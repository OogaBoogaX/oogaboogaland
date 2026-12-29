// Temporary entry point for the first roster-to-partitioned deployment.
// The regular island has neither a maintenance route nor a release RPC.
import island, { Room as IslandRoom } from "./index.js";
import { paused, unavailable, receipt, releasePlayers } from "./roster-pause.js";
export { GameHost, Inspector, WorldWatch, SiteRoster, ChatBridge, Audience, ChatDirectory } from "./index.js";

export class Room extends IslandRoom {
  releaseRosterPlayers() { return releasePlayers(this); }

  fetch(request) {
    // A request already on its way from the old edge must also stop here.
    const path = new URL(request.url).pathname;
    if (paused(path, "/voice/") || request.headers.get("upgrade") === "websocket" && path !== "/community")
      return unavailable();
    return super.fetch(request);
  }

  webSocketMessage(ws, message) {
    const player = this.sockets?.get(ws);
    if (player) return this.evict(player, "stale");
    return super.webSocketMessage(ws, message);
  }
}

export default {
  ...island,
  fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/roster-pause") return receipt(request, env);
    if (paused(path, "/api/voice/")) return unavailable();
    return island.fetch(request, env, ctx);
  }
};
