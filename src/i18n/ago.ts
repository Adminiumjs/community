/** When something was, as people say it: minutes and hours on the same day, then the weekday, then the date. */
import type { Format } from "./format.ts";

const latin = (locale: string) => `${locale}-u-nu-latn`;

export function agoText(locale: string, f: Format, at: string, now: number): string {
  const ms = now - Date.parse(at);
  if (Number.isNaN(ms)) return "";
  const minutes = Math.floor(ms / 60_000);
  const rel = new Intl.RelativeTimeFormat(latin(locale), { numeric: "auto" });
  if (minutes < 1) return rel.format(0, "second");
  if (minutes < 60) return rel.format(-minutes, "minute");
  if (minutes < 12 * 60) return rel.format(-Math.floor(minutes / 60), "hour");
  if (minutes < 6 * 24 * 60) return f.when(at);
  return f.dayOf(at).slice(0, 4) === f.dayOf(new Date(now).toISOString()).slice(0, 4) ? f.date(at) : f.dayYear(at);
}
