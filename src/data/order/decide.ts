/**
 * Deciding: a person picks the step and says why, and Adminium does what follows from it in the same write. The report is closed
 * first, and only while it is still open, so of two people who press at once one is told that the other was quicker.
 */
import type { TeamPort } from "../../staff/port.ts";
import { Refused } from "../core/port.ts";
import type { Row } from "../core/rows.ts";
import { usualStep } from "../core/usual.ts";
import { columnOf, otherThan, readNamer, type Case, type ReportLine, type Thing } from "./cases.ts";

export const REASON_MOST = 1000;
/** A hiding has less room for its reason than a decision. */
export const HIDE_MOST = 300;
export const RULE_MOST = 300;

/** What somebody can pick. `hidden_now` is a decision that hides; `kept_hidden` leaves hidden what is hidden. */
export type Step = "no_action" | "hidden_now" | "kept_hidden" | "put_back" | "removed" | "warned" | "paused" | "banned" | "card_emptied";
/** Steps that are about the person, not about the words. */
export const ABOUT_PERSON: ReadonlySet<Step> = new Set(["warned", "paused", "banned"]);

/** The steps there are for these words, now: what is hidden or removed can come back, what is gone can't go again, and nobody shuts a colleague out. */
export function stepsFor(thing: Thing | null, inTeam: boolean): Step[] {
  if (thing === null) return ["no_action"];
  const person = thing.by.kind === "member" && !inTeam ? thing.by.person : null;
  const standing = person?.admission?.state;
  const steps: Step[] = person === null ? [] : ["warned", ...(standing === "active" || standing === "paused" ? (["paused", "banned"] as const) : [])];
  if (thing.target === "card") return ["no_action", ...(thing.state === "emptied" ? [] : (["card_emptied"] as const)), ...steps];
  switch (thing.state) {
    case "hidden": return ["kept_hidden", "put_back", "removed", ...steps];
    // Only a member's words can be hidden: what the team wrote stands or goes.
    case "shown": return ["no_action", ...(thing.by.kind === "member" ? (["hidden_now"] as const) : []), "removed", ...steps];
    case "removed": return ["no_action", ...(thing.comesBack ? (["put_back"] as const) : []), ...steps];
    default: return ["no_action", ...steps];
  }
}
/** The step that is usual here, for its mark. Never picked for anybody. */
export function usualFor(steps: readonly Step[], reason: string | null, thing: Thing | null): Step | null {
  const usual = usualStep(reason, thing?.target ?? null);
  const step = usual === "kept_hidden" && thing?.state === "shown" ? "hidden_now" : usual;
  return step !== null && steps.includes(step) ? step : null;
}

/** Somebody else decided it meanwhile. `by`: who, where their card says so. */
export class Already extends Error {
  readonly by: string | null;
  constructor(by: string | null) {
    super("decided already");
    this.name = "Already";
    this.by = by;
  }
}
/** The step can't be taken any more: the words or the person stand differently now. */
export class Moved extends Error {}

export interface Ground { law: boolean; rule: string; version: number | null; reason: string }
export interface Verdict extends Ground {
  step: Exclude<Step, "paused" | "banned">;
  /** For a warning: the words go too. */
  alsoRemove?: boolean;
}
export const groundOf = (g: Ground): Row => ({ basis: g.law ? "law" : "rules", rule: g.rule.trim() === "" ? null : g.rule.trim().slice(0, RULE_MOST), rules_version: g.law ? null : g.version, reason: g.reason.trim().slice(0, REASON_MOST) });
/** The link columns of the words a decision is about, and all of them empty where there are none: a draft may be used again. */
export const linksOf = (thing: Pick<Thing, "target" | "id"> | null): Row => ({ post_id: null, comment_id: null, profile_id: null, ...(thing === null ? {} : { [columnOf(thing.target)]: thing.id }) });

const refused = (error: unknown): error is Refused => error instanceof Refused || (error as { status?: number }).status !== undefined;
export const statusOf = (error: unknown): number | null => (refused(error) ? ((error as { status: number }).status ?? null) : null);

/** Writes the decision down as a draft: into one that was begun and never finished, else a new one. */
export async function draftOf(port: TeamPort, draft: string | null, values: Row): Promise<string> {
  return String((draft === null ? await port.create("decisions", values) : await port.update("decisions", draft, values))["id"]);
}
/** Before anything is written: nobody else has closed one of these reports meanwhile. */
export async function stillOpen(port: TeamPort, one: Pick<Case, "reports">): Promise<void> {
  const open = one.reports.filter((r) => r.open).map((r) => r.id);
  if (open.length === 0) return;
  const now = await port.rows("reports", { where: [{ column: "id", op: "in", value: open }] });
  if (now.some((r) => r["state"] !== "open")) throw new Already(await whoDecided(port, open));
}
/** Closes every report about these words. The first is the one that counts: whoever closed it decides. */
export async function claim(port: TeamPort, one: Pick<Case, "reports">, acted: boolean): Promise<void> {
  await stillOpen(port, one);
  const open = one.reports.filter((r) => r.open);
  for (const [i, r] of open.entries()) {
    try {
      await port.update("reports", r.id, { state: "decided", acted }, "open");
    } catch (error) {
      if (statusOf(error) !== 409) throw error;
      if (i === 0) throw new Already(await whoDecided(port, [r.id]));
    }
  }
}
async function whoDecided(port: TeamPort, reports: string[]): Promise<string | null> {
  const [made, named] = await Promise.all([port.rows("decisions", { where: [{ column: "report_id", op: "in", value: reports }, { column: "state", op: "neq", value: "draft" }] }), readNamer(port)]);
  return named(made[0]?.["by_user"]);
}
const TABLE = { post: "posts", comment: "comments", card: "profiles" } as const;
/** Before anything is written: do the words still stand as the page shows them? */
export async function stillSo(port: TeamPort, thing: Thing | null): Promise<void> {
  if (thing === null) return;
  const [now] = await port.rows(TABLE[thing.target], { where: [{ column: "id", op: "eq", value: thing.id }], most: 1 });
  if (now?.["state"] !== thing.state) throw new Moved("the words stand differently now");
}
/** Gives a draft its word; what follows from it is done by Adminium in the same moment. */
export async function pronounce(port: TeamPort, id: string, state: string): Promise<void> {
  try {
    await port.update("decisions", id, { state }, "draft");
  } catch (error) {
    if (statusOf(error) === 409) throw new Moved("the words or the person moved on");
    throw error;
  }
}
/** Removes the words as a decision of its own, beside one about the person. */
export async function removeToo(port: TeamPort, thing: Thing, ground: Ground, reportId: string | null): Promise<void> {
  const id = await draftOf(port, null, { ...groundOf(ground), ...linksOf(thing), report_id: reportId, person_id: thing.by.kind === "member" ? thing.by.person.id : null });
  await pronounce(port, id, "removed");
}
export const reportOf = (one: Pick<Case, "reports">): string | null => one.reports[0]?.id ?? null;

export async function decide(port: TeamPort, one: Case, verdict: Verdict): Promise<string> {
  const { thing } = one;
  await stillOpen(port, one);
  await stillSo(port, thing);
  const person = thing?.by.kind === "member" ? thing.by.person.id : null;
  // Where nothing follows nobody is told, so the decision doesn't stand with the person: they would learn that somebody reported them.
  const values: Row = { ...groundOf(verdict), ...linksOf(thing), report_id: reportOf(one), person_id: verdict.step === "no_action" ? null : person };
  const id = await draftOf(port, one.draft, values);
  await claim(port, one, verdict.step !== "no_action" && verdict.step !== "put_back");
  if (verdict.step === "hidden_now" && thing !== null) {
    try {
      await port.create("hides", { space_id: thing.spaceId, target: thing.target, [columnOf(thing.target)]: thing.id, reason: verdict.reason.trim().slice(0, HIDE_MOST), rule: values["rule"] });
    } catch (error) {
      if (![400, 403, 409].includes(statusOf(error) ?? 0)) throw error;
      throw new Moved("it isn't shown any more");
    }
  }
  if (verdict.alsoRemove === true && thing !== null) await removeToo(port, thing, verdict, reportOf(one));
  await pronounce(port, id, verdict.step === "hidden_now" ? "kept_hidden" : verdict.step);
  return id;
}

// ── an order by the police or a court, typed in by the owner ──
export async function typeInOrder(port: TeamPort, order: { note: string; link: string }): Promise<string> {
  const row = await port.create("reports", { source: "police", reason: "illegal", note: order.note.trim() === "" ? null : order.note.trim().slice(0, 2000), link: order.link.trim() === "" ? null : order.link.trim().slice(0, 500), good_faith: true });
  return String(row["id"]);
}
/** A report from outside carries a link, an order by the police not even that: whoever looks at it says what it is about, until it is decided. A member's names it already. */
export const mayPick = (report: ReportLine | undefined): boolean => report !== undefined && report.open && report.source !== "member";
export async function pick(port: TeamPort, reportId: string, thing: Thing): Promise<void> {
  await port.update("reports", reportId, { target: thing.target, space_id: thing.spaceId, ...linksOf(thing) });
}

// ── objections ──
/** What an objection that is right undoes: words, a pause or a ban, or nothing that can be undone. `removed`: too long ago to come back. */
export type Undo = { what: "words" } | { what: "pause" | "ban"; admissionId: string } | { what: "removed" } | { what: "nothing" };
export function undoOf(one: Case): Undo {
  const { thing } = one;
  const decision = one.objection?.against.kind === "decision" ? one.made[0] : undefined;
  const admission = one.person?.admission ?? null;
  if (decision !== undefined && (decision.state === "paused" || decision.state === "banned"))
    return admission?.state === decision.state && one.lastOnPerson === decision.id ? { what: decision.state === "paused" ? "pause" : "ban", admissionId: admission.id } : { what: "nothing" };
  if (thing === null || thing.target === "card") return { what: "nothing" };
  if (thing.state === "hidden") return { what: "words" };
  if (thing.state === "removed") return { what: thing.comesBack ? "words" : "removed" };
  return { what: "nothing" };
}
/** Closes the objection, and takes back what can be taken back. Closing comes first: of two answers one counts. */
export async function answerObjection(port: TeamPort, one: Case, right: boolean, answer: string): Promise<void> {
  const objection = one.objection!;
  try {
    await port.update("objections", objection.id, { state: right ? "upheld" : "kept", answer: answer.trim().slice(0, REASON_MOST) }, "open");
  } catch (error) {
    if (statusOf(error) !== 409) throw error;
    const [[now], named] = await Promise.all([port.rows("objections", { where: [{ column: "id", op: "eq", value: objection.id }], most: 1 }), readNamer(port)]);
    throw new Already(named(now?.["by_user"]));
  }
  if (right) await takeBack(port, one, answer);
}
/** What follows from an objection that was right: a new decision, with the answer as its reason. */
export async function takeBack(port: TeamPort, one: Case, answer: string): Promise<void> {
  const undo = undoOf(one);
  if (undo.what === "nothing" || undo.what === "removed") return;
  const words = undo.what === "words";
  const ground = { law: one.made[0]?.law ?? false, rule: "", version: null, reason: answer };
  const id = await draftOf(port, null, { ...groundOf(ground), ...linksOf(words ? one.thing : null), person_id: one.objection!.personId, ...(words ? {} : { admission_id: undo.admissionId }) });
  await pronounce(port, id, words ? "put_back" : "lifted");
}

/** Why somebody may not decide this themself, while somebody else could: they decided it before, or it is about them. */
export type NotYou = { why: "decided" | "yours"; other: string; /** Their card in the team. */ cardId: string | null };
export async function notYou(port: TeamPort, one: Case): Promise<NotYou | null> {
  const me = port.me().id;
  if (me === null) return null;
  const decidedBy = one.objection === null ? null : one.objection.against.kind === "decision" ? (one.made[0]?.byUser ?? null) : (one.hide?.helper === true ? null : (one.hide?.byUser ?? null));
  const own = one.thing?.by.kind === "team" ? one.thing.by.userId === me : one.author === "me";
  if (decidedBy !== me && !own) return null;
  const other = await otherThan(port, me);
  return other === null ? null : { why: own ? "yours" : "decided", other: other.name, cardId: other.cardId };
}
