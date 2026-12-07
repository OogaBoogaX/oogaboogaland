// Independent local verification. Does not contact the relay or load code from a record.
import { readFileSync, statSync } from "node:fs";
import { loadProtocol } from "./load.mjs";

try {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: node server/poker/verify.mjs hand.json");
  if (statSync(path).size > 12 * 1024 * 1024) throw new Error("Record exceeds the size limit");
  const record = JSON.parse(readFileSync(path, "utf8"));
  if (record?.kind === "blind" && record.v === 1 && !Object.hasOwn(record, "protocol")) {
    const BL = loadProtocol({ hostedBlind: true }), checked = await BL.pokerBlindSeat.verify(record);
    if (!checked.ok) throw new Error(checked.problems.join(", "));
    const reportedGoneSeats = record.events.filter(e => e.k === "gone").map(e => e.seat);
    if (reportedGoneSeats.some(seat => !record.context.roster.some(([n]) => n === seat))) throw new Error("Departure marker names an unknown seat");
    process.stdout.write(JSON.stringify({ kind: "blind", root: record.root, cardsOpenedPublicly: checked.opened,
      reportedGoneSeats, note: "Verified public card openings against the agreed deck. Departures (zero-based seat numbers), betting actions and settlement are unsigned table reports." }, null, 2) + "\n");
  } else {
    const match = await loadProtocol().pokerMatch.replay(record), state = match.state();
    process.stdout.write(JSON.stringify({ protocol: record.protocol, root: record.root, status: state.phase,
      complete: state.phase === "complete", shuffleContributions: state.shuffleAt, players: state.context.members.length,
      cardsOpenedPublicly: state.state.board.filter(Number.isInteger).length + state.state.seats.reduce((n, s) => n + (s?.cards.filter(Number.isInteger).length || 0), 0),
      result: state.state.result, note: "Checks this transcript, not entropy quality, client delivery, collusion, or starting account balances. Experimental, unaudited protocol." }, null, 2) + "\n");
    if (state.phase !== "complete") process.exitCode = 2;
  }
} catch (error) { process.stderr.write("Verification failed: " + error.message + "\n"); process.exitCode = 1; }
