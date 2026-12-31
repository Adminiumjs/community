/**
 * Pencil Harbour in memory: the members' port and the team's, over the same rows. A door answers what `src/manifest/public.ts`
 * says it answers, for whoever is signed in: its filters, whose rows, and the gate are read from there and judged here, so a
 * page that works on the sample sees no more than it would on a live install. What Adminium refuses is refused here, by the
 * manifest's own rules (`keeps.ts`) and in Adminium's own words. Nothing leaves the browser.
 */
import type { PublicPayments, PublicTexts } from "@adminiumjs/public-client";

import type { Column } from "../../manifest/columns.ts";
import { PUBLIC_ACCESS } from "../../manifest/public.ts";
import { BELONGS } from "../../manifest/belongs.ts";
import { PEOPLE } from "../../manifest/people.ts";
import { ROLES } from "../../manifest/roles.ts";
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { STATES } from "../../manifest/states.ts";
import { TABLES } from "../../manifest/tables.ts";
import { sampleMemberships, type SampleMoney } from "../join/sample-money.ts";
import type { Answer, Condition, Question, Reach, RowsQuery, TeamPort } from "../../staff/port.ts";
import MOST from "../core/door-pages.json" with { type: "json" };
import { Refused, type Door, type KeptDevice, type MemberPort, type Posts } from "../core/port.ts";
import { num, yes, type Row as Open } from "../core/rows.ts";
import { samplePeople, sampleRows, SAMPLE_NOW, SAMPLE_ZONE, toIso } from "./harbour.ts";
import { Broken, judgeChange, judgeGone, judgeNew, workedOut, type Around } from "./keeps.ts";
import { LEGAL } from "./legal.ts";
import { drawingOf } from "./pictures.ts";
import { sampleTeamMoney } from "./team-money.ts";
import { instantOf, link, linked, workOut, type Cell, type Row, type Rows } from "./worked.ts";

type Loose = Record<string, unknown>;
interface Step { table: string; by: string; empty?: string[]; set?: Record<string, Cell> }
/** What becomes of what somebody made, by their word as they leave. */
const CHOICES = (PUBLIC_ACCESS.find((e) => e["forget"] !== undefined)!["forget"] as { choices: Record<Posts, Step[]> }).choices;
type Entry = (typeof PUBLIC_ACCESS)[number];
interface Life {
  moves: Record<string, (string | { to: string; undo?: true; clears?: string[] })[]>;
  timed?: { from: string; to: string; at: { column: string; plus?: { days: number }; time?: string } }[];
  children?: Record<string, { via: string; moveOnCreate?: string }>;
  effects?: { on: { to: string }; via: string; set: { state: string } }[];
}
const LIVES = STATES as unknown as Record<string, Life>;
interface Where { column: string; in?: unknown[]; empty?: boolean }
interface HeldRow { table: string; by: string; where?: Where[]; match?: { column: string; row: string; through?: { table: string; from: string; to: string }[] } }
interface Moment { addDays?: { date: string; days: number | string; map?: Record<string, number> }; moment?: { column: string; plus?: { minutes: number }; minus?: { minutes: number } }; byOrigin?: { public: string; staff: string }; addMinutes?: { minutes: number }; deadline?: { days: number | { table: string; column: string }; time: string } }
interface Holds { membership?: { table: string; cover: { table: string; plan: string; column: string; row: string } }; rows?: HeldRow[]; requires?: { table: string; column: string; row: string; needs: string; done: { table: string; by: string; column: string; where: Where[] } }[] }

const ENTRIES = new Map(PUBLIC_ACCESS.map((e) => [e.name ?? e.table, e]));
/** Paid for, or on trial: what a level opens is open. */
const RUNNING = new Set(["trial", "active", "past_due", "ending"]);
const never = (code: string, status = 403, details: Record<string, unknown> = {}): never => {
  throw new Refused(status, code, `the sample says ${code}`, details);
};
/** The refusals of a value that a public door names with their column; every other stays unnamed there. */
const TOLD_NEW = new Set(["too-long", "format", "required", "too-many-files"]);
const TOLD = new Set(["too-long", "format", "too-many-files"]);
/** A broken rule as a page of a member hears it. */
function saidToMember(error: unknown, writable: readonly string[], told: ReadonlySet<string>): never {
  if (!(error instanceof Broken)) throw error;
  const { why, column, reason } = error;
  if (why === "full") return never("PUBLIC_SOLD_OUT", 409, column === null ? {} : { column });
  if (why === "late" && reason === "requires") return never("PUBLIC_TOO_LATE", 409);
  if (why === "late") return never("PUBLIC_WRITE_REFUSED", 400, { column, reason });
  if (why === "value" && column !== null && writable.includes(column) && reason === "plain-text") return never("PUBLIC_WRITE_REFUSED", 400, { column });
  if (why === "value" && column !== null && writable.includes(column) && told.has(reason)) return never("PUBLIC_WRITE_REFUSED", 400, { column, reason });
  return never("PUBLIC_WRITE_REFUSED", 400);
}
/** And as the team's screen does. */
function saidToTeam(error: unknown, gone = false): never {
  if (!(error instanceof Broken)) throw error;
  const { why, column, reason } = error;
  if (why === "full") return never("CAPACITY_FULL", 409, { kind: "parent", column });
  if (why === "taken") return gone ? never("FK_VIOLATION", 409) : never("UNIQUE_VIOLATION", 409, { column });
  if (why === "locked") return never(gone ? "DELETE_REFUSED" : "RECORD_LOCKED", 409, { column, state: reason });
  if (why === "move" || (why === "late" && reason === "requires")) return never("STATE_MOVE_REFUSED", 409, { column });
  return never("VALIDATION_FAILED", 422, { fields: { [column ?? ""]: { code: reason } } });
}
/** Whether a door is only ever asked by somebody signed in: to anybody else there is no such door. */
const ownDoor = (entry: Entry): boolean => entry["claim"] !== undefined || (entry["claimedBy"] !== undefined && (entry["claimedBy"] as { optional?: true }).optional !== true) || (entry["visibleWith"] !== undefined && entry["holds"] === undefined);
/** What a file must be: its own kinds, and how large. */
const KINDS: Record<string, RegExp> = { png: /^image\/png$/, jpg: /^image\/jpeg$/, jpeg: /^image\/jpeg$/, pdf: /^application\/pdf$/, office: /officedocument|msword|ms-excel|ms-powerpoint|opendocument/, zip: /zip/, mp3: /^audio\/mpeg$/, m4a: /^audio\/(mp4|x-m4a|m4a)$/, wav: /^audio\/(wav|x-wav|wave)$/, mp4: /^video\/mp4$/, webm: /^video\/webm$/, vtt: /^text\/vtt$/ };
function fitsFile(table: string, column: string, file: Blob): "kind" | "too-big" | null {
  const rule = TABLES.find((t) => t.ref === table)?.columns.find((c) => c.ref === column)?.rules?.["file"] as { accept: string[]; maxBytes: number } | undefined;
  if (rule === undefined || !rule.accept.some((kind) => KINDS[kind]?.test(file.type) === true)) return "kind";
  return file.size > rule.maxBytes ? "too-big" : null;
}

/** A file handed in, as an address. In pieces: a photo has more bytes than one call takes arguments. */
async function dataUrl(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return `data:${file.type};base64,${btoa(text)}`;
}

export class World implements Around {
  readonly rows: Rows = new Map();
  /** The rows the sample put in, and nothing somebody made since. */
  private sampled: Row[] = [];
  now: number;
  /** Who of the team writes just now; null: a member, or the clock. */
  hand: string | null = null;
  private ids = new Map<string, string>();
  private labels = new Map<string, string>();
  private days: number;
  /** `empty`: as on the first evening, before anybody did anything. `days`: the whole community, so many days later. */
  constructor({ empty = false, days = 0 }: { empty?: boolean; days?: number } = {}) {
    this.days = days;
    this.now = Date.parse(toIso(`${addDays(SAMPLE_NOW.slice(0, 10), days)}${SAMPLE_NOW.slice(10)}`));
    if (!empty) this.putSample();
  }
  get hasSample(): boolean {
    return this.sampled.length > 0;
  }
  putSample(): void {
    if (this.hasSample) return;
    for (const [table, list] of sampleRows(this.days)) {
      list.forEach((row) => this.name(table, row));
      // On a live install the owner says whose card it is.
      if (table === "team") for (const row of list) row["user_id"] = row["@label"]!.replace("team:", "");
      // Accounts of the staff are in this sample alone: the one an owner adds names none.
      if (table === "decisions") for (const row of list) row["by_user"] = "ben";
      this.rows.set(table, [...this.list(table), ...list]);
      this.sampled.push(...list);
    }
    this.settle();
  }
  dropSample(): void {
    const gone = new Set(this.sampled);
    for (const [table, list] of this.rows) this.rows.set(table, list.filter((r) => !gone.has(r)));
    this.sampled = [];
    this.settle();
  }
  private name(table: string, row: Row): void {
    row["@label"] ??= `${table}:n${String(this.ids.size)}`;
    const id = String(this.ids.size + 1);
    this.ids.set(row["@label"], id);
    this.labels.set(`${table}/${id}`, row["@label"]);
  }
  list(table: string): Row[] {
    return this.rows.get(table) ?? [];
  }
  idOf(label: string): string {
    return this.ids.get(label) ?? "";
  }
  find(table: string, id: unknown): Row | undefined {
    const label = this.labels.get(`${table}/${String(id)}`);
    return label === undefined ? undefined : this.list(table).find((r) => r["@label"] === label);
  }
  /** A cell as Adminium answers it: a link by its number, a moment in ISO, a drawing by its name. */
  cell(column: Column, value: Cell | undefined): unknown {
    if (value === undefined || value === null) return null;
    const to = linked(value);
    if (to !== null) return this.idOf(to);
    if (column.type === "timestamptz") return String(value).includes("T") ? value : toIso(String(value));
    if (Array.isArray(value)) return (value as string[]).map((f) => ({ id: f, name: `${drawingOf(f) ?? "file"}.jpg` }));
    return value;
  }
  open(table: string, row: Row, only?: readonly string[]): Open {
    const out: Open = {};
    for (const c of TABLES.find((t) => t.ref === table)!.columns) if (only === undefined || only.includes(c.ref)) out[c.ref] = c.role === "pk" ? this.idOf(row["@label"]!) : this.cell(c, row[c.ref]);
    return out;
  }
  /** Values as a page sends them, as cells. */
  private taken(table: string, values: Loose): Row {
    const out: Row = {};
    for (const [key, v] of Object.entries(values)) {
      const column = TABLES.find((t) => t.ref === table)!.columns.find((c) => c.ref === key);
      if (column === undefined) return never("VALIDATION_FAILED", 400);
      const parent = column.references;
      const label = parent === undefined ? undefined : this.labels.get(`${parent}/${String(v)}`);
      const rule = column.rules?.["normalize"];
      const written = typeof v !== "string" ? v : rule === "email" ? v.trim().toLowerCase() : rule === "code" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : v;
      out[key] = written === null || written === "" ? null : label !== undefined ? link(label) : (written as Cell);
    }
    return out;
  }
  /** As Adminium stamps: one that follows other columns is set when the row is made, too. "Changed" is later than "made", or it was not changed. */
  private stamp(table: string, row: Row, patch: Row, was: Row = {}): void {
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      const stamp = c.rules?.["stamp"] as { set: string | Moment; on?: "create" | { column?: string; values?: unknown[]; filled?: true; columns?: string[] }; offset?: unknown } | undefined;
      if (stamp === undefined || stamp.offset !== undefined) continue;
      const value = stamp.set === "now" ? new Date(this.now).toISOString() : stamp.set === "today" ? this.today() : stamp.set === "user-id" || stamp.set === "user-name" ? this.hand : typeof stamp.set === "string" ? null : this.worked(stamp.set, row);
      if (value === null) continue;
      const { on } = stamp;
      const hit = on === "create" ? patch === row : on === undefined ? row[c.ref] == null : on.columns !== undefined ? on.columns.some((x) => x in patch && (patch === row || patch[x] !== was[x])) : on.column !== undefined && on.column in patch && (on.filled === true ? row[on.column] != null && (patch === row || was[on.column] == null) : (on.values ?? []).includes(row[on.column]));
      if (hit) row[c.ref] = value;
    }
  }
  /** What a stamp writes that is no plain "now": who wrote, so many minutes from now, or a day's end. */
  private worked(set: Moment, row: Row): Cell {
    if (set.byOrigin !== undefined) return this.hand === null ? set.byOrigin.public : set.byOrigin.staff;
    if (set.addMinutes !== undefined) return new Date(this.now + set.addMinutes.minutes * 60_000).toISOString();
    if (set.moment !== undefined) {
      const from = row[set.moment.column] ?? null;
      return from === null ? null : new Date(this.instant(from) + ((set.moment.plus?.minutes ?? 0) - (set.moment.minus?.minutes ?? 0)) * 60_000).toISOString();
    }
    if (set.addDays !== undefined) {
      const { date, days: n, map } = set.addDays;
      const from = row[date] ?? null;
      const many = typeof n === "number" ? n : map === undefined ? num(row[n]) : (map[String(row[n])] ?? null);
      return from === null || many === null ? null : addDays(String(from).length === 10 ? String(from) : dayIn(new Date(this.instant(from)).toISOString(), SAMPLE_ZONE), many);
    }
    if (set.deadline === undefined) return null;
    const { days, time } = set.deadline;
    const n = typeof days === "number" ? days : num(this.list(days.table)[0]?.[days.column]);
    return n === null ? null : instantIn(addDays(dayIn(new Date(this.now).toISOString(), SAMPLE_ZONE), n), time, SAMPLE_ZONE);
  }
  /** A move that takes one back empties what the state it leaves had written. */
  private takenBack(table: string, row: Row, was: string): void {
    const move = (LIVES[table]?.moves[was] ?? []).find((m) => typeof m !== "string" && m.to === row["state"] && m.undo === true);
    if (move === undefined || typeof move === "string") return;
    const stamped = TABLES.find((t) => t.ref === table)!.columns.filter((c) => {
      const stamp = c.rules?.["stamp"] as { clearOnBack?: true; on?: { values?: unknown[] } } | undefined;
      return stamp?.clearOnBack === true && stamp.on?.values?.includes(was) === true;
    });
    for (const column of [...stamped.map((c) => c.ref), ...(move.clears ?? [])]) row[column] = null;
  }
  private pointed(table: string, row: Row, via: string): { table: string; row: Row } | null {
    const to = TABLES.find((t) => t.ref === table)!.columns.find((c) => c.ref === via)?.references;
    const found = to === undefined ? undefined : this.list(to).find((r) => link(r["@label"]!) === row[via]);
    return to === undefined || found === undefined ? null : { table: to, row: found };
  }
  /** What a new row does to the one it belongs to: a hiding hides, a message opens its conversation again. */
  private moves(table: string, row: Row): void {
    for (const [parent, life] of Object.entries(LIVES)) {
      const child = life.children?.[table];
      const over = child?.moveOnCreate === undefined ? null : this.pointed(table, row, child.via);
      if (over !== null && over.table === parent && over.row["state"] !== child!.moveOnCreate) this.patch(parent, over.row, { state: child!.moveOnCreate });
    }
  }
  /** A moment as it stands in a cell: the clock on the wall, or an instant; a day begins at midnight. */
  instant(cell: Cell): number {
    return instantOf(cell);
  }
  today(): string {
    return dayIn(new Date(this.now).toISOString(), SAMPLE_ZONE);
  }
  /** Copies that follow the row they were made from, as Adminium keeps them in step. */
  private follow(table: string, row: Row, changed: readonly string[]): void {
    const me = link(row["@label"]!);
    for (const t of TABLES)
      for (const c of t.columns) {
        const copy = c.rules?.["copy"] as { via: string; from: string; follow?: true } | undefined;
        if (copy?.follow !== true || !changed.includes(copy.from) || t.columns.find((x) => x.ref === copy.via)?.references !== table) continue;
        for (const child of this.list(t.ref)) {
          if (child[copy.via] !== me || (child[c.ref] ?? null) === (row[copy.from] ?? null)) continue;
          child[c.ref] = row[copy.from] ?? null;
          this.follow(t.ref, child, [c.ref]);
        }
      }
  }
  /** The moves Adminium makes by the clock alone: an evening that is over, a pause that has ended, somebody who left. */
  tick(): void {
    for (const [table, life] of Object.entries(LIVES))
      for (const { from, to, at } of life.timed ?? [])
        for (const row of [...this.list(table)]) {
          const cell = row[at.column] ?? null;
          if (row["state"] !== from || cell === null) continue;
          const due = at.time === undefined ? this.instant(cell) : Date.parse(instantIn(addDays(String(cell).slice(0, 10), at.plus?.days ?? 0), at.time, SAMPLE_ZONE));
          if (this.now >= due) this.patch(table, row, { state: to });
        }
  }
  /** A code somebody typed finds its row, however they wrote it, or the whole wish is refused. */
  private lookUp(table: string, row: Row): void {
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      const rule = c.rules?.["lookup"] as { from: string; table: string; column: string; where?: { column: string; eq: Cell }[] } | undefined;
      const typed = rule === undefined ? null : (row[rule.from] ?? null);
      if (rule === undefined || typed === null) continue;
      const plain = (code: Cell | undefined) => String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const found = this.list(rule.table).find((r) => plain(r[rule.column]) === plain(typed) && (rule.where ?? []).every((w) => r[w.column] === w.eq));
      if (found === undefined) return never(this.hand === null ? "PUBLIC_WRITE_REFUSED" : "VALIDATION_FAILED", this.hand === null ? 400 : 422, { column: rule.from, reason: "unknown" });
      row[c.ref] = link(found["@label"]!);
    }
  }
  /** The codes and numbers Adminium gives by itself. */
  private handOut(table: string, row: Row): void {
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      if (row[c.ref] !== undefined) continue;
      const code = c.rules?.["code"] as { prefix?: string; length: number } | undefined;
      const sequence = c.rules?.["sequence"] as { start: number } | undefined;
      if (code !== undefined) {
        const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
        // The same rows in the same order give the same code: a picture of the page stays as it is.
        let seed = this.ids.size * 7919 + 104_729;
        row[c.ref] = (code.prefix ?? "") + Array.from({ length: code.length }, () => LETTERS[(seed = (seed * 48_271) % 2_147_483_647) % LETTERS.length]!).join("");
      }
      if (sequence !== undefined) row[c.ref] = Math.max(sequence.start - 1, ...this.list(table).map((r) => num(r[c.ref]) ?? 0)) + 1;
    }
  }
  settle(): void {
    workOut(TABLES, this.rows);
  }
  /** Makes a row. `judged`: somebody writes it at a page, so Adminium's rules are asked, and a row that breaks one is not there. */
  insert(table: string, values: Loose, set: Row = {}, judged = false): Row {
    const row: Row = { created_at: new Date(this.now).toISOString(), ...this.taken(table, values), ...set };
    if (!TABLES.find((t) => t.ref === table)!.columns.some((c) => c.ref === "created_at")) delete row["created_at"];
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      const from = (c.rules?.["default"] as { from?: { table: string; column: string } } | undefined)?.from;
      if (from !== undefined && row[c.ref] === undefined) row[c.ref] = this.list(from.table)[0]?.[from.column] ?? null;
      else if (row[c.ref] === undefined && c.default !== undefined && c.default !== "now" && c.rules?.["copy"] === undefined && c.rules?.["formula"] === undefined) row[c.ref] = c.default as Cell;
    }
    this.handOut(table, row);
    this.lookUp(table, row);
    if (!this.rows.has(table)) this.rows.set(table, []);
    this.stamp(table, row, row);
    this.name(table, row);
    this.list(table).push(row);
    if (judged)
      try {
        this.settle();
        judgeNew(this, table, row);
      } catch (error) {
        this.drop(table, row);
        throw error;
      }
    this.moves(table, row);
    this.settle();
    return row;
  }
  /** Changes a row; `judged` as with a new one: a change that breaks a rule leaves the row as it was. */
  patch(table: string, row: Row, values: Loose, judged?: { saw?: string | undefined }): Row {
    const patch = this.taken(table, values);
    const before = { ...row };
    const was = row["state"];
    Object.assign(row, patch);
    // What is copied from a row this one names is copied anew once it names another.
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      const copy = c.rules?.["copy"] as { via: string } | undefined;
      if (copy !== undefined && copy.via in patch && patch[copy.via] !== before[copy.via]) {
        if (patch[copy.via] === null) row[c.ref] = null;
        else delete row[c.ref];
      }
    }
    this.stamp(table, row, patch, before);
    if (judged !== undefined)
      try {
        this.settle();
        judgeChange(this, table, row, before, Object.keys(patch), { saw: judged.saw, mayMake: () => false });
      } catch (error) {
        for (const key of Object.keys(row)) delete row[key];
        Object.assign(row, before);
        this.settle();
        throw error;
      }
    if (row["state"] !== was) this.takenBack(table, row, String(was));
    for (const effect of row["state"] === was ? [] : (LIVES[table]?.effects ?? [])) {
      const other = effect.on.to === row["state"] ? this.pointed(table, row, effect.via) : null;
      if (other !== null && other.row["state"] !== effect.set.state) this.patch(other.table, other.row, effect.set);
    }
    this.settle();
    this.follow(table, row, Object.keys(row).filter((k) => (row[k] ?? null) !== (before[k] ?? null)));
    this.settle();
    return row;
  }
  drop(table: string, row: Row): void {
    this.rows.set(table, this.list(table).filter((r) => r !== row));
    this.settle();
  }

  /** Empties every copy of somebody's name, address and words that the manifest says are kept elsewhere. */
  empties(person: string, posts: Posts): void {
    for (const { table, column, via } of PEOPLE[0]!.copies as { table: string; column: string; via?: string }[])
      if (via !== undefined) for (const row of this.list(table)) if (row[via] === person && (row[column] ?? null) !== null) row[column] = null;
    // And what they said becomes of their own things.
    for (const step of CHOICES[posts]) for (const row of this.list(step.table)) if (row[step.by] === person) Object.assign(row, Object.fromEntries((step.empty ?? []).map((column) => [column, null])), step.set ?? {});
    this.settle();
  }

  // ── the gate ──
  private meets(row: Row, where: readonly Where[] = []): boolean {
    return where.every((w) => (w.in === undefined || w.in.includes(row[w.column])) && (w.empty === undefined || ((row[w.column] ?? null) === null) === w.empty));
  }
  private holds(rule: Holds, row: Row, me: string): boolean {
    const at = (column: string): Cell => (column === "id" ? link(row["@label"]!) : (row[column] ?? null));
    const ways: boolean[] = [];
    if (rule.membership !== undefined) {
      const { cover } = rule.membership;
      const levels = this.list(rule.membership.table).filter((m) => m["person_id"] === me && RUNNING.has(String(m["status"]))).map((m) => m["level_id"]);
      ways.push(at(cover.row) !== null && this.list(cover.table).some((c) => levels.includes(c[cover.plan] ?? null) && c[cover.column] === at(cover.row)));
    }
    for (const way of rule.rows ?? []) {
      const mine = this.list(way.table).filter((r) => r[way.by] === me && this.meets(r, way.where));
      const { match } = way;
      if (match === undefined) {
        ways.push(mine.length > 0);
        continue;
      }
      let values: Cell[] = mine.map((r) => r[match.column] ?? null).filter((v) => v !== null);
      for (const step of match.through ?? []) values = this.list(step.table).filter((r) => values.includes(r[step.from] ?? null)).map((r) => (step.to === "id" ? link(r["@label"]!) : (r[step.to] ?? null)));
      ways.push(at(match.row) !== null && values.includes(at(match.row)));
    }
    if (!ways.some(Boolean)) return false;
    return (rule.requires ?? []).every(({ table, row: column, needs, done }) => {
      const space = this.list(table).find((s) => link(s["@label"]!) === at(column));
      return space !== undefined && this.list(done.table).some((d) => d[done.by] === me && this.meets(d, done.where) && d[done.column] === space[needs]);
    });
  }
  private passes(entry: Entry, row: Row): boolean {
    return ((entry["filters"] ?? []) as { column: string; op: string; value?: unknown; orEmpty?: boolean }[]).every((f) => {
      const v = row[f.column] ?? null;
      const when = () => this.instant(v);
      switch (f.op) {
        case "eq": return v === f.value || Number(v) === f.value;
        case "neq": return v !== f.value;
        case "in": return (f.value as unknown[]).includes(v);
        case "not-after-now": return v === null ? f.orEmpty === true : when() <= this.now;
        case "not-before-now": return v === null ? f.orEmpty === true : when() >= this.now;
        default: throw new Error(`the sample does not judge the filter "${f.op}"`);
      }
    });
  }
  sees(entry: Entry, row: Row, me: string | null, filters = true): boolean {
    if (filters && !this.passes(entry, row)) return false;
    const claimed = entry["claimedBy"] as { column: string } | undefined;
    if (entry["claim"] !== undefined) return me !== null && link(row["@label"]!) === me;
    if (claimed !== undefined && (me === null || (claimed.column === "id" ? link(row["@label"]!) : row[claimed.column]) !== me)) return false;
    const beside = entry["visibleWith"] as { table: string; via: string; entry?: string } | undefined;
    if (beside !== undefined) {
      const parent = this.list(beside.table).find((r) => link(r["@label"]!) === row[beside.via]);
      const door = ENTRIES.get(beside.entry ?? beside.table);
      if (parent === undefined || door === undefined || !this.sees(door, parent, me)) return false;
    }
    if (entry["holds"] !== undefined && (me === null || !this.holds(entry["holds"] as Holds, row, me))) return false;
    return true;
  }
  /** Whether this person holds anything a door asks for: to somebody who holds nothing it is shut, and says so. */
  holdsAny(entry: Entry, me: string | null): boolean {
    const rule = entry["holds"] as Holds | undefined;
    if (rule === undefined) return true;
    if (me === null) return false;
    return this.list("spaces").some((space) => this.holds(rule, { ...space, space_id: link(space["@label"]!) }, me));
  }
  /** Whether a change may reach this row now (`writableWhen`): its state, that nobody reported it, how old it is. */
  mayChange(entry: Entry, row: Row): boolean {
    return Object.entries((entry["writableWhen"] ?? {}) as Record<string, unknown>).every(([column, rule]) => {
      if (Array.isArray(rule)) return rule.includes(row[column]);
      const hours = num(this.list("settings")[0]?.["edit_hours"]) ?? 0;
      return this.now < this.instant(row[column]!) + hours * 3_600_000;
    });
  }
}

export interface MemberOptions { world?: World; /** Who is signed in, by their key in the sample; nobody when absent. */ as?: string | null; offline?: boolean; pictures?: Record<string, string>; /** How the made-up payment service answers. */ pay?: Pick<SampleMoney, "stops" | "way"> }

export function sampleMember({ world = new World(), as = null, offline = false, pictures = {}, pay = {} }: MemberOptions = {}): MemberPort & { world: World } {
  const known = (key: string | null) => (key !== null && world.list("people").some((p) => p["@label"] === `person:${key}`) ? link(`person:${key}`) : null);
  let me = known(as);
  let asked = "";
  const entryOf = (door: Door, method: string): Entry => {
    if (offline) throw new Error("offline");
    const entry = ENTRIES.get(door);
    return entry !== undefined && entry.methods.includes(method) && (me !== null || !ownDoor(entry)) ? entry : never("PUBLIC_REF_NOT_FOUND", 404);
  };
  const shown = (entry: Entry, row: Row) => world.open(entry.table, row, entry["select"] as string[]);
  const ordered = (entry: Entry, rows: Row[]): Row[] => {
    const [column = "", way = "asc"] = String((entry["pagination"] as { order?: string } | undefined)?.order ?? "").split(".");
    if (column === "" || column === "id") return rows;
    const key = (r: Row) => (typeof r[column] === "number" ? r[column] : String(r[column] ?? ""));
    return [...rows].sort((a, b) => (key(a) === key(b) ? 0 : key(a) < key(b) ? -1 : 1) * (way === "desc" ? -1 : 1));
  };
  const list = (door: Door): Open[] => {
    const entry = entryOf(door, "GET");
    return ordered(entry, world.list(entry.table).filter((r) => world.sees(entry, r, me))).map((r) => shown(entry, r));
  };
  /** The columns this door takes, the values it takes in them, and those it cannot do without. */
  const checked = (writable: readonly string[], only: Record<string, unknown[]>, requires: readonly string[], values: Open): void => {
    if (Object.keys(values).some((k) => !writable.includes(k)) || Object.entries(only).some(([k, all]) => k in values && !all.includes(values[k]))) never("PUBLIC_WRITE_REFUSED", 400);
    const missing = requires.find((k) => values[k] === undefined || values[k] === null || values[k] === "");
    if (missing !== undefined) never("PUBLIC_WRITE_REFUSED", 400, { column: missing });
  };
  const words = (entry: Entry, key: string) => (entry[key] ?? []) as string[];
  const judged = (entry: Entry, values: Open) => checked(words(entry, "writable"), (entry["writableValues"] ?? {}) as Record<string, unknown[]>, words(entry, "requires"), values);
  /** Rows of one's own that stand open: so many, and no more. */
  const openFull = (entry: Entry): boolean => {
    const most = entry["maxOpen"] as { column: string; values: string[]; n: number } | undefined;
    const by = (entry["claimedBy"] as { column: string } | undefined)?.column;
    return most !== undefined && by !== undefined && world.list(entry.table).filter((r) => r[by] === me && most.values.includes(String(r[most.column]))).length >= most.n;
  };
  let devices: KeptDevice[] = [
    { id: "1", label: "Firefox on Windows", signedInAt: world.now - 9 * 86_400_000, lastUsedAt: world.now, expiresAt: world.now + 5 * 86_400_000, current: true },
    { id: "2", label: "Safari on iPhone", signedInAt: world.now - 12 * 86_400_000, lastUsedAt: world.now - 20 * 3_600_000, expiresAt: world.now + 2 * 86_400_000, current: false },
  ];
  /** The number of the link a calendar has now. */
  let calendar: number | null = null;
  const feed = async (next: number | null): Promise<string | null> => {
    if (offline) throw new Error("offline");
    if (me === null) return never("PUBLIC_REF_NOT_FOUND", 404);
    calendar = next;
    return next === null ? null : `https://pencil-harbour.example.com/calendar/${String(next)}.ics`;
  };
  /**
   * Every row a member names must be one some door shows them, as Adminium asks from 0.4.12 on: a sign-in shows each person
   * their own row only, a list what its gate lets through.
   */
  const namesOnlySeen = (table: string, values: Open): void => {
    for (const { ref, references } of TABLES.find((t) => t.ref === table)!.columns) {
      const named = references === undefined || values[ref] === undefined || values[ref] === null || values[ref] === "" ? null : { references, row: world.find(references, values[ref]) };
      if (named === null) continue;
      const seen = named.row !== undefined && [...ENTRIES.values()].some((e) => e.table === named.references && e.methods.includes("GET") && world.sees(e, named.row!, me));
      if (!seen) never("PUBLIC_WRITE_REFUSED", 400);
    }
  };
  const waiting = async (): Promise<never> => never("NOT_IN_THE_SAMPLE", 501);
  const absent = (own: Record<string, unknown>) => new Proxy(own, { get: (o, k) => (typeof k === "string" && k in o ? o[k] : k === "then" ? undefined : waiting) });

  const port: MemberPort & { world: World } = {
    world,
    source: "sample",
    now: () => world.now,
    zone: SAMPLE_ZONE,
    currency: "EUR",
    page: async (door, { offset = 0, limit = 20, where = {}, search = "" } = {}) => {
      const sought = search.trim().toLowerCase();
      const entry = entryOf(door, "GET");
      // What a door does not offer to filter or search by is refused, as on a live install.
      if (Object.keys(where).some((column) => !words(entry, "filterable").includes(column)) || (sought !== "" && words(entry, "searchable").length === 0)) never("PUBLIC_FILTER_REFUSED", 400);
      const said = (r: Open) => words(entry, "searchable").some((column) => String(r[column] ?? "").toLowerCase().includes(sought));
      const rows = list(door).filter((r) => Object.entries(where).every(([column, value]) => (typeof value === "string" ? [value] : value).includes(String(r[column] ?? ""))) && (sought === "" || said(r)));
      // No page is longer than its door gives, less the one that says there is more.
      const most = Math.max(1, Math.min(limit, ((MOST as Record<string, number>)[door] ?? 100) - 1));
      return { rows: rows.slice(offset, offset + most), more: rows.length > offset + most };
    },
    all: async (door) => list(door),
    one: async (door, id) => list(door).find((r) => r["id"] === id) ?? null,
    make: async (door, values, children = {}) => {
      const entry = entryOf(door, "POST");
      if (!world.holdsAny(entry, me)) never("PUBLIC_NOT_HOLDING");
      judged(entry, values);
      const below = (entry["children"] ?? {}) as Record<string, { via: string; writable: string[]; max: number }>;
      for (const [table, rows] of Object.entries(children)) {
        const rule = below[table];
        if (rule === undefined || rows.length > rule.max) return never("PUBLIC_WRITE_REFUSED", 400);
        for (const r of rows) checked(rule.writable, {}, [], r);
      }
      if (openFull(entry)) never("PUBLIC_LIMIT_REACHED", 409);
      const claimed = entry["claimedBy"] as { column: string } | undefined;
      namesOnlySeen(entry.table, values);
      for (const [table, rows] of Object.entries(children)) for (const r of rows) namesOnlySeen(table, r);
      const set: Row = { ...((entry["defaults"] ?? {}) as Row), ...(claimed !== undefined && me !== null ? { [claimed.column]: me } : {}) };
      const made: [string, Row][] = [];
      try {
        const row = world.insert(entry.table, values, set, true);
        made.push([entry.table, row]);
        if (entry["holds"] !== undefined && !world.sees(entry, row, me, false)) never("PUBLIC_NOT_HOLDING");
        for (const [table, rows] of Object.entries(children)) for (const r of rows) made.push([table, world.insert(table, r, { [below[table]!.via]: link(row["@label"]!) }, true)]);
        // What the community's own rule does at once while anybody may join.
        if (door === "ask" && (world.list("settings")[0]?.["joining"] === "open" || (row["invitation_id"] ?? null) !== null)) world.patch("admissions", row, { state: "active" });
        return shown(entry, row);
      } catch (error) {
        // All of it, or nothing.
        for (const [table, row] of made.reverse()) world.drop(table, row);
        return saidToMember(error, words(entry, "writable"), TOLD_NEW);
      }
    },
    change: async (door, id, values) => {
      const entry = entryOf(door, "PATCH");
      if (!world.holdsAny(entry, me)) never("PUBLIC_NOT_HOLDING");
      judged(entry, values);
      const row = world.find(entry.table, id);
      // Not there, somebody else's, or not to be changed any more: one answer for all three.
      if (row === undefined || !world.sees(entry, row, me) || !world.mayChange(entry, row)) return never("PUBLIC_REF_NOT_FOUND", 404);
      namesOnlySeen(entry.table, values);
      try {
        return shown(entry, world.patch(entry.table, row, values, {}));
      } catch (error) {
        return saidToMember(error, words(entry, "writable"), TOLD);
      }
    },
    shot: async (door, id, column, { n = 0, file } = {}) => {
      const entry = entryOf(door, "GET");
      if (!words(entry, "pictures").includes(column)) return port.file(door, id, column, file);
      const row = world.find(entry.table, id);
      const held = row === undefined || !world.sees(entry, row, me) ? null : (row[column] as unknown);
      const name = Array.isArray(held) ? (held as string[])[n] : held;
      return pictures[drawingOf(name as Cell) ?? ""] ?? (typeof name === "string" && name.startsWith("data:") ? name : null);
    },
    file: async (door, id, column, file) => {
      const entry = entryOf(door, "GET");
      const row = world.find(entry.table, id);
      if (row === undefined || !world.sees(entry, row, me) || ![...words(entry, "files"), ...words(entry, "media")].includes(column)) return never("PUBLIC_REF_NOT_FOUND", 404);
      const held = row[column] as unknown;
      const name = Array.isArray(held) ? (held as string[]).find((f) => file === undefined || f === file) : held;
      return pictures[drawingOf(name) ?? ""] ?? (typeof name === "string" && name.startsWith("data:") ? name : never("PUBLIC_REF_NOT_FOUND", 404));
    },
    film: async (itemId, column) => port.file("library_items", itemId, column),
    upload: async (door, column, file) => {
      const entry = [...ENTRIES.values()].find((e) => (e.name ?? e.table) === door);
      if (offline) throw new Error("offline");
      if (entry === undefined || me === null || !words(entry, "uploads").includes(column)) return never("PUBLIC_REF_NOT_FOUND", 404);
      const no = fitsFile(entry.table, column, file);
      return no === null ? dataUrl(file) : never("PUBLIC_UPLOAD_REFUSED", no === "kind" ? 415 : 413, { reason: no });
    },
    picture: (_door, row, column) => pictures[drawingOf(row[column]) ?? ""] ?? null,

    signedIn: () => me !== null,
    sendLink: async (email) => {
      asked = email.trim().toLowerCase();
    },
    enter: async (how) => {
      // Any six digits do: nothing was sent.
      const email = "email" in how ? how.email.trim().toLowerCase() : asked;
      let person = world.list("people").find((p) => p["email"] === email);
      if (email === "") return false;
      person ??= world.insert("people", { email });
      me = link(person["@label"]!);
      return true;
    },
    stay: async () => undefined,
    devices: async () => (me === null ? never("PUBLIC_REF_NOT_FOUND", 404) : devices),
    endDevice: async (id) => {
      const own = devices.find((d) => d.id === id)?.current === true;
      devices = devices.filter((d) => d.id !== id);
      // The one they sit at: signed out with it.
      if (own) me = null;
    },
    signOut: async () => {
      me = null;
    },
    // Everything stands on one's own pages here, and the app adds that.
    download: async () => (me === null ? never("PUBLIC_REF_NOT_FOUND", 404) : new Blob([])),
    forget: async (posts) => {
      const row = world.list("people").find((p) => link(p["@label"]!) === me);
      if (me === null || row === undefined) return never("PUBLIC_REF_NOT_FOUND", 404);
      const running = world.list("memberships").find((m) => m["person_id"] === me && !["ended", "pending"].includes(String(m["status"])));
      if (running !== undefined) never("PUBLIC_MEMBERSHIP_RUNNING", 409, { reason: running["ends_at"] == null ? "runs" : "ends-later", until: running["ends_at"] ?? running["paid_through"] ?? null });
      // Their name and address, and every copy of their words, wherever one is kept.
      world.empties(me, posts);
      world.patch("people", row, { name: null, email: null, language: null, time_zone: null, forgotten_at: new Date(world.now).toISOString() });
      world.tick();
      me = null;
    },
    calendar: {
      link: async () => feed(calendar ?? 1),
      renew: async () => feed((calendar ?? 0) + 1),
      stop: async () => {
        await feed(null);
      },
    },
    memberships: sampleMemberships({ world, me: () => (me === null ? null : world.idOf(linked(me)!)), offline, ...pay }),
    payments: absent({}) as unknown as PublicPayments,
    texts: absent({}) as unknown as PublicTexts,
    legal: async () => LEGAL,
  };
  return port;
}

interface Limits {
  rows?: Partial<Record<"read" | "update" | "delete", { reach: string; while?: { column: string; in: Cell[] } }>>;
  readable?: string[];
  creatable?: string[];
  creatableValues?: Record<string, unknown[]>;
  writable?: string[];
  writableValues?: Record<string, unknown[]>;
  writableFrom?: Record<string, unknown[]>;
}
/** The team's side of the same world, as the owner or as a member of the team (`ben`). */
export function sampleTeam({ world = new World(), as = "mara", offline = false, pictures = {}, reach = { open: true, address: "https://pencil-harbour.example.com", mails: true }, adminium = { currency: "EUR", mayChange: false } }: { world?: World; as?: string; offline?: boolean; pictures?: Record<string, string>; /** What a visitor meets. */ reach?: Reach; /** Adminium's own currency, and whether this person may change it. */ adminium?: { currency: string | null; mayChange: boolean } } = {}): TeamPort & { world: World } {
  const person = samplePeople().find((p) => p.key === as);
  const role = person === undefined ? "owner" : "team";
  const may = new Set(ROLES.find((r) => r.key === "team")!.permissions);
  const can = (table: string, action: string) => role === "owner" || may.has(`table:@${table}:${action}`);
  /** What the role may do on a table beyond "read" or "change": whose rows, which columns, which values. */
  const limitOf = (table: string): Limits => (role === "owner" ? {} : ((ROLES.find((r) => r.key === "team") as { limits: Record<string, Limits> }).limits[table] ?? {}));
  const card = () => world.list("team").find((t) => t["user_id"] === as);
  /** Written by them, by their own card (`belongs.ts`). */
  const own = (table: string, row: Row): boolean => {
    const mine = card();
    return mine !== undefined && (table === "team" ? row === mine : row["team_id"] === link(mine["@label"]!));
  };
  let postal: string | null = "Pencil Quay 0, 00000 Harbour";
  const reached = (table: string, action: "read" | "update" | "delete"): Row[] => {
    if (offline) throw new Error("offline");
    if (!can(table, action)) never("FORBIDDEN");
    const reach = limitOf(table).rows?.[action];
    if (reach === undefined) return world.list(table);
    return world.list(table).filter((r) => (reach.reach === "own" ? own(table, r) : reach.while === undefined || reach.while.in.includes(r[reach.while.column] ?? null)));
  };
  const show = (table: string, row: Row) => world.open(table, row, limitOf(table).readable);
  /** The columns the role writes, and to what: a value that stays as it is, or an empty one of a new row, is no choice. */
  const within = (table: string, values: Open, was: Row | null): void => {
    const limit = limitOf(table);
    const writable = was === null ? limit.creatable : limit.writable;
    const only = (was === null ? limit.creatableValues : limit.writableValues) ?? {};
    const stored = was === null ? {} : world.open(table, was);
    for (const [column, value] of Object.entries(values)) {
      if (was === null ? value === null || value === undefined || value === "" : String(stored[column] ?? "") === String(value ?? "")) continue;
      if (TABLES.find((t) => t.ref === table)?.columns.some((c) => c.ref === column && workedOut(c) && c.rules?.["stamp"] === undefined) === true) never("VALIDATION_FAILED", 422, { fields: { [column]: { code: "computed" } } });
      if ((writable !== undefined && !writable.includes(column)) || (only[column] !== undefined && !only[column].includes(value))) never("COLUMN_FORBIDDEN", 403, { table, column });
    }
    if (was !== null) for (const [column, from] of Object.entries(limit.writableFrom ?? {})) if (!from.includes(was[column] ?? null)) never("COLUMN_FORBIDDEN", 403, { table, column });
    // Nobody writes in a colleague's name.
    const belongs = (BELONGS[table] ?? []) as { column: string; set?: string }[];
    if (role !== "owner") for (const { column, set } of belongs) if (set === "self" && (values[column] ?? null) !== null && !(world.find("team", values[column]) === card())) never("COLUMN_FORBIDDEN", 403, { table, column });
  };
  const fits = (row: Open, { column, op, value }: Condition): boolean => {
    const v = row[column] ?? null;
    if (op === "is_null" || op === "not_null") return (v === null) === (op === "is_null");
    // As a database has it: nothing is like, unlike or beside an empty cell.
    if (v === null) return false;
    const [a, b] = typeof v === "boolean" ? [Number(v), Number(yes(value))] : [v as string | number, value as string | number];
    switch (op) {
      case "eq": return a === b || String(a) === String(b);
      case "neq": return String(a) !== String(b);
      case "in": return (value as unknown[]).map(String).includes(String(v));
      case "gt": return a > b;
      case "gte": return a >= b;
      case "lt": return a < b;
      case "lte": return a <= b;
      case "ilike": return new RegExp(`^${String(value).split("%").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^]*")}$`, "iu").test(String(v));
    }
  };
  /** A column one link away (`person_id.standing`) is read there. */
  const beside = (table: string, row: Open, w: Condition): boolean => {
    const [via, column] = w.column.split(".") as [string, string | undefined];
    if (column === undefined) return fits(row, w);
    const to = TABLES.find((t) => t.ref === table)!.columns.find((c) => c.ref === via)!.references!;
    const other = world.find(to, row[via]);
    return fits(other === undefined ? {} : show(to, other), { ...w, column });
  };
  const chosen = (table: string, { where = [], any = [], order }: RowsQuery): Open[] => {
    const rows = reached(table, "read").map((r) => show(table, r)).filter((r) => where.every((w) => beside(table, r, w)) && (any.length === 0 || any.some((w) => beside(table, r, w))));
    const keys = (order ?? "").split(",").filter((k) => k !== "").map((k) => k.split("."));
    const by = (a: unknown, b: unknown): number => (typeof a === "number" && typeof b === "number" ? a - b : String(a ?? "") < String(b ?? "") ? -1 : String(a ?? "") > String(b ?? "") ? 1 : 0);
    return rows.sort((a, b) => keys.reduce((so, [column = "id", way]) => (so !== 0 ? so : by(a[column], b[column]) * (way === "desc" ? -1 : 1)), 0));
  };
  const one = (table: string, id: string, action: "update" | "delete"): Row => reached(table, action).find((r) => world.idOf(r["@label"]!) === id) ?? never("NOT_FOUND", 404);
  /** What is written meanwhile is this person's doing. */
  const byHand = <T,>(work: () => T): T => {
    world.hand = as;
    try {
      return work();
    } finally {
      world.hand = null;
    }
  };
  let set = adminium.currency;
  const money = sampleTeamMoney(world, role === "owner");
  return {
    world,
    source: "sample",
    me: () => ({ id: as, name: person?.name ?? "Mara Lindqvist", email: `${as}@example.com`, role, can, secondFactorNeeded: false }),
    now: () => world.now,
    zone: () => SAMPLE_ZONE,
    currency: () => set ?? "EUR",
    adminium: async () => ({ currency: set, mayChange: adminium.mayChange }),
    setCurrency: async (code) => void (set = adminium.mayChange ? code : never("FORBIDDEN", 403)),
    rows: async (table, query = {}) => chosen(table, query).slice(0, query.most),
    page: async (table, { offset = 0, limit = 50, ...query } = {}) => {
      const rows = chosen(table, query);
      return { rows: rows.slice(offset, offset + Math.min(limit, 200)), total: rows.length };
    },
    ask: async <K extends string>(questions: Record<K, Question>) => {
      const answer = ({ table, count, by, most, ...query }: Question): Answer => {
        try {
          const rows = chosen(table, query);
          const each = new Map<string, number>();
          if (by !== undefined) for (const r of rows) each.set(String(r[by] ?? ""), (each.get(String(r[by] ?? "")) ?? 0) + 1);
          return { ok: true, rows: count === true || by !== undefined ? [] : rows.slice(0, Math.min(most ?? 200, 200)), n: count === true ? rows.length : 0, by: each };
        } catch (error) {
          if (error instanceof Refused) return { ok: false };
          throw error;
        }
      };
      return Object.fromEntries(Object.entries<Question>(questions).map(([k, q]) => [k, answer(q)])) as Record<K, Answer>;
    },
    reach: async () => (role === "owner" ? reach : null),
    adminLanguage: async () => null,
    weekly: async () => (role === "owner" ? { postal, from: "hello@pencil-harbour.example.com", lacks: postal === null ? ["postal"] : [] } : null),
    setPostal: async (address) => {
      if (offline) throw new Error("offline");
      if (role !== "owner") return never("FORBIDDEN");
      postal = address.trim() === "" ? null : address.trim();
    },
    create: async (table, values) => {
      if (offline) throw new Error("offline");
      if (Object.keys(values).length === 0) return never("VALIDATION_FAILED", 422);
      if (!can(table, "create")) return never("FORBIDDEN");
      within(table, values, null);
      try {
        return byHand(() => show(table, world.insert(table, values, {}, true)));
      } catch (error) {
        return saidToTeam(error);
      }
    },
    update: async (table, id, patch, from) => {
      const row = one(table, id, "update");
      within(table, patch, row);
      try {
        return byHand(() => show(table, world.patch(table, row, patch, { saw: from })));
      } catch (error) {
        return saidToTeam(error);
      }
    },
    remove: async (table, id) => {
      const row = one(table, id, "delete");
      try {
        judgeGone(world, table, row);
      } catch (error) {
        saidToTeam(error, true);
      }
      world.drop(table, row);
    },
    upload: async (table, column, file) => {
      if (offline) throw new Error("offline");
      if (!can(table, "create") && !can(table, "update")) return never("FORBIDDEN");
      const no = fitsFile(table, column, file);
      return no === null ? dataUrl(file) : never(no === "kind" ? "FILE_TYPE_REFUSED" : "FILE_TOO_LARGE", no === "kind" ? 415 : 413);
    },
    file: async (id) => pictures[drawingOf(id) ?? ""] ?? (id.startsWith("data:") ? id : never("NOT_FOUND", 404)),
    ...money,
    payments: () => ({ on: true, online: true, services: ["demo"] }),
    readiness: async () => (role === "owner" ? { legal: (["legal_notice", "privacy", "terms", "withdrawal_info", "accessibility"] as const).map((kind) => ({ kind, published: LEGAL.texts[kind] !== undefined })), selling: true, trials: true } : null),
    sample: async () => ({ loaded: world.hasSample }),
    setSample: async (on) => (on ? world.putSample() : world.dropSample()),
    staff: async () => (role === "owner" ? [{ id: "mara", name: "Mara Lindqvist", email: "mara@example.com" }, ...samplePeople().map(({ key, name, email }) => ({ id: key, name, email }))] : []),
    signOut: async () => undefined,
  };
}
