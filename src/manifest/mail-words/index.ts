/** The e-mails' words by language. One that is not written yet is not here, and its people read English meanwhile. */
import type { Tag } from "../labels.ts";
import { AR } from "./ar-EG.ts";
import { DE } from "./de-DE.ts";
import { EN } from "./en-US.ts";
import type { MailWords } from "./types.ts";
import { ZH_CN } from "./zh-CN.ts";
import { ZH_TW } from "./zh-TW.ts";

export const MAIL_WORDS: Partial<Record<Tag, MailWords>> & { "en-US": MailWords } = { "en-US": EN, "de-DE": DE, "ar-EG": AR, "zh-CN": ZH_CN, "zh-TW": ZH_TW };
export type { MailText, MailWords } from "./types.ts";
