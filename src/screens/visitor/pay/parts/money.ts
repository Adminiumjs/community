/** What something costs, in the page's words. The sums are Adminium's; here they only get their sentence. */
import { useMemo } from "react";

import type { Level, Period } from "../../../../data/join/offer.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";

const PER = { day: "jn.perDay", week: "jn.perWeek", month: "jn.perMonth", year: "jn.perYear" } as const;
const EACH = { day: "jn.eachDay", week: "jn.eachWeek", month: "jn.eachMonth", year: "jn.eachYear" } as const;
const BY = { day: "jn.byDay", week: "jn.byWeek", month: "jn.byMonth", year: "jn.byYear" } as const;
const PLAIN = { day: "jn.aDay", week: "jn.aWeek", month: "jn.aMonth", year: "jn.aYear" } as const;

export interface MoneyWords {
  /** "€19.00 a month". */
  per: (price: number, period: Period, every?: number) => string;
  /** "a month", beside a price set large. */
  a: (period: Period, every?: number) => string;
  /** "each month until you cancel". */
  each: (period: Period, every?: number) => string;
  /** "Harbour, by the month". */
  by: (name: string, period: Period, every?: number) => string;
  /** The conditions under a price, one after the other. */
  terms: (level: Level) => string[];
}
export function useMoney(): MoneyWords {
  const { t } = useI18n();
  const f = useFormat();
  return useMemo(() => {
    const per: MoneyWords["per"] = (price, period, every = 1) => (every === 1 ? t(PER[period], { price: f.money(price) }) : t("jn.perEvery", { price: f.money(price), time: f.count(every, period) }));
    return {
      per,
      a: (period, every = 1) => (every === 1 ? t(PLAIN[period]) : t("jn.aEvery", { time: f.count(every, period) })),
      each: (period, every = 1) => (every === 1 ? t(EACH[period]) : t("jn.eachEvery", { time: f.count(every, period) })),
      by: (name, period, every = 1) => (every === 1 ? t(BY[period], { level: name }) : t("jn.byEvery", { level: name, time: f.count(every, period) })),
      terms: (l) => {
        const out: string[] = [];
        if (l.joiningFee > 0) out.push(t("jn.feeOnce", { price: f.money(l.joiningFee) }));
        if (l.endsAfter > 0) out.push(t("jn.endsItself", { time: f.count(l.endsAfter * l.every, l.period) }));
        else if (l.period === "year") out.push(t("jn.yearRuns"), t(l.noticeMonths > 0 ? "jn.yearNotice" : "jn.yearEnds", { time: f.count(Math.max(1, l.noticeMonths), "month") }));
        else if (l.minimum > 1) out.push(t("jn.atLeast", { time: f.count(l.minimum * l.every, l.period), price: f.money(l.minimumTotal ?? l.price * l.minimum) }));
        else out.push(l.period === "month" && l.every === 1 ? t("jn.anyMonth") : t("jn.anyTime"));
        out.push(t("jn.mind"));
        return out;
      },
    };
  }, [t, f]);
}
