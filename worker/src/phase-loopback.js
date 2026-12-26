// Local Wrangler entry only. Forward the private operator and machine
// channels separately. The browser's own nonce listener is a different port.
// Keep three timing receipts in memory so the shutdown probe cannot replace
// a late inspection or its copy. No response body, credential or per-player data.
const recent = [];
const refusal = /^(directory|home|usage|stats|labels|seat|owner|changed|aged)$/;
async function key(request, nonce) {
  const bytes = new TextEncoder().encode(nonce + ":" + request.headers.get("Authorization"));
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).join(".");
}

export default {
  async fetch(request, env, ctx) {
    const u = new URL(request.url);
    if (u.hostname !== "127.0.0.1" || u.protocol !== "http:" || u.search || request.headers.has("Origin") ||
        !request.headers.has("Authorization")) return new Response(null, { status: 404 });
    const nonce = request.headers.get("x-inspection-key");
    if (nonce && !/^[a-f0-9-]{36}$/.test(nonce)) return new Response(null, { status: 404 });
    if (u.pathname === "/inspection" && request.method === "POST" && nonce) {
      const digest = await key(request, nonce);
      const index = recent.findIndex(r => r.digest === digest);
      if (index < 0) return new Response(null, { status: 404 });
      const [{ timing, label }] = recent.splice(index, 1);
      return new Response(timing, { headers: { "cache-control": "no-store", "x-refusal": label } });
    }
    const control = u.pathname === "/protocol" || u.pathname === "/media";
    if (!control && !/^\/(?:probe|watch|claim|closed|peer\/\d{1,3})$/.test(u.pathname))
      return new Response(null, { status: 404 });
    const remote = new Request("https://private.invalid" + u.pathname, request);
    remote.headers.delete("x-inspection-key");
    const reply = (control ? env.CONTROL : env.MACHINES).fetch(remote);
    if (nonce && u.pathname === "/protocol") {
      // The client may already have aborted. This observer can only record
      // the eventual timing header, never turn it into a successful window.
      const digest = key(request, nonce);
      ctx.waitUntil(Promise.all([digest, reply]).then(([digest, response]) => {
        const timing = response.headers.get("x-inspection-timing");
        const label = response.headers.get("x-refusal") || "";
        // At most 32 rows of nine safe integers with a short envelope.
        if (!timing || timing.length > 4608 || !/^[0-9,\[\]nul]+$/.test(timing)) return;
        if (recent.length === 3) recent.shift();
        recent.push({ digest, timing, label: refusal.test(label) ? label : "" });
      }).catch(() => {}));
    }
    return reply;
  }
};
