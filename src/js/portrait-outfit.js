// Load and validate wardrobe and hat choices for the shared character profile preview.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // What a look may need that a page fetches only once a preview needs it, and how to tell it is here: Ooga Chat's
  // chunks (ooga-chat-chunks.js), or on the island its deferred code (deferred.js, where only the wardrobe waits). One
  // fetch a group a page, forgotten on a failure so the next look that needs it asks again.
  const HERE = { hats: () => !!BL.characterEquipment?.loaded, wardrobe: () => !!BL.equipmentWardrobe?.seeded, gear: () => !!BL.hubModels };
  const fetching = new Map();
  const fetchGroup = (group) => {
    let task = fetching.get(group);
    if (!task) {
      task = Promise.resolve().then(() => BL.oogaChatChunks ? BL.oogaChatChunks.load(group) : BL.deferred.load(group));
      fetching.set(group, task);
      task.catch(() => fetching.delete(group));
    }
    return task;
  };
  // A look's wardrobe as this page knows it, as equipment.js reads one: a choice this page's catalog does not hold (a
  // newer deploy's) is the character's own look here, never a reason to refuse the rest.
  const wardrobeOf = (value) => {
    const W = BL.equipmentWardrobe;
    if (!W || !value || typeof value !== "object" || Array.isArray(value)) return null;
    let out = null;
    for (const id of W.WORN) if (Object.hasOwn(value, id)) { try { (out ||= {})[id] = W.choice(id, value[id]); } catch { /* not this page's */ } }
    return out;
  };
  const wardrobeReady = (w) => { const W = BL.equipmentWardrobe; return !w || W.WORN.every((id) => !w[id] || w[id].item === "none" || w[id].item === "custom" || !!W.content(w[id].version)); };
  const hatOf = (e) => {
    const s = e && e.selection, hats = BL.equipmentHats;
    return hats && s && typeof s === "object" && hats.has(s.item, s.version) ? s : null;
  };
  BL.portraitOutfit = { wardrobeOf, wardrobeReady, hatOf, fetchGroup, HERE };
})();
