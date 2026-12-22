// Isolated generator only. Synthetic tones exercise WebRTC without microphone,
// audible playback, recording or a public signaling endpoint. The private broker must
// independently enforce the lease, publisher and listener roster and run fence.
import { syllables } from "./syllables.js";
import { BATCH } from "./matrix.js";
// Put each isolated matrix marker halfway between its two analyser
// bins. This keeps the one-bin allowance symmetric and leaves at least
// one rejected bin between any two publishers.
const fftSize = 8192, sampleRate = 48000, stepHz = sampleRate / fftSize;
function hz(slot, matrix) {
  const target = 300 + slot * 20;
  return matrix ? (Math.floor(target / stepHz) + .5) * stepHz : target;
}

export async function fixtureMedia(lease, meter, slot, { publish, listen, reserve, broker, speech = false, continuous = false }) {
  const matrix = broker?.protocol === "isolated-sfu-v1";
  if (typeof continuous !== "boolean" || continuous && !matrix ||
      typeof speech !== "boolean" || typeof publish !== "boolean" || !Number.isInteger(slot) || !Array.isArray(listen) ||
      listen.length > (matrix ? 199 : 64) || !publish && !listen.length || new Set(listen).size !== listen.length ||
      listen.some(n => !Number.isInteger(n) || n < 0 || n >= 200 || n === slot) ||
      broker?.environment !== "crowd-staging" || (matrix ? typeof broker.begin !== "function" : typeof broker.answer !== "function") ||
      typeof broker.close !== "function" || !Number.isSafeInteger(reserve?.micros) || reserve.micros <= 0 ||
      !meter.take(slot, publish, reserve)) return null;
  const { run, machine } = lease;
  let { serial, until } = lease, { signal } = meter;
  let deadline = Math.min(until, meter.deadline ?? until);
  const key = { run, machine, serial, slot, ...(matrix ? { until } : {}) }, wanted = listen.slice(), receivers = new Map();
  const peers = [], sinks = [];
  const byTrack = new Map();
  let audio, source, gain, output, track, phrase, sent = false, stopped = false, cancel;
  let rotation, prepared = false;
  const ended = new Promise(resolve => { cancel = resolve; });

  function close() {
    if (stopped) return;
    stopped = true;
    clearTimeout(rotation);
    signal.removeEventListener("abort", close);
    cancel(null);
    for (const peer of peers) {
      peer.ontrack = peer.onconnectionstatechange = peer.onicegatheringstatechange = null;
      peer.close();
    }
    for (const sink of sinks) {
      sink.pause();
      sink.srcObject = null;
    }
    sinks.length = 0;
    track?.stop();
    phrase?.stop();
    source?.disconnect();
    gain?.disconnect();
    output?.disconnect();
    for (const entry of receivers.values()) if (entry.track) {
      entry.track.stop();
      entry.node?.disconnect();
      entry.analyser?.disconnect();
    }
    receivers.clear();
    byTrack.clear();
    if (audio) audio.close().catch(() => {});
    // Include the serial. Closing a delayed response may never touch a
    // subsequent lease. The independent cleanup check verifies remote loss.
    if (sent) Promise.resolve().then(() => broker.close(key)).catch(() => {});
  }

  function live() {
    if (stopped || !prepared && signal.aborted || Date.now() >= deadline) { close(); return false; }
    return true;
  }
  function sample(speaking) {
    if (!live()) return null;
    if (speaking !== undefined && (!Array.isArray(speaking) || speaking.length > wanted.length)) return null;
    const active = speaking === undefined ? null : new Set(speaking);
    if (active && (active.size !== speaking.length ||
        speaking.some(slot => !wanted.includes(slot)))) return null;
    let received = 0, matching = 0, unexpected = 0, wrong = 0, wrongBand;
    for (const r of receivers.values()) if (r.track?.readyState === "live" && !r.track.muted) {
      received++;
      r.analyser.getFloatFrequencyData(r.bins);
      let peak = 0;
      for (let i = 1; i < r.bins.length; i++) if (r.bins[i] > r.bins[peak]) peak = i;
      const step = audio.sampleRate / r.analyser.fftSize;
      if (!Number.isFinite(r.bins[peak]) || r.bins[peak] < -60) continue;
      if (active && !active.has(r.slot)) unexpected++;
      else if (Math.abs(peak * step - hz(r.slot, matrix)) <= step) matching++;
      else {
        wrong++;
        // Phase B alternates two publishers. Only classify a failed peak.
        // No peak, level or source number leaves the browser.
        if (continuous && active?.size === 1 && r.slot < 2) {
          const other = hz(1 - r.slot, matrix);
          wrongBand = Math.abs(peak * step - other) <= step ? "publisher" :
            Math.abs(peak * step - hz(r.slot, matrix)) <= 2 * step ? "near" : "other";
        }
      }
    }
    if (active) return { expected: active.size, matching, wrong, unexpected, missing: active.size - matching - wrong,
      received, mutedOrAbsent: wanted.length - received, ...(wrongBand ? { wrongBand } : {}) };
    return { expected: wanted.length, received, matching, publishing: !!track?.enabled };
  }

  // Classify only an already failed Phase B sample. The other track may
  // still have fresh packets. Never send track IDs or timestamps to the host.
  const rtpBytes = (row, speaking) => {
    if (!continuous || row?.missing !== 1 || row.expected !== 1) return readRtp(false);
    const expected = receivers.get(speaking[0]), track = expected?.track;
    row.missingKind = track?.readyState !== "live" || track.muted ? "track" :
      audio.state && audio.state !== "running" ? "context" : "unknown";
    return readRtp(false, row, expected);
  };
  // Only admission can wait for a first packet. A missing row at sample
  // time still fails immediately, and malformed counters always fail.
  async function readRtp(starting, sample, expectedTrack) {
    if (!live()) return null;
    let bytes = 0, tracks = 0, empty = false;
    for (const peer of peers) {
      const stats = await peer.getStats();
      if (!live()) return null;
      for (const row of stats.values()) {
        if (row.type !== "inbound-rtp" || (row.kind || row.mediaType) !== "audio") continue;
        if (!Number.isSafeInteger(row.bytesReceived) || row.bytesReceived < 0 ||
            !Number.isSafeInteger(row.headerBytesReceived) || row.headerBytesReceived < 0) return null;
        if (!row.bytesReceived) empty = true;
        // A delayed sample command can arrive with the first fresh packet
        // after an outage. Compare concealment with the prior observation
        // on this track alone, including observations during quiet periods.
        const entry = !starting && byTrack.get(row.trackIdentifier);
        const previous = entry && entry.concealed;
        if (entry) entry.concealed = Number.isSafeInteger(row.concealedSamples) && row.concealedSamples >= 0 ?
          row.concealedSamples : undefined;
        if (entry && entry === expectedTrack && sample.missingKind === "unknown" &&
            Number.isFinite(row.timestamp) && Number.isFinite(row.lastPacketReceivedTimestamp) &&
            row.timestamp >= row.lastPacketReceivedTimestamp) {
          // One analyser span separates a recent packet from a gap.
          // No category can turn silence into an accepted signal.
          sample.missingKind = row.timestamp - row.lastPacketReceivedTimestamp >= fftSize * 1000 / audio.sampleRate ?
            "gap" : entry.concealed - previous >= fftSize ? "late" : "recent";
        }
        bytes += row.bytesReceived + row.headerBytesReceived;
        tracks++;
      }
    }
    if (tracks > wanted.length || !Number.isSafeInteger(bytes)) return null;
    if (starting && (tracks < wanted.length || empty)) return undefined;
    return tracks === wanted.length ? bytes : null;
  }
  function makePeer(receiving = false) {
    const pc = new RTCPeerConnection(receiving && continuous ?
      { iceServers: [], iceCandidatePoolSize: 1, bundlePolicy: "max-bundle" } : { iceServers: [] });
    peers.push(pc);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") close();
    };
    return pc;
  }
  function listenFor(pc, lookup) {
    let sink;
    pc.ontrack = event => {
      const entry = lookup(event.transceiver);
      if (!live() || !entry || entry.track || event.track.kind !== "audio") {
        event.track.stop();
        close();
        return;
      }
      entry.track = event.track;
      if (continuous) byTrack.set(entry.track.id, entry);
      const stream = new MediaStream([event.track]);
      // Chrome can count packets without decoding any samples until a
      // media element pulls the peer's audio. One silent sink per batch,
      // independent of the per-track frequency analysers.
      if (!sink) {
        sink = new Audio();
        sinks.push(sink);
        sink.muted = true;
        sink.srcObject = new MediaStream([event.track]);
        sink.play().catch(close);
      } else sink.srcObject.addTrack(event.track);
      entry.node = audio.createMediaStreamSource(stream);
      entry.analyser = audio.createAnalyser();
      entry.analyser.fftSize = fftSize;
      entry.analyser.smoothingTimeConstant = 0;
      entry.bins = new Float32Array(entry.analyser.frequencyBinCount);
      entry.node.connect(entry.analyser);
    };
  }
  async function local(pc, description) {
    if (!live()) throw new Error();
    await pc.setLocalDescription(description);
    if (!live()) throw new Error();
    if (pc.iceGatheringState !== "complete") await Promise.race([ended, new Promise(resolve => {
      pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === "complete") resolve(); };
    })]);
    if (!live()) throw new Error();
    const sdp = pc.localDescription.sdp;
    if (!sdp || sdp.length > 131072) throw new Error();
    return sdp;
  }
  function check(reply) {
    if (!live() || reply?.run !== run || reply.slot !== slot || reply.machine !== machine || reply.serial !== serial ||
        matrix && reply.until !== until || typeof reply.sdp !== "string" || !reply.sdp || reply.sdp.length > 131072)
      throw new Error();
  }
  // Applying the publisher answer only starts the handshake. Do not let
  // another session subscribe until the publisher actually has a transport.
  async function advertise(pc) {
    if (pc.connectionState !== "connected") {
      let arrive;
      const connected = new Promise(resolve => { arrive = resolve; });
      const changed = () => { if (pc.connectionState === "connected") arrive(); };
      pc.addEventListener("connectionstatechange", changed);
      await Promise.race([connected, ended]);
      pc.removeEventListener("connectionstatechange", changed);
    }
    if (!live() || pc.connectionState !== "connected") return false;
    return await broker.ready(key) === true && live() && pc.connectionState === "connected";
  }
  // Take the provider's addresses out of its offer. Without one, this
  // browser gathers and answers as usual but has nowhere to connect to.
  function withhold(sdp) {
    const held = [];
    let sdpMLineIndex = -1;
    const opening = sdp.split(/(?<=\n)/).filter(line => {
      if (line.startsWith("m=")) sdpMLineIndex++;
      if (!line.startsWith("a=candidate:")) return true;
      held.push({ candidate: line.trim().slice(2), sdpMLineIndex });
      return false;
    }).join("");
    return { opening, held };
  }
  async function receive(batch) {
    const start = batch * BATCH, slots = wanted.slice(start, start + BATCH);
    // Gather locally while the broker requests the remote tracks. The
    // peer already belongs to close() if the offer fails or arrives late.
    const pc = makePeer(true);
    const offer = await broker.pull({ ...key, batch });
    check(offer);
    if (!Array.isArray(offer.mids) || offer.mids.length !== slots.length ||
        new Set(offer.mids).size !== slots.length || offer.mids.some(mid => typeof mid !== "string" || !mid)) throw new Error();
    const byMid = new Map();
    for (let i = 0; i < slots.length; i++) {
      const entry = { slot: slots[i] };
      byMid.set(offer.mids[i], entry);
      receivers.set(entry.slot, entry);
    }
    listenFor(pc, transceiver => byMid.get(transceiver.mid));
    const { opening, held } = withhold(offer.sdp);
    await pc.setRemoteDescription({ type: "offer", sdp: opening });
    if (!live()) throw new Error();
    const sdp = await local(pc, await pc.createAnswer());
    if (await broker.accept({ ...key, batch, type: "answer", sdp }) !== true || !live()) throw new Error();
    // Chrome waits twice as long after every handshake try that gets no
    // reply. Only now does the provider know whom to reply to.
    await Promise.all(held.map(candidate => pc.addIceCandidate(candidate)));
    if (!live()) throw new Error();
  }
  // An accepted SDP answer can precede inbound RTP. Keep the same
  // startup and lease deadlines while Chrome populates the counters.
  async function primed() {
    while (live()) {
      const bytes = await readRtp(true);
      if (bytes !== undefined) return bytes !== null;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return false;
  }
  let subscribed = false, complete = false, admission;
  async function prime() {
    return complete && await admission === true && live();
  }
  async function subscribe(defer = false) {
    if (!live() || subscribed) return false;
    subscribed = true;
    try {
      const calls = Array.from({ length: Math.ceil(wanted.length / BATCH) }, (_, i) => receive(i));
      if (!await Promise.race([Promise.all(calls), ended]) || !live()) return false;
      // SDP is enough to renew the lease. Phase B overlaps the first
      // renewal with packet arrival, then joins this same check before
      // sampling. Other callers still wait here for the full admission.
      complete = true;
      if (!continuous || !wanted.length) {
        admission = true;
        return true;
      }
      admission = Promise.race([primed(), ended]).catch(() => false).then(ok => {
        if (ok !== true) close();
        return ok === true;
      });
      return defer === true || prime();
    } catch { close(); return false; }
  }

  // The driver hands off its meter during exchange. Enforce the old
  // deadline independently while the new Room tickets and peer grants settle.
  function prepare() {
    // A page may renew before its turn to join, but not halfway through joining.
    if (subscribed !== complete || !live() || prepared || typeof broker.renew !== "function") return false;
    prepared = true;
    rotation = setTimeout(close, deadline - Date.now());
    signal.removeEventListener("abort", close);
    return true;
  }
  async function renew(next, budget) {
    if (!prepared || !live()) return false;
    prepared = false;
    signal = budget.signal;
    signal.addEventListener("abort", close, { once: true });
    const fresh = { run, slot, machine, serial: next.serial, until: next.until };
    try {
      if (!live() || next.run !== run || next.machine !== machine || next.serial <= serial || next.until <= until ||
          !budget.take(slot, publish, reserve) ||
          await Promise.race([broker.renew(key, fresh), ended]) !== true || !live()) throw new Error();
      clearTimeout(rotation);
      Object.assign(key, fresh);
      serial = fresh.serial;
      until = fresh.until;
      deadline = Math.min(until, budget.deadline ?? until);
      if (!live()) throw new Error();
      if (source) {
        const end = audio.currentTime + (deadline - Date.now()) / 1000;
        source.stop(end);
        if (phrase && !phrase.extend(end)) throw new Error();
      }
      return true;
    } catch {
      close();
      Promise.resolve().then(() => broker.close(fresh)).catch(() => {});
      return false;
    }
  }

  async function connect() {
    if (!live()) return null;
    if (matrix) {
      sent = true;
      if (await broker.begin({ ...key, publish, listen: wanted, reserve, continuous }) !== true || !live()) throw new Error();
    }
    audio = new AudioContext({ sampleRate });
    await audio.resume();
    if (!live()) return null;
    const peer = !matrix || publish ? makePeer() : null;
    let sender;
    if (publish) {
      source = audio.createOscillator();
      source.frequency.value = hz(slot, matrix);
      gain = audio.createGain();
      gain.gain.value = 0.05;
      output = audio.createMediaStreamDestination();
      source.connect(gain).connect(output);
      [track] = output.stream.getAudioTracks();
      track.enabled = false;
      // This limits the synthetic encoder only. Keep a separate reserve
      // for transport headers, control traffic, loss and retransmissions.
      sender = peer.addTransceiver(track, continuous ?
        { direction: "sendonly", sendEncodings: [{ maxBitrate: 32000 }] } : { direction: "sendonly" });
      const duration = Math.max(0, deadline - Date.now()) / 1000;
      if (speech) phrase = syllables(audio, gain, slot, duration);
      source.start();
      source.stop(audio.currentTime + duration);
    }
    if (peer) {
      if (!matrix) for (const n of wanted)
        receivers.set(peer.addTransceiver("audio", { direction: "recvonly" }), { slot: n });
      listenFor(peer, t => receivers.get(t));
      const sdp = await local(peer, await peer.createOffer());
      sent = true;
      const reply = matrix ? await broker.publish({ ...key, type: "offer", mid: sender.mid, sdp }) :
        await broker.answer({ ...key, until, publish, listen: wanted, sdp });
      check(reply);
      await peer.setRemoteDescription({ type: "answer", sdp: reply.sdp });
      if (!live()) return null;
      if (matrix && !await advertise(peer)) throw new Error();
    }
    return { close, sample, rtpBytes, ...(matrix ? { subscribe } : {}), ...(continuous ? { prepare, renew, prime } : {}), speak(on) {
      if (!live() || !track || typeof on !== "boolean") return false;
      track.enabled = on;
      return true;
    } };
  }

  signal.addEventListener("abort", close, { once: true });
  try { return await Promise.race([connect(), ended]); }
  catch { close(); return null; }
}
