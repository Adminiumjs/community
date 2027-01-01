import type { MailKind } from "../mail-kinds.ts";

/** One e-mail's words: its subject, the line beside it in a mailbox, its heading, what it says, and its button. */
export interface MailText { s: string; p: string; h: string; b: string[]; button?: string }
export interface MailWords {
  /** Below every e-mail: why this address got it. */
  why: { member: string; team: string; address: string };
  label: { from: string; until: string; amount: string; reason: string; rule: string; day: string; price: string; opens: string; minimum: string; answer: string; decideBy: string; early: string; back: string; kept: string; stopped: string; decision: string; gives: string; fee: string; starts: string; startsNow: string; free: string; earlyFree: string; afterTrial: string; renewal: string; booked: string; runsTo: string; freeTo: string; neverBegan: string; goesOn: string; endsSo: string; mayRunOn: string; wentBack: string; goesBack: string; inTime: string; tooLate: string; forFee: string; forTime: string; untitled: string; place: string };
  /** The receipt of a withdrawal is the legal kit's. */
  mail: Record<Exclude<MailKind, "withdrawal">, MailText>;
}
