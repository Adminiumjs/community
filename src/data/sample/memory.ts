/**
 * Pencil Harbour in memory: the members' port and the team's, over the same rows. A door answers what `src/manifest/public.ts`
 * says it answers, for whoever is signed in: its filters, whose rows, and the gate are read from there and judged here, so a
 * page that works on the sample sees no more than it would on a live install. Nothing leaves the browser.
 */
import type { PublicPayments, PublicTexts } from "@adminiumjs/public-client";

import type { Column } from "../../manifest/columns.ts";
import { LATER } from "../../manifest/later.ts";
import { PUBLIC_ACCESS } from "../../manifest/public.ts";
import { NOBODY } from "../../manifest/role-keys.ts";
import { ROLES } from "../../manifest/roles.ts";
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { STATES } from "../../manifest/states.ts";
import { TABLES } from "../../manifest/tables.ts";
import { sampleMemberships, type SampleMoney } from "../join/sample-money.ts";
import type { Condition, RowsQuery, TeamPort } from "../../staff/port.ts";
import { Refused, type Door, type KeptDevice, type MemberPort } from "../core/port.ts";
import { num, yes, type Row as Open } from "../core/rows.ts";
import { samplePeople, sampleRows, SAMPLE_MOMENT, SAMPLE_ZONE, toIso } from "./harbour.ts";
import { LEGAL } from "./legal.ts";
import { drawingOf } from "./pictures.ts";
import { sampleTeamMoney } from "./team-money.ts";
import { link, linked, workOut, type Cell, type Row, type Rows } from "./worked.ts";

type Loose = Record<string, unknown>;
type Entry = (typeof PUBLIC_ACCESS)[number];
interface Meets { column: string; eq?: Cell; in?: Cell[]; isNull?: boolean }
interface Life {
  initial: string;
  moves: Record<string, (string | { to: string; roles?: string[]; requires?: { where?: Meets[] }; undo?: true; clears?: string[] })[]>;
  lock?: { when: string[]; except?: string[] };
  children?: Record<string, { via: string; moveOnCreate?: string }>;
  effects?: { on: { to: string }; via: string; set: { state: string } }[];
}
const LIVES = STATES as unknown as Record<string, Life>;
interface Where { column: string; in?: unknown[]; empty?: boolean }
interface HeldRow { table: string; by: string; where?: Where[]; match?: { column: string; row: string; through?: { table: string; from: string; to: string }[] } }
interface Moment { byOrigin?: { public: string; staff: string }; addMinutes?: { minutes: number }; deadline?: { days: number | { table: string; column: string }; time: string } }
interface Holds { membership?: { table: string; cover: { table: string; plan: string; column: string; row: string } }; rows?: HeldRow[]; requires?: { table: string; column: string; row: string; needs: string; done: { table: string; by: string; column: string; where: Where[] } }[] }

/** The doors that wait for a later Adminium are open here: pages are built on them before it comes. */
const ENTRIES = new Map([...PUBLIC_ACCESS, ...LATER].map((e) => [e.name ?? e.table, e]));
/** Where a search looks. */
const SEARCHED = ["title", "name", "body", "about"];
/** Paid for, or on trial: what a level opens is open. */
const RUNNING = new Set(["trial", "active", "past_due", "ending"]);
const never = (code: string, status = 403, details: Record<string, unknown> = {}): never => {
  throw new Refused(status, code, `the sample says ${code}`, details);
};

/** A file handed in, as an address. In pieces: a photo has more bytes than one call takes arguments. */
async function dataUrl(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return `data:${file.type};base64,${btoa(text)}`;
}

export class World {
  readonly rows: Rows = new Map();
  /** The rows the sample put in, and nothing somebody made since. */
  private sampled: Row[] = [];
  now = SAMPLE_MOMENT;
  /** Who of the team writes just now; null: a member, or the clock. */
  hand: string | null = null;
  private ids = new Map<string, string>();
  private labels = new Map<string, string>();
  /** `empty`: as on the first evening, before anybody did anything. */
  constructor({ empty = false }: { empty?: boolean } = {}) {
    if (!empty) this.putSample();
  }
  get hasSample(): boolean {
    return this.sampled.length > 0;
  }
  putSample(): void {
    if (this.hasSample) return;
    for (const [table, list] of sampleRows()) {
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
      out[key] = v === null || v === "" ? null : label !== undefined ? link(label) : (v as Cell);
    }
    return out;
  }
  /** As Adminium stamps: one that follows other columns is set when the row is made, too. "Changed" is later than "made", or it was not changed. */
  private stamp(table: string, row: Row, patch: Row): void {
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      const stamp = c.rules?.["stamp"] as { set: string | Moment; on?: "create" | { column?: string; values?: unknown[]; columns?: string[] }; offset?: unknown } | undefined;
      if (stamp === undefined || stamp.offset !== undefined) continue;
      const value = stamp.set === "now" ? new Date(this.now).toISOString() : stamp.set === "user-id" ? this.hand : typeof stamp.set === "string" ? null : this.worked(stamp.set);
      if (value === null) continue;
      const { on } = stamp;
      const hit = on === "create" ? patch === row : on === undefined ? row[c.ref] == null : on.columns !== undefined ? on.columns.some((x) => x in patch) : on.column !== undefined && on.column in patch && (on.values ?? []).includes(row[on.column]);
      if (hit) row[c.ref] = value;
    }
  }
  /** What a stamp writes that is no plain "now": who wrote, so many minutes from now, or a day's end. */
  private worked(set: Moment): Cell {
    if (set.byOrigin !== undefined) return this.hand === null ? set.byOrigin.public : set.byOrigin.staff;
    if (set.addMinutes !== undefined) return new Date(this.now + set.addMinutes.minutes * 60_000).toISOString();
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
  /** Whether Adminium would take this change of a row that has a life (`states.ts`): a move it does not list is nobody's. */
  mayMove(table: string, row: Row, values: Loose, saw?: string): boolean {
    const life = LIVES[table];
    if (life === undefined) return true;
    const after: Row = { ...row, ...this.taken(table, values) };
    const changed = Object.keys(values).filter((k) => String(after[k] ?? "") !== String(row[k] ?? ""));
    const from = String(row["state"] ?? life.initial);
    // Whoever names the state they saw is refused once it is another one, even if it is the one they wanted.
    if (saw !== undefined && saw !== from) return false;
    if (changed.includes("state")) {
      const move = (life.moves[from] ?? []).find((m) => (typeof m === "string" ? m : m.to) === after["state"]);
      if (move === undefined || (typeof move === "object" && (move.roles?.includes(NOBODY) === true || (move.undo === true && saw === undefined) || !this.fulfils(after, move.requires?.where)))) return false;
    }
    return life.lock?.when.includes(from) !== true || changed.every((k) => k === "state" || life.lock!.except?.includes(k) === true);
  }
  private fulfils(row: Row, where: readonly Meets[] = []): boolean {
    return where.every((w) => {
      const v = row[w.column] ?? null;
      if (w.isNull !== undefined) return (v === null) === w.isNull;
      return (w.in ?? [w.eq ?? null]).some((x) => (typeof v === "boolean" ? Number(v) : v) === (typeof x === "boolean" ? Number(x) : x));
    });
  }
  /** A code somebody typed finds its row, however they wrote it, or the whole wish is refused. */
  private lookUp(table: string, row: Row): void {
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      const rule = c.rules?.["lookup"] as { from: string; table: string; column: string; where?: { column: string; eq: Cell }[] } | undefined;
      const typed = rule === undefined ? null : (row[rule.from] ?? null);
      if (rule === undefined || typed === null) continue;
      const plain = (code: Cell | undefined) => String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const found = this.list(rule.table).find((r) => plain(r[rule.column]) === plain(typed) && (rule.where ?? []).every((w) => r[w.column] === w.eq));
      if (found === undefined) return never("PUBLIC_WRITE_REFUSED", 400, { column: rule.from, reason: "unknown" });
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
  insert(table: string, values: Loose, set: Row = {}): Row {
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
    this.moves(table, row);
    this.settle();
    return row;
  }
  patch(table: string, row: Row, values: Loose): Row {
    const patch = this.taken(table, values);
    const was = row["state"];
    Object.assign(row, patch);
    this.stamp(table, row, patch);
    if (row["state"] !== was) this.takenBack(table, row, String(was));
    for (const effect of row["state"] === was ? [] : (LIVES[table]?.effects ?? [])) {
      const other = effect.on.to === row["state"] ? this.pointed(table, row, effect.via) : null;
      if (other !== null && other.row["state"] !== effect.set.state) this.patch(other.table, other.row, effect.set);
    }
    this.settle();
    return row;
  }
  drop(table: string, row: Row): void {
    this.rows.set(table, this.list(table).filter((r) => r !== row));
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
      const when = () => Date.parse(String(v).includes("T") ? String(v) : toIso(String(v)));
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
  /** Whether a change may reach this row now (`writableWhen`): its state, that nobody reported it, how old it is. */
  mayChange(entry: Entry, row: Row): boolean {
    return Object.entries((entry["writableWhen"] ?? {}) as Record<string, unknown>).every(([column, rule]) => {
      if (Array.isArray(rule)) return rule.includes(row[column]);
      const hours = num(this.list("settings")[0]?.["edit_hours"]) ?? 0;
      const made = String(row[column]);
      return this.now < Date.parse(made.includes("T") ? made : toIso(made)) + hours * 3_600_000;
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
    return entry !== undefined && entry.methods.includes(method) ? entry : never("PUBLIC_REF_NOT_FOUND", 404);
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
  const checked = (entry: Entry, values: Open): void => {
    const writable = entry["writable"] as string[];
    const only = (entry["writableValues"] ?? {}) as Record<string, unknown[]>;
    if (Object.keys(values).some((k) => !writable.includes(k)) || Object.entries(only).some(([k, all]) => k in values && !all.includes(values[k]))) never("PUBLIC_WRITE_NOT_ALLOWED");
    if (((entry["requires"] ?? []) as string[]).some((k) => values[k] === undefined || values[k] === null)) never("VALIDATION_FAILED", 400);
  };
  let devices: KeptDevice[] = [
    { id: "1", label: "Firefox on Windows", signedInAt: world.now - 9 * 86_400_000, lastUsedAt: world.now, expiresAt: world.now + 5 * 86_400_000, current: true },
    { id: "2", label: "Safari on iPhone", signedInAt: world.now - 12 * 86_400_000, lastUsedAt: world.now - 20 * 3_600_000, expiresAt: world.now + 2 * 86_400_000, current: false },
  ];
  /** The number of the link a calendar has now. */
  let calendar: number | null = null;
  const feed = async (next: number | null): Promise<string | null> => {
    if (offline) throw new Error("offline");
    if (me === null) return never("PUBLIC_CLAIM_REQUIRED", 401);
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
      if (!seen) never("VALIDATION_FAILED", 400);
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
      const words = search.trim().toLowerCase();
      const said = (r: Open) => SEARCHED.some((column) => String(r[column] ?? "").toLowerCase().includes(words));
      const rows = list(door).filter((r) => Object.entries(where).every(([column, value]) => String(r[column] ?? "") === value) && (words === "" || said(r)));
      return { rows: rows.slice(offset, offset + limit), more: rows.length > offset + limit };
    },
    all: async (door) => list(door),
    one: async (door, id) => list(door).find((r) => r["id"] === id) ?? null,
    make: async (door, values, children = {}) => {
      const entry = entryOf(door, "POST");
      checked(entry, values);
      const claimed = entry["claimedBy"] as { column: string; optional?: true } | undefined;
      if (claimed !== undefined && claimed.optional !== true && me === null) never("PUBLIC_CLAIM_REQUIRED", 401);
      namesOnlySeen(entry.table, values);
      for (const [table, rows] of Object.entries(children)) for (const r of rows) namesOnlySeen(table, r);
      const set: Row = { ...((entry["defaults"] ?? {}) as Row), ...(claimed !== undefined && me !== null ? { [claimed.column]: me } : {}) };
      const row = world.insert(entry.table, values, set);
      if (entry["holds"] !== undefined && !world.sees(entry, row, me, false)) {
        world.drop(entry.table, row);
        never("PUBLIC_WRITE_NOT_ALLOWED");
      }
      for (const [table, rows] of Object.entries(children)) for (const r of rows) world.insert(table, r, { [(entry["children"] as Record<string, { via: string }>)[table]!.via]: link(row["@label"]!) });
      // What the community's own rule does at once while anybody may join.
      if (door === "ask" && (world.list("settings")[0]?.["joining"] === "open" || (row["invitation_id"] ?? null) !== null)) world.patch("admissions", row, { state: "active" });
      return shown(entry, row);
    },
    change: async (door, id, values) => {
      const entry = entryOf(door, "PATCH");
      const row = world.find(entry.table, id);
      if (row === undefined || !world.sees(entry, row, me)) return never("NOT_FOUND", 404);
      checked(entry, values);
      if (!world.mayChange(entry, row)) return never("PUBLIC_WRITE_NOT_ALLOWED");
      namesOnlySeen(entry.table, values);
      return shown(entry, world.patch(entry.table, row, values));
    },
    file: async (door, id, column, file) => {
      const entry = entryOf(door, "GET");
      const row = world.find(entry.table, id);
      if (row === undefined || !world.sees(entry, row, me) || !((entry["files"] ?? []) as string[]).includes(column)) return never("PUBLIC_REF_NOT_FOUND", 404);
      const held = row[column] as unknown;
      const name = Array.isArray(held) ? (held as string[]).find((f) => file === undefined || f === file) : held;
      return pictures[drawingOf(name) ?? ""] ?? (typeof name === "string" && name.startsWith("data:") ? name : never("PUBLIC_REF_NOT_FOUND", 404));
    },
    film: async (itemId, column) => port.file("library_items", itemId, column),
    upload: async (_door, _column, file) => dataUrl(file),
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
    devices: async () => (me === null ? never("PUBLIC_CLAIM_REQUIRED", 401) : devices),
    endDevice: async (id) => {
      devices = devices.filter((d) => d.id !== id);
    },
    signOut: async () => {
      me = null;
    },
    download: async () => `data:application/json,${encodeURIComponent(JSON.stringify(list("people")))}`,
    forget: async () => {
      const row = world.list("people").find((p) => link(p["@label"]!) === me);
      if (row === undefined) return;
      const admission = world.list("admissions").find((a) => a["person_id"] === me);
      world.patch("people", row, { name: null, email: null });
      if (admission !== undefined) world.patch("admissions", admission, { state: "left" });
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

/** The team's side of the same world, as the owner or as a member of the team (`ben`). */
export function sampleTeam({ world = new World(), as = "mara", offline = false, pictures = {} }: { world?: World; as?: string; offline?: boolean; pictures?: Record<string, string> } = {}): TeamPort & { world: World } {
  const person = samplePeople().find((p) => p.key === as);
  const role = person === undefined ? "owner" : "team";
  const may = new Set(ROLES.find((r) => r.key === "team")!.permissions);
  const can = (table: string, action: string) => role === "owner" || may.has(`table:@${table}:${action}`);
  const reached = (table: string, action: string): Row[] => {
    if (offline) throw new Error("offline");
    if (!can(table, action)) never("FORBIDDEN");
    return world.list(table).filter((r) => role === "owner" || table !== "reports" || r["source"] !== "police");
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
  const chosen = (table: string, { where = [], any = [], order }: RowsQuery): Open[] => {
    const rows = reached(table, "read").map((r) => world.open(table, r)).filter((r) => where.every((w) => fits(r, w)) && (any.length === 0 || any.some((w) => fits(r, w))));
    const keys = (order ?? "").split(",").filter((k) => k !== "").map((k) => k.split("."));
    const by = (a: unknown, b: unknown): number => (typeof a === "number" && typeof b === "number" ? a - b : String(a ?? "") < String(b ?? "") ? -1 : String(a ?? "") > String(b ?? "") ? 1 : 0);
    return rows.sort((a, b) => keys.reduce((so, [column = "id", way]) => (so !== 0 ? so : by(a[column], b[column]) * (way === "desc" ? -1 : 1)), 0));
  };
  const one = (table: string, id: string, action: string): Row => reached(table, action).find((r) => world.idOf(r["@label"]!) === id) ?? never("NOT_FOUND", 404);
  /** What is written meanwhile is this person's doing. */
  const byHand = <T,>(work: () => T): T => {
    world.hand = as;
    try {
      return work();
    } finally {
      world.hand = null;
    }
  };
  const money = sampleTeamMoney(world, role === "owner");
  return {
    world,
    source: "sample",
    me: () => ({ id: as, name: person?.name ?? "Mara Lindqvist", email: `${as}@example.com`, role, can, secondFactorNeeded: false }),
    now: () => world.now,
    zone: () => SAMPLE_ZONE,
    currency: () => "EUR",
    rows: async (table, query = {}) => chosen(table, query).slice(0, query.most),
    page: async (table, { offset = 0, limit = 50, ...query } = {}) => {
      const rows = chosen(table, query);
      return { rows: rows.slice(offset, offset + Math.min(limit, 200)), total: rows.length };
    },
    create: async (table, values) => (Object.keys(values).length === 0 ? never("VALIDATION_FAILED", 400) : can(table, "create") ? byHand(() => world.open(table, world.insert(table, values))) : never("FORBIDDEN")),
    update: async (table, id, patch, from) => {
      const row = one(table, id, "update");
      return world.mayMove(table, row, patch, from) ? byHand(() => world.open(table, world.patch(table, row, patch))) : never("STATE_MOVE_REFUSED", 409);
    },
    remove: async (table, id) => world.drop(table, one(table, id, "delete")),
    upload: async (_table, _column, file) => dataUrl(file),
    file: async (id) => pictures[drawingOf(id) ?? ""] ?? (id.startsWith("data:") ? id : never("NOT_FOUND", 404)),
    ...money,
    payments: () => ({ on: true, online: true, services: ["demo"] }),
    readiness: async () => (role === "owner" ? { legal: (["legal_notice", "privacy", "terms", "withdrawal_info", "accessibility"] as const).map((kind) => ({ kind, published: LEGAL.texts[kind] !== undefined })), selling: true } : null),
    sample: async () => ({ loaded: world.hasSample }),
    setSample: async (on) => (on ? world.putSample() : world.dropSample()),
    staff: async () => (role === "owner" ? [{ id: "mara", name: "Mara Lindqvist", email: "mara@example.com" }, ...samplePeople().map(({ key, name, email }) => ({ id: key, name, email }))] : []),
    signOut: async () => undefined,
  };
}
