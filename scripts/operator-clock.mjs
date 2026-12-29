// One clock for every stamp the Phase B operator makes: windows, cost readings, deadlines and
// the ledger. The private services compare those with their own time, and the Mac's is not good
// enough for it. Its time daemon can pair the quickest of three network readings with the end of
// the last one, which sets the clock late by the time in between, and it steps the clock while a
// case runs. Read the services' time once instead, and count on from there.

// Milliseconds on the machine's own counter. Every process on it reads the same one, and it
// never steps.
export const counter = () => Number(process.hrtime.bigint()) / 1e6;

// A reading is { sent, at, received }: the counter before the question and after the answer, and
// the whole millisecond the service gave in between. Its time had reached `at` when the answer
// arrived and was short of `at + 1` when the question left. `ahead` is the most to add to the
// counter without ever leading a service, `slack` the most that can fall short.
export function calibrate(readings) {
  if (!Array.isArray(readings) || readings.length < 6 || !readings.every(r => Number.isFinite(r?.sent) &&
      Number.isSafeInteger(r.at) && Number.isFinite(r.received) && r.received >= r.sent))
    throw new Error("Missing clock readings");
  const ahead = Math.max(...readings.map(r => r.at - r.received));
  const slack = Math.min(...readings.map(r => r.at + 1 - r.sent)) - ahead;
  if (slack <= 0) throw new Error("Contradicting clock readings");
  return { ahead, slack, taken: Math.max(...readings.map(r => r.received)) };
}

// Replace Date.now in this process, before its first stamp and never during a case. Another
// process can take the readings and hand the result on. One set serves one case, from the start
// gate, which judges this clock, to the cold checks after it: under an hour, in which a Mac's
// counter gains or loses some 30 ms.
export function follow({ ahead, taken }, clock = Date, count = counter) {
  const now = () => Math.floor(ahead + count()), age = count() - taken;
  if (!(age >= 0 && age <= 3600000 && Math.abs(now() - clock.now()) <= 5000)) throw new Error("Unusable clock reading");
  clock.now = now;
}
