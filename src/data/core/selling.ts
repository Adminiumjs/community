/**
 * Whether a level may be put on sale. The team's form asks here before it saves, and says in one sentence why not. The shop's
 * own door refuses a yearly level as well (`src/manifest/public.ts`), so one that is on sale all the same is still not sold.
 */
import { waits, type Waiting } from "../../manifest/waits.ts";
import { num, str, yes, type Row } from "./rows.ts";

export type NotForSale = "yearly" | "approval" | "no-price" | "no-name" | "opens-nothing" | "no-seller" | "no-texts";
/** What stands beside the level. Left out: not known to whoever asks, and then no reason against it. */
export interface Beside {
  /** How many spaces it opens that are not open to everybody anyway. */
  opens?: number;
  /** The terms and the text on withdrawing are both published. */
  texts?: boolean;
}

export function whyNotForSale(level: Row, settings: Row, { opens, texts }: Beside = {}, stillWaits: (what: Waiting) => boolean = waits): NotForSale | null {
  if (str(level["name"]) === null) return "no-name";
  if ((num(level["price"]) ?? 0) <= 0) return "no-price";
  // A year's term needs a month's notice after it, and the unused part back: Adminium cannot do that yet.
  if (level["period"] === "year" && stillWaits("yearly")) return "yearly";
  // Somebody could pay before the team has said yes.
  if (settings["joining"] === "approval" && stillWaits("approvalFirst")) return "approval";
  // Nobody sells without saying who they are.
  if (str(settings["legal_name"]) === null || str(settings["address"]) === null || str(settings["email"]) === null) return "no-seller";
  // Nobody pays for nothing.
  if (opens === 0) return "opens-nothing";
  // And nobody buys without having been able to read what they agree to, and how to change their mind.
  if (texts === false) return "no-texts";
  return null;
}
/** The other way round: the team may not start letting people in by hand while a level is on sale. */
export const mayApproveByHand = (levels: readonly Row[], stillWaits: (what: Waiting) => boolean = waits): boolean => !stillWaits("approvalFirst") || !levels.some((l) => yes(l["on_shop"]) && yes(l["active"]));
