/**
 * The column makers every table module uses, and the table type.
 *
 * Money is `money`; instants are `timestamptz` and read on the community's clock;
 * a time of day is `HH:MM` text, because a rule that repeats is not an instant.
 * Every label goes through `l()`, so a word with no translation is reported
 * when the manifest is written.
 */
import { l, type Labels } from "./labels.ts";

export type Tone = "pos" | "warn" | "danger" | "info" | "neutral" | "accent";

export interface Column {
  ref: string;
  type: "int" | "text" | "money" | "decimal" | "bool" | "enum" | "date" | "timestamptz" | "fk" | "json";
  role?: "pk" | "created_at";
  semantic?: "name" | "email" | "image" | "money";
  nullable?: true;
  enum?: string[];
  references?: string;
  default?: string | number | boolean;
  maxLength?: number;
  scale?: number | "currency";
  unique?: true;
  rules?: Record<string, unknown>;
  label?: Labels;
}

export interface Table {
  ref: string;
  label: Labels;
  labelPlural: Labels;
  keyField?: string;
  /** Sets of columns that together name one row. */
  unique?: string[][];
  /** Columns a list is read by, first the one that says whose row it is. */
  indexes?: string[][];
  /** The life of a row: the moves its state may make, and the ones Adminium makes by itself. */
  states?: Record<string, unknown>;
  /** The law makes the creator keep these rows: an erasure leaves them as they are. */
  keep?: { law: "tax" | "contract" };
  /** How much of a parent's room a row takes: a yes to an event takes a place. */
  capacity?: Record<string, unknown>;
  columns: Column[];
}

export const id: Column = { ref: "id", type: "int", role: "pk" };
export const createdAt: Column = { ref: "created_at", type: "timestamptz", role: "created_at", default: "now", label: l("Created") };

/** A screen's per-action key: a retried create finds the row the first try saved. */
export const clientKey: Column = { ref: "client_key", type: "text", maxLength: 64, nullable: true, unique: true, label: l("Action key") };

export const opt = { nullable: true } as const;

/** Up to 1,000 characters is the column's own width; longer text is a column without one, and the limit is asked on the way in. */
export function text(ref: string, maxLength: number, label: string, more: Partial<Column> = {}): Column {
  if (maxLength > 1000) return { ref, type: "text", label: l(label), ...more, rules: { ...more.rules, ...(more.rules?.["copy"] === undefined ? { validation: { maxLength } } : {}) } };
  return { ref, type: "text", maxLength, label: l(label), ...more };
}
export function int(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "int", label: l(label), ...more };
}
export function bool(ref: string, label: string, value: boolean, more: Partial<Column> = {}): Column {
  return { ref, type: "bool", default: value, label: l(label), ...more };
}
export function money(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "money", label: l(label), ...more };
}
export function decimal(ref: string, label: string, scale: number, more: Partial<Column> = {}): Column {
  return { ref, type: "decimal", scale, label: l(label), ...more };
}
export function fk(ref: string, references: string, label: string, nullable = false, more: Partial<Column> = {}): Column {
  return { ref, type: "fk", references, label: l(label), ...(nullable ? opt : {}), ...more };
}
export function date(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "date", label: l(label), ...more };
}
export function at(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "timestamptz", label: l(label), ...more };
}

/** An enum whose values read as words, with the tone each shows in. */
export function choice(
  ref: string,
  label: string,
  values: Record<string, string>,
  more: Partial<Column> & { tones?: Record<string, Tone> } = {},
): Column {
  const { tones, rules, ...rest } = more;
  return {
    ref,
    type: "enum",
    enum: Object.keys(values),
    label: l(label),
    ...rest,
    rules: {
      ...rules,
      enumLabels: {
        labels: Object.fromEntries(Object.entries(values).map(([value, word]) => [value, l(word)])),
        ...(tones === undefined ? {} : { tones }),
      },
    },
  };
}

/** `HH:MM` on the community's clock. */
export function hhmm(ref: string, label: string, nullable = false): Column {
  return { ref, type: "text", maxLength: 5, label: l(label), ...(nullable ? opt : {}), rules: { validation: { minLength: 5, maxLength: 5 } } };
}

export const WEEKDAYS = { monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday", friday: "Friday", saturday: "Saturday", sunday: "Sunday" };

/** Stamped with the moment `column` becomes one of `values`. */
export const stampNow = (column: string, values: (string | number | boolean)[], more: Record<string, unknown> = {}) => ({ stamp: { set: "now", on: { column, values }, ...more } });
/** A setting's column, as a rule names it. */
export const setting = (column: string) => ({ table: "settings", column });

/** The law makes the creator keep its money records for the tax years. */
export const KEPT_FOR_TAX = { law: "tax" } as const;
/** A contract's record: what was sold, to whom, under which terms. */
export const KEPT_FOR_CONTRACT = { law: "contract" } as const;

export function table(ref: string, singular: string, plural: string, columns: Column[], more: Partial<Table> = {}): Table {
  return { ref, label: l(singular), labelPlural: l(plural), columns, ...more };
}

/** A value copied from the row a link points at, when the row is written. */
export const copied = (via: string, from: string) => ({ copy: { via, from } });
/** The same, taken anew whenever the link names another row, whatever the write says. */
export const taken = (via: string, from: string) => ({ copy: { via, from, mode: "always" } });
/** The same, kept in step when that row changes. */
export const followed = (via: string, from: string) => ({ copy: { via, from, mode: "always", follow: true } });
/** Free text with no limit of its own. */
export function longText(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", label: l(label), nullable: true, ...more };
}
/** The Adminium sign-in of a member of staff. */
export function staffUser(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength: 64, label: l(label), ...more, rules: { staff: true, ...more.rules } };
}
/** The currency a row's money is in: an e-mail names it, also where Adminium's connection has none. */
export const currency = (): Column => text("currency", 3, "Currency", { ...opt, rules: { default: { from: setting("currency") } } });
/** What a formula leaves empty. */
export const NOTHING = { div: [1, 0] };
/** 1 or 0, worked out. */
export function flag(ref: string, label: string, condition: Record<string, unknown>): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { formula: { if: [condition, 1, 0] } } };
}
/** Words a person or the team writes for others to read: not a detail about a person. */
export const OPEN_WORDS = { personal: false } as const;
/** A link that may only name a row of the space this row says it is in. */
export const sameSpace = (more: Record<string, unknown> = {}) => ({ linkable: { ...more, same: [{ column: "space_id", as: "space_id" }] } });
/** Uploads: what a member may add, and how large. */
const MIB = 1024 * 1024;
export const picture = (ref: string, label: string): Column => ({
  ref, type: "text", maxLength: 500, nullable: true, semantic: "image", label: l(label),
  rules: { personal: false, file: { accept: ["png", "jpeg"], maxBytes: 5 * MIB, upload: { kinds: ["png", "jpg"], maxBytes: 5 * MIB } } },
});
export const pictures = (ref: string, label: string, most: number): Column => ({
  ref, type: "json", nullable: true, label: l(label),
  rules: { file: { accept: ["png", "jpeg"], maxBytes: 5 * MIB, maxCount: most, upload: { kinds: ["png", "jpg"], maxBytes: 5 * MIB, maxCount: most } } },
});
