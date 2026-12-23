/**
 * The people at the door: who asks to join and what they wrote, and the team's yes or no. The row of a no stays 90 days;
 * until then the team may let the person in after all.
 */
import type { TeamPort } from "../../staff/port.ts";
import { idOf, str, type Row } from "../core/rows.ts";
import { askPage, eq, oneOf, readFaces, readNamesakes, readTeamNames, refusedBy } from "./ask.ts";

/** The most a word to the person holds. */
export const NOTE = 300;
/** How long an answer to somebody not let in is kept. */
export const KEPT_DAYS = 90;
/** From this many on, several can be answered at once. */
export const MANY = 5;
/** One that anybody could have been let in by rule waits longer than the rule needs. */
const RULE_MS = 10 * 60_000;

export interface Asking {
  id: string;
  personId: string;
  name: string | null;
  email: string | null;
  at: string;
  answers: { question: string; answer: string }[];
  /** The level they would like, and whether it costs nothing. */
  wants: { name: string } | null;
  /** The invitation they came with. */
  invitation: string | null;
  /** The name of somebody of the team, which they go by and are not. */
  namesake: string | null;
}
export interface SaidNo { id: string; name: string | null; at: string; by: string | null; note: string | null; until: string }
export interface Door {
  asking: Asking[];
  total: number;
  joining: string;
  /** Anybody may join, and people wait all the same: nobody lets them in by rule. */
  ruleOff: boolean;
  refused: SaidNo[];
}

export async function readDoor(port: TeamPort, most: number): Promise<Door> {
  const [applied, refused, [settings], levels, invitations, by, namesakes] = await Promise.all([
    askPage(port, "admissions", { where: [eq("state", "applied")], order: "created_at.asc", limit: most }),
    port.rows("admissions", { where: [eq("state", "refused")], order: "created_at.desc", most: 50 }),
    port.rows("settings", { most: 1 }),
    port.rows("levels"),
    port.rows("invitations"),
    readTeamNames(port),
    readNamesakes(port),
  ]);
  const [faces, answers] = await Promise.all([
    readFaces(port, [...applied.rows, ...refused].map((a) => idOf(a["person_id"]))),
    port.rows("join_answers", { where: [oneOf("admission_id", applied.rows.map((a) => a["id"]))] }),
  ]);
  const face = (a: Row) => faces.get(String(a["person_id"]));
  const asking = applied.rows.map((a): Asking => {
    const level = levels.find((l) => String(l["id"]) === idOf(a["wants_level_id"]));
    return {
      id: String(a["id"]), personId: String(a["person_id"]), name: face(a)?.name ?? null, email: face(a)?.email ?? null, at: String(a["created_at"]),
      answers: answers.filter((x) => String(x["admission_id"]) === String(a["id"])).flatMap((x) => (str(x["answer"]) === null ? [] : [{ question: str(x["question"]) ?? "", answer: str(x["answer"])! }])),
      wants: level === undefined ? null : { name: str(level["name"]) ?? "" },
      invitation: str(invitations.find((i) => String(i["id"]) === idOf(a["invitation_id"]))?.["label"]),
      namesake: namesakes.of(String(a["person_id"]), face(a)?.name ?? null),
    };
  });
  const joining = str(settings?.["joining"]) ?? "approval";
  return {
    asking, total: applied.total, joining,
    ruleOff: applied.rows.some((a) => (a["asked_way"] === "open" || idOf(a["invitation_id"]) !== null) && port.now() - Date.parse(String(a["created_at"])) > RULE_MS),
    refused: refused.map((a) => {
      const at = str(a["refused_at"]) ?? String(a["created_at"]);
      return { id: String(a["id"]), name: face(a)?.name ?? null, at, by: by(a["decided_by"]), note: str(a["refusal_note"]), until: new Date(Date.parse(at) + KEPT_DAYS * 86_400_000).toISOString() };
    }).sort((a, b) => b.at.localeCompare(a.at)),
  };
}

export type Answered = { to: "done" } | { to: "already"; state: string; by: string | null } | { to: "gone" };
/** Yes or no. Whoever comes second learns what the first one said: an answer is given once. */
export async function decide(port: TeamPort, id: string, answer: "active" | "refused", note = ""): Promise<Answered> {
  const now = async (): Promise<Answered | null> => {
    const [row] = await port.rows("admissions", { where: [eq("id", id)], most: 1 });
    if (row === undefined) return { to: "gone" };
    return row["state"] === "applied" ? null : { to: "already", state: str(row["state"]) ?? "", by: (await readTeamNames(port))(row["decided_by"]) };
  };
  const before = await now();
  if (before !== null) return before;
  try {
    await port.update("admissions", id, { state: answer, ...(answer === "refused" && note.trim() !== "" ? { refusal_note: note.trim() } : {}) });
    return { to: "done" };
  } catch (error) {
    // Between the look and the word somebody else answered, or the person deleted their account.
    const after = refusedBy(error) ? await now() : null;
    if (after !== null) return after;
    throw error;
  }
}
/** Several at once, one after the other: how many the word reached, and who was answered by somebody else meanwhile. */
export async function decideAll(port: TeamPort, ids: readonly string[], answer: "active" | "refused"): Promise<{ done: number; already: number }> {
  let [done, already] = [0, 0];
  for (const id of ids) if ((await decide(port, id, answer)).to === "done") done += 1; else already += 1;
  return { done, already };
}
/** A no taken back: the request waits again, its sentence and day are emptied, and the yes goes the way of every yes. */
export async function letInAfterAll(port: TeamPort, id: string): Promise<Answered> {
  try {
    await port.update("admissions", id, { state: "applied" }, "refused");
  } catch (error) {
    // Somebody else took it back first, or the person is gone: the answer below says which.
    if (!refusedBy(error)) throw error;
  }
  return decide(port, id, "active");
}
/** Whether this person's yes counts here. */
export const mayAnswer = (port: TeamPort): boolean => port.me().can("admissions", "update");
