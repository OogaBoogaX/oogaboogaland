// A venue the Worker no longer hosts (a kind's `closedVenues`, games.js) answers a page from before that with a kick,
// which its link (game-net.js) takes as final and closes on, rather than a refusal it would keep retrying. No object is
// woken.
export const closedGame = () => {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ t: "kick", reason: "closed" }));
  return new Response(null, { status: 101, webSocket: client });
};
