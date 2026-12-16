// One visual clock per page. A live socket announcement, never an initial
// snapshot or a rehearsal, can start the island's shared block celebration.
(() => {
  "use strict";
  const BL = window.BL;
  const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
  const create = (tag, reduced) => {
    let highest = 0, caption = "", showing = false;
    const event = { epoch: -Infinity, height: 0, age: Infinity, seed: 0, tier: 0, adjustment: 0, power: 0, rehearsal: false, calm: false, serial: 0 };
    const begin = (height, at, rehearsal, adjustment = 0) => {
      const tier = height % 210000 === 0 ? 3 : height % 2016 === 0 ? 2 : height % 10000 === 0 ? 1 : 0;
      event.serial++;
      event.height = height;
      event.seed = (Math.imul(height, 2654435761) >>> 0) / 4294967296;
      event.tier = tier;
      event.adjustment = tier === 2 ? adjustment : 0;
      event.rehearsal = rehearsal;
      event.epoch = at; event.age = -Infinity; event.power = 0;
      // Ordinary blocks still drive the scene effects. Only special events
      // and labelled debug rehearsals have a caption.
      caption = "";
      if (tier || rehearsal) {
        const name = ["New block", "Milestone block", "Difficulty adjustment", "Bitcoin halving"][tier];
        caption = (rehearsal ? "Rehearsal  ·  " : "") + name + "  ·  " + height.toLocaleString("en-US");
      }
      tag.hidden = true;
      showing = false;
    };
    // Station 21 uses this same four-second beat. Network delivery, not the
    // miner's timestamp, determines which beat is next on a visitor's clock.
    const announce = (height, now) => {
      if (!Number.isSafeInteger(height) || height <= highest) return;
      highest = height;
      if (!document.hidden) begin(height, Math.ceil(now / 4000) * 4000, false);
    };
    const clear = () => {
      event.epoch = -Infinity;
      event.age = Infinity; event.power = 0;
      showing = false; tag.hidden = true; tag.textContent = "";
    };
    const sample = (now, visible) => {
      if (event.epoch === -Infinity) return;
      const age = (now - event.epoch) * .001;
      if (age >= 30) { clear(); return; }
      // A retarget is measured against its linked parent. The epoch forecast already points
      // at the next retarget. REST can fill missing headers after the socket announced the block.
      if (event.tier === 2 && !event.rehearsal && !event.adjustment) {
        const headers = BL.chain.snapshot.headers;
        if (headers[0]?.height === event.height && headers[0].difficulty && headers[1]?.difficulty)
          event.adjustment = Math.sign(headers[0].difficulty - headers[1].difficulty);
      }
      event.age = age;
      event.calm = reduced.matches;
      const light = ease(age / 3) * ease((30-age)/7);
      event.power = light * (event.calm ? .46 : .83 + .17*Math.cos((age-15)*.54));
      const show = visible && !!caption && age >= 0 && (age < 6 || event.rehearsal);
      if (show !== showing) {
        showing = show; tag.hidden = !show;
        if (show) { tag.textContent = caption; tag.dataset.tier = event.tier; }
      }
    };
    const rehearse = (height, now, direction) => {
      if (Number.isSafeInteger(height) && height > 0 && (event.epoch === -Infinity || event.rehearsal)) begin(height, now, true,
        direction === "down" ? -1 : direction === "up" ? 1 : 0);
    };
    return Object.assign(event, { sample, announce, clear, rehearse });
  };
  BL.worldPulse = { create };
})();
