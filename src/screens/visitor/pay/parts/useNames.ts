/** Who runs it, by first name: "Mara or Ben". Before anybody is named: "the team". */
import { useMemo } from "react";

import type { TeamLine } from "../../../../data/join/offer.ts";
import { firstOf } from "../../../../data/talk/names.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { apart } from "../../../../i18n/word.ts";

export function useNames(team: readonly TeamLine[]): { or: string; and: string } {
  const { t, locale } = useI18n();
  return useMemo(() => {
    const names = team.slice(0, 3).map((m) => apart(locale, firstOf(m.name)!));
    if (names.length === 0) return { or: t("jn.theTeam"), and: t("jn.theTeam") };
    return { or: new Intl.ListFormat(locale, { type: "disjunction" }).format(names), and: new Intl.ListFormat(locale, { type: "conjunction" }).format(names) };
  }, [team, t, locale]);
}
