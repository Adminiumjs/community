/**
 * Everything of theirs in one file. Adminium's own file holds what is kept under their address; it has no pictures, no
 * payments and no reasons of the team. Those are added here, out of the lists this person can open themself.
 */
import { Refused, type Door, type MemberPort } from "../core/port.ts";
import { filesOf, str, type Row } from "../core/rows.ts";
import { addToZip, type Packed } from "./zip.ts";

/** Everything a door shows of oneself. */
export const OWN: Door[] = ["people", "my_admission", "join_answers", "my_card", "memberships", "membership_periods", "membership_pauses", "withdrawals", "serious_requests", "my_mails", "my_posts", "my_answers", "my_hidden_posts", "my_hidden_answers", "decisions", "my_objections", "likes", "follows", "mentions", "event_replies", "hidden_people", "threads", "thread_messages"];
const FILES: [door: Door, column: string][] = [["my_card", "picture"], ["my_posts", "pictures"], ["my_posts", "files"], ["my_answers", "picture"]];
const ENDINGS: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif", "application/pdf": ".pdf" };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export interface Archive { file: Blob; /** Pictures and files that did not come: the page says so. */ missing: number }
export async function everything(port: MemberPort): Promise<Archive> {
  const made = new Uint8Array(await (await port.download()).arrayBuffer());
  const files: Packed[] = [];
  const rows = new Map<Door, Row[]>();
  for (const door of OWN) {
    const own = await port.all(door);
    rows.set(door, own);
    if (own.length > 0) files.push({ name: `pages/${door.replace(/_/g, "-")}.json`, bytes: new TextEncoder().encode(JSON.stringify(own, null, 2)) });
  }
  let missing = 0;
  for (const [door, column] of FILES)
    for (const row of rows.get(door)!)
      for (const [i, { id, name }] of filesOf(row[column]).entries()) {
        const many = column === "pictures" || column === "files";
        const got = await fetched(port, door, String(row["id"]), column, many ? id : undefined);
        if (got === null) missing += 1;
        else {
          // Their own name for it, without anything a folder could be made of.
          const called = (str(name) ?? "").replace(/[^\p{L}\p{N}. _-]+/gu, "_").replace(/^\.+/, "").slice(-80);
          files.push({ name: `${column === "files" ? "files" : "pictures"}/${door.replace(/_/g, "-")}-${String(row["id"])}-${String(i + 1)}${called === "" ? (ENDINGS[got.type] ?? "") : `-${called}`}`, bytes: new Uint8Array(await got.arrayBuffer()) });
        }
      }
  return { file: addToZip(made.length === 0 ? null : made, files), missing };
}
/** Waits when it was too fast, and gives one file up rather than all of them. */
async function fetched(port: MemberPort, door: Door, id: string, column: string, file: string | undefined): Promise<Blob | null> {
  for (let turn = 0; turn < 4; turn += 1)
    try {
      const url = await port.file(door, id, column, file);
      const got = await (await fetch(url)).blob();
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      return got;
    } catch (error) {
      if (!(error instanceof Refused) || error.status !== 429) return null;
      await wait(Math.min(60, error.retryAfter ?? 20) * 1000);
    }
  return null;
}
