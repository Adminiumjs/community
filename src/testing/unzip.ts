/** Every file of a zip by its name, read by the list at its end, as a program that opens one does. */
import { inflateRawSync } from "node:zlib";

export async function unzipped(file: Blob): Promise<Map<string, Buffer>> {
  const zip = Buffer.from(await file.arrayBuffer());
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const out = new Map<string, Buffer>();
  let at = zip.readUInt32LE(end + 16);
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const [method, size, name, local] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt32LE(at + 42)];
    const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const bytes = zip.subarray(from, from + size);
    out.set(zip.subarray(at + 46, at + 46 + name).toString("utf8"), method === 0 ? bytes : inflateRawSync(bytes));
    at += 46 + name + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  if (out.size !== zip.readUInt16LE(end + 10)) throw new Error("the list and its count differ");
  return out;
}
/** All of them as one text, to look for words in. */
export const textOfZip = async (file: Blob): Promise<string> => [...(await unzipped(file)).values()].map((b) => b.toString("utf8")).join("\n");
