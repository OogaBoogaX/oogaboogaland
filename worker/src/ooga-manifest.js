// Shared by the live reader, Studio saves and the offline importer. Paths
// are fixed by the format, independent of what the repository is named.
export const MANIFEST_BYTES = 4096, CHARACTERS_PER_REPO = 4;
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
export const characterPath = (standard, handle) => `${standard === 1 ? "characters" : "character"}/${handle}/character.json`;

// The handles `ooga.json` names. None is how an owner takes their only character off the island.
export const parseManifest = (text) => {
  let manifest;
  try { manifest = JSON.parse(text); } catch { manifest = null; }
  if (!manifest || ![1, 2].includes(manifest.standard) || !Array.isArray(manifest.characters)
    || manifest.characters.length > CHARACTERS_PER_REPO || Object.keys(manifest).some((k) => k !== "standard" && k !== "characters"
      && !((k === "wardrobe" || k === "mainRoom" || k === "movements" || k === "pets") && manifest.standard === 2 && manifest[k] === true))
    || !manifest.characters.every((h) => typeof h === "string" && NAME.test(h))
    || new Set(manifest.characters.map((h) => h.toLowerCase())).size !== manifest.characters.length)
    throw Object.assign(new Error(`ooga.json must be standard 1 or 2 with a characters list of up to ${CHARACTERS_PER_REPO} handles`), { refusal: true });
  return manifest;
};
