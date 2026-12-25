// Effective OBL repository permissions only. Neither the organization roster nor
// chat access grants revision moderation. Never log a response, ID or credential.
const COLLABORATORS = "https://api.github.com/repos/OogaBoogaX/oogaboogaland/collaborators?affiliation=all";
const PAGE = 100, MAX = 2000;

const read = async (token, fetcher) => {
  const headers = { authorization: "Bearer " + token, "user-agent": "OogaBoogaLand", accept: "application/vnd.github+json" };
  const signal = AbortSignal.timeout(30000);
  const get = async (size, page) => {
    const res = await fetcher(`${COLLABORATORS}&per_page=${size}&page=${page}`, { headers, signal, redirect: "manual" });
    if (res.status !== 200) throw new Error("Collaborators unavailable");
    return { rows: await res.json(), link: res.headers.get("link") };
  };

  // GitHub gives no total in the body. With one row per page the last page
  // number is the total. Never forward the credential to a URL in Link.
  const first = await get(1, 1);
  if (!Array.isArray(first.rows) || first.rows.length > 1) return null;
  const last = first.link?.match(/<([^>]+)>; rel="last"/);
  const count = first.link ? last && Number(new URL(last[1]).searchParams.get("page")) : first.rows.length;
  if (!Number.isSafeInteger(count) || count < first.rows.length || count > MAX || (count && !first.rows.length)) return null;

  const seen = new Set(), ids = [];
  for (let page = 1; ; page++) {
    const { rows, link } = await get(PAGE, page);
    if (!Array.isArray(rows) || rows.length !== Math.min(PAGE, count - seen.size)) return null;
    for (const row of rows) {
      if (typeof row?.type !== "string" || !Number.isSafeInteger(row.id) || row.id <= 0 || seen.has(row.id) ||
          typeof row.role_name !== "string" || !row.role_name || typeof row.permissions?.admin !== "boolean") return null;
      seen.add(row.id);
      if (row.type === "User" && (row.permissions.admin || row.role_name === "maintain")) ids.push(row.id);
    }
    const next = link?.match(/<([^>]+)>; rel="next"/);
    if (seen.size === count) return next ? null : ids;
    if (!next || Number(new URL(next[1]).searchParams.get("page")) !== page + 1) return null;
  }
};

export const syncRevisionModerators = async (env, scheduledTime, fetcher = fetch) => {
  if (!env.REVISION_MODERATORS_TOKEN) return;
  const at = Math.floor(scheduledTime / 1000);
  const ids = await read(env.REVISION_MODERATORS_TOKEN, fetcher).catch(() => null);
  if (!ids) throw new Error("Revision moderator refresh failed");
  // A delayed delivery or slow request cannot overtake a newer complete read.
  await env.DB.prepare(`INSERT INTO revision_moderators (singleton, checked_at, github_ids)
    SELECT 1, ?1, ?2 WHERE ?1 <= unixepoch() AND ?1 > unixepoch() - 1800
    ON CONFLICT(singleton) DO UPDATE SET checked_at = excluded.checked_at, github_ids = excluded.github_ids
    WHERE excluded.checked_at > revision_moderators.checked_at`).bind(at, JSON.stringify(ids)).run();
};
