// Additional staging admission for island-to-island outside pulls under #1484. The Room
// authorizes every track as usual. Only server-resolved assignments cross the private binding.
const outside = p => p?.zone === "outside" && p.body && !p.call && !p.voice.passive;

export function roomVoiceReceiver(room, p, requested) {
  if (room.copy || room.aquarium || !outside(p)) return null;
  const pairs = [];
  for (const [session, item] of requested) {
    const source = room.players.get(item.id);
    // Ooga Chat generations are negative. Its account may also be standing on the island.
    if (item.gen > 0 && outside(source)) pairs.push({ source, session, item, lease: source.roomVoice });
  }
  if (!pairs.length) return null;

  const listener = p.roomVoice;
  const live = (player, lease) => lease && player.roomVoice === lease &&
    room.players.get(player.id) === player && outside(player) &&
    lease.key.id === player.id && lease.epoch === listener.epoch && lease.expiresAt > Date.now();
  function current() {
    if (!listener?.listener || !live(p, listener)) return false;
    const allowed = new Set(room.voicePlan().get(p.id) || []);
    for (const [session, item] of requested) {
      if (item.remote) continue; // The source Room checks the remote publication before and after allocation.
      const src = room.voiceSource(item.id);
      if (!allowed.has(item.id) || src?.session !== session || src.track !== item.track || src.gen !== item.gen) return false;
    }
    for (const { source, session, item, lease } of pairs) {
      if (!live(source, lease) || lease.version !== item.gen || source.voice.pub !== session) return false;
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
      const waiting = [listener.pending];
      for (const pair of pairs) waiting.push(pair.lease?.pending);
      if (!await Promise.race([Promise.all(waiting), timeout]) || !current()) return false;
      const query = room.env.VOICE_RECEIVER.command({ op: "verify", epoch: listener.epoch,
        key: listener.key, sources: pairs.map(({ lease }) => ({ key: lease.key, version: lease.version })) });
      const result = await Promise.race([query, timeout]);
      return result?.ok === true && result.expiresAt > Date.now() && current();
    } catch { return false; }
    finally { clearTimeout(timer); }
  };
}
