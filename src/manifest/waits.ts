/**
 * What the community needs that no released Adminium can do yet, and what it does until then. A word Adminium does not know
 * stays out of `manifest.json`; where leaving it out would open something that should be shut, the feature stays off.
 */
export interface Waits {
  /** What is missing, in one line. */
  what: string;
  /** What the app does until then. */
  untilThen: string;
  /** Where the word goes, by file and entry. */
  goesInto: string[];
  /** The Adminium that brings the word, where one is named. The app asks for that release when it takes the word in. */
  comesWith?: string;
}
export const WAITS = {
  trialStart: { what: "Free days that begin after the fourteen days, for somebody who did not ask to start now", untilThen: "Free days begin at once for everybody, and the page says so with the true dates", goesInto: ["memberships.ts: member.startsAt, once a trial follows it", "src/data/core/first-days.ts"] },
  withdrawnAt: { what: "The moment somebody withdrew, on the membership itself (`member.withdrawnAt`), also when the payment service is away", untilThen: "The page writes a row of its own right before it withdraws, and the e-mail hangs on that row", goesInto: ["memberships.ts: the mapping, to `withdrew_at`", "tables/selling.ts: `withdrew_at` without its rollup over `withdrawals`, which then goes"] },
} satisfies Record<string, Waits>;
export type Waiting = keyof typeof WAITS;
/** Whether a feature waits: pages ask this before they offer it. */
export const waits = (what: Waiting): boolean => what in WAITS;
