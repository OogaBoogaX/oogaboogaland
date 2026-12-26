// A home's whole view in one message (MOTION_PASS). Its listeners are mostly sent the same players, so each pose goes
// once and every listener names the ones it gets. Only what a home reads is sent.
const FIELDS = ["id", "owner", "generation", "x", "y", "z", "yaw"];

export function packView({ ok, code, views }) {
  if (!ok) return { ok, code };
  const poses = [], at = new Map();
  const lists = views.map(({ id, cursor, rows }) => {
    const list = [id, cursor];
    for (const row of rows) {
      let i = at.get(row);
      if (i === undefined) {
        at.set(row, i = at.size);
        for (const k of FIELDS) poses.push(row[k]);
      }
      list.push(i);
    }
    return list;
  });
  return { ok, poses, lists };
}

export function unpackView({ ok, code, poses, lists }) {
  if (!ok) return { ok, code };
  const rows = [];
  for (let i = 0; i < poses.length; i += FIELDS.length)
    rows.push(Object.fromEntries(FIELDS.map((k, j) => [k, poses[i + j]])));
  return { ok, views: lists.map(([id, cursor, ...list]) => ({ id, cursor, rows: list.map(i => rows[i]) })) };
}
