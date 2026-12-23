/**
 * What Adminium keeps on every write, asked of the community in memory: the manifest's own rules of a column, of a set of
 * columns, of a link, of an event's places and of a row's life. A row the sample put in is history and is never asked; what
 * somebody writes at a page is. Without this the sample would take what a live install refuses, and a page would never show it.
 *
 * Judged is the row as the write would leave it, beside the row as it was. Only the rules this app uses are here.
 */
import type { Column, Table } from "../../manifest/columns.ts";
import { STATES } from "../../manifest/states.ts";
import { TABLES } from "../../manifest/tables.ts";
import { linkFree, type PlainText } from "./plain-text.ts";
import { link, linked, type Cell, type Row } from "./worked.ts";

/** `value`: a column's own rule. `taken`: there is one already. `full`, `late`: an event's places. `move`, `locked`: a row's life. */
export type Why = "value" | "taken" | "full" | "late" | "move" | "locked" | "named";
export class Broken extends Error {
  readonly why: Why;
  readonly column: string | null;
  readonly reason: string;
  constructor(why: Why, column: string | null, reason: string) {
    super(`${why}: ${column ?? "-"} ${reason}`);
    this.why = why;
    this.column = column;
    this.reason = reason;
  }
}

/** The part of the world a rule looks at. */
export interface Around { now: number; list(table: string): Row[]; instant(cell: Cell): number }

const WORKED = ["copy", "formula", "rollup", "stamp", "code", "linkBy", "lookup", "sequence"];
export const workedOut = (c: Column): boolean => WORKED.some((rule) => c.rules?.[rule] !== undefined);
const columnsOf = (table: string): Column[] => TABLES.find((t) => t.ref === table)!.columns;
const blank = (v: unknown): boolean => v === null || v === undefined || (typeof v === "string" && v.trim() === "");
const same = (a: unknown, b: unknown): boolean => (typeof a === "boolean" ? Number(a) : (a ?? null)) === (typeof b === "boolean" ? Number(b) : (b ?? null)) || (!blank(a) && !blank(b) && String(a) === String(b));

const FORMATS: Record<string, (text: string) => boolean> = {
  email: (text) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text),
  phone: (text) => /^\+?\(?[0-9][0-9\s().-]{4,}$/.test(text),
  url: (text) => URL.canParse(text),
};
interface Validation { minLength?: number; maxLength?: number; min?: number; max?: number; format?: string }

function valueOf(c: Column, v: Cell): void {
  const no = (reason: string): never => {
    throw new Broken("value", c.ref, reason);
  };
  if (blank(v)) return;
  if (c.enum !== undefined && !c.enum.includes(String(v))) no("not-allowed");
  if (c.type === "int" && !Number.isInteger(Number(v))) no("invalid");
  if ((c.type === "money" || c.type === "decimal") && !Number.isFinite(Number(v))) no("invalid");
  if (c.type === "date" && !/^\d{4}-\d\d-\d\d/.test(String(v))) no("invalid");
  if (c.type === "timestamptz" && Number.isNaN(Date.parse(String(v)))) no("invalid");
  const rule = { ...(c.maxLength === undefined ? {} : { maxLength: c.maxLength }), ...((c.rules?.["validation"] ?? {}) as Validation) } as Validation;
  // A file in memory is the file itself, where Adminium has its short name.
  if (c.type === "text" && c.rules?.["file"] === undefined) {
    const text = String(v).trim();
    if (rule.minLength !== undefined && text.length < rule.minLength) no("too-short");
    if (rule.maxLength !== undefined && text.length > rule.maxLength) no("too-long");
    if (rule.format !== undefined && !FORMATS[rule.format]!(text)) no("format");
  }
  if (rule.min !== undefined && Number(v) < rule.min) no("too-small");
  if (rule.max !== undefined && Number(v) > rule.max) no("too-large");
  const plain = c.rules?.["plainText"] as PlainText | undefined;
  if (plain !== undefined && !linkFree(String(v), plain)) no("plain-text");
  const most = (c.rules?.["file"] as { maxCount?: number } | undefined)?.maxCount;
  if (most !== undefined && Array.isArray(v) && (v as unknown[]).length > most) no("too-many-files");
}

interface Condition { column: string; eq?: Cell; in?: Cell[]; isNull?: boolean }
export const fulfils = (row: Row, where: readonly Condition[] = []): boolean =>
  where.every((w) => (w.isNull !== undefined ? blank(row[w.column]) === w.isNull : (w.in ?? [w.eq ?? null]).some((x) => same(row[w.column], x))));

const pointed = (around: Around, table: string, row: Row, via: string): Row | null => {
  const to = columnsOf(table).find((c) => c.ref === via)?.references;
  return to === undefined || blank(row[via]) ? null : (around.list(to).find((r) => link(r["@label"]!) === row[via]) ?? null);
};
const cellOf = (row: Row, column: string): Cell => (column === "id" ? link(row["@label"]!) : (row[column] ?? null));

/** The columns' own rules, the links, and that there is one of it: what a create and a change both are held to. */
function values(around: Around, table: Table, row: Row, was: Row | null, changed: readonly string[]): void {
  for (const c of table.columns) {
    const touched = changed.includes(c.ref);
    if (c.role !== undefined) continue;
    const need = c.rules?.["requiredWhen"] as { column: string; in: Cell[] } | undefined;
    const needed = need !== undefined && (was === null || touched || changed.includes(need.column)) && need.in.some((x) => same(row[need.column], x));
    if (blank(row[c.ref]) && !workedOut(c) && (needed || (c.nullable === undefined && (c.default === undefined ? was === null || touched : touched)))) throw new Broken("value", c.ref, "required");
    const not = c.rules?.["notBefore"] as { column: string } | undefined;
    if (not !== undefined && (touched || changed.includes(not.column)) && !blank(row[c.ref]) && !blank(row[not.column]) && around.instant(row[c.ref]!) < around.instant(row[not.column]!)) throw new Broken("value", c.ref, "out-of-range");
    const may = c.rules?.["linkable"] as { where?: Condition[]; same?: { column: string; as: string }[] } | undefined;
    if (touched && c.references !== undefined && !blank(row[c.ref])) {
      const to = linked(row[c.ref]) === null ? null : pointed(around, table.ref, row, c.ref);
      if (to === null) throw new Broken("named", c.ref, "not-found");
      if (may !== undefined && (!fulfils(to, may.where) || !(may.same ?? []).every((s) => same(cellOf(to, s.column), cellOf(row, s.as))))) throw new Broken("named", c.ref, "not-allowed");
    }
    if (touched) valueOf(c, row[c.ref] ?? null);
  }
  const sets = [...table.columns.filter((c) => c.unique === true).map((c) => [c.ref]), ...(table.unique ?? [])];
  for (const set of sets) {
    if (!set.some((c) => changed.includes(c)) || set.some((c) => blank(row[c]))) continue;
    if (around.list(table.ref).some((r) => r !== row && set.every((c) => same(r[c], row[c])))) throw new Broken("taken", set.at(-1)!, "taken");
  }
}

/** A yes to an event takes a place, and none is given once it began. */
function places(around: Around, table: Table, row: Row, was: Row | null, changed: readonly string[]): void {
  const rule = table.capacity as { via: string; size: { column: string }; countWhere: { column: string; values: Cell[] }; window?: { closes: string } } | undefined;
  if (rule === undefined) return;
  const counts = (r: Row) => rule.countWhere.values.includes(r[rule.countWhere.column] ?? null);
  if (!counts(row) || (was !== null && counts(was) && !changed.includes(rule.via))) return;
  const parent = pointed(around, table.ref, row, rule.via);
  if (parent === null) return;
  if (rule.window !== undefined && around.now >= around.instant(parent[rule.window.closes]!)) throw new Broken("late", rule.via, "closed");
  const size = parent[rule.size.column] ?? null;
  if (size !== null && around.list(table.ref).filter((r) => r !== row && r[rule.via] === row[rule.via] && counts(r)).length >= Number(size)) throw new Broken("full", rule.via, "full");
}

interface Moment { column: string; via?: string; plus?: { days?: number; hours?: number }; or?: Moment[] }
interface Requires { where?: Condition[]; linked?: { via: string; where: Condition[] }[]; time?: { before: Moment }; children?: Record<string, number> }
interface Move { to: string; roles?: string[]; undo?: true; requires?: Requires }
interface Life {
  initial: string;
  starts?: string[];
  moves: Record<string, (string | Move)[]>;
  create?: { requires?: Requires };
  lock?: { when: string[]; except?: string[] };
  noDelete?: { when: string[] };
  children?: Record<string, { via: string; lock?: true }>;
}
const LIVES = STATES as unknown as Record<string, Life>;

/** What a move, or a new row, waits for. */
function waits(around: Around, table: string, row: Row, asks: Requires | undefined): void {
  if (asks === undefined) return;
  const no = (column: string | null, why: Why = "move"): never => {
    throw new Broken(why, column, "requires");
  };
  const unmet = (asks.where ?? []).find((w) => !fulfils(row, [w]));
  if (unmet !== undefined) no(unmet.column);
  for (const { via, where } of asks.linked ?? []) {
    const parent = pointed(around, table, row, via);
    if (parent === null || !fulfils(parent, where)) no(via);
  }
  if (asks.time !== undefined) {
    const at = (m: Moment): number | null => {
      const holder = m.via === undefined ? row : pointed(around, table, row, m.via);
      const cell = holder?.[m.column] ?? null;
      return cell === null ? null : around.instant(cell) + ((m.plus?.days ?? 0) * 24 + (m.plus?.hours ?? 0)) * 3_600_000;
    };
    const { before } = asks.time;
    const until = [before, ...(before.or ?? [])].map(at).find((t) => t !== null);
    if (until === undefined || until === null || around.now >= until) no(before.column, "late");
  }
  for (const [child, least] of Object.entries(asks.children ?? {})) {
    const { via } = LIVES[table]!.children![child]!;
    if (around.list(child).filter((r) => r[via] === link(row["@label"]!)).length < least) no(child);
  }
}

/** A row belongs to one that is locked: it stands as it is with it. */
function parents(around: Around, table: string, row: Row): void {
  for (const [parent, life] of Object.entries(LIVES)) {
    const child = life.children?.[table];
    if (child?.lock !== true) continue;
    const over = pointed(around, table, row, child.via);
    if (over !== null && life.lock?.when.includes(String(over["state"])) === true) throw new Broken("locked", child.via, parent);
  }
}

/** A new row: its own rules, and that its life may begin so. */
export function judgeNew(around: Around, ref: string, row: Row): void {
  const table = TABLES.find((t) => t.ref === ref)!;
  values(around, table, row, null, Object.keys(row).filter((c) => !blank(row[c])));
  const life = LIVES[ref];
  const state = String(row["state"] ?? life?.initial);
  if (life !== undefined && state !== life.initial && life.starts?.includes(state) !== true) throw new Broken("move", "state", state);
  waits(around, ref, row, life?.create?.requires);
  parents(around, ref, row);
  places(around, table, row, null, Object.keys(row));
}

/**
 * A change: the row's own rules, and that its life allows it. `saw` is the state the writer says they saw; `byRule`, the roles
 * whose moves this writer may make besides everybody's.
 */
export function judgeChange(around: Around, ref: string, row: Row, was: Row, sent: readonly string[], { saw, mayMake }: { saw?: string | undefined; mayMake: (roles: readonly string[]) => boolean }): void {
  const table = TABLES.find((t) => t.ref === ref)!;
  const changed = sent.filter((c) => !same(row[c], was[c]));
  const life = LIVES[ref];
  if (life !== undefined) {
    const from = String(was["state"] ?? life.initial);
    // Whoever names the state they saw is refused once it is another one, even if it is the one they wanted.
    if (saw !== undefined && saw !== from) throw new Broken("move", "state", from);
    if (changed.length === 0) return;
    if (changed.includes("state")) {
      const move = (life.moves[from] ?? []).find((m) => (typeof m === "string" ? m : m.to) === row["state"]);
      if (move === undefined) throw new Broken("move", "state", `${from} to ${String(row["state"])}`);
      if (typeof move !== "string") {
        if ((move.roles !== undefined && !mayMake(move.roles)) || (move.undo === true && saw === undefined)) throw new Broken("move", "state", `${from} to ${move.to}`);
        waits(around, ref, row, move.requires);
      }
    }
    const locked = life.lock?.when.includes(from) === true ? changed.find((c) => c !== "state" && life.lock!.except?.includes(c) !== true) : undefined;
    if (locked !== undefined) throw new Broken("locked", locked, from);
  }
  if (changed.length === 0) return;
  parents(around, ref, was);
  values(around, table, row, was, changed);
  places(around, table, row, was, changed);
}

/** Adminium's own words about a person, that a mail of theirs goes without once the row is gone. */
const LETS_GO = new Set(["outbox"]);
/** Whether a row may go: not while its life says no, nor while another row names it. */
export function judgeGone(around: Around, ref: string, row: Row): void {
  const life = LIVES[ref];
  const state = String(row["state"] ?? life?.initial);
  if (life?.noDelete?.when.includes(state) === true || life?.lock?.when.includes(state) === true) throw new Broken("locked", "state", state);
  parents(around, ref, row);
  const me = link(row["@label"]!);
  for (const t of TABLES) {
    if (LETS_GO.has(t.ref)) continue;
    const via = t.columns.filter((c) => c.references === ref);
    if (via.length > 0 && around.list(t.ref).some((r) => via.some((c) => r[c.ref] === me))) throw new Broken("taken", null, t.ref);
  }
}
