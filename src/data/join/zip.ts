/** Puts files into a zip: a new one, or the one Adminium made. Unpacked, since pictures are packed already. */
export interface Packed { name: string; bytes: Uint8Array<ArrayBuffer> }
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const LOCAL = 0x04034b50;
const LISTED = 0x02014b50;
const END = 0x06054b50;
/** Numbers of two and four bytes, the low one first. */
function head(...parts: [size: 2 | 4, value: number][]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(parts.reduce((n, [size]) => n + size, 0)));
  let at = 0;
  for (const [size, value] of parts) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}
/** Where a zip's list of files stands, or null for something that is none. */
function listOf(zip: Uint8Array): { count: number; from: number; to: number } | null {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  for (let at = zip.length - 22; at >= Math.max(0, zip.length - 65_557); at -= 1)
    if (view.getUint32(at, true) === END) {
      const [count, size, from] = [view.getUint16(at + 10, true), view.getUint32(at + 12, true), view.getUint32(at + 16, true)];
      return from + size <= at ? { count, from, to: from + size } : null;
    }
  return null;
}
export function addToZip(zip: Uint8Array<ArrayBuffer> | null, files: readonly Packed[]): Blob {
  const had = zip === null ? null : listOf(zip);
  if (zip !== null && had === null) throw new Error("Not a zip");
  const parts: Uint8Array<ArrayBuffer>[] = zip === null ? [] : [zip.subarray(0, had!.from)];
  const list: Uint8Array<ArrayBuffer>[] = zip === null ? [] : [zip.subarray(had!.from, had!.to)];
  let at = had?.from ?? 0;
  for (const { name, bytes } of files) {
    const called = new TextEncoder().encode(name);
    // Bit 11: the name is UTF-8. The day is 1 January 1980: a zip has no word for "not said".
    const same: [2 | 4, number][] = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc(bytes)], [4, bytes.length], [4, bytes.length], [2, called.length], [2, 0]];
    parts.push(head([4, LOCAL], ...same), called, bytes);
    list.push(head([4, LISTED], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), called);
    at += 30 + called.length + bytes.length;
  }
  const size = list.reduce((n, p) => n + p.length, 0);
  const count = (had?.count ?? 0) + files.length;
  return new Blob([...parts, ...list, head([4, END], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at], [2, 0])], { type: "application/zip" });
}
