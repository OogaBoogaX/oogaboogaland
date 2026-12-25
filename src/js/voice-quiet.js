// A quiet microphone sends almost nothing (`VOICE_DTX` on the Worker, off by default): what the island's voice (voice.js)
// and Ooga Chat's (src/ooga-chat/ooga-chat-media.js) both do when the server's answer to a published microphone says `dtx`.
// `ask(answer)` is that answer with Opus's silence mode asked for: silence then goes out as a packet now and then instead
// of fifty a second to everyone who hears it, and speech as before. Opus calls a sound silence by how far it stands under
// the loudest speech it has heard, so a microphone whose owner has not spoken yet would send its room's hum in full until
// they do. `prime(sender, context, track)` settles that before anyone can hear the publication: the encoder is given
// TONE_MS of a buzz as loud as speech, then `track()`, the microphone. Call it once the connection is up and before the
// server is told the microphone is live. It rejects only where the microphone could not be put back, and a page whose
// audio context is not running (or has none) goes without.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const TONE_MS = 120, TONE_HZ = 150, TONE_GAIN = 0.35;

  const ask = ({ type, sdp }) => {
    const pt = (/^a=rtpmap:(\d+) opus\//im.exec(sdp) || [])[1];
    if (!pt || /usedtx=/.test(sdp)) return { type, sdp };
    const settings = new RegExp(`^a=fmtp:${pt} .*$`, "m");
    return { type, sdp: settings.test(sdp) ? sdp.replace(settings, (line) => line + ";usedtx=1")
      : sdp.replace(new RegExp(`^a=rtpmap:${pt} .*$`, "m"), (line) => `${line}\r\na=fmtp:${pt} usedtx=1`) };
  };

  const prime = async (sender, context, track) => {
    if (!context || context.state !== "running") return;
    const out = context.createMediaStreamDestination(), gain = context.createGain(), tone = context.createOscillator();
    out.channelCount = 1;
    gain.gain.value = TONE_GAIN;
    tone.type = "sawtooth"; tone.frequency.value = TONE_HZ;
    tone.connect(gain); gain.connect(out);
    tone.start();
    try {
      await sender.replaceTrack(out.stream.getAudioTracks()[0]);
      await new Promise((resolve) => window.setTimeout(resolve, TONE_MS));
    } catch {
      // The browser would not take it: the microphone goes out as it is.
    } finally {
      tone.stop(); tone.disconnect(); gain.disconnect();
    }
    await sender.replaceTrack(track());
  };

  BL.voiceQuiet = { ask, prime };
})();
