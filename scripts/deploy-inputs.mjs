// What a job that can deploy or push takes from the one that built the site. It starts from a fresh checkout and takes
// only this, all of it data: the static files, the generated JSON the Worker imports, and the activity snapshot, checked
// to be nothing but JSON. `--snapshot` takes the snapshot alone (site-artifact.yml).
//   node scripts/deploy-inputs.mjs <what the build job uploaded> <static files' folder>|--snapshot [checkout]
import { cpSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = ["worker/src/characters.gen.json", "worker/src/tess-facts.gen.json"], SNAPSHOT = "src/js/jumbotron-data.js";
const START = "BL.jumbotronData = ", END = ";\n})();\n";

// The snapshot is a script, so its code is this checkout's own and only the JSON inside it is taken.
export const takeSnapshot = (from, to) => {
  const own = readFileSync(join(to, SNAPSHOT), "utf8"), built = readFileSync(join(from, SNAPSHOT), "utf8"), head = own.slice(0, own.indexOf(START) + START.length);
  if (!own.includes(START) || !built.startsWith(head) || !built.endsWith(END)) throw new Error("The activity snapshot is not in its usual form");
  writeFileSync(join(to, SNAPSHOT), head + JSON.stringify(JSON.parse(built.slice(head.length, -END.length))) + END);
};

export const takeInputs = (from, assets, to) => {
  if (!["_site", "untracked/ooga-chat"].includes(assets)) throw new Error("Unknown static files folder");
  const data = DATA.map((path) => [path, JSON.stringify(JSON.parse(readFileSync(join(from, path), "utf8")))]);
  for (const name of ["index.html", "_headers"]) if (!statSync(join(from, assets, name)).isFile()) throw new Error(`Missing ${name}`);
  if (assets === "_site") takeSnapshot(from, to); // Ooga Chat has none.
  for (const [path, text] of data) writeFileSync(join(to, path), text);
  cpSync(join(from, assets), join(to, assets), { recursive: true });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from, assets, to = "."] = process.argv.slice(2);
  if (assets === "--snapshot") takeSnapshot(resolve(from), resolve(to));
  else takeInputs(resolve(from), assets, resolve(to));
  console.log(`took ${assets === "--snapshot" ? "the activity snapshot" : `${assets} and the generated data`}`);
}
