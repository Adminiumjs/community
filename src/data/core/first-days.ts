/**
 * When a level opens and when it is first charged: said on the page before anybody pays, so it is what Adminium does.
 *
 * Asked to start now, it opens at once. Otherwise it opens on the fifteenth day after, once the fourteen days for withdrawing
 * are over, and the first charge comes that day. Free days are the exception: Adminium counts them from the day somebody joins,
 * whatever they ticked (`waits`: trialStart), and charges when they end.
 */
import { addDays, dayIn } from "../../i18n/format.ts";
import { num, type Row } from "./rows.ts";

export interface FirstDays { opens: string; charged: string; /** The free days' last day, where there are any. */ freeUntil: string | null }
export function firstDays(level: Row, startNow: boolean, now: number, zone: string, hadTrial = false): FirstDays {
  const day = (at: number) => dayIn(new Date(at).toISOString(), zone);
  const free = hadTrial ? 0 : (num(level["trial_days"]) ?? 0);
  if (free > 0) {
    const ends = day(now + free * 86_400_000);
    return { opens: day(now), charged: ends, freeUntil: ends };
  }
  const opens = startNow ? day(now) : addDays(day(now), 15);
  return { opens, charged: opens, freeUntil: null };
}
