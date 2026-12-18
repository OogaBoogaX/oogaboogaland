// One fixed manifest for preflight, local rehearsal and private operators.
// A short rehearsal only tests wiring. It never counts as a sustained layout.
export function phaseCases() {
  const cases = [];
  const add = (players, layout, inspect = false, minutes = 15) => {
    const id = players + "-" + layout + (inspect ? "-inspect" : "");
    cases.push({ id, players, layout, inspect, minutes, seed: 1482, radius: layout === "distributed" || layout === "two-homes" ? 14 : 5,
      machines: Math.ceil(players / 16), receivers: players <= 16 ? 4 : players <= 32 ? 8 : 16 });
  };
  for (const n of [16, 32]) for (const layout of ["distributed", "packed"])
    for (const inspect of [false, true]) add(n, layout, inspect);
  add(64, "two-homes");
  add(64, "two-owners");
  for (const n of [48, 64, 80, 100]) for (const layout of ["distributed", "packed"]) add(n, layout);
  add(100, "cross", false, 30);
  return cases;
}

export function phaseCase(id) {
  const result = phaseCases().find(item => item.id === id);
  if (!result) throw new Error("Unknown Phase B case");
  return result;
}

// The private Room burns durable blocks before dispatch. The maximum
// counts lost replies and discarded capacity on a cold wake.
export function phaseLimits(spec) {
  const seconds = spec.minutes * 60 + 120;
  const homes = spec.layout === "two-homes" ? 2 : Math.max(2, Math.ceil(spec.players / 28));
  // The largest measured cohorts regularly exceed 24 batches per home
  // per second as assignments spread across independent movement owners.
  const rate = spec.players < 64 ? 24 : spec.players === 64 ? 36 : 48;
  const batches = 128 * Math.ceil(seconds * rate / 128);
  const picks = 128 * Math.ceil(seconds * Math.max(48, rate * 2) / 128);
  return { seconds, homes, batches, picks };
}
