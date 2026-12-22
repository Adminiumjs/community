/** The e-mails' words by language. One that is not written yet is not here, and its people read English meanwhile. */
import type { Tag } from "../labels.ts";
import { DE } from "./de-DE.ts";
import { EN } from "./en-US.ts";
import type { MailWords } from "./types.ts";

export const MAIL_WORDS: Partial<Record<Tag, MailWords>> & { "en-US": MailWords } = { "en-US": EN, "de-DE": DE };
export type { MailText, MailWords } from "./types.ts";
