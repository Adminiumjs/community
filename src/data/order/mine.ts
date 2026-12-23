/** What was decided about somebody, as they read it themself: the decision or the hiding, why, and their one objection to it. */
import type { MemberPort } from "../core/port.ts";
import { idOf, num, str, type Row } from "../core/rows.ts";

/** An objection comes within six months (`src/manifest/states.ts`). */
export const OBJECT_DAYS = 184;
export const OBJECTION_MOST = 4000;
const DAY = 86_400_000;

export interface MyObjection { id: string; text: string; answer: string | null; state: "open" | "upheld" | "kept"; at: string; answeredAt: string | null }
export interface Mine {
  /** A quick hiding, or a decision of the team. */
  kind: "hide" | "decision";
  id: string;
  /** A hiding is `hidden`; else what was decided. */
  state: string;
  at: string;
  law: boolean;
  rule: string | null;
  reason: string | null;
  until: string | null;
  about: { target: "post" | "comment" | "card"; id: string; words: string | null } | null;
  money: { wish: string | null; settled: "refunded" | "kept" | null; sum: number | null; why: string | null } | null;
  objection: MyObjection | null;
  /** Until when they may object; null: they did, or that time is over, or it was good news. */
  objectUntil: string | null;
}
/** Nobody objects to what was given back. */
const GOOD = new Set(["put_back", "lifted", "no_action"]);

const aboutOf = (r: Row, words: ReadonlyMap<string, string>): Mine["about"] => {
  for (const [column, target] of [["comment_id", "comment"], ["post_id", "post"], ["profile_id", "card"]] as const) {
    const id = idOf(r[column]);
    if (id !== null) return { target, id, words: words.get(`${target}/${id}`) ?? null };
  }
  return null;
};
const objectionOf = (r: Row | undefined): MyObjection | null =>
  r === undefined ? null : { id: String(r["id"]), text: str(r["text"]) ?? "", answer: str(r["answer"]), state: r["state"] === "upheld" || r["state"] === "kept" ? r["state"] : "open", at: String(r["created_at"]), answeredAt: str(r["answered_at"]) };

/** The newest first. */
export async function readMine(port: MemberPort): Promise<Mine[]> {
  const [decisions, hiddenPosts, hiddenAnswers, objections, posts, answers] = await Promise.all([
    port.all("decisions"), port.all("my_hidden_posts"), port.all("my_hidden_answers"), port.all("my_objections"),
    // What it was about, in their own words; without them the decision stands all the same.
    port.all("my_posts").catch((): Row[] => []), port.all("my_answers").catch((): Row[] => []),
  ]);
  const said = (r: Row) => [str(r["title"]), str(r["body"])].filter((x) => x !== null).join("\n");
  const words = new Map([...posts.map((r) => [`post/${String(r["id"])}`, said(r)] as const), ...answers.map((r) => [`comment/${String(r["id"])}`, said(r)] as const)].filter(([, w]) => w !== ""));
  const until = (at: string, objection: MyObjection | null, state: string): string | null => {
    const end = Date.parse(at) + OBJECT_DAYS * DAY;
    return objection !== null || GOOD.has(state) || end <= port.now() ? null : new Date(end).toISOString();
  };
  const hides = new Map([...hiddenPosts, ...hiddenAnswers].map((r) => [String(r["id"]), r]));
  const list = [
    ...decisions.map((r): Mine => {
      const id = String(r["id"]);
      const state = str(r["state"]) ?? "";
      const at = str(r["given_at"]) ?? "";
      const objection = objectionOf(objections.find((o) => idOf(o["decision_id"]) === id));
      const settled = r["settled"] === "refunded" || r["settled"] === "kept" ? r["settled"] : null;
      return {
        kind: "decision", id, state, at, law: r["basis"] === "law", rule: str(r["rule"]), reason: str(r["reason"]), until: str(r["until"])?.slice(0, 10) ?? null, about: aboutOf(r, words), objection, objectUntil: until(at, objection, state),
        money: state !== "banned" || (str(r["money"]) === null && settled === null) || r["money"] === "nothing_runs" ? null : { wish: str(r["money"]), settled, sum: num(r["settled_sum"]), why: str(r["settled_reason"]) },
      };
    }),
    ...[...hides.values()].map((r): Mine => {
      const id = String(r["id"]);
      const at = String(r["created_at"]);
      const objection = objectionOf(objections.find((o) => idOf(o["post_hide_id"]) === id || idOf(o["comment_hide_id"]) === id));
      return { kind: "hide", id, state: "hidden", at, law: false, rule: str(r["rule"]), reason: str(r["reason"]), until: null, about: aboutOf(r, words), money: null, objection, objectUntil: until(at, objection, "hidden") };
    }),
  ];
  return list.sort((a, b) => b.at.localeCompare(a.at) || Number(b.id) - Number(a.id));
}
export async function object(port: MemberPort, about: Pick<Mine, "kind" | "id" | "about">, text: string): Promise<void> {
  const link = about.kind === "decision" ? { target: "decision", decision_id: about.id } : { target: "hide", [about.about?.target === "comment" ? "comment_hide_id" : "post_hide_id"]: about.id };
  await port.make("object", { ...link, text: text.trim().slice(0, OBJECTION_MOST) });
}

export interface HouseRules { version: number; from: string | null; rules: string[]; what: string | null }
/** One rule a line. A number somebody typed in front of it is not shown twice. */
export const linesOf = (body: string): string[] => body.split("\n").map((l) => l.trim().replace(/^(?:\d{1,2}[.)]|[-*•])\s+/, "")).filter((l) => l !== "");
export async function readHouseRules(port: MemberPort): Promise<HouseRules | null> {
  // For a moment after a change both stand: the newest counts.
  const [row] = [...(await port.all("house_rules"))].sort((a, b) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0));
  return row === undefined ? null : { version: num(row["version"]) ?? 1, from: str(row["from_on"])?.slice(0, 10) ?? null, rules: linesOf(str(row["body"]) ?? ""), what: str(row["what_changed"]) };
}
