// A call can spend seconds on its way to an object while one made later gets through at once. In series 60
// that ended test 14. Ask for the same thing again on a fresh stub while there is time. The first answer
// decides. Only for what acts once, however often and in whatever order it arrives.

// The most calls one request may add, over all the objects it asks.
export const MOST = 10;
export const PARTS = ["controller", "guard", "directory", "home", "machine"];
// A tick that renews took up to 0.9 seconds by itself. Hardly any other call took half a second.
const pause = part => part === "machine" ? 1000 : 500;

// `work` gets the function to ask with. `until` is the operator's own deadline, the same for both of its sends.
// Nothing leaves in its last half second, nor after an answer that ends the run, nor once `work` is done.
export async function freshCalls(until, again, ending, work) {
  let left = MOST;
  const ask = (part, send) => new Promise((resolve, reject) => {
    let timer, open = true;
    function settle(end, value) {
      if (open && end === resolve && ending[part](value)) left = 0;
      open = false;
      clearTimeout(timer);
      end(value);
    }
    function dispatch() {
      Promise.resolve().then(send).then(answer => settle(resolve, answer), error => settle(reject, error));
      timer = setTimeout(repeat, pause(part));
    }
    function repeat() {
      if (!left || Date.now() > until - 500) return;
      left--;
      again[part]++;
      dispatch();
    }
    dispatch();
  });
  try { return await work(ask); }
  finally { left = 0; }
}
