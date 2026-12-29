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
  // Size input and selection separately. Quiet poses still need reads,
  // and the crossing fixture changes ownership during its longer hold.
  // With real sockets a 75 ms final-pose poll can separate updates
  // that the single-process rehearsal grouped into one 100 ms tick.
  const [input, selection] = spec.layout === "cross" ? [48, 144] :
    spec.players < 64 ? [18, 80] : spec.players === 64 ? [28, 96] :
    spec.players === 80 ? [34, 112] : [40, 128];
  // Only generators with admitted sockets produce inputs. For a hold
  // budget an extra 50 seconds of movement for approach and teardown.
  // Crossing also needs capacity to replace ownership during transfers.
  const inputSeconds = spec.layout === "cross" ? seconds : spec.minutes * 60 + 50;
  const batches = 128 * Math.ceil(inputSeconds * input / 128);
  const picks = 128 * Math.ceil(seconds * selection / 128);
  return { seconds, homes, batches, picks };
}
