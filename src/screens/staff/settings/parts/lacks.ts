/** What Adminium still asks for before the weekly mail may go, in words. */
import type { useI18n } from "../../../../i18n/index.tsx";
import type { WeeklyMail } from "../../../../staff/port.ts";

export const lacksOf = (t: ReturnType<typeof useI18n>["t"], mail: WeeklyMail): string[] => mail.lacks.map((lack) => t(`rn.lack.${lack}`, { from: mail.from ?? "" }));
