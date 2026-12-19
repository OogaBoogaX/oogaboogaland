// Local Wrangler entry only. Forward the private operator and machine
// channels separately. The browser's own nonce listener is a different port.
export default {
  fetch(request, env) {
    const u = new URL(request.url);
    if (u.hostname !== "127.0.0.1" || u.protocol !== "http:" || u.search || request.headers.has("Origin") ||
        !request.headers.has("Authorization")) return new Response(null, { status: 404 });
    const control = u.pathname === "/protocol" || u.pathname === "/media";
    if (!control && !/^\/(?:probe|watch|claim|closed|peer\/\d{1,3})$/.test(u.pathname))
      return new Response(null, { status: 404 });
    return (control ? env.CONTROL : env.MACHINES).fetch(new Request("https://private.invalid" + u.pathname, request));
  }
};
