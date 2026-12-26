// Compare the reviewed cast with a fresh publication in a disposable local
// page. The browser never opens a personal repository or its author code.
import { readFileSync } from "node:fs";
import { chatFaces } from "./character-fallbacks.mjs";
import { launch, dispose } from "../test/browser.mjs";
import fallbackPins from "../src/character-fallbacks.json" with { type: "json" };
import { bakeIn } from "./character-bake.mjs";
import { checkCharacter, digestOf } from "../worker/src/character-repos.js";

// Only the island's own Chat atlas. Keep a historical tile separate from
// today's rendered portrait. Never attribute the generic face to a player.
const tiles = async (png, { size, columns, fallback, cells }, handles) => {
  const bytes = Uint8Array.from(atob(png), ch => ch.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  try {
    if (size !== 80 || image.width !== columns * size || image.height !== Math.ceil((fallback + 1) / columns) * size)
      throw new Error("Chat portrait sheet and index disagree");
    const canvas = document.createElement("canvas"), result = {};
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    for (const handle of handles) {
      const name = handle.toLowerCase();
      if (!Object.hasOwn(cells, name)) continue;
      const index = cells[name];
      if (!Number.isInteger(index) || index < 0 || index >= fallback) throw new Error("Invalid Chat cell for " + handle);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(image, index % columns * size, Math.floor(index / columns) * size, size, size, 0, 0, size, size);
      result[handle] = canvas.toDataURL();
    }
    return result;
  } finally { image.close(); }
};

const archivedFaces = (page, rows) => {
  const chat = new URL("../src/ooga-chat/", import.meta.url);
  const png = readFileSync(new URL("art/ooga-faces.png", chat), "base64");
  const handles = rows.filter(row => !row.offline).map(row => row.handle);
  return page.evaluate(`(${tiles})("${png}",${JSON.stringify(chatFaces())},${JSON.stringify(handles)})`);
};

const preview = async (handle, text, digest, reference) => {
  const { crew, characterEquipment, characterWardrobe, characters } = window.BL;
  // Keep the small contact sheet separate from the pixel and transform
  // comparisons. The Chat-size portrait also goes in the owner's local files.
  const columns = ["portrait", "standing", "walking", "seated", "aim", "reloading"];
  const sheet = document.createElement("canvas");
  if (reference) columns.push("bare head", "axe", "stride", "point R", "point L");
  sheet.width = 180 * columns.length;
  sheet.height = 480;
  const capture = row => {
    const cave = BL.models.caveman(BL.contributors.traitsFor(handle));
    const chat = document.createElement("canvas");
    BL.hud.renderFaceIcon(chat, cave, null, 80);
    const blankChat = document.createElement("canvas");
    blankChat.width = blankChat.height = 80;
    if (chat.width !== 80 || chat.height !== 80 || chat.toDataURL() === blankChat.toDataURL())
      throw new Error(handle + " has an invalid Chat portrait");
    crew.preparePresentation(cave);
    cave.baseY = cave.hip;
    cave.bodyHeight = crew.bodyHeightOf(cave.template);
    const views = { chatPortrait: chat.toDataURL() };
    if (reference) {
      for (const key of ["hip", "headOffset", "elbow", "back", "armScale", "fist", "clubRest", "clubCarry"])
        views["rig " + key] = JSON.stringify(cave.template[key]);
    }
    const pose = [];
    const visit = node => {
      pose.push(node.position, node.rotation, node.scale, node.quaternion, node.visible);
      for (const child of node.children) visit(child);
    };
    const draw = name => {
      const canvas = document.createElement("canvas");
      if (name === "portrait") BL.hud.renderFaceIcon(canvas, cave, null, 128);
      else BL.hud.renderBodyIcon(canvas, cave, 180, 240);
      const blank = document.createElement("canvas");
      blank.width = canvas.width;
      blank.height = canvas.height;
      views[name] = canvas.toDataURL();
      if (views[name] === blank.toDataURL()) throw new Error(handle + " has an empty " + name + " preview");
      const column = columns.indexOf(name);
      if (column >= 0) sheet.getContext("2d").drawImage(canvas, column * 180 + (180 - canvas.width) / 2, row * 240 + (240 - canvas.height) / 2);
      pose.length = 0;
      visit(cave.root);
      views[name + " pose"] = JSON.stringify(pose);
    };
    draw("portrait");
    crew.poseGait(cave, crew.GAIT.stand);
    crew.poseEquipment(cave, true, 0);
    draw("standing");
    crew.poseGait(cave, crew.GAIT.walk, 1.2, 0.4);
    crew.poseEquipment(cave, true, 0);
    draw("walking");
    crew.poseGroundSit(cave);
    draw("seated");
    views.hats = characterEquipment.supports(cave);
    views.wardrobe = JSON.stringify([...BL.equipmentWardrobe.SLOT.keys()].filter(id => characterWardrobe.supports(cave, id)));
    crew.poseGait(cave, crew.GAIT.stand);
    crew.poseEquipment(cave, true, 0);
    for (const item of BL.equipmentHats.items) {
      views["fits " + item.id] = characterEquipment.apply(cave, { item: item.id, version: item.current });
      if (views.hats && !views["fits " + item.id]) throw new Error("Unable to preview hat " + item.id);
      draw("hat " + item.id);
    }
    characterEquipment.clear(cave);
    if (reference) {
      const head = cave.parts.head, native = cave.parts.nativeHat || [], visible = native.map(n => n.visible);
      const saved = { headOpen: cave.headOpen, headClosed: cave.headClosed, portraitHead: cave.portraitHead };
      const geometry = head.geometry;
      try {
        Object.assign(cave, cave.bareHead());
        head.geometry = cave.headOpen;
        for (const node of native) node.visible = false;
        draw("bare head");
      } finally {
        Object.assign(cave, saved);
        head.geometry = geometry;
        native.forEach((node, i) => { node.visible = visible[i]; });
      }
    }
    const weapon = cave.weapon;
    const equip = name => {
      crew.poseEquipment(cave, true, 0);
      draw(name);
    };
    weapon.primaryEquipped = true;
    equip("axe");
    weapon.aiming = true;
    weapon.aimPitch = 0.52;
    for (const time of [0.18, 0.126, 0.07]) {
      weapon.meleeTime = time;
      crew.poseGait(cave, crew.GAIT.stand);
      equip("chop " + time);
    }
    weapon.meleeTime = weapon.aimPitch = 0;
    weapon.aiming = weapon.primaryEquipped = false;
    weapon.equipped = true;
    equip("rifle");
    weapon.aiming = true;
    equip("aim");
    weapon.aiming = false;
    weapon.reloading = true;
    crew.poseReload(cave, 0.24);
    equip("reloading");
    weapon.spareAmmo.push(11, 7);
    weapon.reloadSpare = true;
    weapon.reloadMagazine = 1;
    crew.poseReload(cave, 0.32);
    equip("spare");
    weapon.reloadHandoff = 1;
    weapon.reloadHandoffTime = 0.1;
    equip("handoff");
    weapon.reloadHandoff = 0;
    weapon.reloadSpare = weapon.reloading = false;
    weapon.swapTime = 0.22;
    equip("swap");
    weapon.aiming = true;
    equip("aim swap");
    weapon.aiming = weapon.equipped = false;
    weapon.swapTime = 0;
    crew.poseEquipment(cave, true, 0);
    crew.poseGait(cave, crew.GAIT.walk, 1.2, 0.4);
    draw("walking after swap");
    equip("stride");
    crew.poseGait(cave, crew.GAIT.walk, 0.45, 1);
    equip("running");
    crew.poseGroundSit(cave);
    draw("seated after run");
    views.voice = JSON.stringify(characters.get(handle).voice);
    views.signature = crew.signatureOf(cave);
    views.signatureKey = crew.signatureKey(cave);
    // Painting an actual suit needs an attached body. The icon renderer
    // owns no persistent GPU geometry, so only the suit needs cleanup.
    const group = BL.scene.createNode(), suit = BL.cleanroomSuit.create({ renderer: { releaseGeometry() {} } });
    BL.scene.addChild(group, cave.root);
    try {
      crew.poseGait(cave, crew.GAIT.stand);
      crew.poseEquipment(cave, true, 0);
      suit.wear(cave, 1);
      suit.paint();
      if (!suit.stats().painted) throw new Error("Could not fit a cleanroom suit to " + handle);
      draw("cleanroom");
    } finally {
      suit.dispose();
      BL.scene.removeChild(group, cave.root);
    }
    if (characterWardrobe.supports(cave, "height")) {
      // Applying a wardrobe can reset a held prop to its rest transform.
      // Finish the standing pose as the game does before drawing each frame.
      const standing = name => {
        crew.poseGait(cave, crew.GAIT.stand);
        equip(name);
      };
      views.resize = characterWardrobe.apply(cave, { height: { item: "custom", version: null, height: 118 } });
      standing("resized");
      views.reset = characterWardrobe.clear(cave);
      standing("restored");
    }
    if (reference) {
      // Each half of the Block Party's disco point uses the other hand.
      // Leave the regular cast audit and its sample digests untouched.
      crew.poseGait(cave, crew.GAIT.stand);
      crew.poseEquipment(cave, true, 0);
      for (const [side, beat] of [["R", 3], ["L", 11]]) {
        const dancer = BL.partyDance.create(), hand = cave.parts["fingers" + side], fist = hand.geometry;
        try {
          dancer.dance(cave, 1, false, 5, { beat, I: 1 });
          if (hand.geometry !== (fist.pointing ? fist.pointing() : fist)) throw new Error("Unexpected pointing hand " + side);
          draw("point " + side);
        } finally {
          dancer.undance();
        }
        if (hand.geometry !== fist) throw new Error("Could not restore hand " + side);
      }
    }
    return views;
  };
  const prior = characters.get(handle).digest || null;
  const fetch = window.fetch;
  try {
    // Return the JSON representation at the normal download boundary. The
    // loader still checks ownership and content and applies its visual rules.
    window.fetch = async (url, options) => {
      const body = String(url).endsWith("/" + digest) ? text
        : reference && String(url).endsWith("/" + reference.digest) ? reference.text : null;
      return body ? new Response(body, { headers: { "Content-Type": "application/json" } }) : fetch(url, options);
    };
    if (reference) {
      await BL.characterLive.want(handle, reference.digest);
      if (characters.get(handle).digest !== reference.digest) throw new Error("Could not load the reference bake");
    }
    const before = capture(0);
    if (characters.get(handle).digest === digest) {
      // An offline copy is already on screen. Exercise withdrawal and
      // restoration instead of comparing that same instance with itself.
      await BL.characterLive.want(handle, null);
      if (characters.get(handle).digest) throw new Error("Could not withdraw " + handle);
    }
    await BL.characterLive.want(handle, digest);
    if (characters.get(handle).digest !== digest) throw new Error("The live reader did not apply this bake");
    const after = capture(1);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(after)));
    const samples = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    return { differences: [...keys].filter(key => before[key] !== after[key]), sheet: sheet.toDataURL(),
      portrait: after.chatPortrait, signature: after.signature, hats: after.hats, wardrobe: JSON.parse(after.wardrobe),
      resize: after.resize, reset: after.reset, samples, signatureKey: after.signatureKey };
  } finally {
    window.fetch = fetch;
    await BL.characterLive.want(handle, prior);
    if ((characters.get(handle).digest || null) !== prior) throw new Error("Could not restore " + handle);
  }
};

// A fresh bake rather than the source stamp establishes which bytes were
// compared. Keep the same page for a batch, releasing each body in turn.
const withPreview = async compare => {
  const page = await launch({ w: 800, h: 640 });
  try {
    const url = new URL("../oogaboogaland.html", import.meta.url);
    url.search = "debug=1&net=0&nosim=1&welcome=0&scene=lab&compactGeometry=0&hour=12&day=80";
    await page.open(url.href);
    const start = Date.now();
    while (!await page.evaluate("!!window.__ooga?.scene")) {
      if (Date.now() - start > 30000) throw new Error("Run npm run build before checking the cast");
      await page.sleep(100);
    }
    if (!await page.evaluate("Promise.resolve(BL.deferred.load('hat-archives')).then(() => BL.characterEquipment.seeded && BL.equipmentHats.items.length)"))
      throw new Error("Build the shared hat archives before comparing equipment");
    if (!await page.evaluate("Promise.resolve(BL.deferred.load('cleanroom-scene')).then(() => !!BL.cleanroomSuit)"))
      throw new Error("Build the cleanroom before comparing fittings");
    const legacy = await page.evaluate("BL.characterLegacy && JSON.stringify([...BL.characterLegacy])");
    if (legacy !== JSON.stringify(Object.entries(fallbackPins.legacy)))
      throw new Error("Stale legacy fittings. Run npm run build before comparing");
    return await compare(page);
  } finally {
    page.close();
    await dispose();
  }
};

// Both sides go through the same live loader and equipment checks. No
// authoring script or checkout is ever imported into the preview page.
export const compareBakes = async (handle, reference, candidate) => withPreview(async page => {
  if (!await page.evaluate("Promise.resolve(BL.deferred.load('timechain')).then(() => !!BL.partyDance)"))
    throw new Error("Build the Block Party before comparing hands");
  const args = [handle, candidate.text, candidate.digest, reference].map(value => JSON.stringify(value));
  const result = await page.evaluate(`(${preview})(${args.join(",")})`);
  if (page.logs.length) throw new Error("Unexpected console output during comparison");
  return result;
});

export const compareCast = async (rows, report, exact = true) => withPreview(async page => {
  const portraits = await archivedFaces(page, rows);
  for (const { handle, github_login: login, source, personal, offline } of rows) {
    const name = JSON.stringify(handle);
    const baked = await page.evaluate(`!!BL.characters.get(${name})?.baked`);
    if (baked && !offline) {
      report(handle, null);
      continue;
    }
    const { text, hats, fixedMask } = offline ? { text: offline }
      : JSON.parse(await page.evaluate(`(${bakeIn})(${name},${exact === true})`));
    const checked = checkCharacter(text, handle, login || handle);
    // The archived body can have a different authoring source from its
    // legacy voxel fallback. Check that fallback against the page too.
    const stamp = offline ? await page.evaluate(`BL.characters.get(${name}).source`) : JSON.parse(checked.text).made?.source;
    if (stamp !== source)
      throw new Error(handle + " has changed. Run npm run build before comparing");
    if (offline && (!baked || await page.evaluate(`BL.characters.get(${name}).digest`) !== await digestOf(checked.text)))
      throw new Error(handle + " offline copy differs from the build");
    if (!offline && !hats && !fixedMask) {
      report(handle, ["no shared hat fits"]);
      continue;
    }
    const compare = async body => {
      const digest = await digestOf(body);
      const result = await page.evaluate(`(${preview})(${name},${JSON.stringify(body)},"${digest}")`);
      return { ...result, digest };
    };
    const result = await compare(checked.text);
    result.archived = Object.hasOwn(portraits, handle) ? portraits[handle] : null;
    // A second, independent pass against the cast after withdrawing the
    // candidate. The owner's version can never become the export input.
    const existing = personal && (personal === checked.text ? result : await compare(personal));
    report(handle, result.differences, checked.text, result, existing);
  }
});
