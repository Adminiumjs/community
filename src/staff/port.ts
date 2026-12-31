/**
 * What a screen of the team reads and writes, in one port: who is signed in and what they may do, and the rows of the app's
 * tables by their short names. `live.ts` is Adminium's own session, under that person's rights; the sample is in memory. A
 * screen never knows which, and asks `can` rather than for the name of a role.
 */
import type { TableAction } from "@adminiumjs/app-kit/staff";

import type { LegalKind } from "../data/core/port.ts";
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
/** `ilike` reads a `%` in its value as "anything"; `is_null` and `not_null` take none. An empty cell meets `is_null` alone. */
export interface Condition {
  column: string;
  op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in" | "ilike" | "is_null" | "not_null";
  value?: unknown;
}
export interface RowsQuery {
  /** Every condition holds. */
  where?: Condition[];
  /** And one of these is enough. */
  any?: Condition[];
  /** `<column>.asc` or `.desc`; by the key when it is left out. */
  order?: string;
  /** Stop after so many. */
  most?: number;
}
/** One page of a long list. Order by something that tells the rows apart, or two pages may share one. */
export interface PageQuery extends Omit<RowsQuery, "most"> {
  offset?: number;
  /** At most 200; 50 when it is left out. */
  limit?: number;
}

/**
 * One question of many. Without `count` and `by`: rows, at most `most` (200). `count`: how many. `by`: how many for each value
 * of a column. A `where` may name a column one link away: `person_id.standing`.
 */
export interface Question extends RowsQuery {
  table: string;
  count?: true;
  by?: string;
}
export type Answer = { ok: true; rows: Row[]; n: number; by: Map<string, number> } | { ok: false };
/** What stands between the community and its first visitor. */
export interface Reach {
  /** Adminium answers visitors at all. */
  open: boolean;
  /** The public address the links in e-mails are written on. */
  address: string | null;
  /** Adminium can send e-mails. */
  mails: boolean;
}

/** What Adminium asks for before a mail to many people may go, the weekly one: kept in Adminium's own settings, not in the community's. */
export type WeeklyLack = "postal" | "sender" | "free" | "domain" | "address";
export interface WeeklyMail {
  /** The postal address it prints at the foot. */
  postal: string | null;
  /** The address it is sent from. */
  from: string | null;
  lacks: WeeklyLack[];
}

/** A payment of a membership as Adminium keeps it, to the minute. */
export interface PanelPeriod { id: string; kind: "period" | "difference" | "fee" | "trial"; state: string; amount: number; startsAt: string; endsAt: string; /** The payment it came by, for giving it back; null where it was paid by hand. */ attemptId: string | null }
/** A membership as Adminium itself knows it, never as the community's copy says. */
export interface MoneyPanel {
  id: string;
  status: string;
  /** The last day, once it is known that there is one. */
  endsAt: string | null;
  /** A late payment is waited for until then; its level's spaces stay open. Else null. */
  graceEndsAt: string | null;
  /** What this person may do with it now, by Adminium's names (`cancel`, `cancel-now`, `move-price` …). */
  actions: string[];
  /** What the days not used would come to, or null when nobody can say. */
  unused: number | null;
  /** A dearer price waits for this member's yes: by the community's setting, or because it is in Germany. */
  priceConsent: boolean;
  /** The last price that was put to them for a yes, or null when none ever was. */
  priceOffer: { amount: number; accepted: boolean } | null;
  /** The levels it may change to (`change` with `plan`, an id of these). */
  plans: { id: string; name: string; amount: number }[];
  /** What is still to pay and may be marked as paid by hand (`desk-payment` with `periodId`, `way`, `reference`, `key`), or null. */
  due: { periodId: string; amount: number } | null;
  /** By which ways such a payment may be marked, in Adminium's names: `cash`, `card`, `bank-transfer`, `till-receipt`. */
  ways: string[];
  periods: PanelPeriod[];
}

/** Somebody with an account in Adminium that opens the team's side. */
export interface Colleague { id: string; name: string; email: string }

/** What has to be there before anything can be sold. */
export interface Readiness {
  legal: { kind: LegalKind; published: boolean }[];
  /** Memberships are switched on in Adminium. */
  selling: boolean;
  /** Free days are switched on there too: until then a level's free days do nothing. */
  trials: boolean;
}

/** `trial`: only what was made while payments were tried out. Adminium lists that as sample too, and takes it out with it. */
export interface SampleNow { loaded: boolean; trial?: boolean }

export interface TeamPort {
  readonly source: "sample" | "live";
  me(): TeamMe;
  /** Now by the community's server, in milliseconds. */
  now(): number;
  zone(): string;
  currency(): string;
  /** Adminium's own currency, null where it has none, and whether this person may change it. */
  adminium(): Promise<{ currency: string | null; mayChange: boolean }>;
  setCurrency(code: string): Promise<void>;
  /** The rows of a table this person may read, every page of them: narrow a long one (`posts`) with `where` or `most`. */
  rows(table: string, query?: RowsQuery): Promise<Row[]>;
  /** One page of them, and how many there are in all. */
  page(table: string, query?: PageQuery): Promise<{ rows: Row[]; total: number }>;
  /** Many small questions in one request, each answered for itself: one that fails leaves the others. */
  ask<K extends string>(questions: Record<K, Question>): Promise<Record<K, Answer>>;
  create(table: string, values: Row): Promise<Row>;
  /** `from`: the state the page saw, needed for a move that takes one back (`undo` in `states.ts`). */
  update(table: string, id: string, patch: Row, from?: string): Promise<Row>;
  /** For good: the page asks first. E-mails about it stay, and name it no more; a row others belong to is refused. */
  remove(table: string, id: string): Promise<void>;
  /** Hands a file in for a column; what it answers is the value to write there. */
  upload(table: string, column: string, file: Blob, name: string): Promise<string>;
  /** A file's bytes as an address this page can show until it is closed. */
  file(id: string): Promise<string>;
  /** A member's membership: null when none was ever started. `id` is the key of the `memberships` row. */
  money(id: string): Promise<MoneyPanel | null>;
  /**
   * `offered`: a dearer price was put to the member and moves only with their yes. `refunded`: whether money went back; null
   * where none was to go. `false` is a membership that ended while its refund did not work.
   */
  act(moneyId: string, input: { action: string } & Row): Promise<{ offered: boolean; refunded: boolean | null }>;
  /** Gives a payment back, or a part of it, the way it came. Asked again with the same key it does nothing more. False: the payment service refused. */
  giveBack(attemptId: string, amount: number, key: string): Promise<boolean>;
  /** Whether payments are set up, and which services. */
  payments(): { on: boolean; online: boolean; services: string[] };
  /** Null for whoever may not know, as the team may not. */
  readiness(): Promise<Readiness | null>;
  /** Whether people can reach the community; null for whoever may not know. */
  reach(): Promise<Reach | null>;
  /** The language Adminium itself writes in, for what is found there by its name; null for whoever may not know. */
  adminLanguage(): Promise<string | null>;
  /** What the weekly mail still needs of Adminium; null for whoever may not know. */
  weekly(): Promise<WeeklyMail | null>;
  setPostal(address: string): Promise<void>;
  /** The sample people and posts: there or not, and putting them in or taking them out. */
  sample(): Promise<SampleNow>;
  setSample(on: boolean): Promise<void>;
  /** Who may sign in to the team's side, for the name card of each; empty for whoever may not know, as the team may not. */
  staff(): Promise<Colleague[]>;
  signOut(): Promise<void>;
}
