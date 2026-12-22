/**
 * Sending what somebody wrote, once. A second press, a second tab with the same text, and a try after a line that broke
 * before the answer came back all end at the one post that is there.
 */
import type { MemberPort } from "../core/port.ts";
import { idOf, num, str, type Row } from "../core/rows.ts";
import { dropDraft, keep, keepDraft, readKept, type Draft } from "./drafts.ts";
import { mayHaveArrived, troubleOf, type Trouble } from "./trouble.ts";

export type Sent = { ok: true; id: string; /** It was in already. */ before: boolean } | { ok: false; trouble: Trouble } | { ok: false; trouble: "elsewhere" };
export interface Letter {
  /** The draft's key: also what two tabs hold in turn. */
  key: string;
  draft: Draft;
  door: "write_post" | "write_answer";
  values: Row;
  mentions: Row[];
}

const SAME_FOR = 10 * 60_000;
const LOCKED_FOR = 60_000;
/** The text and where it goes, as a short number: the words themselves are not kept a second time. */
const printOf = (l: Letter): string => {
  const text = JSON.stringify([l.door, l.values["space_id"], l.values["post_id"] ?? null, l.values["answers_id"] ?? null, l.values["title"] ?? null, l.values["body"] ?? null, l.values["film_link"] ?? null]);
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}.${String(text.length)}`;
};
const lastKey = (key: string) => `${key}.last`;
function lastSent(key: string, print: string, now: number): string | null {
  const [p, id, at] = (readKept(lastKey(key)) ?? "").split("|");
  return p === print && id !== undefined && id !== "" && now - Number(at) < SAME_FOR ? id : null;
}

/** One at a time among this browser's tabs; null while another holds it. */
async function alone<T>(key: string, work: () => Promise<T>): Promise<T | null> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (locks !== undefined && locks !== null) return locks.request(key, { ifAvailable: true }, (lock) => (lock === null ? null : work())) as Promise<T | null>;
  const name = `${key}.lock`;
  if (Date.now() - Number(readKept(name) ?? 0) < LOCKED_FOR) return null;
  keep(name, String(Date.now()));
  try {
    return await work();
  } finally {
    keep(name, null);
  }
}

/** The one that got in although no answer came back. */
async function alreadyIn(port: MemberPort, l: Letter, since: string): Promise<string | null> {
  const rows = (await port.page(l.door === "write_post" ? "my_posts" : "my_answers", { limit: 10 })).rows;
  const same = (r: Row, column: string) => (str(r[column]) ?? "") === (str(l.values[column]) ?? "");
  const hit = rows.find((r) => Date.parse(String(r["created_at"])) >= Date.parse(since) - 60_000 && idOf(r["space_id"]) === l.values["space_id"] && same(r, "body") && (l.door === "write_post" ? same(r, "title") : idOf(r["post_id"]) === l.values["post_id"]));
  return hit === undefined ? null : String(hit["id"]);
}

export async function send(port: MemberPort, letter: Letter): Promise<Sent> {
  const done = await alone(letter.key, async (): Promise<Sent> => {
    const print = printOf(letter);
    const end = (id: string, before: boolean): Sent => {
      keep(lastKey(letter.key), `${print}|${id}|${String(port.now())}`);
      dropDraft(letter.key);
      return { ok: true, id, before };
    };
    const twice = lastSent(letter.key, print, port.now());
    if (twice !== null) return end(twice, true);
    // Another tab may have tried it too, so what is kept counts and not what this page remembers.
    const tried = letter.draft.tried;
    try {
      if (tried !== null) {
        const id = await alreadyIn(port, letter, tried);
        if (id !== null) return end(id, true);
      }
      const first = tried ?? new Date(port.now()).toISOString();
      keepDraft(letter.key, { ...letter.draft, tried: first });
      const made = await port.make(letter.door, letter.values, letter.mentions.length === 0 ? undefined : { mentions: letter.mentions });
      return end(String(made["id"]), false);
    } catch (error) {
      if (!mayHaveArrived(error)) keepDraft(letter.key, { ...letter.draft, tried: null });
      return { ok: false, trouble: troubleOf(error, port.now()) };
    }
  });
  return done ?? { ok: false, trouble: "elsewhere" };
}

/** Whether it may still be changed: its own hours are not over, nobody reported it, and it is on show. */
export const mayEdit = (row: Row, editHours: number, now: number): boolean =>
  mayTakeBack(row) && now < Date.parse(String(row["created_at"])) + editHours * 3_600_000;
export const mayTakeBack = (row: Row): boolean => row["state"] === "shown" && (num(row["reported"]) ?? 0) === 0;
