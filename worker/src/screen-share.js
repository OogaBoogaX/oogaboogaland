// The venue verifies the presenter and its live source before calling.
// Keep one clock per source. Recheck each recipient before every send.
export const VIDEO = 0x31564c42, AUDIO = 0x31414c42;

export const relayScreenFrame = (room, clock, source, data, magic, now, receives) => {
  const audio = magic === AUDIO;
  if (audio) {
    if (!source.msg.audio || data.byteLength !== 16388 || now < clock.nextSound) return;
    clock.nextSound = now + 42;
  } else {
    if (magic !== VIDEO || data.byteLength < 24 || data.byteLength > 49152 || now < clock.nextPicture) return;
    clock.nextPicture = now + 80;
  }
  for (const q of room.players.values()) {
    if (receives(room, q, source, audio, now)) room.send(q.ws, data);
  }
};
