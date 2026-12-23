/**
 * Dates, times and money in the page's language, on the community's clock.
 *
 * A moment is an ISO instant and is read in the community's zone, never the device's; a day is `YYYY-MM-DD` and no zone
 * moves it. Every language writes Western digits, so a time on the page is the time on the community's wall.
 */
const latin = (locale: string): string => (locale.toLowerCase().startsWith("ar") ? `${locale}-u-nu-latn-ca-gregory` : locale);
const english = (locale: string): boolean => locale.toLowerCase().startsWith("en");
const arabic = (locale: string): boolean => locale.toLowerCase().startsWith("ar");
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const atNoon = (day: string): Date => new Date(`${day}T12:00:00Z`);

// English is spelled out, so it reads the same on every engine ("Sep", never "Sept").
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const kept = new Map<string, Intl.DateTimeFormat>();
/** `Intl.DateTimeFormat` is slow to make and a timetable asks for hundreds: each is made once. */
function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = kept.get(key);
  if (f === undefined) kept.set(key, (f = new Intl.DateTimeFormat(locale, options)));
  return f;
}

/** The calendar day of a moment in a zone, `YYYY-MM-DD`; a day is its own. */
export function dayIn(moment: string, zone: string): string {
  if (DAY.test(moment)) return moment;
  return formatter("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone }).format(new Date(moment));
}

/** "18:00" on the community's wall. */
export function timeIn(moment: string, zone: string): string {
  return formatter("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(new Date(moment));
}

/** "Thu 15 Oct" · "Do., 15. Okt." · "الخميس 15 أكتوبر". */
export function dayText(locale: string, day: string): string {
  const d = atNoon(day);
  if (english(locale)) return `${DOW[d.getUTCDay()]!} ${String(d.getUTCDate())} ${MON[d.getUTCMonth()]!}`;
  if (arabic(locale)) return `${formatter(latin(locale), { weekday: "long", timeZone: "UTC" }).format(d)} ${formatter(latin(locale), { day: "numeric", month: "long", timeZone: "UTC" }).format(d)}`;
  return formatter(latin(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

/** "14 Oct 2027". */
export function dateText(locale: string, day: string): string {
  const d = atNoon(day);
  if (english(locale)) return `${String(d.getUTCDate())} ${MON[d.getUTCMonth()]!} ${String(d.getUTCFullYear())}`;
  return formatter(latin(locale), { day: "numeric", month: arabic(locale) ? "long" : "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** "Mon 11 Oct 2027": a day far enough away to need its year. */
export function dayYearText(locale: string, day: string): string {
  const d = atNoon(day);
  if (english(locale)) return `${dayText(locale, day)} ${String(d.getUTCFullYear())}`;
  return formatter(latin(locale), { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** "Thu": a day's short weekday, for the phone's day picker. */
export function weekdayText(locale: string, day: string, width: "short" | "long" = "short"): string {
  const d = atNoon(day);
  if (english(locale) && width === "short") return DOW[d.getUTCDay()]!;
  return formatter(latin(locale), { weekday: width, timeZone: "UTC" }).format(d);
}

/** "October 2026", of any day in it. */
export const monthText = (locale: string, day: string): string => formatter(latin(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(atNoon(day));

const NO_CENTS: Intl.NumberFormatOptions = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
/** "€119.00" · "119,00 €". */
export function moneyText(locale: string, currency: string, amount: number): string {
  const tag = english(locale) ? "en-GB" : latin(locale);
  try {
    return new Intl.NumberFormat(tag, { style: "currency", currency, ...NO_CENTS }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** A day moved by whole days. */
export function addDays(day: string, n: number): string {
  const d = atNoon(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** The Monday of a day's week. */
export const mondayOf = (day: string): string => addDays(day, -((atNoon(day).getUTCDay() + 6) % 7));
/** The seven days from a Monday. */
export const weekFrom = (monday: string): string[] => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));

/** The instant a wall-clock time on a day has in a zone ("2026-10-15", "18:00", Berlin → 16:00Z). */
export function instantIn(day: string, time: string, zone: string): string {
  const guess = Date.parse(`${day}T${time.slice(0, 5)}:00Z`);
  const ahead = (at: number) => Date.parse(`${dayIn(new Date(at).toISOString(), zone)}T${timeIn(new Date(at).toISOString(), zone)}:00Z`) - at;
  // The zone's distance is asked at the answer too: around a change of the clocks it is another one there.
  return new Date(guess - ahead(guess - ahead(guess))).toISOString();
}

/** The formats bound to a language, a zone and a currency: what a screen holds. */
export interface Format {
  zone: string;
  /** The calendar day of a moment, `YYYY-MM-DD`. */
  dayOf: (moment: string) => string;
  time: (moment: string) => string;
  /** "Thu 15 Oct", of a moment or a day. */
  day: (at: string) => string;
  date: (at: string) => string;
  dayYear: (at: string) => string;
  /** "October 2026". */
  month: (at: string) => string;
  /** "Thu 15 Oct, 18:00". */
  when: (moment: string) => string;
  /** "18:00–18:50". */
  span: (from: string, to: string) => string;
  /** "Thu 15 Oct, 18:00–18:50". */
  slot: (from: string, to: string) => string;
  money: (amount: number) => string;
  /** "12 months": a count of days, weeks, months or years. */
  count: (n: number, unit: "day" | "week" | "month" | "year") => string;
}

export function formatFor(locale: string, zone: string, currency: string): Format {
  const dayOf = (at: string) => dayIn(at, zone);
  const time = (at: string) => timeIn(at, zone);
  // A Czech day is two numbers, "28. 12.": they stay on one line.
  const whole = (s: string) => s.replace(/(\d\.) (?=\d)/g, "$1\u00a0");
  const day = (at: string) => whole(dayText(locale, dayOf(at)));
  // A Chinese day ends in a character of its own, and a space is enough.
  const comma = arabic(locale) ? "،" : locale.toLowerCase().startsWith("zh") ? "" : ",";
  return {
    zone,
    dayOf,
    time,
    day,
    date: (at) => whole(dateText(locale, dayOf(at))),
    dayYear: (at) => whole(dayYearText(locale, dayOf(at))),
    month: (at) => monthText(locale, dayOf(at)),
    when: (at) => `${day(at)}${comma} ${time(at)}`,
    slot: (from, to) => `${day(from)}${comma} ${time(from)}–${time(to)}`,
    span: (from, to) => `${time(from)}–${time(to)}`,
    money: (amount) => moneyText(locale, currency, amount),
    count: (n, unit) => new Intl.NumberFormat(latin(locale), { style: "unit", unit, unitDisplay: "long" }).format(n),
  };
}
/** A person's clock as it was written down, or null where no browser knows it: a member writes that text, and a page must not fall over it. */
export function zoneOr(zone: string | null): string | null {
  if (zone === null) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }) && zone;
  } catch {
    return null;
  }
}
