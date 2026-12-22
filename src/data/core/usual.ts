/**
 * The step that is usual here for a report, by its reason: a mark beside one of the steps, for somebody deciding for the
 * first time. It is shown and never chosen: whoever decides picks the step, and says why.
 */
import type { REPORT_REASONS } from "../../manifest/tables/order.ts";

export type Reason = keyof typeof REPORT_REASONS;
export type Step = "removed" | "kept_hidden" | "banned" | "card_emptied";

const USUAL: Record<Reason, Step | null> = {
  illegal: "removed",
  intimate: "banned",
  copyright: "removed",
  about_me: "removed",
  rude: "removed",
  spam: "removed",
  off_topic: "kept_hidden",
  // Nobody can say beforehand.
  other: null,
};
/** `target`: what was reported, or null for a link from outside that nobody has found yet. */
export function usualStep(reason: string | null, target: string | null): Step | null {
  if (reason === null || target === null || !(reason in USUAL)) return null;
  const step = USUAL[reason as Reason];
  return target === "card" && step !== null && step !== "banned" ? "card_emptied" : step;
}
