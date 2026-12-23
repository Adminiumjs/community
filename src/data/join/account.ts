/** One's own account: which e-mails come, whom one hid, one's messages with the team, and leaving for good. */
import type { MemberPort } from "../core/port.ts";
import { idOf, str, yes, type Row } from "../core/rows.ts";

export const MAILS = ["reply_mails", "mention_mails", "announce_mails", "event_mails", "recording_mails", "weekly_ok"] as const;
export type MailKind = (typeof MAILS)[number];
export interface Mine { id: string; email: string | null; mails: Record<MailKind, boolean> }
export async function readAccount(port: MemberPort): Promise<Mine | null> {
  const [row] = (await port.page("people", { limit: 1 })).rows;
  return row === undefined ? null : { id: String(row["id"]), email: str(row["email"]), mails: Object.fromEntries(MAILS.map((k) => [k, yes(row[k])])) as Record<MailKind, boolean> };
}
export const setMail = (port: MemberPort, id: string, kind: MailKind, on: boolean): Promise<Row> => port.change("me", id, { [kind]: on, ...(kind === "weekly_ok" ? { weekly_asked_at: new Date(port.now()).toISOString() } : {}) });

// ── messages with the team ──
export interface Thread { id: string; subject: string; state: "open" | "answered" | "closed"; noticeId: string | null; at: string }
export interface Message { id: string; fromTeam: boolean; teamId: string | null; body: string; at: string }
export const SUBJECT_MAX = 140;
export const BODY_MAX = 4000;
const threadOf = (r: Row): Thread => ({ id: String(r["id"]), subject: str(r["subject"]) ?? "", state: r["state"] === "answered" || r["state"] === "closed" ? r["state"] : "open", noticeId: idOf(r["notice_id"]), at: String(r["created_at"]) });
export const readThreads = async (port: MemberPort): Promise<Thread[]> => (await port.all("threads")).map(threadOf);
export async function readThread(port: MemberPort, id: string): Promise<{ thread: Thread; messages: Message[] } | null> {
  const row = await port.one("threads", id);
  if (row === null) return null;
  const messages = (await port.all("thread_messages")).filter((r) => idOf(r["thread_id"]) === id);
  return { thread: threadOf(row), messages: messages.map((r) => ({ id: String(r["id"]), fromTeam: yes(r["from_team"]), teamId: idOf(r["team_id"]), body: str(r["body"]) ?? "", at: String(r["created_at"]) })) };
}
/** A message that has its thread and lost its words on the way: the next press goes on with the same thread. */
const begun = new WeakMap<MemberPort, { subject: string; id: string }>();
export async function writeToTeam(port: MemberPort, subject: string, body: string, noticeId: string | null = null): Promise<string> {
  const about = subject.trim().slice(0, SUBJECT_MAX);
  const before = begun.get(port);
  const id = before !== undefined && before.subject === about ? before.id : String((await port.make("write_to_team", { subject: about, ...(noticeId === null ? {} : { notice_id: noticeId }) }))["id"]);
  begun.set(port, { subject: about, id });
  await answerTeam(port, id, body);
  begun.delete(port);
  return id;
}
export const answerTeam = (port: MemberPort, threadId: string, body: string): Promise<Row> => port.make("answer_team", { thread_id: threadId, body: body.trim().slice(0, BODY_MAX) });

// ── changes to what they bought ──
export interface Notice { id: string; title: string; body: string; worse: boolean; from: string | null; leaveUntil: string | null; sentAt: string | null }
export const readNotices = async (port: MemberPort): Promise<Notice[]> =>
  (await port.all("change_notices"))
    .map((r) => ({ id: String(r["id"]), title: str(r["title"]) ?? "", body: str(r["body"]) ?? "", worse: yes(r["worse"]), from: str(r["effective_on"]), leaveUntil: str(r["leave_until"]), sentAt: str(r["sent_at"]) }))
    .sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt)));

// ── where they are signed in ──
export interface Device { id: string; label: string | null; lastUsedAt: number; current: boolean }
interface WithDevices { devices?: () => Promise<Device[]>; endDevice?: (id: string) => Promise<void> }
/** The devices somebody is kept signed in on, this one first; empty where nobody can say. */
export async function readDevices(port: MemberPort & WithDevices): Promise<Device[]> {
  const all = (await port.devices?.()) ?? [];
  return [...all].sort((a, b) => Number(b.current) - Number(a.current) || b.lastUsedAt - a.lastUsedAt);
}
export const endDevice = async (port: MemberPort & WithDevices, id: string): Promise<void> => port.endDevice?.(id);
