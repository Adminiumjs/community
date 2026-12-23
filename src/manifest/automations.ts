/**
 * Letting people in by rule: at once where anyone may join, or with an invitation that still works. Approval is a person's.
 *
 * With the rule switched off everybody waits, and nobody gets in by mistake. Switched on again, it does not take those who
 * asked meanwhile: the first page of the team lists them.
 */
import { l } from "./labels.ts";

const node = (id: string, kind: string, title: string, more: Record<string, unknown> = {}) => ({ id, kind, title: l(title), ...more });
const is = (field: string, right: string | number) => ({ left: { field }, op: "is", right });
/** Every five minutes, each row that is as `where` says. */
const every = (table: string, where: unknown[]) => ({ kind: "schedule", schedule: { kind: "interval", everyMinutes: "5" }, forEach: { table, where, once: true } });
/** This moment has passed. */
const long = (field: string) => ({ left: { field }, op: "more_than_ago", right: { amount: 1, unit: "minutes" } });
const HALF_GONE = "Every five minutes, once a report. Half of the time to decide is gone, and nobody has decided.";
const LET_IN = node("in", "action", "Let them in", { action: { kind: "record.update", values: { state: "active" } } });
const applied = { left: { field: "state" }, op: "is", right: "applied" };

export const AUTOMATIONS = [
  {
    key: "let-in-open",
    name: l("Let people in while anyone may join"),
    description: l("At once, when somebody asks to join and the community is open."),
    enabled: true,
    trigger: { kind: "record", event: "created", table: "admissions", when: [{ left: { field: "asked_way" }, op: "is", right: "open" }, applied] },
    graph: { version: 1, nodes: [node("t", "trigger", "Somebody asks to join"), LET_IN] },
  },
  {
    key: "let-in-invited",
    name: l("Let people in with an invitation"),
    description: l("At once, when somebody asks to join with an invitation that still works."),
    enabled: true,
    trigger: { kind: "record", event: "created", table: "admissions", when: [{ left: { field: "invitation_id" }, op: "not_empty" }, { left: { field: "asked_way" }, op: "is_not", right: "open" }, applied] },
    graph: { version: 1, nodes: [node("t", "trigger", "Somebody asks to join"), LET_IN] },
  },
  // ── reminders: once, by the clock ──
  ...(
    [
      ["police", "Remind the team of an order by the police", HALF_GONE, long("half_due_police")],
      ["intimate", "Remind the team of a report about intimate pictures", HALF_GONE, long("half_due_intimate")],
      ["other", "Remind the team of a report", "Every five minutes, once a report. Less than a day is left to decide, and nobody has decided.", { left: { field: "due_other" }, op: "within_next", right: { amount: 1, unit: "days" } }],
      // For a server that was off on that last day.
      ["late", "Remind the team of a report that is late", "Every five minutes, once a report. The time to decide is over, nobody has decided, and nobody was reminded.", long("due_other")],
    ] as const
  ).map(([of, name, about, when]) => ({
    key: `remind-report-${of}`,
    name: l(name),
    description: l(about),
    enabled: true,
    trigger: every("reports", [is("state", "open"), is("reminded", 0), when]),
    graph: { version: 1, nodes: [node("t", "trigger", "Every five minutes"), node("mark", "action", "Remind the team", { action: { kind: "record.update", values: { reminded: "1" } } })] },
  })),
  {
    key: "remind-owner-banned",
    name: l("Remind the owner of a banned member's membership"),
    description: l("Every five minutes, once a decision. Two days after a ban the membership still has not ended."),
    enabled: true,
    trigger: every("decisions", [is("state", "banned"), is("reminded", 0), { left: { field: "membership_status" }, op: "not_empty" }, { left: { field: "membership_status" }, op: "is_not", right: "ended" }, { left: { field: "banned_again_at" }, op: "more_than_ago", right: { amount: 1, unit: "minutes" } }]),
    graph: { version: 1, nodes: [node("t", "trigger", "Every five minutes"), node("mark", "action", "Remind the owner", { action: { kind: "record.update", values: { reminded: "1" } } })] },
  },
];
