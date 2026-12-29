// One authenticated stream per origin and recipient. Up to nine owners use direct edges.
// Above that, index the occupied owners as a generalized de Bruijn graph of degree d.
// From i, d*i+j (mod n) reaches d neighbours. Two steps cover d² consecutive indices,
// enough to reach every owner. Prefer a single hop and choose exactly one path per pair.
export function routesFor(owners, edges) {
  const n = owners.length, routes = new Map();
  for (const owner of owners) routes.set(owner, { owner, incoming: [], outgoing: [] });
  function add(from, to, origin) {
    const a = routes.get(from), b = routes.get(to);
    if (!a || !b || a === b) return false;
    let link = a.outgoing.find(p => p.owner === to);
    if (!link) {
      if (a.outgoing.length >= 8 || b.incoming.length >= 8) return false;
      const grant = crypto.randomUUID(), sources = [];
      a.outgoing.push(link = { owner: to, grant, sources });
      b.incoming.push({ owner: from, grant, sources });
    }
    if (link.sources.includes(origin)) return false;
    link.sources.push(origin);
    return true;
  }
  if (edges !== null) {
    // Explicit permissions never imply transitive permission.
    for (const e of edges) if (!Array.isArray(e) || e.length !== 2 || !add(e[0], e[1], e[0])) return null;
    return routes;
  }
  const d = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    if (i === k) continue;
    const direct = n <= 9 || (k + n - i * d % n) % n < d;
    const offset = (k + n - i * d * d % n) % n;
    const via = direct ? i : (d * i + Math.floor(offset / d)) % n;
    if (!add(owners[via], owners[k], owners[i])) return null;
  }
  return routes;
}
