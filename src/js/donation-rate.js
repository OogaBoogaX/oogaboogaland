// Live estimates only. The server prices receipts independently. Visible kiosks, the Bananas
// panel and the pile share one chain subscription. Only a price observation refreshes the
// estimate. A block or fee update can arrive while the price has gone quiet.
(() => {
  "use strict";
  const BL = window.BL;
  const listeners = new Set();
  let users = 0, unsubscribe = null, timer = 0, rate = null, off = false;
  // A first watch can restore an older chain reading than the server has already sent.
  const current = () => {
    const saved = BL.donations.state.tally?.rate;
    return rate && (!saved || rate.at >= saved.at) ? rate : saved || null;
  };
  const emit = () => { for (const listener of listeners) listener(); };
  const expire = () => {
    if (!rate || rate.stale) return;
    rate.stale = true;
    rate.live = false;
    emit();
  };
  const update = ({ priceUsd, priceAt, priceSource }) => {
    // Restored prices have no observation time. Leave the server's tally available instead.
    const now = Date.now();
    if (!(priceAt > 0 && priceAt <= now && priceUsd > 0 && priceUsd < 1e12)) return;
    const cents = Math.round(priceUsd * 100);
    if (!cents) return;
    const remaining = BL.chain.PRICE_STALE_MS - (now - priceAt), stale = remaining <= 0;
    const source = priceSource === "coinbase live" ? "coinbase" : priceSource;
    if (rate && rate.at === priceAt && rate.usdPerBtc === cents / 100 && rate.source === source && rate.stale === stale) return;
    window.clearTimeout(timer);
    timer = stale ? 0 : window.setTimeout(expire, remaining);
    rate = { usdPerBtc: cents / 100, satsPerBanana: 1e10 / cents, at: priceAt, stale, live: !stale, source };
    emit();
  };
  const pause = () => {
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    window.clearTimeout(timer); timer = 0;
    expire();
  };
  const visibility = () => {
    if (document.hidden) return pause();
    if (!unsubscribe) unsubscribe = BL.chain.subscribe(update);
    update(BL.chain.snapshot);
  };
  const release = () => {
    document.removeEventListener("visibilitychange", visibility);
    pause();
  };
  const watch = (onRate) => {
    if (++users === 1 && !off) {
      document.addEventListener("visibilitychange", visibility);
      visibility();
    }
    const listener = typeof onRate === "function" ? () => onRate(current()) : null;
    if (listener) { listeners.add(listener); listener(); }
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      if (listener) listeners.delete(listener);
      if (--users === 0) release();
    };
  };
  // The director disables these estimates under nosim and rate=0. The chain belongs to the page.
  const stop = () => { off = true; release(); };
  BL.donationRate = { watch, stop, get current() { return current(); } };
})();
