/** The e-mails' words by language. */
import type { Tag } from "../labels.ts";
import { AR } from "./ar-EG.ts";
import { CS } from "./cs-CZ.ts";
import { DA } from "./da-DK.ts";
import { DE } from "./de-DE.ts";
import { EN } from "./en-US.ts";
import { FR } from "./fr-FR.ts";
import type { MailWords } from "./types.ts";
import { ZH_CN } from "./zh-CN.ts";
import { ZH_TW } from "./zh-TW.ts";

export const MAIL_WORDS: Record<Tag, MailWords> = { "en-US": EN, "de-DE": DE, "fr-FR": FR, "da-DK": DA, "cs-CZ": CS, "ar-EG": AR, "zh-CN": ZH_CN, "zh-TW": ZH_TW };
export type { MailText, MailWords } from "./types.ts";
