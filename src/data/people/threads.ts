/**
 * Messages between the team and one member. Each conversation is one person's: whoever of the team writes, the member sees a
 * name and a card of the team, never an account. A new message opens it again, so after the team wrote it is marked answered.
 */
import type { TeamPort } from "../../staff/port.ts";
import { filesOf, idOf, str, yes, type Row } from "../core/rows.ts";
import { cardToWrite } from "../run/start.ts";
import { askPage, eq, oneOf, readFaces, readTeamNames, type Face } from "./ask.ts";

export const SUBJECT_MOST = 140;
export const BODY_MOST = 4000;
/** One message to so many people at once, each in a conversation of their own. */
export const TOGETHER = 50;
export const THREADS_PAGE = 25;

export type ThreadState = "open" | "answered" | "closed";
export interface ThreadLine {
  id: string;
  person: Face;
  subject: string;
  state: ThreadState;
  /** The words that came last, and when. */
  last: string;
  at: string;
  noticeId: string | null;
}
export interface Said { id: string; team: boolean; by: string | null; picture: string | null; body: string; at: string; read: boolean }
export interface ThreadWhole extends ThreadLine {
  messages: Said[];
  /** Who of the team answers it: their number in Adminium, and the name on their card. */
  taken: { id: string; name: string | null } | null;
  /** Somebody of the team can write to them: their account is still there. */
  reachable: boolean;
  notice: { sentAt: string | null } | null;
}

const NOBODY: Face = { id: "", name: null, email: null, picture: null };
const stateOf = (r: Row): ThreadState => (r["state"] === "answered" || r["state"] === "closed" ? r["state"] : "open");

/** The newest first. A database may keep whole seconds: of two messages from the same one, the higher number came later. */
const newest = (a: Row, b: Row) => String(b["created_at"]).localeCompare(String(a["created_at"])) || Number(b["id"]) - Number(a["id"]);

const lines = async (port: TeamPort, rows: Row[]): Promise<ThreadLine[]> => {
  const [faces, messages] = await Promise.all([readFaces(port, rows.map((r) => idOf(r["person_id"]))), port.rows("thread_messages", { where: [oneOf("thread_id", rows.map((r) => r["id"]))], order: "created_at.desc,id.desc" })]);
  return rows.map((r) => {
    const last = messages.filter((m) => String(m["thread_id"]) === String(r["id"])).sort(newest)[0];
    return { id: String(r["id"]), person: faces.get(String(r["person_id"])) ?? { ...NOBODY, id: idOf(r["person_id"]) ?? "" }, subject: str(r["subject"]) ?? "", state: stateOf(r), last: str(last?.["body"]) ?? "", at: str(last?.["created_at"]) ?? String(r["created_at"]), noticeId: idOf(r["notice_id"]) };
  });
};

export interface Inbox { open: ThreadLine[]; others: ThreadLine[]; /** All that are not open. */ total: number }
/** Those that wait for the team, longest first, and after them the newest of the others. */
export async function readInbox(port: TeamPort, most: number): Promise<Inbox> {
  const [open, others] = await Promise.all([
    port.rows("threads", { where: [eq("state", "open")], order: "created_at.asc", most: 200 }),
    askPage(port, "threads", { where: [oneOf("state", ["answered", "closed"])], order: "created_at.desc", limit: most }),
  ]);
  return { open: (await lines(port, open)).sort((a, b) => a.at.localeCompare(b.at)), others: (await lines(port, others.rows)).sort((a, b) => b.at.localeCompare(a.at)), total: others.total };
}
export const threadsOf = async (port: TeamPort, personId: string): Promise<ThreadLine[]> => (await lines(port, await port.rows("threads", { where: [eq("person_id", personId)], order: "created_at.desc", most: 20 }))).sort((a, b) => b.at.localeCompare(a.at));

export async function readWhole(port: TeamPort, id: string): Promise<ThreadWhole | null> {
  const [row] = await port.rows("threads", { where: [eq("id", id)], most: 1 });
  if (row === undefined) return null;
  const notice = idOf(row["notice_id"]);
  const [[line], messages, cards, names, notices] = await Promise.all([
    lines(port, [row]), port.rows("thread_messages", { where: [eq("thread_id", id)], order: "created_at.asc,id.asc" }), port.rows("team"), readTeamNames(port),
    notice === null ? [] : port.rows("change_notices", { where: [eq("id", notice)], most: 1 }),
  ]);
  const taken = idOf(row["assigned_to"]);
  return {
    ...line!,
    reachable: line!.person.email !== null,
    taken: taken === null ? null : { id: taken, name: names(taken) },
    notice: notice === null ? null : { sentAt: str(notices[0]?.["sent_at"]) },
    messages: messages.map((m) => {
      const team = yes(m["from_team"]);
      const card = cards.find((c) => String(c["id"]) === idOf(m["team_id"]));
      return { id: String(m["id"]), team, by: team ? str(card?.["name"]) : line!.person.name, picture: team ? (filesOf(card?.["picture"])[0]?.id ?? null) : line!.person.picture, body: str(m["body"]) ?? "", at: String(m["created_at"]), read: str(m["read_at"]) !== null };
    }),
  };
}
/** The member's words were seen by the team. Nothing depends on it, so nobody is told when it does not work. */
export async function markRead(port: TeamPort, thread: ThreadWhole): Promise<void> {
  const at = new Date(port.now()).toISOString();
  for (const m of thread.messages) if (!m.team && !m.read) await port.update("thread_messages", m.id, { read_at: at }).catch(() => undefined);
}

export class NoCard extends Error {}
async function write(port: TeamPort, threadId: string, personId: string, body: string): Promise<void> {
  const card = await cardToWrite(port);
  if (card === null) throw new NoCard("nobody of the team can be named under this message");
  await port.create("thread_messages", { thread_id: threadId, person_id: personId, from_team: true, team_id: card, body: body.trim() });
  // The words are on their way whatever happens now: a conversation left open is only read twice.
  await port.update("threads", threadId, { state: "answered" }).catch(() => undefined);
}
export const reply = (port: TeamPort, thread: Pick<ThreadLine, "id" | "person">, body: string): Promise<void> => write(port, thread.id, thread.person.id, body);
export const setClosed = async (port: TeamPort, id: string, closed: boolean): Promise<void> => void (await port.update("threads", id, { state: closed ? "closed" : "open" }));
/** Says who answers it, or that nobody does. */
export const take = async (port: TeamPort, id: string, on: boolean): Promise<void> => void (await port.update("threads", id, { assigned_to: on ? port.me().id : null }));

/**
 * A new conversation with each of these people, and the first message in it. Whoever got theirs is told apart from whoever did
 * not, so that a second press writes to nobody twice.
 */
export async function writeTo(port: TeamPort, personIds: readonly string[], subject: string, body: string, sent: Set<string> = new Set()): Promise<{ firstId: string | null; sent: Set<string> }> {
  if ((await cardToWrite(port)) === null) throw new NoCard("nobody of the team can be named under this message");
  let firstId: string | null = null;
  for (const personId of personIds) {
    if (sent.has(personId)) continue;
    const thread = await port.create("threads", { person_id: personId, subject: subject.trim() });
    await write(port, String(thread["id"]), personId, body);
    sent.add(personId);
    firstId ??= String(thread["id"]);
  }
  return { firstId, sent };
}
