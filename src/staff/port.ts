/**
 * What a screen of the team reads and writes, in one port: who is signed in and what they may do, and the rows of the app's
 * tables by their short names. `live.ts` is Adminium's own session, under that person's rights; the sample is in memory. A
 * screen never knows which, and asks `can` rather than for the name of a role.
 */
import type { TableAction } from "@adminiumjs/app-kit/staff";

import type { Row } from "../data/core/rows.ts";

export type { Row, TableAction };
export type TeamRole = "owner" | "team";

export interface TeamMe {
  /** The person's id in Adminium. */
  id: string | null;
  name: string;
  email: string;
  /** Their role in this app, or null when they hold none of it. */
  role: TeamRole | null;
  can: (table: string, action: TableAction) => boolean;
  /** Their role needs a second factor and they have none yet: until then it opens nothing. */
  secondFactorNeeded: boolean;
}
export interface RowsQuery {
  /** Every condition holds. */
  where?: { column: string; op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in"; value: unknown }[];
  /** `<column>.asc` or `.desc`; by the key when it is left out. */
  order?: string;
  /** Stop after so many. */
  most?: number;
}

/** A membership as Adminium itself knows it, never as the community's copy says. */
export interface MoneyPanel {
  id: string;
  status: string;
  /** The last day, once it is known that there is one. */
  endsAt: string | null;
  /** What this person may do with it now, by Adminium's names (`stop-renewal`, `end`, `refund` …). */
  actions: string[];
  /** What the days not used would come to, or null when nobody can say. */
  unused: number | null;
}

export interface TeamPort {
  readonly source: "sample" | "live";
  me(): TeamMe;
  /** Now by the community's server, in milliseconds. */
  now(): number;
  zone(): string;
  currency(): string;
  /** The rows of a table this person may read, every page of them: narrow a long one (`posts`) with `where` or `most`. */
  rows(table: string, query?: RowsQuery): Promise<Row[]>;
  create(table: string, values: Row): Promise<Row>;
  update(table: string, id: string, patch: Row): Promise<Row>;
  remove(table: string, id: string): Promise<void>;
  /** Hands a file in for a column; what it answers is the value to write there. */
  upload(table: string, column: string, file: Blob, name: string): Promise<string>;
  /** A file's bytes as an address this page can show until it is closed. */
  file(id: string): Promise<string>;
  /** A member's membership: null when none was ever started. `id` is the key of the `memberships` row. */
  money(id: string): Promise<MoneyPanel | null>;
  act(moneyId: string, input: { action: string } & Row): Promise<void>;
  /** Whether payments are set up, and which services. */
  payments(): { on: boolean; online: boolean; services: string[] };
  /** The sample people and posts: there or not, and putting them in or taking them out. */
  sample(): Promise<{ loaded: boolean }>;
  setSample(on: boolean): Promise<void>;
  signOut(): Promise<void>;
}
