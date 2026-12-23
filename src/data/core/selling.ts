/**
 * Whether a level may be put on sale. The team's form asks here before it saves, and says in one sentence why not.
 */
import { num, str, type Row } from "./rows.ts";

export type NotForSale = "no-price" | "no-name" | "opens-nothing" | "no-seller" | "no-texts";
/** What stands beside the level. Left out: not known to whoever asks, and then no reason against it. */
export interface Beside {
  /** How many spaces it opens that are not open to everybody anyway. */
  opens?: number;
  /** The terms and the text on withdrawing are both published. */
  texts?: boolean;
}

export function whyNotForSale(level: Row, settings: Row, { opens, texts }: Beside = {}): NotForSale | null {
  if (str(level["name"]) === null) return "no-name";
  if ((num(level["price"]) ?? 0) <= 0) return "no-price";
  // Nobody sells without saying who they are.
  if (str(settings["legal_name"]) === null || str(settings["address"]) === null || str(settings["email"]) === null) return "no-seller";
  // Nobody pays for nothing.
  if (opens === 0) return "opens-nothing";
  // And nobody buys without having been able to read what they agree to, and how to change their mind.
  if (texts === false) return "no-texts";
  return null;
}
