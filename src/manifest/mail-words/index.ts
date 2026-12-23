/** The e-mails' words by language. One that is not written yet is not here, and its people read English meanwhile. */
import type { Tag } from "../labels.ts";
import { CS } from "./cs-CZ.ts";
import { DA } from "./da-DK.ts";
import { DE } from "./de-DE.ts";
import { EN } from "./en-US.ts";
import { FR } from "./fr-FR.ts";
import type { MailWords } from "./types.ts";

export const MAIL_WORDS: Partial<Record<Tag, MailWords>> & { "en-US": MailWords } = { "en-US": EN, "de-DE": DE, "fr-FR": FR, "da-DK": DA, "cs-CZ": CS };
export type { MailText, MailWords } from "./types.ts";
