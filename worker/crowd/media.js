// Isolated generator only. Synthetic tones exercise WebRTC without microphone,
// playback, recording or a public signaling endpoint. The private broker must
// independently enforce the lease, publisher and listener roster and run fence.
const hz = slot => 300 + slot * 20;

export async function fixtureMedia(lease, meter, slot, { publish, listen, reserve, broker }) {
  if (typeof publish !== "boolean" || !Number.isInteger(slot) || !Array.isArray(listen) ||
      listen.length > 64 || !publish && !listen.length || new Set(listen).size !== listen.length ||
      listen.some(n => !Number.isInteger(n) || n < 0 || n >= 200 || n === slot) ||
      broker?.environment !== "crowd-staging" || typeof broker.answer !== "function" ||
      typeof broker.close !== "function" || !Number.isSafeInteger(reserve?.micros) || reserve.micros <= 0 ||
      !meter.take(slot, publish, reserve)) return null;
  const { run, machine, serial, until } = lease, { signal } = meter;
  const key = { run, machine, serial, slot }, wanted = listen.slice(), receivers = new Map();
  let audio, peer, source, gain, output, track, sent = false, stopped = false, cancel;
  const ended = new Promise(resolve => { cancel = resolve; });

  function close() {
    if (stopped) return;
    stopped = true;
    signal.removeEventListener("abort", close);
    cancel(null);
    if (peer) {
      peer.ontrack = peer.onconnectionstatechange = peer.onicegatheringstatechange = null;
      peer.close();
    }
    track?.stop();
    source?.disconnect();
    gain?.disconnect();
    output?.disconnect();
    for (const entry of receivers.values()) if (entry.track) {
      entry.track.stop();
      entry.node.disconnect();
      entry.analyser.disconnect();
    }
    receivers.clear();
    if (audio) audio.close().catch(() => {});
    // Include the serial. Closing a delayed response may never touch a
    // subsequent lease. The independent cleanup check verifies remote loss.
    if (sent) Promise.resolve().then(() => broker.close(key)).catch(() => {});
  }

  function live() {
    if (stopped || signal.aborted || Date.now() >= until) { close(); return false; }
    return true;
  }
  function sample() {
    if (!live()) return null;
    let received = 0, matching = 0;
    for (const r of receivers.values()) if (r.track?.readyState === "live" && !r.track.muted) {
      received++;
      r.analyser.getFloatFrequencyData(r.bins);
      let peak = 0;
      for (let i = 1; i < r.bins.length; i++) if (r.bins[i] > r.bins[peak]) peak = i;
      const step = audio.sampleRate / r.analyser.fftSize;
      if (Number.isFinite(r.bins[peak]) && Math.abs(peak * step - hz(r.slot)) <= step) matching++;
    }
    return { expected: wanted.length, received, matching, publishing: !!track?.enabled };
  }

  async function connect() {
    if (!live()) return null;
    audio = new AudioContext({ sampleRate: 48000 });
    await audio.resume();
    if (!live()) return null;
    peer = new RTCPeerConnection({ iceServers: [] });
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "failed" || peer.connectionState === "closed") close();
    };
    if (publish) {
      source = audio.createOscillator();
      source.frequency.value = hz(slot);
      gain = audio.createGain();
      gain.gain.value = 0.05;
      output = audio.createMediaStreamDestination();
      source.connect(gain).connect(output);
      [track] = output.stream.getAudioTracks();
      track.enabled = false;
      peer.addTransceiver(track, { direction: "sendonly" });
      source.start();
      source.stop(audio.currentTime + Math.max(0, until - Date.now()) / 1000);
    }
    for (const n of wanted) receivers.set(peer.addTransceiver("audio", { direction: "recvonly" }), { slot: n });
    peer.ontrack = event => {
      const entry = receivers.get(event.transceiver);
      if (!live() || !entry || entry.track || event.track.kind !== "audio") {
        event.track.stop();
        close();
        return;
      }
      entry.track = event.track;
      entry.node = audio.createMediaStreamSource(new MediaStream([event.track]));
      entry.analyser = audio.createAnalyser();
      entry.analyser.fftSize = 8192;
      entry.analyser.smoothingTimeConstant = 0;
      entry.bins = new Float32Array(entry.analyser.frequencyBinCount);
      entry.node.connect(entry.analyser);
    };
    const offer = await peer.createOffer();
    if (!live()) return null;
    await peer.setLocalDescription(offer);
    if (!live()) return null;
    if (peer.iceGatheringState !== "complete") await Promise.race([ended, new Promise(resolve => {
      peer.onicegatheringstatechange = () => { if (peer.iceGatheringState === "complete") resolve(); };
    })]);
    if (!live()) return null;
    const sdp = peer.localDescription.sdp;
    if (!sdp || sdp.length > 131072) throw new Error();
    sent = true;
    const reply = await broker.answer({ ...key, until, publish, listen: wanted, sdp });
    if (!live()) return null;
    if (reply?.run !== run || reply.slot !== slot || reply.machine !== machine || reply.serial !== serial ||
        typeof reply.sdp !== "string" || !reply.sdp || reply.sdp.length > 131072) throw new Error();
    await peer.setRemoteDescription({ type: "answer", sdp: reply.sdp });
    if (!live()) return null;
    return { close, sample, speak(on) {
      if (!live() || !track || typeof on !== "boolean") return false;
      track.enabled = on;
      return true;
    } };
  }

  signal.addEventListener("abort", close, { once: true });
  try { return await Promise.race([connect(), ended]); }
  catch { close(); return null; }
}
