// Additional staging admission for island-to-island outside pulls under #1484. The Room
// authorizes every track as usual. Only server-resolved assignments cross the private binding.
const outside = p => p?.zone === "outside" && p.body && !p.call && !p.voice.passive;

const outdoors = route => route?.zone === "outside" && !!route.at;

export function roomVoiceReceiver(room, p, requested, confirmed) {
  if (room.copy || room.aquarium || !outside(p)) return null;
  const pairs = [], batch = new Set();
  for (const [session, item] of requested) {
    batch.add(item.id);
    const source = room.players.get(item.id);
    // Ooga Chat generations are negative. Its account may also be standing on the island.
    if (item.gen > 0 && outside(source)) pairs.push({ source, session, item, lease: source.roomVoice });
    else if (item.remote && outdoors(room.roster?.voices().get(item.id)))
      pairs.push({ session, item, lease: (confirmed?.get(item.id) || item).proof });
  }
  if (!pairs.length) return null;

  const listener = p.roomVoice;
  // A refresh replaces the lease object during a provider call. Only an
  // unchanged grant on the same movement assignment can carry over.
  const live = (player, lease) => {
    const next = player.roomVoice;
    return lease && next && room.players.get(player.id) === player && outside(player) &&
      lease.key.id === player.id && next.key.id === player.id && next.key.session === lease.key.session &&
      next.key.owner === lease.key.owner && next.key.generation === lease.key.generation && next.key.zone === lease.key.zone &&
      next.epoch === lease.epoch && next.epoch === listener.epoch && next.listener === lease.listener &&
      next.version === lease.version && next.revision === lease.revision && next.expiresAt > Date.now();
  };
  function current() {
    if (!listener?.listener || !live(p, listener)) return false;
    const allowed = new Set(room.voicePlan(p, batch).get(p.id) || []);
    for (const [session, item] of requested) {
      if (item.remote) continue; // The source Room checks the remote publication before and after allocation.
      const src = room.voiceSource(item.id);
      if (!allowed.has(item.id) || src?.session !== session || src.track !== item.track || src.gen !== item.gen) return false;
    }
    for (const { source, session, item, lease } of pairs) {
      if (!source) {
        // A copied proof keeps its date when the source renews its grant. The authority's reply says when it ends.
        const route = room.roster.voices().get(item.id);
        if (!outdoors(route) || route.gen !== item.gen || !allowed.has(item.id) || !lease ||
            lease.key.id !== item.id || lease.version !== item.gen || lease.epoch !== listener.epoch) return false;
      } else if (!live(source, lease) || lease.version !== item.gen || source.voice.pub !== session) return false;
    }
    return true;
  }

  return async () => {
    let timer;
    try {
      if (!listener || !room.env.VOICE_RECEIVER) return false;
      // A hung grant or confirmation must release the per-player queue and let the Room
      // close any MIDs already allocated. A late read cannot authorize a later request.
      const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(null), 2000); });
      const waiting = [listener.pending, p.roomVoice?.pending];
      for (const pair of pairs) waiting.push(pair.lease?.pending, pair.source?.roomVoice?.pending);
      if (!await Promise.race([Promise.all(waiting), timeout]) || !current()) return false;
      const query = Promise.resolve(room.env.VOICE_RECEIVER.command({ op: "verify", epoch: listener.epoch,
        key: listener.key, sources: pairs.map(({ lease }) => ({ key: lease.key, version: lease.version })) }))
        .then(reply => { reply?.[Symbol.dispose]?.(); return reply; });
      const result = await Promise.race([query, timeout]);
      return result?.ok === true && result.expiresAt > Date.now() && current();
    } catch { return false; }
    finally { clearTimeout(timer); }
  };
}

// One SDP offer per live receiver. Keep its authorizations in memory only. Losing the
// instance, changing socket or missing the deadline invalidates the page's answer.
const OFFER_MS = 15000;
export function cancelReceiverOffer(p) {
  if (p.receiverOffer) clearTimeout(p.receiverOffer.timer);
  p.receiverOffer = null;
}

async function abandon(room, p, offer) {
  if (p.receiverOffer !== offer) return;
  cancelReceiverOffer(p);
  if (p.voice.sub !== offer.session) return;
  const retiring = room.clearVoiceKind(p, "sub");
  p.sent = null;
  if (room.players.get(p.id) === p && !p.held) {
    room.saveAttachment(p);
    room.updateVoice();
  }
  await retiring;
}

export function receiverOffer(room, p, requested, tracks) {
  const sources = new Map(), byId = new Map(), batch = new Set();
  for (const t of tracks) if (!t.errorCode && typeof t.mid === "string") byId.set(t.id, t);
  for (const [session, item] of requested) {
    const track = byId.get(item.id);
    if (track) {
      batch.add(item.id);
      sources.set(session, { ...item, mid: track.mid });
    }
  }
  const offer = p.receiverOffer = { token: crypto.randomUUID(), session: p.voice.sub, ws: p.ws,
    until: Date.now() + OFFER_MS, sources, batch };
  offer.timer = setTimeout(() => room.background(abandon(room, p, offer)), OFFER_MS);
  return offer.token;
}

export async function answerReceiver(room, p, body, current) {
  const offer = p.receiverOffer;
  if (!offer || offer.token !== body.offer) return false;
  const live = () => current() && p.receiverOffer === offer && !p.held && !p.travel &&
    p.ws === offer.ws && p.voice.sub === offer.session && Date.now() < offer.until;
  async function authorized() {
    if (!live()) return false;
    const remote = new Set();
    for (const item of offer.sources.values()) if (item.remote) remote.add(item.id);
    const confirmed = remote.size && await room.siteBridge?.()?.resolve(p, remote);
    if (!live()) return false;
    const strict = room.env.ENVIRONMENT === "staging" && room.env.VOICE_VERIFY_ROOM === "1";
    if (strict) {
      const verify = roomVoiceReceiver(room, p, offer.sources, confirmed);
      if (verify && !await verify()) return false;
    }
    if (!live()) return false;
    const allowed = new Set(room.voicePlan(p, offer.batch).get(p.id) || []), gone = [];
    for (const [session, item] of offer.sources) {
      const src = item.remote ? confirmed?.get(item.id) : room.voiceSource(item.id), held = p.voice.mids[item.mid] === item.id;
      if (held && allowed.has(item.id) && src?.session === session && src.gen === item.gen && src.track === item.track) continue;
      if (strict) return false;
      offer.sources.delete(session);
      gone.push(item.mid);
      if (!held) continue;
      delete p.voice.mids[item.mid];
      // The page cannot see this close. The same publication must read as new if it is listed again.
      if (room.voiceSource(item.id)?.gen === item.gen) (p.voice.reopened ||= {})[item.id] = (p.voice.reopened[item.id] || 0) + 1;
    }
    if (!gone.length) return true;
    // People come and go all the time in a busy place. Each ends only their own track. Without the
    // provider's word that it closed, the whole receiver goes. Then check everyone who is left again.
    room.receiverChanged(p);
    room.saveAttachment(p);
    room.updateVoice();
    if (!await room.queueClose(offer.session, gone)) return false;
    return authorized();
  }
  try {
    if (!await authorized()) return false;
    await room.sfu.renegotiate(offer.session, body.sdp);
    if (!await authorized()) return false;
    cancelReceiverOffer(p);
    return true;
  } finally {
    if (p.receiverOffer === offer) await abandon(room, p, offer);
  }
}
