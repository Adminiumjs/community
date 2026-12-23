/** The spaces as the team keeps them: read, made, changed, opened, closed, and who helps in each. */
import type { TeamPort } from "../../staff/port.ts";
import { dayIn, instantIn, mondayOf } from "../../i18n/format.ts";
import { filesOf, idOf, num, str, yes, type Row } from "../core/rows.ts";
import { readPeople, rulesOf, type Access, type Someone, type SpaceRules } from "./who.ts";

export type Kind = "talk" | "questions" | "announcements" | "library" | "events" | "members";
/** The kinds somebody can choose; the members' space is made once, with the community. */
export const KINDS: readonly Kind[] = ["talk", "questions", "announcements", "library", "events"];

export interface Listed { rowId: string; person: Someone; helper: boolean }
export interface SpaceLine {
  id: string;
  name: string;
  about: string;
  kind: Kind;
  picture: string | null;
  position: number;
  onShop: boolean;
  /** Hours before an event the reminder goes out; null: the community's own. */
  reminder: number | null;
  rules: SpaceRules;
  /** Posts shown in it, of this week, and at all in the last years. */
  week: number;
  /** On its list, helpers first. */
  list: Listed[];
}
export interface LevelName { id: string; name: string; active: boolean; onShop: boolean; paying: number }
export interface SpacesNow { spaces: SpaceLine[]; people: Someone[]; levels: LevelName[]; freeJoining: boolean }

export async function readSpaces(port: TeamPort): Promise<SpacesNow> {
  const monday = instantIn(mondayOf(dayIn(new Date(port.now()).toISOString(), port.zone())), "00:00", port.zone());
  const [rows, opens, levels, people, lists, posts, settings] = await Promise.all([
    port.rows("spaces"),
    port.rows("level_spaces"),
    port.rows("levels"),
    readPeople(port),
    port.rows("space_people"),
    port.rows("posts", { where: [{ column: "created_at", op: "gte", value: monday }, { column: "state", op: "eq", value: "shown" }] }),
    port.rows("settings", { most: 1 }),
  ]);
  const spaces = rows.map((s): SpaceLine => {
    const id = String(s["id"]);
    const list = lists
      .filter((l) => String(l["space_id"]) === id && (l["left_at"] ?? null) === null)
      .flatMap((l): Listed[] => {
        const person = people.find((p) => p.id === String(l["person_id"]));
        return person === undefined ? [] : [{ rowId: String(l["id"]), person, helper: l["role"] === "helper" }];
      })
      .sort((a, b) => Number(b.helper) - Number(a.helper));
    return {
      id, list,
      name: str(s["name"]) ?? "", about: str(s["about"]) ?? "", kind: (str(s["kind"]) as Kind | null) ?? "talk",
      picture: filesOf(s["picture"])[0]?.id ?? null, position: num(s["position"]) ?? 0, onShop: yes(s["on_shop"]), reminder: num(s["reminder_hours"]),
      rules: rulesOf(s, opens), week: posts.filter((p) => String(p["space_id"]) === id).length,
    };
  });
  return {
    spaces: spaces.sort((a, b) => a.position - b.position || Number(a.id) - Number(b.id)),
    people,
    levels: levels.map((l) => ({ id: String(l["id"]), name: str(l["name"]) ?? "", active: yes(l["active"]), onShop: yes(l["on_shop"]), paying: people.filter((p) => p.levels.includes(String(l["id"]))).length })),
    freeJoining: yes(settings[0]?.["free_joining"]),
  };
}
/** What stands in a space, whoever may see it. */
export async function readInside(port: TeamPort, id: string): Promise<{ posts: number; events: number; things: number }> {
  const where = [{ column: "space_id", op: "eq" as const, value: id }];
  const shown = { column: "state", op: "eq" as const, value: "shown" };
  const [posts, events, things] = await Promise.all([port.rows("posts", { where: [...where, shown] }), port.rows("events", { where }), port.rows("library_items", { where })]);
  return { posts: posts.length, events: events.filter((e) => e["state"] === "published").length, things: things.length };
}

export interface SpaceDraft {
  name: string;
  about: string;
  kind: Kind;
  access: Access;
  levels: string[];
  posts: boolean;
  answers: boolean;
  onShop: boolean;
  reminder: string;
  /** A picture's value to write: undefined leaves it, null takes it away. */
  picture?: string | null;
}
export const NEW_SPACE: SpaceDraft = { name: "", about: "", kind: "talk", access: "all", levels: [], posts: true, answers: true, onShop: true, reminder: "" };
export const draftOf = (s: SpaceLine): SpaceDraft => ({ name: s.name, about: s.about, kind: s.kind, access: s.rules.access, levels: s.rules.levels, posts: s.rules.posts, answers: s.rules.answers, onShop: s.onShop, reminder: s.reminder === null ? "" : String(s.reminder) });
/** What the space would be with this draft. Only "people on a level" keeps the levels' rows: they open a space by themselves. */
export const rulesWith = (d: SpaceDraft, id: string | null, open: boolean): SpaceRules => ({ id, open, access: d.access, posts: d.posts, answers: d.answers, levels: d.access === "levels" ? d.levels : [] });

export type SpaceProblem = "name" | "levels" | "reminder";
export function spaceProblem(d: SpaceDraft): SpaceProblem | null {
  if (d.name.trim() === "") return "name";
  if (d.access === "levels" && d.levels.length === 0) return "levels";
  const hours = Number(d.reminder);
  if (d.reminder.trim() !== "" && !(Number.isInteger(hours) && hours >= 1 && hours <= 72)) return "reminder";
  return null;
}
/** The rows a draft would write for the levels. Whoever may not write them can only save a draft that moves none. */
export const levelMoves = (before: readonly string[], d: SpaceDraft): { add: string[]; drop: string[] } => {
  const after = d.access === "levels" ? d.levels : [];
  return { add: after.filter((l) => !before.includes(l)), drop: before.filter((l) => !after.includes(l)) };
};

const valuesOf = (d: SpaceDraft): Row => ({
  name: d.name.trim(), about: d.about.trim() === "" ? null : d.about.trim(), kind: d.kind, access: d.access,
  post_door: d.posts ? "in" : "shut", comment_door: d.answers ? "in" : "shut", on_shop: d.onShop,
  reminder_hours: d.reminder.trim() === "" ? null : Number(d.reminder),
  ...(d.picture === undefined ? {} : { picture: d.picture }),
});
/** A new space is made shut, given its levels, and only then opened: nobody sees it by a way it is not meant to have. */
export async function makeSpace(port: TeamPort, d: SpaceDraft, open: boolean, position: number): Promise<string> {
  const made = await port.create("spaces", { ...valuesOf(d), door: "shut", position });
  const id = String(made["id"]);
  for (const level of levelMoves([], d).add) await port.create("level_spaces", { level_id: level, space_id: id });
  if (open) await port.update("spaces", id, { door: "in" });
  return id;
}
/**
 * Saves a space that is there. What closes a way in goes first and what opens one goes last, so while the save is on its
 * way nobody sees more than before or after it.
 */
export async function saveSpace(port: TeamPort, now: SpaceLine, d: SpaceDraft): Promise<void> {
  const { add, drop } = levelMoves(now.rules.levels, d);
  const wider = d.access === "all";
  if (!wider) await port.update("spaces", now.id, valuesOf(d));
  if (drop.length > 0) for (const row of await port.rows("level_spaces", { where: [{ column: "space_id", op: "eq", value: now.id }] })) if (drop.includes(String(row["level_id"]))) await port.remove("level_spaces", String(row["id"]));
  for (const level of add) await port.create("level_spaces", { level_id: level, space_id: now.id });
  if (wider) await port.update("spaces", now.id, valuesOf(d));
}
export const setOpen = async (port: TeamPort, id: string, open: boolean): Promise<void> => void (await port.update("spaces", id, { door: open ? "in" : "shut" }));
/** Changes places with the one above or below it. Positions may be equal, so the whole order is written where it differs. */
export async function moveSpace(port: TeamPort, order: readonly SpaceLine[], id: string, by: -1 | 1): Promise<void> {
  const next = [...order];
  const at = next.findIndex((s) => s.id === id);
  if (at < 0 || next[at + by] === undefined) return;
  [next[at], next[at + by]] = [next[at + by]!, next[at]!];
  for (const [i, s] of next.entries()) if (s.position !== i + 1) await port.update("spaces", s.id, { position: i + 1 });
}

/** Puts somebody on a space's list, or gives them another part in it. One row a person: who was on it before is on it again. */
export async function putOnList(port: TeamPort, spaceId: string, personId: string, role: "member" | "helper"): Promise<void> {
  const [row] = await port.rows("space_people", { where: [{ column: "space_id", op: "eq", value: spaceId }, { column: "person_id", op: "eq", value: personId }], most: 1 });
  if (row === undefined) await port.create("space_people", { space_id: spaceId, person_id: personId, role });
  else await port.update("space_people", idOf(row["id"])!, { role, left_at: null });
}
export const takeOffList = async (port: TeamPort, rowId: string): Promise<void> => void (await port.update("space_people", rowId, { left_at: new Date(port.now()).toISOString() }));
/** Whether a draft would change nothing. */
export const sameSpace = (s: SpaceLine, d: SpaceDraft): boolean => {
  const [a, b] = [valuesOf(draftOf(s)), valuesOf(d)];
  const { add, drop } = levelMoves(s.rules.levels, d);
  return d.picture === undefined && add.length === 0 && drop.length === 0 && Object.keys(a).every((k) => a[k] === b[k]);
};
