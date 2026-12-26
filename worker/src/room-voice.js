// Stage only (#1484). A confirmed movement assignment plus a confirmed island media session
// grants a short membership lease. Neither assignment nor lease is a WebSocket attachment.
const same = (a, b) => a && b && a.session === b.session && a.generation === b.generation && a.owner === b.owner;
const serial = room => room.voiceSerial = Math.max(Date.now(), (room.voiceSerial || 0) + 1);

// Account deletion must reach the private grant store even while admission is disabled.
// No other Room, browser or receiver is given this capability. The operation is idempotent.
export async function forgetRoomVoice(control, id) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const reply = await control.command({ op: "deleteAccount", id });
      if (reply?.ok) return true;
    } catch { /* A cold wake or lost response permits one retry. */ }
  }
  return false;
}

async function retire(control, lease) {
  if (!lease.epoch) return;
  try {
    await control.command({ op: "retire", key: lease.key, epoch: lease.epoch, serial: lease.serial });
  } catch { /* Local invalidation is synchronous. The authority also expires lost retirements. */ }
}

async function refresh(room, p, lease, control) {
  let until = 0;
  try {
    const epoch = await control.command({ op: "epoch" });
    if (!epoch?.ok || p.roomVoice !== lease) return;
    lease.epoch = epoch.epoch;
    const result = await control.command({ op: "refresh", key: lease.key, epoch: lease.epoch,
      grant: { room: true, local: true, links: false, serial: lease.serial, until: Date.now() + 10000,
        listener: lease.listener, version: lease.version, canPublish: !!lease.version } });
    if (p.roomVoice !== lease || room.players.get(p.id) !== p) return retire(control, lease);
    if (result?.ok && result.expiresAt > Date.now()) until = result.expiresAt;
  } catch { /* A failed or lost response grants nothing. Retry on the next confirmed assignment. */ }
  finally {
    lease.pending = null;
    lease.expiresAt = until;
    if (!until && p.roomVoice === lease) p.roomVoice = null;
  }
}

export function roomVoice(room, p, assignment) {
  const old = p.roomVoice, v = p.voice;
  const listener = !!v.sub, version = v.pub && v.track ? v.gen : 0;
  const control = room.env.VOICE_CONTROL;
  const active = control && assignment?.id === p.id && assignment.zone === "outside" && p.zone === "outside" &&
    !room.copy && !room.aquarium && p.body && room.players.get(p.id) === p &&
    !v.passive && !p.call && (listener || version);
  const unchanged = active && same(old?.key, assignment) && old.version === version &&
    old.listener === listener && old.revision === v.version;
  if (unchanged && (old.pending && old.started + 5000 > Date.now() || old.expiresAt > Date.now() + 5000)) return;
  if (old && !unchanged) {
    p.roomVoice = null;
    if (control) room.background(retire(control, old));
  }
  if (!active) return;
  const { id, session, owner, generation, zone } = assignment;
  // The grant being renewed stays good until its own end or the reply, whichever is first.
  const lease = p.roomVoice = { key: { id, session, owner, generation, zone }, listener, version, revision: v.version,
    serial: serial(room), started: Date.now(), epoch: unchanged ? old.epoch : undefined, expiresAt: unchanged ? old.expiresAt : 0 };
  lease.pending = refresh(room, p, lease, control);
  room.background(lease.pending);
}
