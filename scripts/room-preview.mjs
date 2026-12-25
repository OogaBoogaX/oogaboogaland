// Render the public room file through the editor's detached preview.
// Only validated decor enters the disposable page. No session or editor writes.
import { constants, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { draw, withRoomPage } from "./room-canvas.mjs";
import { LOGIN } from "../worker/src/contributor-policy.js";
import { comparisonPage, previewPlan } from "./room-comparison.mjs";

const [login, checkout, out, ...args] = process.argv.slice(2);
if (!out || !LOGIN.test(login))
  throw new Error("Expected room-preview.mjs <login> <checkout> <new-dir> [--compare <current>] [--door=<key>]");
const { values } = parseArgs({ args, options: { compare: { type: "string" }, door: { type: "string" } } });
const { pictures, comparison } = previewPlan(checkout, out, values);

await withRoomPage(async page => {
  const frames = [];
  for (const { layout, art } of pictures) {
    const png = await page.evaluate(`(${draw})(${JSON.stringify(login)},${JSON.stringify(layout)},null,null,${JSON.stringify(art)})`);
    if (!png?.startsWith("data:image/png;base64,")) throw new Error("Missing preview");
    frames.push(Buffer.from(png.split(",")[1], "base64"));
  }
  const label = comparison && await page.evaluate(`BL.bedroomAccess.label(${JSON.stringify(comparison.door)})`);
  mkdirSync(out);
  for (const [i, picture] of pictures.entries()) {
    const file = join(out, picture.image);
    writeFileSync(file, frames[i], { flag: "wx" });
    console.log(file, JSON.stringify(picture.name));
  }
  if (comparison) {
    writeFileSync(join(out, "comparison.json"), JSON.stringify(comparison, null, 2) + "\n", { flag: "wx" });
    copyFileSync(new URL("./room-comparison.css", import.meta.url), join(out, "comparison.css"), constants.COPYFILE_EXCL);
    const index = join(out, "index.html");
    writeFileSync(index, comparisonPage(comparison, label), { flag: "wx" });
    console.log(index, label);
  }
});
