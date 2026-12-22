/**
 * What a member's page reads and writes, in one port. A page names a door as `src/manifest/public.ts` names it and gets the
 * rows Adminium lets this person see; what they may not see is not there, and no page works that out for itself.
 *
 * `live.ts` is Adminium's public API; `../sample/` is the made-up community in memory. A page never knows which.
 */
import type { PublicMemberships, PublicPayments, PublicTexts } from "@adminiumjs/public-client";

import type DOORS from "./doors.json";
import type { Row } from "./rows.ts";

export type Door = keyof typeof DOORS;
export type { Row };

export interface Page {
  rows: Row[];
  /** There is more after these. */
  more: boolean;
}
export type LegalKind = "legal_notice" | "privacy" | "terms" | "withdrawal_info" | "accessibility";
export interface LegalText { body: string; language: string | null }
export type LegalShelf = { version: string | null; texts: Partial<Record<LegalKind, LegalText>> };

export interface MemberPort {
  readonly source: "live" | "sample";
  /** Now by the community's server, in milliseconds. */
  now(): number;
  readonly zone: string;
  readonly currency: string;

  /** One page of a list, in the order its door gives. */
  page(door: Door, at?: { offset?: number; limit?: number }): Promise<Page>;
  /** The whole of a short list (levels, spaces, one's own rows): at most 20 pages of it. */
  all(door: Door): Promise<Row[]>;
  /** One row by its key, or null when it is not there for this person: whichever the reason. */
  one(door: Door, id: string): Promise<Row | null>;
  make(door: Door, values: Row, children?: Record<string, Row[]>): Promise<Row>;
  change(door: Door, id: string, values: Row): Promise<Row>;
  /** A file of a row, as an address this page can show until it is closed; `file` names one of a list. */
  file(door: Door, id: string, column: string, file?: string): Promise<string>;
  /** Hands a file in for a column; what it answers is the value to write there. */
  upload(door: Door, column: string, file: Blob, name: string): Promise<string>;
  /** The address of a picture anybody may see (the shop's), or null. */
  picture(door: Door, row: Row, column: string): string | null;

  // ── who is here ──
  signedIn(): boolean;
  /** Mails a link and a code to an address. The answer is the same whether or not it has an account. */
  sendLink(email: string, language: string): Promise<void>;
  enter(how: { token: string } | { email: string; code: string }, keep: boolean): Promise<boolean>;
  signOut(everywhere: boolean): Promise<void>;
  download(): Promise<string>;
  /** Asks Adminium to delete the account. Go through `leave.ts`, which looks first whether a membership runs. */
  forget(): Promise<void>;

  readonly memberships: PublicMemberships;
  readonly payments: PublicPayments;
  readonly texts: PublicTexts;
  legal(): Promise<LegalShelf>;
}

/** What Adminium refused, by its own code. */
export class Refused extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter: number | null;
  readonly details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}, retryAfter: number | null = null, cause?: unknown) {
    super(message, { cause });
    this.name = "Refused";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }
}
