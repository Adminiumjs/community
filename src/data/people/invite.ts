/**
 * People the community brings along from somewhere else. A list is read on this device, looked at line by line, and only the
 * press of the button writes anything: one invitation to each address, once. Nobody is a member, has a contract or pays by it.
 */
import type { TeamPort } from "../../staff/port.ts";
import { idOf, num, str } from "../core/rows.ts";
import { eq, oneOf } from "./ask.ts";

/** Lines looked at in one list. */
export const LINES_MOST = 5000;
export const LABEL_MOST = 80;
const EMAIL_MOST = 254;
const NAME_MOST = 80;
export const BASES = ["member_before", "asked", "customer"] as const;
/** Why the team may write to them. Without one of these there is no invitation. */
export type Basis = (typeof BASES)[number];

export interface Sheet { columns: string[]; /** Each line with its number in the file. */ rows: { line: number; cells: string[] }[]; /** Lines beyond what is looked at. */ cut: number }
/** A list as a program saves it: with commas, semicolons or tabs, words in quotes or not; or addresses under each other. */
export function parseList(raw: string): Sheet {
  const text = raw.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
  const mark = ["\t", ";", ","].map((m) => [m, first.split(m).length] as const).sort((a, b) => b[1] - a[1])[0]!;
  const by = mark[1] > 1 ? mark[0] : ",";
  const lines: { line: number; cells: string[] }[] = [];
  let [cells, cell, quoted, line, from] = [[] as string[], "", false, 1, 1];
  const end = () => {
    lines.push({ line: from, cells: [...cells, cell].map((c) => c.trim()) });
    [cells, cell] = [[], ""];
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]!;
    if (c === "\n") line += 1;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i += 1; } else quoted = false;
    } else if (c === '"' && cell.trim() === "") { quoted = true; cell = ""; } else if (c === by) { cells.push(cell); cell = ""; } else if (c === "\n") { end(); from = line; } else if (c !== "\r") cell += c;
  }
  if (cell !== "" || cells.length > 0) end();
  while (lines.length > 0 && lines.at(-1)!.cells.every((c) => c === "")) lines.pop();
  const width = Math.max(0, ...lines.map((l) => l.cells.length));
  const head = lines[0];
  const named = head !== undefined && head.cells.some((c) => c !== "") && !head.cells.some((c) => c.includes("@"));
  const body = named ? lines.slice(1) : lines;
  return { columns: Array.from({ length: width }, (_, i) => (named ? (head.cells[i] ?? "") : "")), rows: body.slice(0, LINES_MOST), cut: Math.max(0, body.length - LINES_MOST) };
}

export interface Matched { email: number; /** -1: there is none. */ name: number; surname: number }
/** Which column holds what, by its name, and the addresses also by what stands in it. */
export function guess(sheet: Sheet): Matched {
  const at = (re: RegExp, but: number[] = []) => sheet.columns.findIndex((c, i) => re.test(c) && !but.includes(i));
  const most = sheet.columns.map((_, i) => sheet.rows.filter((r) => (r.cells[i] ?? "").includes("@")).length);
  const best = Math.max(0, ...most);
  const named = at(/e-?mail|adress|address/i);
  const email = best === 0 ? named : named !== -1 && most[named] === best ? named : most.indexOf(best);
  const surname = at(/surname|last.?name|family.?name|nachname|familienname/i, [email]);
  const first = at(/first.?name|given.?name|vorname/i, [email, surname]);
  const name = first !== -1 ? first : at(/name/i, [email, surname]);
  return { email, name: name === -1 ? surname : name, surname: name === -1 ? -1 : surname };
}

export type Fault = { is: "empty" } | { is: "none"; typed: string } | { is: "wrong"; typed: string } | { is: "twice"; line: number } | { is: "member" } | { is: "asking" } | { is: "banned" } | { is: "invited"; at: string | null };
export interface Ready { line: number; email: string; name: string | null }
export interface Looked { ready: Ready[]; faults: { line: number; email: string; fault: Fault }[] }
const MAIL = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@.<>(),;:"[\]\\]{2,}$/;
/** "Ada <ada@example.com>" as some programs write it, and an address with a link in front. */
const addressIn = (cell: string): string => (/<([^<>]+)>/.exec(cell)?.[1] ?? cell).replace(/^mailto:/i, "").trim().toLowerCase();

/** What the list itself says, before anybody is asked. */
export function lookAt(sheet: Sheet, m: Matched): Looked {
  const out: Looked = { ready: [], faults: [] };
  const seen = new Map<string, number>();
  for (const { line, cells } of sheet.rows) {
    const typed = cells[m.email] ?? "";
    const email = addressIn(typed);
    const no = (fault: Fault) => out.faults.push({ line, email: typed, fault });
    if (cells.every((c) => c === "") || typed === "") no({ is: "empty" });
    else if (!email.includes("@")) no({ is: "none", typed });
    else if (!MAIL.test(email) || email.length > EMAIL_MOST) no({ is: "wrong", typed });
    else if (seen.has(email)) no({ is: "twice", line: seen.get(email)! });
    else {
      seen.set(email, line);
      const name = [m.name, m.surname].map((i) => (i === -1 ? "" : (cells[i] ?? ""))).filter((c) => c !== "").join(" ").slice(0, NAME_MOST).trim();
      out.ready.push({ line, email, name: name === "" ? null : name });
    }
  }
  return out;
}
const parts = <T,>(all: readonly T[], n = 100): T[][] => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));
/** Whoever is here already, asks to be, was sent an invitation once or was banned, is left out: only read, nothing is written. */
export async function tryOut(port: TeamPort, looked: Looked): Promise<Looked> {
  const known = new Map<string, Fault>();
  for (const some of parts(looked.ready.map((r) => r.email))) {
    const [people, invited] = await Promise.all([port.rows("people", { where: [oneOf("email", some)] }), port.rows("invite_list", { where: [oneOf("email", some)] })]);
    for (const i of invited) known.set(String(i["email"]).toLowerCase(), { is: "invited", at: str(i["sent_at"]) });
    const admissions = await port.rows("admissions", { where: [oneOf("person_id", people.map((p) => p["id"]))] });
    for (const p of people) {
      const state = admissions.find((a) => idOf(a["person_id"]) === String(p["id"]))?.["state"];
      if (state === "banned") known.set(String(p["email"]).toLowerCase(), { is: "banned" });
      else if (state === "active" || state === "paused") known.set(String(p["email"]).toLowerCase(), { is: "member" });
      else if (state === "applied") known.set(String(p["email"]).toLowerCase(), { is: "asking" });
    }
  }
  return {
    ready: looked.ready.filter((r) => !known.has(r.email)),
    faults: [...looked.faults, ...looked.ready.flatMap((r) => { const fault = known.get(r.email); return fault === undefined ? [] : [{ line: r.line, email: r.email, fault }]; })].sort((a, b) => a.line - b.line),
  };
}

export interface Sending { invitationId: string | null; /** Address → its row. */ rows: Map<string, string>; sent: Set<string> }
export const NOTHING_SENT = (): Sending => ({ invitationId: null, rows: new Map(), sent: new Set() });
/**
 * One invitation for the whole list, which works for as many people as are on it, and one mail to each. `now` remembers what
 * is done, so that a second press after a broken line goes on where it stopped.
 */
export async function sendInvitations(port: TeamPort, people: readonly Ready[], how: { label: string; levelId: string | null; basis: Basis }, now: Sending, step: (done: number) => void): Promise<void> {
  now.invitationId ??= String((await port.create("invitations", { label: how.label.trim().slice(0, LABEL_MOST), level_id: how.levelId, uses_most: people.length }))["id"]);
  for (const p of people) {
    if (now.sent.has(p.email)) continue;
    let row = now.rows.get(p.email);
    if (row === undefined) {
      // The answer to an earlier try may have been lost: the row is there then.
      const there = now.rows.size > 0 || now.sent.size > 0 ? (await port.rows("invite_list", { where: [eq("invitation_id", now.invitationId), eq("email", p.email)], most: 1 }))[0] : undefined;
      row = String((there ?? (await port.create("invite_list", { invitation_id: now.invitationId, email: p.email, name: p.name, basis: how.basis })))["id"]);
      now.rows.set(p.email, row);
      if (there !== undefined && there["state"] !== "ready") { now.sent.add(p.email); continue; }
    }
    await port.update("invite_list", row, { state: "sent" });
    now.sent.add(p.email);
    step(now.sent.size);
  }
}

export interface Batch { id: string; label: string; at: string; works: boolean; level: string | null; /** Addresses on it. */ total: number; /** Not sent yet: the line broke in the middle. */ ready: number; joined: number }
export const BATCHES_PAGE = 10;
export const NAMES_PAGE = 50;
/** What was sent before, newest first. An address nobody joined with leaves by itself after 90 days. */
export async function readBatches(port: TeamPort, most: number): Promise<{ batches: Batch[]; more: boolean }> {
  const [{ rows, total }, levels] = await Promise.all([port.page("invitations", { order: "id.desc", limit: most }), port.rows("levels")]);
  const count = async (id: string, state?: string) => (await port.page("invite_list", { where: [eq("invitation_id", id), ...(state === undefined ? [] : [eq("state", state)])], limit: 1 })).total;
  const batches = await Promise.all(rows.map(async (i): Promise<Batch> => {
    const id = String(i["id"]);
    const [all, ready] = await Promise.all([count(id), count(id, "ready")]);
    // The invitation itself counts who came in with it.
    return { id, label: str(i["label"]) ?? "", at: String(i["created_at"]), works: num(i["open"]) === 1, level: str(levels.find((l) => String(l["id"]) === idOf(i["level_id"]))?.["name"]), total: all, ready, joined: num(i["used"]) ?? 0 };
  }));
  // An invitation made as a link to hand out has nobody on its list, and stands with the settings.
  return { batches: batches.filter((b) => b.total > 0), more: total > rows.length };
}
export interface Invited { id: string; email: string; state: string }
export async function readInvited(port: TeamPort, batchId: string, most: number): Promise<{ people: Invited[]; total: number }> {
  const { rows, total } = await port.page("invite_list", { where: [eq("invitation_id", batchId)], order: "id.asc", limit: Math.min(most, 200) });
  const all = [...rows];
  while (all.length < Math.min(most, total)) {
    const next = (await port.page("invite_list", { where: [eq("invitation_id", batchId)], order: "id.asc", offset: all.length, limit: Math.min(200, most - all.length) })).rows;
    if (next.length === 0) break;
    all.push(...next);
  }
  return { people: all.map((p) => ({ id: String(p["id"]), email: str(p["email"]) ?? "", state: str(p["state"]) ?? "ready" })), total };
}
export async function sendRest(port: TeamPort, batch: Batch): Promise<void> {
  for (const p of await port.rows("invite_list", { where: [eq("invitation_id", batch.id), eq("state", "ready")] })) await port.update("invite_list", String(p["id"]), { state: "sent" });
}
/** Forgets an address. Whoever joined stays; whoever has the mail can still use its link while the invitation works. */
export const forgetInvited = (port: TeamPort, id: string): Promise<void> => port.remove("invite_list", id);
