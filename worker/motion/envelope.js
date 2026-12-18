// A shared relay can have several independent batches ready in one pump.
// Version 1 stays byte-identical on a quiet or direct link. Version 2 is a
// count and consecutive v1 records, each already carrying its own row count.
import { MOTION_VERSION } from "../src/motion-batches.js";
const PACKED = 2, HEADER = 16, ROW = 21;
export const MAX_PACKETS = 8;

export function pack(packets) {
  if (packets.length === 1) return packets[0];
  if (packets.length < 2 || packets.length > MAX_PACKETS) throw new RangeError("Invalid packet count");
  let size = 2;
  for (const p of packets) size += p.byteLength;
  const bytes = new Uint8Array(size);
  bytes[0] = PACKED;
  bytes[1] = packets.length;
  let at = 2;
  for (const p of packets) {
    bytes.set(new Uint8Array(p), at);
    at += p.byteLength;
  }
  return bytes.buffer;
}

// Validate every origin and boundary before letting a sender advance a cursor.
export function unpack(buffer, sources, epoch) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < HEADER) return null;
  const d = new DataView(buffer);
  const packed = d.getUint8(0) === PACKED;
  const count = packed ? d.getUint8(1) : 1;
  if (packed && count < 2 || count > MAX_PACKETS || count > sources.length) return null;
  const packets = [];
  let at = packed ? 2 : 0, seen = 0, upper = 0;
  for (let i = 0; i < count; i++) {
    if (at + HEADER > d.byteLength || d.getUint8(at) !== MOTION_VERSION ||
        d.getFloat64(at + 4, true) !== epoch) return null;
    const origin = d.getUint8(at + 1), bit = 1 << (origin - 1);
    const rows = d.getUint16(at + 2, true), end = at + HEADER + rows * ROW;
    if ((origin <= 32 ? seen : upper) & bit || !sources.includes(origin) || rows > 32 || end > d.byteLength) return null;
    if (origin <= 32) seen |= bit;
    else upper |= bit;
    packets.push({ origin, data: packed ? buffer.slice(at, end) : buffer });
    at = end;
  }
  return at === d.byteLength ? packets : null;
}
