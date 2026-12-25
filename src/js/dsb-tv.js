// One bounded station snapshot and one replaceable screen mesh per DSB visit.
// Now playing and history are asked for only while the scene says the screen is seen or the TV is open (#261),
// at most every POLL_MS. An outstanding song request outlives the dialog: its payment checks run until the song is
// queued or the 15 minutes run out, and the TV reopens on it; only the Close invoice button or leaving DSB cancels it.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const SITE = "https://noderunnersradio.com", JUKEBOX = SITE + "/?jukebox", POLL_MS = 15000;
  const clean = (value) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 160) : "";
  const track = (value) => ({ title: clean(value && value.title), artist: clean(value && value.artist) });
  const label = (item) => [item.artist, item.title].filter(Boolean).join(" - ") || "Untitled track";
  const station = value => {
    if (!value || !value.now_playing || typeof value.now_playing !== "object") throw new Error("No song information");
    return { song: track(value.now_playing), note: clean(value.now_playing.note), queue: Array.isArray(value.queue) ? value.queue.slice(0, 8).map(track) : [] };
  };
  const results = value => {
    if (!value || !Array.isArray(value.results)) throw new Error("The station returned no song list.");
    return value.results.slice(0, 12).filter(item => item && (item.source === "library" || item.source === "wavlake") && clean(item.title)).map(item => ({...track(item),source:item.source,guid:clean(item.guid),sats:Number.isFinite(item.sats)&&item.sats>0?item.sats:0}));
  };
  const validInvoice = value => {
    if (!value || typeof value.bolt11 !== "string" || !Number.isFinite(value.sats) || value.sats <= 0 || typeof value.payment_hash !== "string" || !/^[0-9a-f]{64}$/i.test(value.payment_hash)) return false;
    const invoice=value.bolt11;
    if(invoice.length<120||invoice.length>2331||invoice!==invoice.toLowerCase())return false;
    const match=/^(lnbc([0-9]+)([munp]?))1([023456789acdefghjklmnpqrstuvwxyz]+)$/.exec(invoice);
    if(!match)return false;
    const units={"":1e8,m:1e5,u:100,n:.1,p:.0001};
    if(Math.abs(Number(match[2])*units[match[3]]-value.sats)>.000001)return false;
    const alphabet="qpzry9x8gf2tvdw0s3jn54khce6mua7l",generators=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];let chk=1;
    const feed=n=>{const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^n;for(let i=0;i<5;i++)if((top>>>i)&1)chk^=generators[i];};
    for(const c of match[1])feed(c.charCodeAt(0)>>>5);feed(0);for(const c of match[1])feed(c.charCodeAt(0)&31);
    for(const c of match[4]){const n=alphabet.indexOf(c);if(n<0)return false;feed(n);}
    return chk===1;
  };
  // Bitmap text uses the shared alphabet, but live strings never enter the mesh cache.
  const screenGeometry = (lines) => {
    const geo = { verts: [], faces: [], lines: [], castShadow: false };
    const glyphs = BL.hubModels.SIGN_GLYPHS;
    const rect = (x,y,w,h,color) => {
      const n=geo.verts.length/3;
      geo.verts.push(x,y,0, x+w,y,0, x+w,y+h,0, x,y+h,0);
      geo.faces.push({i:[n,n+1,n+2,n+3],color,emissive:.85});
    };
    // The face is 5.35 x 2.1 m. Keep the title large, centre the lettering
    // and show an ellipsis when the full name needs the playlist.
    const teal=[73,235,222],gold=[255,212,65],white=[232,243,223],rose=[255,107,137];
    const row=(text,y,size,color,limit)=>{
      let value=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
      if(value.length>limit)value=value.slice(0,limit-3).trimEnd()+"...";
      const cell=Math.min(size,5.52/(value.length*4-1));
      for(let i=0;i<value.length;i++){
        if(value[i]===" ")continue;
        const glyph=glyphs[value[i]]||glyphs["?"],sx=3/glyph[0].length;
        for(let v=0;v<5;v++)for(let u=0;u<glyph[v].length;u++)if(glyph[v][u]==="1"){
          rect((i*4+u*sx-(value.length*4-1)*.5)*cell,y+(2-v)*cell*1.2,cell*sx*.91,cell*1.09,color);
        }
      }
    };
    row(lines[0],1.12,.049,teal,22);
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const h=[.095,.21,.32,.16,.09][i];
      rect(side*(2.15+.117*i)-.034,1.15-h/2,.068,h,i<2?rose:gold);
    }
    row(lines[1],.51,.107,gold,24);
    row(lines[2],-.126,.064,white,26);
    rect(-2.7,-.49,5.4,.022,[66,131,139]);
    row(lines[3],-.87,.056,teal,25);
    return geo;
  };
  const create = (screen, renderer, { play = () => {}, radioStatus = () => "", onTrack, onOpen: notify = () => {} } = {}) => {
    const onOpen=on=>{BL.dsbMenuShell.present(dialog,on);notify(on);};
    const dialog = document.getElementById("dsb-tv"), channel = document.getElementById("dsb-tv-channel"), closeButton = document.getElementById("dsb-tv-close");
    const el = (id) => document.getElementById("dsb-tv-" + id);
    let streamStatus = radioStatus(), returnFocus = null;
    let fresh = false, disposed = false, timer = 0, watchdog = 0, controller = null, key = "", lastGood = false, seen = false, polledAt = -Infinity;
    let song = { title: "Waiting for song info", artist: "" }, queue = [], history = [], note = "", status = "Connecting to the station";
    // A payment or queue entry is not a play. Keep the identity across retries
    // and wait for live audio if the station snapshot beats the player to air.
    let playKey="",announced="",requested=false,requestUntil=0;
    const list = (node, entries, empty) => {
      node.replaceChildren();
      if(!entries.length){
        const li=document.createElement("li");li.className="empty";li.textContent=empty;node.appendChild(li);
      }
      for(const item of entries){
        const li=document.createElement("li"),title=document.createElement("strong"),artist=document.createElement("span");
        title.textContent=item.title||"Untitled track";artist.textContent=item.artist;
        li.append(title,artist);node.appendChild(li);
      }
    };
    const render = () => {
      const local=streamStatus.startsWith("Radio offline"),live=streamStatus.startsWith("LIVE");
      if(live&&fresh&&playKey!==announced){
        if(requested||announced)onTrack?.(requested);
        announced=playKey;
      }
      const signal=local?"LOCAL LOOP":!fresh&&lastGood?"LAST STATION INFO":live&&fresh?(requested?"LIVE - REQUEST":"LIVE  -  NOW PLAYING"):live?"LIVE RADIO":fresh?"ON THE STATION":"TUNING IN";
      el("signal").textContent=signal;
      el("play").hidden=live||streamStatus.startsWith("Connecting");
      el("play").textContent=local?"Retry radio":"Play radio";
      el("status").textContent=(live?"":streamStatus+" · ")+status;
      const title=local?"Harbor loop":song.title||"Untitled track",artist=local?"DSB Land":song.artist;
      el("song").textContent=title;el("artist").textContent=artist;el("note").textContent=local?"":note;
      list(el("queue"),queue,fresh?"No requests yet.":"Waiting for the station queue.");
      el("pick").hidden=!fresh||queue.length>0;
      list(el("history"),history,"No recent tracks available.");
      const lines=[signal,title,artist,local?"RADIO OFFLINE":fresh&&queue.length?"NEXT - "+(queue[0].title||queue[0].artist||"UNTITLED"):"REQUEST A SONG ON DSB TV"], nextKey=lines.join("\n");
      if (key !== nextKey) { key = nextKey; const old = screen.geometry; screen.geometry = screenGeometry(lines); if (old) renderer.releaseGeometry(old); }
    };
    const poll = async () => {
      timer = 0;
      if (disposed || controller || document.hidden || !(seen || dialog.open)) return;
      polledAt = performance.now(); controller = new AbortController(); const request = controller;
      watchdog = setTimeout(() => request.abort(), 10000);
      try {
        const read = async (path) => { const response = await fetch(SITE + path, { signal: request.signal, cache: "no-store", credentials: "omit" }); if (!response.ok) throw new Error("Station unavailable"); return response.json(); };
        const results = await Promise.allSettled([read("/api/nowplaying"), read("/api/history?n=6")]);
        if (disposed) return;
        const now = results[0];
        if (now.status !== "fulfilled") throw new Error("No song information");
        const next=station(now.value);
        const current=now.value.now_playing;
        requested=current.requested===true;
        // Bound a request even if the visitor turns away and polling pauses.
        const remaining=current.started+current.duration_s-now.value.server_time;
        requestUntil=polledAt+Math.min(2*POLL_MS,Number.isFinite(remaining)?Math.max(0,remaining*1000):Infinity);
        playKey=JSON.stringify([next.song.artist,next.song.title,Number.isFinite(current.started)?current.started:null,requested]);
        ({song,note,queue}=next);
        const recent = results[1];
        if (recent.status === "fulfilled" && recent.value && Array.isArray(recent.value.history)) {
          history = recent.value.history.slice(0, 6).map(track);
          // The station includes the current play at the head of its history.
          if(history.length&&history[0].title===song.title&&history[0].artist===song.artist)history.shift();
        }
        fresh = lastGood = true; status = recent.status === "fulfilled" ? "Playlist updates every 15 seconds while you watch." : "Recently played is temporarily unavailable.";
      } catch { fresh=false; if (!disposed) status = lastGood ? "Station info offline - showing last received tracks; retrying" : "Station info unavailable - retrying. The official jukebox is still available."; }
      finally { clearTimeout(watchdog); watchdog = 0; controller = null; if (!disposed) render(); }
    };
    const requests = new Map(); let searchBusy = false, paymentTimer = 0, paymentEpoch = 0, invoice = "", searchResults = [];
    const request = async (path, options = {}, kind = "search") => {
      if(disposed)throw new Error("TV closed");
      const abort = new AbortController(); requests.set(abort,kind); const timeout = setTimeout(() => abort.abort(), 10000);
      try { const r = await fetch(SITE + path, { ...options, signal: abort.signal, credentials: "omit", cache: "no-store" }); const value = await r.json(); if (!r.ok) throw new Error(clean(value.error) || "The station could not complete this request."); return value; }
      finally { clearTimeout(timeout); requests.delete(abort); }
    };
    const cancelInvoice = () => { paymentEpoch++; clearTimeout(paymentTimer); paymentTimer=0; for(const [abort,kind] of requests)if(kind==="payment")abort.abort(); invoice = ""; el("invoice").hidden = true; el("invoice-text").value = ""; el("wallet").removeAttribute("href"); };
    const checkPayment = async (hash, epoch, until) => {
      if (disposed || epoch !== paymentEpoch) return;
      if (Date.now() >= until) { el("payment-status").textContent = "Invoice monitoring expired. Check your wallet or the official jukebox before requesting again."; return; }
      try {
        const result = await request("/api/play/status?payment_hash=" + encodeURIComponent(hash),{},"payment");
        if (disposed || epoch !== paymentEpoch) return;
        if (typeof result.paid !== "boolean" || typeof result.queued !== "boolean") throw new Error("Invalid payment status");
        if (result.paid === true && result.queued === true) { el("payment-status").textContent = "Payment confirmed - your song is queued!"; return; }
        el("payment-status").textContent = result.paid ? "Payment received - waiting for the station to queue your song." : "Waiting for payment in your Lightning wallet.";
      } catch { if (!disposed && epoch === paymentEpoch) el("payment-status").textContent = "Payment status unavailable. Retrying; do not pay twice."; }
      if (!disposed && epoch === paymentEpoch) paymentTimer = setTimeout(() => {paymentTimer=0;checkPayment(hash, epoch, until);}, 5000);
    };
    const requestSong = async (item, button) => {
      if (searchBusy || invoice || disposed) return;
      searchBusy = true; button.disabled = true; el("request-status").textContent = "Asking Noderunners for a Lightning invoice...";
      const epoch = ++paymentEpoch;
      try {
        const body = new URLSearchParams({ artist: item.artist, title: item.title, source: item.source }); if (item.guid) body.set("guid", item.guid);
        const result = await request("/api/play", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() },"payment");
        if (disposed || epoch !== paymentEpoch) return;
        if (!validInvoice(result)) throw new Error("The station returned an invalid invoice. Use its official jukebox.");
        BL.qr.drawTo(el("invoice-qr"), result.bolt11); invoice = result.bolt11;
        el("invoice-text").value = invoice; el("wallet").href = "lightning:" + invoice; el("price").textContent = result.sats + " sats - Noderunners Radio";
        el("selected").textContent = label(item); el("invoice").hidden = false; el("request-status").textContent = "Scan the invoice or open your wallet to pay. No payment is made automatically.";
        el("payment-status").textContent = "Waiting for payment in your Lightning wallet."; el("invoice").scrollIntoView({ block: "nearest" });
        const until=Date.now()+15*60000;
        paymentTimer = setTimeout(() => {paymentTimer=0;checkPayment(result.payment_hash, epoch, until);}, 5000);
      } catch (error) { if (!disposed && epoch===paymentEpoch) el("request-status").textContent = error.message || "Request unavailable. Try the official jukebox."; }
      finally { searchBusy = false; if (!disposed) button.disabled = false; }
    };
    const search = async () => {
      const query = clean(el("query").value).slice(0,100); if (!query || searchBusy || disposed) return;
      if (invoice) { el("request-status").textContent = "Close the current invoice before selecting another song."; return; }
      searchBusy = true; el("search").disabled = true; el("request-status").textContent = "Searching the station...";
      try {
        const result = await request("/api/search?q=" + encodeURIComponent(query) + "&src=all&limit=12&offset=0"); if (disposed) return;
        searchResults = results(result);
        el("results").replaceChildren();
        for (let i = 0; i < searchResults.length; i++) { const item = searchResults[i], row = document.createElement("div"), name = document.createElement("span"), button = document.createElement("button"); name.textContent = label(item); button.type = "button"; button.dataset.song = String(i); button.textContent = item.sats ? "Request - " + item.sats + " sats" : "Get invoice"; row.append(name, button); el("results").appendChild(row); }
        el("request-status").textContent = searchResults.length ? "Choose a song to generate its payment QR. Final price appears on the invoice." : "No songs found. Try another artist or title.";
      } catch (error) { if (!disposed) el("request-status").textContent = error.message || "Search unavailable. Try the official jukebox."; }
      finally { searchBusy = false; if (!disposed) el("search").disabled = false; }
    };
    const resultClick = (event) => { const button = event.target.closest("button[data-song]"); if (button && el("results").contains(button)) requestSong(searchResults[Number(button.dataset.song)], button); };
    const queryKey = (event) => { if (event.key === "Enter") { event.preventDefault(); search(); } };
    const copy = async () => { const epoch=paymentEpoch;if(!invoice)return;try { await navigator.clipboard.writeText(invoice); if (!disposed&&epoch===paymentEpoch) el("payment-status").textContent = "Invoice copied. Pay it in your Lightning wallet."; } catch { if (!disposed&&epoch===paymentEpoch) { el("invoice-text").focus(); el("invoice-text").select(); el("payment-status").textContent = "Invoice selected - copy it into your wallet."; } } };
    el("search").addEventListener("click", search); el("query").addEventListener("keydown", queryKey); el("results").addEventListener("click", resultClick); el("copy").addEventListener("click", copy); el("cancel-invoice").addEventListener("click", cancelInvoice);
    el("query").value = ""; el("request-status").textContent = "Search for a song to request it with sats."; el("search").disabled = false; cancelInvoice();
    let route="main";
    const showRoute = name => {
      route=name;dialog.scrollTop=0;
      for(const id of ["main","radio","request"]){
        const button=el(id+"-route");
        if(id===(name==="jukebox"?"request":name))button.setAttribute("aria-current","page");
        else button.removeAttribute("aria-current");
      }
      el("lists").hidden=name==="jukebox";
    };
    const back = () => { showRoute("main"); channel.setAttribute("aria-expanded", "false"); el("radio").hidden = true; el("welcome").hidden = false; el("menu").hidden = false; channel.focus(); };
    const select = () => { showRoute("radio"); el("menu").hidden = true; channel.setAttribute("aria-expanded", "true"); el("radio").hidden = false; el("welcome").hidden = true; el("radio-route").focus(); };
    const jukebox=()=>{select();showRoute("jukebox");el("query").focus();el("query").scrollIntoView({block:"nearest"});};
    const close = () => { if (dialog.open) {dialog.close();onOpen(false);if(returnFocus?.isConnected)returnFocus.focus();} };
    const keydown = (event) => { event.stopPropagation();if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } };
    const cancel = (event) => { event.preventDefault(); close(); };
    el("pick").addEventListener("click",jukebox);
    el("play").addEventListener("click", play);el("request-route").addEventListener("click",jukebox);el("radio-route").addEventListener("click",select);el("main-route").addEventListener("click",back);
    el("back").addEventListener("click", back); channel.addEventListener("click", select); closeButton.addEventListener("click", close); dialog.addEventListener("cancel", cancel); dialog.addEventListener("keydown", keydown);
    BL.qr.drawTo(el("qr"), JUKEBOX);
    render();
    return {
      open: (initial="main") => { if (disposed || dialog.open) return;showRoute("main"); channel.setAttribute("aria-expanded", "false"); el("radio").hidden = true; el("welcome").hidden = false; el("menu").hidden = false; returnFocus=document.activeElement;dialog.showModal();onOpen(true);closeButton.focus();if(initial==="radio")select();if(initial==="jukebox"||invoice){jukebox();if(invoice)el("invoice").scrollIntoView({block:"nearest"});} },
      close,
      // Each frame: whether the scene sees the screen. A poll is due POLL_MS after the last one began, and only while wanted.
      update:(inView=false)=>{const next=radioStatus();if(next!==streamStatus){streamStatus=next;render();}seen=inView;if(!disposed&&!timer&&!controller&&(seen||dialog.open)&&!document.hidden)timer=setTimeout(poll,Math.max(0,polledAt+POLL_MS-performance.now()));},
      get stats(){return {disposed,route,timers:Number(!!timer)+Number(!!watchdog)+Number(!!paymentTimer),requests:requests.size,invoice:!!invoice,paymentEpoch};},
      get requested(){return fresh&&requested&&streamStatus.startsWith("LIVE")&&performance.now()<requestUntil;},
      get isOpen() { return dialog.open; },
      get status() { return status; },
      dispose: () => { disposed = true; close();el("pick").removeEventListener("click",jukebox);el("request-route").removeEventListener("click",jukebox);el("radio-route").removeEventListener("click",select);el("main-route").removeEventListener("click",back); cancelInvoice(); for (const abort of requests.keys()) abort.abort(); requests.clear(); el("play").removeEventListener("click",play); el("search").removeEventListener("click", search); el("query").removeEventListener("keydown", queryKey); el("results").removeEventListener("click", resultClick); el("copy").removeEventListener("click", copy); el("cancel-invoice").removeEventListener("click", cancelInvoice); el("results").replaceChildren(); searchResults.length = 0; clearTimeout(timer); clearTimeout(watchdog);timer=watchdog=0; if (controller) controller.abort(); el("back").removeEventListener("click", back); channel.removeEventListener("click", select); closeButton.removeEventListener("click", close); dialog.removeEventListener("cancel", cancel); dialog.removeEventListener("keydown", keydown); if (screen.geometry) renderer.releaseGeometry(screen.geometry); screen.geometry = null; el("queue").replaceChildren(); el("history").replaceChildren(); }
    };
  };
  BL.dsbTv = { create, clean, station, results, validInvoice };
})();
