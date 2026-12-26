// The voice supervisor's side of a step the operator may send twice. The
// operator numbers its steps from one. A repeat joins the running step or reads
// its answer, so no speaker, sample or renewal happens twice. A number that is
// over does nothing. Kept in memory: a new supervisor refuses an old number.
export function orderedSteps(perform) {
  let last = { ordinal: 0 };
  return (ordinal, action, config) => {
    if (ordinal === last.ordinal && action === last.action) return last.reply;
    if (ordinal < last.ordinal) return { ordinal, stale: true };
    if (ordinal !== last.ordinal + 1) return null;
    last = { ordinal, action, reply: perform(action, config) };
    return last.reply;
  };
}
