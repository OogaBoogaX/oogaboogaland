// Private renewals only. The caller must bind both sends to one operation.
// A refusal wins just like a success. Losing a reply cannot buy extra time.
export function copyOnce(send, until, onCopy) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    let timer, done = false, copied = false;
    function finish(ok, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (ok) resolve(value);
      else reject(value);
    }
    function expired() {
      const now = Date.now();
      if (now >= start && now < until) return false;
      finish(false, new Error("Renewal deadline"));
      return true;
    }
    async function dispatch(copy) {
      try {
        if (copy) onCopy();
        const value = await send(copy);
        if (!done && !expired()) finish(true, value);
      } catch (error) { finish(false, error); }
    }
    function check() {
      if (done || expired()) return;
      if (!copied && Date.now() >= start + 1000) {
        copied = true;
        dispatch(true);
      }
      if (!done) timer = setTimeout(check, (copied ? until : Math.min(until, start + 1000)) - Date.now());
    }
    if (!expired()) {
      dispatch(false);
      check();
    }
  });
}
