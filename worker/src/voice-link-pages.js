// A packed staging venue can have more askers than fit in a single durable value.
// Each page holds up to 64 accounts x 64 numeric partner IDs. The manifest and
// changed pages commit in one put. Reads use the same account order as storedLinks.
import { restoreLinks } from "./protocol.js";

const PAGE = 64, PAGES = 32;
const key = i => "voiceLinks:" + i;

export async function readLinkPages(room, manifest) {
  const n = manifest.pages;
  if (!Number.isSafeInteger(n) || n < 1 || n > PAGES) throw new Error("Invalid link manifest");
  const keys = Array.from({ length: n }, (_, i) => key(i));
  const pages = await room.ctx.storage.get(keys);
  const rows = [];
  for (const k of keys) {
    const page = pages.get(k);
    if (!Array.isArray(page) || page.length > PAGE) throw new Error("Missing voice links");
    rows.push(...page);
  }
  room.linkPages = n;
  return restoreLinks(rows, PAGE * PAGES);
}

export async function writeLinkPages(room, actor) {
  const pages = Math.ceil(room.links.size / PAGE), prior = room.linkPages || 0;
  // A deletion can shift every page after the removed row. A normal ask
  // touches just one existing row or appends at the end.
  const single = prior && !room.linkRepair && actor && room.links.has(actor);
  const fields = { voiceLinks: pages ? { pages } : [] };
  let page = [], index = 0, write = !single;
  for (const [id, wants] of room.links) {
    if (id === actor) write = true;
    page.push([id, wants]);
    if (page.length === PAGE || index + 1 === room.links.size) {
      if (write) fields[key(index >> 6)] = page.map(([id, asks]) => [id, [...asks]]);
      if (write && single) break;
      page = [];
    }
    index++;
  }
  for (let i = pages; i < prior; i++) fields[key(i)] = null;
  room.linkPages = pages;
  room.linkRepair = false;
  try { await room.ctx.storage.put(fields); }
  catch (error) { room.linkRepair = true; throw error; }
}
