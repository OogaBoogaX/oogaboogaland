// Private #1484 receiver adapter. The host injects the existing sfuClient. Nothing in these calls comes
// from an account lookup on the page. Only the server selects the SFU session and named microphone.
import { sessionGone } from "./sfu.js";

const midOk = mid => typeof mid === "string" && mid.length > 0 && mid.length <= 256;
export const validSdp = s => typeof s === "string" && s.length > 0 && s.length <= 65536;

export function voiceMedia(sfu) {
  async function close(session, mids, background) {
    if (!mids.length) return;
    try {
      const response = await sfu.closeTracks(session, mids, background);
      const pending = new Set(mids);
      for (const row of response.tracks) {
        if (row && (!row.errorCode || row.errorCode === "close_track_error")) pending.delete(row.mid);
      }
      if (pending.size) throw new Error("Unconfirmed track close");
    } catch (e) {
      if (!sessionGone(e)) throw e;
    }
  }

  // Only inspect an abandoned session. An interrupted pull may have allocated a MID nobody saw.
  async function reclaim(session) {
    try {
      const { tracks } = await sfu.getSession(session, true);
      if (!Array.isArray(tracks)) throw new Error("Unconfirmed inspection");
      const mids = tracks.filter(t => t.status !== "inactive").map(t => t.mid);
      if (!mids.every(midOk)) throw new Error("Missing allocation");
      await close(session, mids, true);
    } catch (e) {
      if (!sessionGone(e)) throw e;
    }
  }

  return {
    // As in Room.queueClose, repeat inspection for a late allocation after a lost reply.
    inspectMs: 20000,
    async pull(receiver, { session, track }) {
      const response = await sfu.newTracks(receiver, { tracks: [{ location: "remote", sessionId: session, trackName: track }] });
      const row = response.tracks?.[0];
      if (response.tracks?.length !== 1 || !row || row.errorCode || !midOk(row.mid) || row.sessionId !== session ||
          (row.trackName !== undefined && row.trackName !== track)) throw new Error("Unconfirmed source");
      if (!response.requiresImmediateRenegotiation) return row.mid;
      const offer = response.sessionDescription;
      if (offer?.type !== "offer" || !validSdp(offer.sdp)) throw new Error("Missing offer");
      return { mid: row.mid, sdp: offer.sdp };
    },
    answer: (receiver, sdp) => sfu.renegotiate(receiver, sdp),
    close: (receiver, mid) => close(receiver, [mid], false),
    async retire(receiver, publication) {
      // Wait for both even on failure so a retry never overlaps a previous provider operation.
      const jobs = [reclaim(receiver)];
      if (publication) jobs.push(reclaim(publication));
      const results = await Promise.allSettled(jobs);
      if (results.some(r => r.status === "rejected")) throw new Error("Incomplete session retirement");
    }
  };
}
