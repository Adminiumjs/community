/**
 * Joining: who they are, their answers, the request, their card. Each step looks first whether it was done before, so a second
 * press, a reload or a line that broke halfway goes on where it stopped.
 */
import type { MemberPort } from "../core/port.ts";
import { Refused } from "../core/port.ts";
import { idOf, str, type Row } from "../core/rows.ts";

export interface JoinForm {
  name: string;
  /** What they answered, by the question. */
  answers: Record<string, string>;
  rulesVersion: number;
  code: string | null;
  levelId: string | null;
  /** Null: not asked, or not answered. */
  weekly: boolean | null;
}
/**
 * `in`: let in. `waiting`: somebody reads it first. `code`: the invitation is used, over or not one, and nothing was sent.
 * `slow`: they will be let in, by the open door or by the invitation Adminium took, and it has not written it down yet: what
 * it queued before, such as the e-mails of a post, goes first.
 */
export type Joined = "in" | "waiting" | "code" | "slow";
/** So long an invitation that Adminium took may take to let somebody in; after it the page says that the team looks at the request. */
export const LET_IN_MS = 10 * 60_000;

const TRIES = { open: 15, code: 6 };
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const myAdmission = async (port: MemberPort): Promise<Row | undefined> => (await port.page("my_admission", { limit: 1 })).rows[0];

export async function join(port: MemberPort, personId: string, form: JoinForm, joining: "open" | "approval" | "invitation", every = 2000): Promise<Joined> {
  const name = form.name.trim();
  await port.change("me", personId, { name, adult: true, ...(form.weekly === null ? {} : { weekly_ok: form.weekly, weekly_asked_at: new Date(port.now()).toISOString() }) });
  let admission = await myAdmission(port);
  if (admission === undefined) {
    const answers = Object.entries(form.answers).map(([question_id, answer]) => ({ question_id, answer: answer.trim() })).filter((a) => a.answer !== "");
    const asked = { rules_version: form.rulesVersion, ...(form.code === null ? {} : { invitation_code: form.code }), ...(form.levelId === null ? {} : { wants_level_id: form.levelId }) };
    try {
      await port.make("ask", asked, answers.length === 0 ? undefined : { join_answers: answers });
    } catch (error) {
      if (form.code !== null && error instanceof Refused && error.details["column"] === "invitation_code" && (await myAdmission(port)) === undefined) {
        // Where one gets in without it, a code that has run out stops nobody.
        return joining === "invitation" ? "code" : join(port, personId, { ...form, code: null }, joining, every);
      }
      // The level went off the shop while they typed: the request is worth more than the wish.
      if (form.levelId !== null && error instanceof Refused && error.status === 400 && (await myAdmission(port)) === undefined) return join(port, personId, { ...form, levelId: null }, joining, every);
      // It may have been there already: a second tab, or an answer that got lost.
      if ((await myAdmission(port).catch(() => undefined)) === undefined) throw error;
    }
  }
  const tries = form.code !== null ? TRIES.code : joining === "open" ? TRIES.open : 1;
  for (let i = 0; i < tries; i += 1) {
    if (i > 0) await pause(every);
    admission = await myAdmission(port);
    if (admission?.["state"] === "active") break;
  }
  const state = str(admission?.["state"]);
  await makeCard(port, idOf(admission?.["id"]), name);
  if (state === "active") return "in";
  return form.code !== null || joining === "open" ? "slow" : "waiting";
}
/** Their name card, once. Members see its name, never the account's. */
export async function makeCard(port: MemberPort, admissionId: string | null, name: string): Promise<void> {
  if (admissionId === null || (await port.page("my_card", { limit: 1 })).rows.length > 0) return;
  try {
    await port.make("make_card", { admission_id: admissionId, name: name.slice(0, 60) });
  } catch (error) {
    if ((await port.page("my_card", { limit: 1 }).catch(() => ({ rows: [] }))).rows.length === 0) throw error;
  }
}

/** Their request as they sent it, and what became of it. */
export interface Request { askedAt: string | null; way: string | null; answers: { question: string; answer: string }[]; levelId: string | null; note: string | null; refusedAt: string | null; /** When Adminium deletes a request that was refused. */ keptUntil: string | null }
/** Refused requests are deleted so many days later (`src/manifest/record-classes.ts`). */
export const KEPT_DAYS = 90;
export async function readRequest(port: MemberPort): Promise<Request | null> {
  const row = await myAdmission(port);
  if (row === undefined) return null;
  const answers = await port.all("join_answers").catch(() => []);
  const refusedAt = str(row["refused_at"]);
  return {
    askedAt: str(row["created_at"]), way: str(row["asked_way"]), answers: answers.map((a) => ({ question: str(a["question"]) ?? "", answer: str(a["answer"]) ?? "" })), levelId: idOf(row["wants_level_id"]), note: str(row["refusal_note"]),
    refusedAt, keptUntil: refusedAt === null ? null : new Date(Date.parse(refusedAt) + KEPT_DAYS * 86_400_000).toISOString(),
  };
}
/** A name as a card takes it: up to sixty letters, and no phone number. */
export type NameProblem = "missing" | "digits" | null;
export const nameProblem = (name: string): NameProblem => (name.trim() === "" ? "missing" : (name.match(/\d/g)?.length ?? 0) > 4 ? "digits" : null);
