/**
 * What the team has in front of it when it decides: the words as they were, what was said around them, who said that something
 * is wrong, and what was decided before. A page of it stands under one address, whatever it began with: a report, an objection,
 * a helper's hiding, or a post somebody of the team looks at without either.
 */
import type { Condition, TeamPort } from "../../staff/port.ts";
import { filesOf, idOf, num, pictureWords, str, yes, type Row } from "../core/rows.ts";
import { dueOf } from "../run/today.ts";
import { linesOf } from "./mine.ts";
import type { Target } from "./reporting.ts";

const eq = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
const oneOf = (column: string, value: unknown[]): Condition => ({ column, op: "in", value });
const COLUMN: Record<Target, "post_id" | "comment_id" | "profile_id"> = { post: "post_id", comment: "comment_id", card: "profile_id" };
export const columnOf = (target: Target) => COLUMN[target];
export interface Ref { target: Target; id: string }

// ── its address ──
const LETTER = { objection: "o", hide: "h", post: "p", comment: "c", card: "k" } as const;
export type Began = { kind: "report"; id: string } | { kind: "objection"; id: string } | { kind: "hide"; id: string } | { kind: "thing"; ref: Ref };
export const addressOf = (began: Began): string => (began.kind === "report" ? began.id : began.kind === "thing" ? `${LETTER[began.ref.target]}-${began.ref.id}` : `${LETTER[began.kind]}-${began.id}`);
export function beganWith(rest: string): Began {
  const [, letter, id = ""] = /^([ohpck])-(.+)$/.exec(rest) ?? [];
  switch (letter) {
    case "o": return { kind: "objection", id };
    case "h": return { kind: "hide", id };
    case "p": return { kind: "thing", ref: { target: "post", id } };
    case "c": return { kind: "thing", ref: { target: "comment", id } };
    case "k": return { kind: "thing", ref: { target: "card", id } };
    default: return { kind: "report", id: rest };
  }
}
/** A link somebody pasted, where it leads to a post or a card of this community. */
export function refIn(link: string | null, here: string): Ref | null {
  const [, host, page, id] = /^(?:https?:\/\/([^/\s]+))?\/?(?:\S*?\/)?(posts|members)\/([A-Za-z0-9_-]{1,64})(?:[/?#]\S*)?$/i.exec(link?.trim() ?? "") ?? [];
  if (page === undefined || id === undefined || (host !== undefined && host.toLowerCase() !== here.toLowerCase())) return null;
  return { target: page.toLowerCase() === "posts" ? "post" : "card", id };
}

// ── who ──
export interface Colleague { cardId: string; userId: string | null; name: string; active: boolean }
export interface Someone {
  id: string;
  name: string | null;
  email: string | null;
  /** The one they get their mails in. */
  language: string | null;
  admission: { id: string; state: string; pausedUntil: string | null } | null;
  /** Deleted the account: nothing reaches them, and nothing is decided about them. */
  gone: boolean;
}
export const readColleagues = async (port: TeamPort): Promise<Colleague[]> =>
  (await port.rows("team")).map((r) => ({ cardId: String(r["id"]), userId: idOf(r["user_id"]), name: str(r["name"]) ?? "", active: yes(r["active"]) }));
/** Who of the team stands behind a sign-in: their card's name, else the account's own where that may be read, else "somebody of the team". */
export async function readNamer(port: TeamPort): Promise<(user: unknown) => string | null> {
  const [cards, accounts] = await Promise.all([readColleagues(port), port.staff().catch(() => [])]);
  const me = port.me();
  return (user) => {
    const id = idOf(user);
    if (id === null) return null;
    return cards.find((c) => c.userId === id)?.name ?? (id === me.id && me.name !== "" ? me.name : (accounts.find((a) => a.id === id)?.name ?? null));
  };
}
export async function readSomeone(port: TeamPort, id: string): Promise<Someone | null> {
  const [[person], [card], [admission]] = await Promise.all([port.rows("people", { where: [eq("id", id)], most: 1 }), port.rows("profiles", { where: [eq("person_id", id)], most: 1 }), port.rows("admissions", { where: [eq("person_id", id)], most: 1 })]);
  if (person === undefined) return null;
  return {
    id, name: str(card?.["name"]) ?? str(person["name"]), email: str(person["email"]), language: str(person["language"]),
    admission: admission === undefined ? null : { id: String(admission["id"]), state: str(admission["state"]) ?? "", pausedUntil: str(admission["paused_until"]) },
    gone: str(person["forgotten_at"]) !== null || str(person["email"]) === null,
  };
}
/**
 * Whether a member is somebody of the team, who is never shut out from here: by the member their card names, once the owner may
 * choose one (`team.person_id`), else by the address they sign in with. `owner`: the one who runs the community.
 */
export async function standsInTeam(port: TeamPort, who: Pick<Someone, "id" | "email">): Promise<"me" | "team" | null> {
  const me = port.me();
  const same = (email: string) => email !== "" && email.toLowerCase() === (who.email ?? "").toLowerCase();
  if (same(me.email)) return "me";
  const [cards, accounts] = await Promise.all([port.rows("team"), port.staff().catch(() => [])]);
  const card = cards.find((c) => idOf(c["person_id"]) === who.id);
  if (card !== undefined) return idOf(card["user_id"]) === me.id && me.id !== null ? "me" : "team";
  return accounts.some((a) => same(a.email)) ? "team" : null;
}
/** Somebody else of the team who could look at it instead of `user`; null: there is nobody. */
export async function otherThan(port: TeamPort, user: string | null): Promise<{ name: string; cardId: string | null } | null> {
  const [cards, accounts] = await Promise.all([readColleagues(port), port.staff().catch(() => [])]);
  const card = cards.find((c) => c.active && c.userId !== null && c.userId !== user);
  const name = card?.name ?? accounts.find((a) => a.id !== user)?.name;
  return name === undefined ? null : { name, cardId: card?.cardId ?? null };
}

// ── what was said ──
export interface Said { id: string; target: Target; name: string | null; personId: string | null; /** Their card in the team, where the team wrote it. */ cardId: string | null; team: boolean; at: string; title: string | null; body: string; pictures: { id: string; words: string | null }[]; state: string }
export interface Thing extends Ref {
  spaceId: string | null;
  space: string | null;
  state: "shown" | "hidden" | "removed" | "taken_back" | "emptied";
  /** Removed, and Adminium still lets it come back. */
  comesBack: boolean;
  said: Said;
  /** For an answer the post first; the thing itself is one of them. */
  thread: Said[];
  /** So many more stand before or after these. */
  more: number;
  /** Who wrote it: a member, or a colleague, or nobody who is still here. */
  by: { kind: "member"; person: Someone } | { kind: "team"; name: string; userId: string | null } | { kind: "gone" };
}
/** So long a removed post can be put back: Adminium refuses it later (`states.ts`), before its words are emptied. */
const COMES_BACK = 360 * 86_400_000;
const AROUND = { before: 12, after: 6 };

export async function readThing(port: TeamPort, ref: Ref): Promise<Thing | null> {
  const table = { post: "posts", comment: "comments", card: "profiles" }[ref.target];
  const [row] = await port.rows(table, { where: [eq("id", ref.id)], most: 1 });
  if (row === undefined) return null;
  const spaceId = idOf(row["space_id"]);
  const postId = ref.target === "post" ? ref.id : idOf(row["post_id"]);
  const [[space], [post], comments, team] = await Promise.all([
    spaceId === null ? [] : port.rows("spaces", { where: [eq("id", spaceId)], most: 1 }),
    ref.target === "comment" ? port.rows("posts", { where: [eq("id", postId)], most: 1 }) : [],
    ref.target === "card" ? [] : port.rows("comments", { where: [eq("post_id", postId)], order: "created_at.asc" }),
    readColleagues(port),
  ]);
  const said = [...(post === undefined ? [] : [{ target: "post" as const, r: post }]), ...(ref.target === "comment" ? [] : [{ target: ref.target, r: row }]), ...comments.map((r) => ({ target: "comment" as const, r }))];
  const at = said.findIndex((x) => x.target === ref.target && String(x.r["id"]) === ref.id);
  const near = ref.target === "card" ? said : said.filter((_, i) => i === 0 || (i >= at - AROUND.before && i <= at + AROUND.after));
  const names = new Map((await port.rows("profiles", { where: [oneOf("person_id", [...new Set(near.flatMap((x) => idOf(x.r["person_id"]) ?? []))])] })).map((c) => [String(c["person_id"]), str(c["name"])]));
  const lineOf = ({ target, r }: { target: Target; r: Row }): Said => {
    const byTeam = target !== "card" && yes(r["by_team"]);
    const personId = byTeam ? null : idOf(r["person_id"]);
    const about = pictureWords(r["picture_words"]);
    return {
      id: String(r["id"]), target, team: byTeam, personId, cardId: byTeam ? idOf(r["team_id"]) : null, name: byTeam ? (team.find((c) => c.cardId === idOf(r["team_id"]))?.name ?? null) : personId === null ? null : (names.get(personId) ?? null),
      at: String(r["created_at"]), title: target === "post" ? str(r["title"]) : null, body: str(r[target === "card" ? "about" : "body"]) ?? "", state: str(r["state"]) ?? "shown",
      pictures: filesOf(r[target === "post" ? "pictures" : "picture"]).map((p, i) => ({ id: p.id, words: about[i] ?? null })),
    };
  };
  const own = lineOf({ target: ref.target, r: row });
  const person = own.personId === null ? null : await readSomeone(port, own.personId);
  const colleague = own.team ? team.find((c) => c.cardId === idOf(row["team_id"])) : undefined;
  if (person !== null && own.name === null) own.name = person.gone ? null : person.name;
  return {
    ...ref, spaceId, space: str(space?.["name"]), state: own.state as Thing["state"], comesBack: own.state === "removed" && port.now() - Date.parse(String(row["removed_at"])) < COMES_BACK, said: own, thread: near.map((x) => (x.target === ref.target && String(x.r["id"]) === ref.id ? own : lineOf(x))), more: said.length - near.length,
    by: own.team ? { kind: "team", name: colleague?.name ?? "", userId: colleague?.userId ?? null } : person === null || person.gone ? { kind: "gone" } : { kind: "member", person },
  };
}

// ── what was decided ──
export interface Decided { id: string; state: string; law: boolean; rule: string | null; reason: string | null; by: string | null; byUser: string | null; at: string; until: string | null; days: number | null; ref: Ref | null; reportId: string | null; personId: string | null }
export const refOf = (r: Row): Ref | null => {
  for (const target of ["comment", "post", "card"] as const) {
    const id = idOf(r[COLUMN[target]]);
    if (id !== null) return { target, id };
  }
  return null;
};
const decidedOf = (named: (user: unknown) => string | null) => (r: Row): Decided => ({
  id: String(r["id"]), state: str(r["state"]) ?? "", law: r["basis"] === "law", rule: str(r["rule"]), reason: str(r["reason"]), by: named(r["by_user"]), byUser: idOf(r["by_user"]), at: str(r["given_at"]) ?? String(r["created_at"]), until: str(r["until"])?.slice(0, 10) ?? null,
  days: num(r["days"]), ref: refOf(r), reportId: idOf(r["report_id"]), personId: idOf(r["person_id"]),
});
const newest = (a: { at: string; id: string }, b: { at: string; id: string }) => b.at.localeCompare(a.at) || Number(b.id) - Number(a.id);

export interface ReportLine {
  id: string;
  ref: string;
  source: "member" | "outside" | "police";
  reason: string;
  note: string | null;
  link: string | null;
  at: string;
  due: string | null;
  /** Who said it. The page says that it is for the team's eyes only. */
  by: { id: string | null; name: string | null; email: string | null };
  open: boolean;
  decidedAt: string | null;
  about: Ref | null;
  /** The words as they were when it came in. */
  quote: string | null;
  quoteTitle: string | null;
}
const sourceOf = (r: Row): ReportLine["source"] => (r["source"] === "police" || r["source"] === "outside" ? r["source"] : "member");
const lineOf = (names: ReadonlyMap<string, string | null>, here: string) => (r: Row): ReportLine => {
  const reporter = idOf(r["reporter_id"]);
  return {
    id: String(r["id"]), ref: str(r["ref"]) ?? "", source: sourceOf(r), reason: str(r["reason"]) ?? "other", note: str(r["note"]), link: str(r["link"]), at: str(r["received_at"]) ?? String(r["created_at"]), due: dueOf(r),
    by: { id: reporter, name: reporter === null ? str(r["reporter_name"]) : (names.get(reporter) ?? null), email: str(r["reporter_email"]) },
    open: r["state"] === "open", decidedAt: str(r["decided_at"]), about: refOf(r) ?? refIn(str(r["link"]), here), quote: str(r["quote_comment"]) ?? str(r["quote_post"]) ?? str(r["quote_card"]), quoteTitle: idOf(r["comment_id"]) === null ? str(r["quote_title"]) : null,
  };
};
const cardNames = async (port: TeamPort, ids: (string | null)[]): Promise<Map<string, string | null>> => {
  const known = [...new Set(ids.filter((id): id is string => id !== null))];
  const [cards, people] = await Promise.all([port.rows("profiles", { where: [oneOf("person_id", known)] }), port.rows("people", { where: [oneOf("id", known)] })]);
  return new Map(known.map((id) => [id, str(cards.find((c) => String(c["person_id"]) === id)?.["name"]) ?? str(people.find((p) => String(p["id"]) === id)?.["name"])]));
};
const host = (): string => (typeof window === "undefined" ? "" : window.location.host);

export interface ObjectionLine { id: string; name: string | null; personId: string | null; text: string; at: string; state: "open" | "upheld" | "kept"; answer: string | null; by: string | null; answeredAt: string | null; /** What it is against. */ against: { kind: "decision" | "hide"; id: string } }
export interface HideLine { id: string; at: string; reason: string; rule: string | null; ref: Ref; space: string | null; spaceId: string | null; /** The helper, or whoever of the team did it. */ by: string | null; helper: boolean; byUser: string | null; authorId: string | null }

export interface Case {
  began: Began;
  /** The member it is about, and whether they are somebody of the team. */
  person: Someone | null;
  author: "me" | "team" | null;
  /** The last pause, ban or lifting of theirs: only that one stands. */
  lastOnPerson: string | null;
  /** All that say something about the same words and were not decided, or the one this page began with. */
  reports: ReportLine[];
  thing: Thing | null;
  objection: ObjectionLine | null;
  hide: HideLine | null;
  /** The decision an objection is about, or what was decided on these reports. */
  made: Decided[];
  /** A decision that was begun and never finished: its row is used again. */
  draft: string | null;
  /** What the team did about the same person before, in twelve months. */
  before: Decided[];
  /** So often something else of theirs was hidden: this very thing is no "before". */
  hidden: number;
  rules: { version: number; lines: string[] } | null;
}
const YEAR = 365 * 86_400_000;

/** Null: there is nothing under this address, or it is not this person's to read. */
export async function readCase(port: TeamPort, rest: string, picked: Ref | null = null): Promise<Case | null> {
  const began = beganWith(rest);
  const byId = async (table: string, id: string) => (await port.rows(table, { where: [eq("id", id)], most: 1 }))[0];
  const named = await readNamer(port);
  let first: Row | undefined;
  let objection: Row | undefined;
  let hide: Row | undefined;
  let against: Row | undefined;
  let ref: Ref | null = null;
  switch (began.kind) {
    case "report":
      first = await byId("reports", began.id);
      if (first === undefined) return null;
      ref = refOf(first) ?? refIn(str(first["link"]), host());
      break;
    case "objection": {
      objection = await byId("objections", began.id);
      if (objection === undefined) return null;
      const decision = idOf(objection["decision_id"]);
      const hiding = idOf(objection["post_hide_id"]) ?? idOf(objection["comment_hide_id"]);
      if (decision !== null) against = await byId("decisions", decision);
      else if (hiding !== null) hide = await byId("hides", hiding);
      ref = refOf(against ?? hide ?? {});
      break;
    }
    case "hide":
      hide = await byId("hides", began.id);
      if (hide === undefined) return null;
      ref = refOf(hide);
      break;
    case "thing":
      ref = began.ref;
  }
  // Somebody of the team has just said what a report from outside is about.
  if (picked !== null) ref = picked;
  const thing = ref === null ? null : await readThing(port, ref);
  if (began.kind === "thing" && thing === null) return null;
  // A link that leads to nothing any more: the report stands by itself, and whoever decides picks the post.
  if (thing === null && first !== undefined && refOf(first) === null) ref = null;
  const about = ref === null ? null : [eq(COLUMN[ref.target], ref.id)];
  const [same, hides] = await Promise.all([
    about === null || began.kind === "objection" ? [] : port.rows("reports", { where: [...about, eq("state", "open")], order: "received_at.asc" }),
    about === null || ref!.target === "card" ? [] : port.rows("hides", { where: about, order: "created_at.desc", most: 1 }),
  ]);
  if (hide === undefined && thing?.state === "hidden") hide = hides[0];
  const closed = first !== undefined && first["state"] !== "open";
  const reports = first === undefined ? same : closed ? [first] : [first, ...same.filter((r) => r["id"] !== first!["id"])];
  const [decisions, names] = await Promise.all([
    reports.length === 0 ? (against === undefined ? [] : [against]) : port.rows("decisions", { where: [oneOf("report_id", reports.map((r) => r["id"]))] }),
    cardNames(port, [...reports.map((r) => idOf(r["reporter_id"])), idOf(objection?.["person_id"]), idOf(hide?.["helper_id"])]),
  ]);
  const person = thing?.by.kind === "member" ? thing.by.person : objection === undefined ? null : await readSomeone(port, String(objection["person_id"]));
  const personId = person?.id ?? null;
  const since = new Date(port.now() - YEAR).toISOString();
  const [author, last, before, posts, answers, rules] = await Promise.all([
    person === null ? null : standsInTeam(port, person),
    personId === null ? [] : port.rows("decisions", { where: [eq("person_id", personId), oneOf("state", ["paused", "banned", "lifted"])], order: "given_at.desc,id.desc", most: 1 }),
    personId === null ? [] : port.rows("decisions", { where: [eq("person_id", personId), { column: "state", op: "neq", value: "draft" }, { column: "given_at", op: "gte", value: since }] }),
    personId === null ? [] : port.rows("hides", { where: [eq("post_author_id", personId), { column: "created_at", op: "gte", value: since }] }),
    personId === null ? [] : port.rows("hides", { where: [eq("comment_author_id", personId), { column: "created_at", op: "gte", value: since }] }),
    readLines(port),
  ]);
  const made = decisions.filter((d) => d["state"] !== "draft").map(decidedOf(named)).sort(newest);
  return {
    began, thing, rules, made, person, author, lastOnPerson: idOf(last[0]?.["id"]), draft: idOf(decisions.find((d) => d["state"] === "draft")?.["id"]),
    reports: reports.map(lineOf(names, host())),
    objection: objection === undefined ? null : objectionLine(objection, names, named),
    hide: hide === undefined ? null : hideLine(hide, names, named, thing?.space ?? null),
    before: before.map(decidedOf(named)).filter((d) => !made.some((m) => m.id === d.id)).sort(newest),
    hidden: new Set([...posts, ...answers].filter((h) => ref === null || idOf(h[COLUMN[ref.target]]) !== ref.id).map((h) => String(h["id"]))).size,
  };
}
const objectionLine = (o: Row, names: ReadonlyMap<string, string | null>, named: (user: unknown) => string | null): ObjectionLine => {
  const decision = idOf(o["decision_id"]);
  return {
    id: String(o["id"]), personId: idOf(o["person_id"]), name: names.get(idOf(o["person_id"]) ?? "") ?? null, text: str(o["text"]) ?? "", at: String(o["created_at"]), state: o["state"] === "upheld" || o["state"] === "kept" ? o["state"] : "open", answer: str(o["answer"]), by: named(o["by_user"]), answeredAt: str(o["answered_at"]),
    against: decision !== null ? { kind: "decision", id: decision } : { kind: "hide", id: idOf(o["post_hide_id"]) ?? idOf(o["comment_hide_id"]) ?? "" },
  };
};
const hideLine = (h: Row, names: ReadonlyMap<string, string | null>, named: (user: unknown) => string | null, space: string | null): HideLine => {
  const helper = idOf(h["helper_id"]);
  return { id: String(h["id"]), at: String(h["created_at"]), reason: str(h["reason"]) ?? "", rule: str(h["rule"]), ref: refOf(h) ?? { target: "post", id: "" }, space, spaceId: idOf(h["space_id"]), by: helper === null ? named(h["by_user"]) : (names.get(helper) ?? null), helper: helper !== null, byUser: idOf(h["by_user"]), authorId: idOf(h["post_author_id"]) ?? idOf(h["comment_author_id"]) };
};
/** The rules in force, a line each, as somebody picks the one that was broken. */
export async function readLines(port: TeamPort): Promise<Case["rules"]> {
  const [row] = (await port.rows("house_rules", { where: [eq("state", "current")] })).sort((a, b) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0));
  if (row === undefined) return null;
  return { version: num(row["version"]) ?? 1, lines: linesOf(str(row["body"]) ?? "") };
}

// ── the list ──
export interface OpenCase { rest: string; about: Ref | null; space: string | null; name: string | null; team: boolean; reasons: string[]; n: number; due: string | null; police: boolean; at: string; words: string | null }
export interface DoneCase { rest: string | null; about: Ref | null; space: string | null; name: string | null; state: string; reason: string | null; by: string | null; at: string; days: number | null }
export interface Desk { open: OpenCase[]; objections: (ObjectionLine & { rest: string; mine: boolean })[]; hidings: (HideLine & { rest: string; name: string | null; words: string })[]; done: DoneCase[]; doneMore: boolean }
const DONE = 20;

export async function readDesk(port: TeamPort): Promise<Desk> {
  const [reports, objections, hides, decisions, spaces, named] = await Promise.all([
    port.rows("reports", { where: [eq("state", "open")], order: "received_at.asc" }), port.rows("objections", { where: [eq("state", "open")], order: "created_at.asc" }),
    port.rows("hides", { where: [{ column: "helper_id", op: "not_null" }], order: "created_at.desc", most: 200 }), port.rows("decisions", { where: [{ column: "state", op: "neq", value: "draft" }], order: "given_at.desc", most: DONE + 1 }),
    port.rows("spaces"), readNamer(port),
  ]);
  const refs = [...reports.map((r) => refOf(r) ?? refIn(str(r["link"]), host())), ...hides.map(refOf), ...decisions.map(refOf)].filter((r): r is Ref => r !== null);
  const idsOf = (target: Target) => [...new Set(refs.filter((r) => r.target === target).map((r) => r.id))];
  const [posts, comments, cards, team, againstDecisions, againstHides] = await Promise.all([
    port.rows("posts", { where: [oneOf("id", idsOf("post"))] }), port.rows("comments", { where: [oneOf("id", idsOf("comment"))] }), port.rows("profiles", { where: [oneOf("id", idsOf("card"))] }), readColleagues(port),
    port.rows("decisions", { where: [oneOf("id", objections.flatMap((o) => idOf(o["decision_id"]) ?? []))] }), port.rows("hides", { where: [oneOf("id", objections.flatMap((o) => idOf(o["post_hide_id"]) ?? idOf(o["comment_hide_id"]) ?? []))] }),
  ]);
  const rowOf = (ref: Ref | null): Row | undefined => (ref === null ? undefined : { post: posts, comment: comments, card: cards }[ref.target].find((r) => String(r["id"]) === ref.id));
  const names = await cardNames(port, [...refs.map((r) => idOf(rowOf(r)?.["person_id"])), ...objections.map((o) => idOf(o["person_id"])), ...hides.map((h) => idOf(h["helper_id"])), ...decisions.map((d) => idOf(d["person_id"]))]);
  const spaceName = (id: unknown) => str(spaces.find((s) => String(s["id"]) === idOf(id))?.["name"]);
  const whoWrote = (row: Row | undefined): { name: string | null; team: boolean } =>
    row === undefined ? { name: null, team: false } : yes(row["by_team"]) ? { name: team.find((c) => c.cardId === idOf(row["team_id"]))?.name ?? null, team: true } : { name: names.get(idOf(row["person_id"]) ?? "") ?? null, team: false };
  const hiddenOf = (rows: readonly Row[]) => rows.filter((r) => r["state"] === "hidden").map((r) => r["id"]);
  const kept = (await Promise.all([port.rows("decisions", { where: [eq("state", "kept_hidden"), oneOf("post_id", hiddenOf(posts))] }), port.rows("decisions", { where: [eq("state", "kept_hidden"), oneOf("comment_id", hiddenOf(comments))] })])).flat();
  const plain = (r: Row | undefined) => (str(r?.["title"]) ?? str(r?.["body"]) ?? str(r?.["about"]) ?? "").replace(/\s+/g, " ").trim();
  const open = new Map<string, OpenCase>();
  for (const r of reports) {
    const about = refOf(r) ?? refIn(str(r["link"]), host());
    const row = rowOf(about);
    // An order by the police has an hour of its own and is never one of many.
    const key = about === null || row === undefined || r["source"] === "police" ? `r${String(r["id"])}` : `${about.target}${about.id}`;
    const reason = str(r["reason"]) ?? "other";
    const due = dueOf(r);
    const before = open.get(key);
    if (before !== undefined) {
      before.n += 1;
      if (!before.reasons.includes(reason)) before.reasons.push(reason);
      if (due !== null && (before.due === null || due < before.due)) [before.due, before.rest] = [due, String(r["id"])];
      continue;
    }
    open.set(key, { rest: String(r["id"]), about: row === undefined ? null : about, space: spaceName(row?.["space_id"]), ...whoWrote(row), reasons: [reason], n: 1, due, police: r["source"] === "police", at: String(r["received_at"] ?? r["created_at"]), words: row === undefined ? (str(r["note"]) ?? str(r["link"])) : plain(row) });
  }
  const me = port.me().id;
  const seen = new Set<string>();
  const openAbout = new Set([...open.values()].flatMap((o) => (o.about === null ? [] : [`${o.about.target}${o.about.id}`])));
  return {
    open: [...open.values()].sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9")),
    objections: objections.map((o) => {
      const line = objectionLine(o, names, named);
      const against = line.against.kind === "decision" ? againstDecisions.find((d) => String(d["id"]) === line.against.id) : againstHides.find((h) => String(h["id"]) === line.against.id);
      return { ...line, rest: addressOf({ kind: "objection", id: line.id }), mine: me !== null && idOf(against?.["by_user"]) === me };
    }),
    // Still hidden, by a helper, and in no open report: the team's word on it is missing.
    hidings: hides.flatMap((h) => {
      const ref = refOf(h);
      const row = rowOf(ref);
      if (ref === null || row?.["state"] !== "hidden" || openAbout.has(`${ref.target}${ref.id}`) || seen.has(`${ref.target}${ref.id}`) || kept.some((d) => idOf(d[COLUMN[ref.target]]) === ref.id && String(d["given_at"]) >= String(h["created_at"]))) return [];
      seen.add(`${ref.target}${ref.id}`);
      return [{ ...hideLine(h, names, named, spaceName(h["space_id"])), rest: addressOf({ kind: "hide", id: String(h["id"]) }), name: whoWrote(row).name, words: plain(row) }];
    }),
    done: decisions.slice(0, DONE).map((d) => {
      const about = refOf(d);
      const report = idOf(d["report_id"]);
      const row = rowOf(about);
      const { name } = whoWrote(row);
      return { rest: report ?? (about === null ? null : addressOf({ kind: "thing", ref: about })), about, space: spaceName(row?.["space_id"]), name: name ?? names.get(idOf(d["person_id"]) ?? "") ?? null, state: str(d["state"]) ?? "", reason: str(d["reason"]), by: named(d["by_user"]), at: String(d["given_at"]), days: num(d["days"]) };
    }),
    doneMore: decisions.length > DONE,
  };
}

// ── finding the words a report from outside means ──
export interface Found extends Ref { name: string | null; words: string; at: string; space: string | null }
export async function findThings(port: TeamPort, asked: string): Promise<Found[]> {
  const words = asked.trim();
  const linked = refIn(words, host());
  const like = (...columns: string[]): Condition[] => columns.map((column) => ({ column, op: "ilike", value: `%${words}%` }));
  const [posts, comments, cards, spaces, team] = await Promise.all([
    linked?.target === "post" ? port.rows("posts", { where: [eq("id", linked.id)], most: 1 }) : port.rows("posts", { ...(words === "" ? {} : { any: like("title", "body") }), order: "created_at.desc", most: 20 }),
    linked !== null ? [] : port.rows("comments", { ...(words === "" ? {} : { any: like("body") }), order: "created_at.desc", most: 20 }),
    linked?.target === "card" ? port.rows("profiles", { where: [eq("id", linked.id)], most: 1 }) : words === "" || linked !== null ? [] : port.rows("profiles", { any: like("name", "about"), most: 10 }),
    port.rows("spaces"), readColleagues(port),
  ]);
  const names = await cardNames(port, [...posts, ...comments, ...cards].map((r) => idOf(r["person_id"])));
  const found = (target: Target) => (r: Row): Found => ({ target, id: String(r["id"]), name: yes(r["by_team"]) ? (team.find((c) => c.cardId === idOf(r["team_id"]))?.name ?? null) : (names.get(idOf(r["person_id"]) ?? "") ?? null), words: (str(r["title"]) ?? str(r[target === "card" ? "about" : "body"]) ?? "").replace(/\s+/g, " ").trim(), at: String(r["created_at"]), space: target === "card" ? null : str(spaces.find((s) => String(s["id"]) === idOf(r["space_id"]))?.["name"]) });
  return [...cards.map(found("card")), ...[...posts.map(found("post")), ...comments.map(found("comment"))].sort((a, b) => b.at.localeCompare(a.at))];
}
