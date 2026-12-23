/**
 * What a member's page reads and writes, in one port. A page names a door as `src/manifest/public.ts` names it and gets the
 * rows Adminium lets this person see; what they may not see is not there, and no page works that out for itself.
 *
 * `live.ts` is Adminium's public API; `../sample/` is the made-up community in memory. A page never knows which.
 */
import type { KeptDevice, PublicMemberships, PublicPayments, PublicTexts } from "@adminiumjs/public-client";

import type DOORS from "./doors.json";
import type { Row } from "./rows.ts";

export type { KeptDevice };

/** A door as `public.ts` names it. */
export type Door = keyof typeof DOORS;
export type { Row };

export interface Page {
  rows: Row[];
  /** There is more after these. */
  more: boolean;
}
export interface Asked {
  offset?: number;
  /** At most what the door gives, less one: the port asks for one more, to know whether there is more. */
  limit?: number;
  /** Only rows with this value, or one of these. For the columns `public.ts` lists as filterable. */
  where?: Record<string, string | readonly string[]>;
  /** Words to look for, in the columns it lists as searchable. */
  search?: string;
}
export interface Which { n?: number; file?: string; small?: boolean; anew?: boolean }
/** The link a person's own calendar reads. Null: there is none. */
export interface CalendarLink {
  /** Theirs, made the first time it is asked for. */
  link(): Promise<string | null>;
  /** A new one; the old one stops at once. */
  renew(): Promise<string | null>;
  stop(): Promise<void>;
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
  page(door: Door, at?: Asked): Promise<Page>;
  /** A list to its end, in the longest pages its door gives. Not for one that grows without end (the feed). */
  all(door: Door): Promise<Row[]>;
  /** One row by its key, or null when it is not there for this person: whichever the reason. */
  one(door: Door, id: string): Promise<Row | null>;
  make(door: Door, values: Row, children?: Record<string, Row[]>): Promise<Row>;
  change(door: Door, id: string, values: Row): Promise<Row>;
  /**
   * A picture of a row for an `<img>`, or null where it is not theirs to see. `n`: which of several; `file`: the same, by its
   * number, for one's own rows; `small`: at most 640 pixels a side; `anew`: the address they had is over.
   */
  shot(door: Door, id: string, column: string, which?: Which): Promise<string | null>;
  /** A file of a row, as an address this page can show until it is closed; `file` names one of a list. */
  file(door: Door, id: string, column: string, file?: string): Promise<string>;
  /**
   * The address a player plays a library item's film or sound from, piece by piece; `file` would load all of it first. It
   * lasts as long as the film and a while. Refused with `FILM_NOT_READY` while a video service still makes it.
   */
  film(itemId: string, column: string): Promise<string>;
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
  /** Says that somebody is still at the page, though it asks for nothing: a long post being written. */
  stay(): Promise<void>;
  /** The devices they chose to stay signed in on. */
  devices(): Promise<KeptDevice[]>;
  endDevice(id: string): Promise<void>;
  /** What Adminium keeps under their address, as a zip; empty in the sample. Go through `everything` (`data/join/archive.ts`). */
  download(): Promise<Blob>;
  /** Asks Adminium to delete the account, with their word on what they wrote. Go through `leave.ts`, which looks first whether a membership runs. */
  forget(posts: Posts): Promise<void>;

  readonly calendar: CalendarLink;
  readonly memberships: PublicMemberships;
  readonly payments: PublicPayments;
  readonly texts: PublicTexts;
  legal(): Promise<LegalShelf>;
}

/** `take`: their words go with them. `leave`: the words stay, under "Former member". */
export type Posts = "take" | "leave";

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
