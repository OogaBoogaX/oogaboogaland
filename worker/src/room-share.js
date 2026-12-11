// The Lecture Hall's screen share (#719, the approved first step; docs/lecture-screen-share.md): one presenter at a time
// in a room that opts in (`SHARE_ZONES`) shows a browser tab or window on its dome. Media goes the way voice does, page to
// the environment's one Realtime SFU app and back, never through the Room: the presenter's page publishes a video track
// (and the tab's sound, when the browser gives it) on a session of its own, and each viewer's page pulls those tracks on a
// receive session of its own, so a share never touches anyone's voice sessions. The Room alone talks to the SFU, as for
// voice, and decides everything: only an account the maintainer lists in `LECTURE_PRESENTER_IDS` may present, only while
// standing in that room and only when nobody else there is presenting; an account in `LECTURE_MODERATOR_IDS` standing
// in the room may stop anyone's share. A viewer is pulled only the presenter of the room it stands in, by the Room's
// own reference, never by anything its page sent. A share ends, its tracks closed through the voice cleanup queue, when
// its presenter stops, a moderator stops it, the presenter leaves the room, disconnects (a hold counts) or leaves the
// island, or, after a deploy, is no longer listed. Viewers' receive sessions close as they leave the room or the share
// ends. Every page in the room hears `{ t: "share" }` on each change: who presents (`id`, 0 for nobody), their name,
// the publication's count (`gen`), whether it carries sound, why the last one ended (`ended`), and what this page may do
// (`may`). Nothing is stored beyond the players' attachments, which carry their sessions through a hibernation.
// Re-exported by protocol.js, as the audience glue is, so the Room's checks load it with the protocol.

import { listed } from "./allowlist.js";

// The rooms a share may run in, by zone: the Lecture Hall alone for this prototype (src/js/timechain-rooms.js).
export const SHARE_ZONES = Object.freeze(["sphere-1"]);
export const SHARE_TRACK = "screen";
export const SHARE_AUDIO = "screen-audio";
const MID = /^[0-9A-Za-z_-]{1,32}$/;
// After a moderator stops a share, its presenter may not present again in that room for this long. Kept in memory only,
// so a Room that hibernates forgets it; delisting is the lasting control.
export const SHARE_HOLD_MS = 60 * 1000;

export const sharePresenter = (env, id) => listed(env && env.LECTURE_PRESENTER_IDS, id);
export const shareModerator = (env, id) => listed(env && env.LECTURE_MODERATOR_IDS, id);
const inShareZone = (p) => SHARE_ZONES.includes(p.zone);

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "cache-control": "no-store", "content-type": "application/json" } });
// Whoever holds the share in `zone`, pending or live.
const presenterIn = (room, zone) => {
  for (const q of room.players.values()) if (q.share && q.share.zone === zone) return q;
  return null;
};
const liveIn = (room, zone) => { const q = presenterIn(room, zone); return q && q.share.live ? q : null; };
const save = (room, p) => { try { room.saveAttachment(p); } catch { /* held or closing */ } };

// What one page in a share room hears. A moderator also hears a share on its way (`pending`), so it can stop one stuck
// before it goes live.
const stateFor = (room, p, ended = "") => {
  const q = liveIn(room, p.zone), moderate = shareModerator(room.env, p.id), waiting = moderate && !q ? presenterIn(room, p.zone) : null;
  return { t: "share", id: q ? q.id : 0, name: q ? q.display || q.login : "", gen: q ? q.share.gen : 0, audio: !!(q && q.share.audio),
    ...(waiting ? { pending: waiting.id, pendingName: waiting.display || waiting.login } : {}),
    ...(ended ? { ended } : {}), may: { present: sharePresenter(room.env, p.id), moderate } };
};
const holds = (room) => room.shareHolds || (room.shareHolds = new Map());
const tellZone = (room, zone, ended = "") => {
  for (const q of room.players.values()) if (q.zone === zone && !q.held) room.send(q.ws, stateFor(room, q, ended));
};

// Closes a viewer's receive session through the cleanup queue.
const closeView = (room, p) => {
  const v = p.shareSub;
  if (!v) return;
  p.shareSub = null;
  save(room, p);
  if (v.session) room.background(room.queueClose(v.session, v.mids || [], !(v.mids || []).length, true));
};

// Ends `p`'s share, closes every receive session pulling it, and tells the room why.
const end = (room, p, why) => {
  const s = p.share;
  if (!s) return;
  p.share = null;
  save(room, p);
  if (s.session) room.background(room.queueClose(s.session, s.mids || [], !(s.mids || []).length, true));
  for (const q of room.players.values()) if (q.shareSub && q.shareSub.from === p.id) closeView(room, q);
  if (why === "moderator") {
    const now = Date.now(), all = holds(room);
    for (const [key, until] of all) if (until <= now) all.delete(key);
    all.set(`${s.zone}:${p.id}`, now + SHARE_HOLD_MS);
  }
  if (s.live) tellZone(room, s.zone, why);
  else {
    if (!p.held) room.send(p.ws, stateFor(room, p, why));
    tellModerators(room, s.zone, p);
  }
};
// Moderators in the room hear a claim as it is taken.
const tellModerators = (room, zone, except = null) => {
  for (const q of room.players.values()) if (q !== except && q.zone === zone && !q.held && shareModerator(room.env, q.id)) room.send(q.ws, stateFor(room, q));
};

const current = (room, p, token) => room.players.get(p.id) === p && !p.held && p.connectionToken === token;

export const shareRoom = {
  /** The Room's `/voice/share-<op>`, already bound to this player's live connection. One player's ops run in turn. */
  request(room, op, request, p) {
    const result = (p.shareQueue || Promise.resolve()).catch(() => {}).then(() => shareRoom.operation(room, op, request, p));
    p.shareQueue = result.then(() => {}, () => {});
    room.background(p.shareQueue);
    return result;
  },

  async operation(room, op, request, p) {
    if (!room.sfu) return json({ error: "screen sharing is not configured" }, 503);
    const token = request.headers.get("x-room-token");
    let body = {};
    try { body = await request.json(); } catch { /* No body. */ }
    if (!body || typeof body !== "object") body = {};
    if (!current(room, p, token)) return json({ error: "connection replaced" }, 409);
    try {
      if (op === "start") {
        if (!sharePresenter(room.env, p.id)) return json({ error: "presenting is not enabled for this account" }, 403);
        if (!inShareZone(p)) return json({ error: "present from inside the Lecture Hall" }, 403);
        const other = presenterIn(room, p.zone);
        if (other && other !== p) return json({ error: "someone else is presenting", busy: true }, 409);
        const held = holds(room).get(`${p.zone}:${p.id}`) || 0;
        if (held > Date.now()) return json({ error: "a moderator stopped your presentation; try again in a minute", held: true }, 429);
        if (p.share) end(room, p, "replaced");
        // The slot is taken before anything is awaited, so two presenters pressing at once cannot both win it.
        const claim = { session: null, zone: p.zone, mids: [], live: false, gen: 0, audio: false };
        p.share = claim;
        tellModerators(room, claim.zone);
        if (!(await room.shedCleanup())) { if (p.share === claim) end(room, p, "failed"); return json({ error: "media cleanup backlog; try later" }, 503); }
        const { sessionId } = await room.sfu.newSession();
        if (!current(room, p, token) || p.share !== claim || p.zone !== claim.zone || !sharePresenter(room.env, p.id)) {
          if (p.share === claim) end(room, p, "failed");
          await room.queueClose(sessionId, [], true, true);
          return json({ error: "connection or permission changed" }, 409);
        }
        claim.session = sessionId;
        save(room, p);
        return json({ ok: true });
      }
      if (op === "publish") {
        const s = p.share;
        if (!s || !s.session || s.live || typeof body.sdp !== "string" || !MID.test(body.video || "") || (body.audio !== undefined && !MID.test(body.audio))) return json({ error: "bad publish" }, 400);
        const tracks = [{ location: "local", mid: body.video, trackName: SHARE_TRACK }];
        if (body.audio) tracks.push({ location: "local", mid: body.audio, trackName: SHARE_AUDIO });
        s.mids = tracks.map((t) => t.mid);
        save(room, p);
        const res = await room.sfu.newTracks(s.session, { sessionDescription: { type: "offer", sdp: body.sdp }, tracks });
        const failed = (res.tracks || []).find((t) => t.errorCode);
        if (!res.tracks || res.tracks.length !== tracks.length || failed) { end(room, p, "failed"); return json({ error: (failed && failed.errorDescription) || "publish failed" }, 502); }
        if (!current(room, p, token) || p.share !== s) return json({ error: "connection or permission changed" }, 409);
        s.audio = tracks.length > 1;
        save(room, p);
        return json({ sessionDescription: res.sessionDescription });
      }
      if (op === "live") {
        const s = p.share;
        if (!s || !s.session || !s.mids.length) return json({ error: "nothing published" }, 400);
        if (!inShareZone(p) || p.zone !== s.zone || !sharePresenter(room.env, p.id)) { end(room, p, "revoked"); return json({ error: "presenting is not enabled here" }, 403); }
        if (!s.live) {
          s.live = true;
          // A new count for every share that goes live, never reused: viewers pull this one, not an older one.
          s.gen = Math.max(Date.now(), (s.gen || 0) + 1);
          save(room, p);
          tellZone(room, s.zone);
        }
        return json({ ok: true, gen: s.gen });
      }
      if (op === "stop") {
        const id = body.id === undefined ? p.id : body.id;
        if (id === p.id) { end(room, p, "stopped"); return json({ ok: true }); }
        if (!Number.isSafeInteger(id)) return json({ error: "bad stop" }, 400);
        const q = room.players.get(id);
        if (!shareModerator(room.env, p.id) || !inShareZone(p)) return json({ error: "only a moderator in the room may stop a share" }, 403);
        if (q && q.share && q.share.zone === p.zone) end(room, q, "moderator");
        return json({ ok: true });
      }
      if (op === "view") {
        if (!inShareZone(p)) return json({ error: "watch from inside the Lecture Hall" }, 403);
        const q = liveIn(room, p.zone);
        if (!q || q === p || q.share.gen !== body.gen) return json({ error: "no such share", gone: true }, 409);
        const s = q.share;
        closeView(room, p);
        if (!(await room.shedCleanup())) return json({ error: "media cleanup backlog; try later" }, 503);
        const claim = { session: null, from: q.id, gen: s.gen, mids: [] };
        p.shareSub = claim;
        const { sessionId } = await room.sfu.newSession();
        const still = () => current(room, p, token) && p.shareSub === claim && p.zone === s.zone && q.share === s && room.players.get(q.id) === q;
        if (!still()) { if (p.shareSub === claim) p.shareSub = null; await room.queueClose(sessionId, [], true, true); return json({ error: "share changed", gone: true }, 409); }
        claim.session = sessionId;
        save(room, p);
        const tracks = [{ location: "remote", sessionId: s.session, trackName: SHARE_TRACK }];
        if (s.audio) tracks.push({ location: "remote", sessionId: s.session, trackName: SHARE_AUDIO });
        let res;
        try { res = await room.sfu.newTracks(sessionId, { tracks }); } catch (err) {
          if (p.shareSub === claim) { p.shareSub = null; save(room, p); }
          await room.queueClose(sessionId, [], true, true); throw err;
        }
        // The SFU answers the tracks in the order asked: the video first, then the sound.
        const got = (res.tracks || []).map((t, i) => ({ mid: t.mid, kind: i ? "audio" : "video", ok: !!tracks[i] && !t.errorCode && typeof t.mid === "string" })).filter((t) => t.ok);
        claim.mids = got.map((t) => t.mid);
        if (!still()) { if (p.shareSub === claim) { p.shareSub = null; save(room, p); } await room.queueClose(sessionId, claim.mids, !claim.mids.length, true); return json({ error: "share changed", gone: true }, 409); }
        save(room, p);
        if (!got.some((t) => t.kind === "video")) return json({ error: "the share's video did not arrive" }, 502);
        return json({ tracks: got.map((t) => ({ mid: t.mid, kind: t.kind })), sessionDescription: res.sessionDescription,
          requiresImmediateRenegotiation: !!res.requiresImmediateRenegotiation });
      }
      if (op === "answer") {
        if (!p.shareSub || !p.shareSub.session || typeof body.sdp !== "string") return json({ error: "bad answer" }, 400);
        await room.sfu.renegotiate(p.shareSub.session, body.sdp);
        return json({ ok: true });
      }
      if (op === "leave") {
        closeView(room, p);
        return json({ ok: true });
      }
      return json({ error: "unknown share op" }, 404);
    } catch {
      // A claim whose session never came leaves the slot free again.
      if (op === "start" && p.share && !p.share.session) end(room, p, "failed");
      // A bounded public error: SDP and SFU session ids never reach a log or a reply.
      return json({ error: "the media service did not answer" }, 502);
    }
  },

  /** The player's zone changed from `from`: a presenter who walked out ends their share, a viewer's pull closes. */
  moved(room, p, from) {
    if (p.zone === from) return;
    if (p.share && p.share.zone !== p.zone) end(room, p, "left");
    if (p.shareSub) closeView(room, p);
    if (inShareZone(p)) room.send(p.ws, stateFor(room, p));
  },

  /** The player's socket is gone (a hold) or the player left the island: nothing of a share outlives its connection. */
  leave(room, p, why) {
    if (p.share) end(room, p, why);
    closeView(room, p);
  },

  /** A resumed page, or one arriving in a share room, hears where things stand. */
  tell(room, p) { if (inShareZone(p)) room.send(p.ws, stateFor(room, p)); },

  /** After a wake: a share whose presenter is no longer listed (a deploy changed the list) or no longer there ends. */
  restore(room) {
    for (const p of room.players.values()) if (p.share && (!sharePresenter(room.env, p.id) || p.zone !== p.share.zone || !p.share.session)) end(room, p, "revoked");
    for (const p of room.players.values()) if (p.shareSub && !(room.players.get(p.shareSub.from)?.share?.gen === p.shareSub.gen)) closeView(room, p);
  },

  /** Sessions a share holds, which a full cleanup queue must keep (room.js `shedCleanup`). */
  held(room, set) {
    for (const p of room.players.values()) { if (p.share && p.share.session) set.add(p.share.session); if (p.shareSub && p.shareSub.session) set.add(p.shareSub.session); }
  },
};
