// Used only by the temporary roster entry point. A new deployment, never
// an HTTP request, controls whether the island accepts players.
const rooms = ["island", "emberden-aquarium"];
const cleanup = new Set(["leave", "unpublish", "close"]);

export function paused(path, voice) {
  return path === "/room" || path.startsWith(voice) && !cleanup.has(path.slice(voice.length));
}

export function unavailable() {
  return new Response("Island maintenance", { status: 503, headers: { "cache-control": "no-store", "retry-after": "5" } });
}

// Run after the Room has restored its hibernating sockets and media ledger.
// A stale connection retries with its existing sign-in. Chat bridge members
// have their own sockets and never take a player seat.
export function releasePlayers(room) {
  if (!rooms.includes(room.ctx.id.name) || room.env.MOVEMENT_HOST !== "off" || room.motion) return false;
  for (const p of room.players.values()) room.evict(p, "stale");
  return !room.players.size && !room.sockets.size && !room.joins.size && !room.pendingAdmissions() &&
    !room.cleanupJobs.length && !room.cleanupTasks?.size &&
    room.ctx.getWebSockets().every(ws => ws.readyState > 1 || ws.deserializeAttachment()?.community === true);
}

export async function receipt(request, env) {
  // The deploy job retains the single-use window's random key. Only its
  // digest reaches the temporary configuration. Never return per-room data.
  const key = request.headers.get("authorization");
  if (request.method === "POST" && key && env.ROSTER_PAUSE_DIGEST) {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    const digest = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
    if (digest === env.ROSTER_PAUSE_DIGEST) {
      const empty = await Promise.all(rooms.map(name => env.ROOM.getByName(name).releaseRosterPlayers()));
      if (empty.every(value => value === true))
        return new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-roster-pause": digest } });
      return unavailable();
    }
  }
  return new Response(null, { status: 404 });
}
