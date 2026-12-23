/**
 * Everybody who is in, as the page about the spaces needs them: how many there are for each level, and by name whoever is on a
 * list or paused, and the newest others. In a small community that is everybody; in a large one the rest is only counted, and the
 * answer to "who can see this" is as exact as with every name.
 */
import type { Answer, Question, TeamPort } from "../../staff/port.ts";
import { eq, like, oneOf } from "../people/ask.ts";
import { idOf, str, type Row } from "../core/rows.ts";
import { RUNNING, type Someone, type SpaceRules, sees, mayAnswer, mayPost } from "./who.ts";

/** Known by name besides those on a list and those who are paused. */
export const KNOWN = 100;
/** The longest list of keys in one question. */
const KEYS = 200;
/** In, by their admission: whoever waits, was refused, banned or has left sees no space at all. */
export const IN = ["active", "paused"];

export interface Crowd {
  /** How many are in. */
  n: number;
  known: Someone[];
  /** The others, by the level they are on (none: an empty list). They are on no list, and nobody of them is paused. */
  rest: { levels: string[]; n: number }[];
}
export const EMPTY_CROWD: Crowd = { n: 0, known: [], rest: [] };

/** One of the counted: they see what everybody on their level sees. */
const oneOfThem = (levels: string[]): Someone => ({ id: "", name: null, cardId: null, admissionId: "", state: "in", levels, lists: [] });
const count = (c: Crowd, test: (p: Someone) => boolean): number => c.known.filter(test).length + c.rest.reduce((n, r) => n + (test(oneOfThem(r.levels)) ? r.n : 0), 0);

export interface Seen { see: number; not: number; post: number; answer: number; paused: number; /** Somebody by name who does not see it. */ example: Someone | null }
export function whoSees(c: Crowd, space: SpaceRules): Seen {
  const see = count(c, (p) => sees(p, space));
  return {
    see, not: c.n - see, post: count(c, (p) => mayPost(p, space)), answer: count(c, (p) => mayAnswer(p, space)),
    paused: count(c, (p) => p.state === "paused" && sees(p, space)), example: c.known.find((p) => !sees(p, space)) ?? null,
  };
}
export interface Moved { n: number; /** Those of them who are known by name. */ some: Someone[] }
/** What a change does to people: who can see it from then on, and who no longer can. */
export function whoMoves(c: Crowd, before: SpaceRules, after: SpaceRules): { gain: Moved; lose: Moved } {
  const moved = (test: (p: Someone) => boolean): Moved => ({ n: count(c, test), some: c.known.filter(test) });
  return { gain: moved((p) => !sees(p, before) && sees(p, after)), lose: moved((p) => sees(p, before) && !sees(p, after)) };
}
/** Who is on no level. */
export const without = (c: Crowd): number => count(c, (p) => p.levels.length === 0);

/** What was asked, or the page cannot be shown. */
export function rowsOf(a: Answer): Row[] {
  if (!a.ok) throw new Error("a part of the page could not be read");
  return a.rows;
}
export function countOf(a: Answer): number {
  if (!a.ok) throw new Error("a part of the page could not be read");
  return a.n;
}
export function byOf(a: Answer): Map<string, number> {
  if (!a.ok) throw new Error("a part of the page could not be read");
  return a.by;
}

const parts = <T,>(all: readonly T[]): T[][] => Array.from({ length: Math.ceil(all.length / KEYS) }, (_, i) => all.slice(i * KEYS, (i + 1) * KEYS));
/** Questions about many keys, in parts no longer than Adminium takes; all of them go out as one request. */
export async function askAbout<K extends string>(port: TeamPort, ids: readonly unknown[], questions: Record<K, (part: unknown[]) => Question>): Promise<Record<K, Row[]>> {
  const keys = [...new Set(ids.map(idOf).filter((id): id is string => id !== null))];
  const names = Object.keys(questions) as K[];
  const out = Object.fromEntries(names.map((k) => [k, [] as Row[]])) as Record<K, Row[]>;
  if (keys.length === 0) return out;
  const all = names.flatMap((k) => parts(keys).map((part, i) => [`${k}.${String(i)}`, questions[k](part)] as const));
  const answers = await port.ask(Object.fromEntries(all));
  for (const k of names) for (const [name, answer] of Object.entries(answers)) if (name.startsWith(`${k}.`)) out[k].push(...rowsOf(answer));
  return out;
}
export const PEOPLE = (part: unknown[]): Question => ({ table: "people", where: [oneOf("id", part)] });
export const CARDS = (part: unknown[]): Question => ({ table: "profiles", where: [oneOf("person_id", part)] });
/** The names people go by here: on their card, else as they signed in; null when there is none. */
export const namer = (people: readonly Row[], cards: readonly Row[]): ((id: unknown) => string | null) => {
  const names = new Map(people.map((p) => [String(p["id"]), str(p["name"])]));
  for (const c of cards) if (str(c["name"]) !== null) names.set(String(c["person_id"]), str(c["name"]));
  return (id) => names.get(String(id)) ?? null;
};

const HERE = [oneOf("state", IN), { column: "let_in_at", op: "not_null" as const }];
/** The first questions about the crowd, to go out with others of the same page. */
export const CROWD = {
  in: { table: "admissions", where: HERE, count: true },
  onLevel: { table: "memberships", where: [oneOf("status", RUNNING), oneOf("person_id.standing", IN)], by: "level_id" },
  paused: { table: "admissions", where: [eq("state", "paused"), HERE[1]!], most: KEYS },
  lists: { table: "space_people", where: [{ column: "left_at", op: "is_null" }], most: KEYS },
  newest: { table: "admissions", where: HERE, order: "let_in_at.desc,id.desc", most: KNOWN },
} satisfies Record<string, Question>;

/** The rows on the lists, and everybody by name whom the page may name. */
export async function crowdOf(port: TeamPort, a: Record<keyof typeof CROWD, Answer>): Promise<{ crowd: Crowd; lists: Row[] }> {
  // More names on lists than one answer holds: the rest is asked for too, since a list opens a space by itself.
  const lists = rowsOf(a.lists).length < KEYS ? rowsOf(a.lists) : await port.rows("space_people", { where: [{ column: "left_at", op: "is_null" }] });
  const admissions = new Map([...rowsOf(a.newest), ...rowsOf(a.paused)].map((r) => [String(r["person_id"]), r]));
  const ids = [...new Set([...admissions.keys(), ...lists.map((l) => String(l["person_id"]))])];
  const about = await askAbout(port, ids, {
    people: PEOPLE, cards: CARDS,
    memberships: (part) => ({ table: "memberships", where: [oneOf("person_id", part), oneOf("status", RUNNING)] }),
    admissions: (part) => ({ table: "admissions", where: [oneOf("person_id", part), ...HERE] }),
  });
  const nameOf = namer(about.people, about.cards);
  const card = new Map(about.cards.map((c) => [String(c["person_id"]), idOf(c["id"])]));
  const known = about.admissions
    .map((r): Someone => {
      const id = String(r["person_id"]);
      return {
        id, name: nameOf(id), cardId: card.get(id) ?? null, admissionId: String(r["id"]), state: r["state"] === "paused" ? "paused" : "in",
        levels: about.memberships.filter((m) => String(m["person_id"]) === id).map((m) => String(m["level_id"])),
        lists: lists.filter((l) => String(l["person_id"]) === id).map((l) => String(l["space_id"])),
      };
    })
    .sort((x, y) => (x.name ?? "\uffff").localeCompare(y.name ?? "\uffff"));
  const n = countOf(a.in);
  // One person has one membership that runs, so whoever is on no level is what is left.
  const rest = [...byOf(a.onLevel)].map(([level, all]) => ({ levels: [level], n: all - known.filter((p) => p.levels.includes(level)).length })).filter((r) => r.n > 0);
  const none = n - known.length - rest.reduce((sum, r) => sum + r.n, 0);
  return { crowd: { n, known, rest: none > 0 ? [...rest, { levels: [], n: none }] : rest }, lists };
}
export async function readCrowd(port: TeamPort): Promise<Crowd> {
  return (await crowdOf(port, await port.ask(CROWD))).crowd;
}

const FOUND = 50;
/** Whoever is in and has these letters in their name; without letters the newest. `more`: there are others. */
export async function findPeople(port: TeamPort, typed: string): Promise<{ people: { id: string; name: string | null }[]; more: boolean }> {
  const value = like(typed);
  const named = { column: "name", op: "ilike" as const, value };
  const a = await port.ask(typed.trim() === "" ? { people: { table: "people", where: [oneOf("standing", IN)], order: "id.desc", most: FOUND }, cards: { table: "profiles", where: [oneOf("admission_state", IN)], order: "person_id.desc", most: FOUND } }
    : { people: { table: "people", where: [oneOf("standing", IN), named], order: "name.asc,id.asc", most: FOUND }, cards: { table: "profiles", where: [oneOf("admission_state", IN), named], order: "name.asc,id.asc", most: FOUND } });
  const [people, cards] = [rowsOf(a.people), rowsOf(a.cards)];
  const ids = [...new Set([...cards.map((c) => String(c["person_id"])), ...people.map((p) => String(p["id"]))])];
  // Found by the name on the card or by the other one: shown by the one people know here.
  const about = await askAbout(port, ids, { people: PEOPLE, cards: CARDS });
  const nameOf = namer(about.people, about.cards);
  const fits = ids.map((id) => ({ id, name: nameOf(id) })).filter((p) => (p.name ?? "").toLowerCase().includes(typed.trim().toLowerCase())).sort((x, y) => (x.name ?? "\uffff").localeCompare(y.name ?? "\uffff"));
  return { people: fits.slice(0, FOUND), more: fits.length > FOUND || people.length === FOUND || cards.length === FOUND };
}
