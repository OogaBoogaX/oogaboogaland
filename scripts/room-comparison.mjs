// Local room review. Match by exact repository name even when alternatives
// change order. File names come only from the side and bounded slot index.
import { isDeepStrictEqual } from "node:util";
import { roomKeys } from "../worker/src/main-room.js";
import { outside, roomSource } from "./personal-ooga.mjs";

const load = (repo, out, prefix) => {
  outside(repo, out);
  const { designs: { primary, alternatives }, file } = roomSource(repo);
  const layouts = [{ name: "Home", base: primary }, ...alternatives].map(({ name, base, art }, i) => ({
    name, base, art, image: prefix + i + ".png", overrides: i ? file.layouts[i - 1] : null
  }));
  return { door: primary.room, layouts };
};

// A value pinned to today's Home setting can look identical now but change
// what the next Home edit will do. Include that change in the comparison.
const changes = (before, after) => {
  const fields = new Set([...Object.keys(before.base), ...Object.keys(after.base)]);
  fields.delete("format");
  fields.delete("room");
  const result = [];
  for (const field of fields) {
    const setting = entry => ({
      value: entry.base[field],
      inherited: field !== "interior" && entry.overrides !== null && !entry.base.interior && !Object.hasOwn(entry.overrides, field)
    });
    const from = setting(before), to = setting(after);
    if (!isDeepStrictEqual(from, to)) result.push({ field, from, to });
  }
  return result;
};

export const previewPlan = (checkout, out, { compare, door } = {}) => {
  const proposed = load(checkout, out, "room-");
  const current = compare === undefined ? null : load(compare, out, "current-");
  if (door !== undefined && !roomKeys.includes(door)) throw new Error("Use an eligible HQ or B1 door key");
  if (current && current.door !== proposed.door && door === undefined)
    throw new Error("The room files name different doors. Confirm your current assignment and use --door=<key> for both previews");
  const key = door ?? proposed.door;
  const pictures = [...(current?.layouts || []), ...proposed.layouts].map(({ name, base, image, art }) =>
    ({ name, image, art, layout: { ...base, room: key } }));
  if (!current) return { pictures };
  const names = new Set([...proposed.layouts, ...current.layouts].map(entry => entry.name));
  const layouts = [];
  for (const name of names) {
    const a = current.layouts.find(entry => entry.name === name);
    const b = proposed.layouts.find(entry => entry.name === name);
    const edits = a && b ? changes(a, b) : [];
    const status = !a ? "Added" : !b ? "Removed" : edits.length ? "Changed" : "Unchanged";
    layouts.push({ name, status, current: a?.image, proposed: b?.image, edits });
  }
  return { pictures, comparison: { door: key, currentDoor: current.door, proposedDoor: proposed.door, layouts } };
};

// Names and values are display text only. The only links are local PNGs
// numbered by the preview plan, independent of the owner's layout names.
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const describe = ({ value, inherited }) => {
  const text = value === undefined ? "Default" : typeof value === "boolean" ? (value ? "On" : "Off") :
    Array.isArray(value) ? value.join(", ") : typeof value === "string" ? value : JSON.stringify(value);
  return escape(text) + (inherited ? " <small>From Home</small>" : "");
};
const picture = (file, label, name) => file ?
  `<figure><figcaption>${label}</figcaption><a href="${file}"><img src="${file}" alt="Open ${escape(name)} from the ${label.toLowerCase()} at full size"></a></figure>` :
  `<figure><figcaption>${label}</figcaption><p>No layout with this name</p></figure>`;
const section = ({ name, status, current, proposed, edits }) => {
  const rows = edits.map(({ field, from, to }) =>
    `<tr><th scope="row">${escape(field)}</th><td>${describe(from)}</td><td>${describe(to)}</td></tr>`).join("");
  return `<section>
    <h2><bdi>${escape(name)}</bdi> <span class="${status}">${status}</span></h2>
    <div>${picture(current, "Current file", name)}${picture(proposed, "Proposal", name)}</div>
    ${rows ? `<table><thead><tr><th>Setting</th><th>Current file</th><th>Proposal</th></tr></thead><tbody>${rows}</tbody></table>` : ""}
  </section>`;
};
export const comparisonPage = ({ door, currentDoor, proposedDoor, layouts }, label) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<title>Room comparison · ${escape(label)}</title>
<link rel="stylesheet" href="comparison.css">
<main>
  <header>
    <strong>Ooga Booga Land · Local preview</strong>
    <h1>${escape(label)} <span>Room comparison</span></h1>
    <p>Both previews use door <code>${escape(door)}</code>. Select a picture to enlarge it.</p>
    ${currentDoor === door && proposedDoor === door ? "" : `<aside>Check your assignment in My Room.
      The current file names <code>${escape(currentDoor)}</code> and the proposal names <code>${escape(proposedDoor)}</code>.</aside>`}
  </header>
  ${layouts.map(section).join("\n  ")}
  <footer>These pictures show repository defaults. Check saved layouts in My Room and furniture positions at your door.
  Nothing was published.</footer>
</main>
</html>
`;
