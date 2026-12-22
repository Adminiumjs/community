/** "Sunday", "yesterday" would lie in another zone: the weekday within a week, the time today, else the date; by the community's clock. */
import type { Format } from "../../../i18n/format.ts";
import { weekdayText } from "../../../i18n/format.ts";
import type { T } from "../../../i18n/index.tsx";

export function sinceText(t: T, f: Format, locale: string, since: string, now: number): { since: string; nothing: string } {
  const today = f.dayOf(new Date(now).toISOString()) === f.dayOf(since);
  if (today) return { since: t("home.sinceTime", { time: f.time(since) }), nothing: t("home.nothingTime", { time: f.time(since) }) };
  const near = now - Date.parse(since) < 6 * 86_400_000;
  const day = near ? weekdayText(locale, f.dayOf(since), "long") : f.day(since);
  return { since: t("home.since", { day }), nothing: t("home.nothing", { day }) };
}
