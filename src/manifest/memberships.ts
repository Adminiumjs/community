/**
 * Selling memberships (Adminium's `memberships` word, mapped onto `tables/selling.ts`), and what a payment service may take
 * money for. All of it arrives switched off: whoever manages payments in Adminium switches it on.
 */
import { setting } from "./columns.ts";
import { LET_IN } from "./gate.ts";
import { TEAM_ROLE } from "./role-keys.ts";
import { MEMBER_STATUSES } from "./tables/selling.ts";

/** Where a member comes back to after paying. */
export const MEMBERSHIP_RETURN = "/membership";

const STATUS_VALUES = { pending: "pending", trialing: "trial", scheduled: "scheduled", active: "active", pastDue: "past_due", lapsed: "lapsed", paused: "paused", cancelling: "ending", ended: "ended" } as const;
for (const value of Object.values(STATUS_VALUES)) if (!(value in MEMBER_STATUSES)) throw new Error(`memberships.status has no "${value}"`);
const CURRENCY = { setting: setting("currency") };

export const MEMBERSHIPS = [
  {
    members: "memberships",
    // Nobody pays before the team has let them in, and nobody goes on paying anew once they are out. A pause stops somebody from
    // writing, as they were told, and nothing else: what they pay for is there to read, and they may keep it.
    startRequires: { table: "admissions", by: "person_id", where: [LET_IN, { column: "state", in: ["active", "paused"] }] },
    // No level is ever marked as recorded content: that would end the right to withdraw at the first look.
    plans: {
      table: "levels",
      name: "name",
      amount: "price",
      currency: CURRENCY,
      period: "period",
      periodCount: "period_count",
      trialDays: "trial_days",
      active: "active",
      quantity: null,
      joiningFee: "joining_fee",
      maxPeriods: "max_periods",
      minimumPeriods: "minimum_periods",
      noticeMonths: "notice_months",
      memberPause: { allowed: "pause_on", longest: "pause_max_periods", shortest: "pause_min_periods", aYear: "pauses_a_year", notice: "pause_notice_days", movesTerm: "pause_moves_term" },
    },
    member: {
      customer: "person_id",
      email: "email",
      plan: "level_id",
      nextPlan: "next_level_id",
      status: { column: "status", values: STATUS_VALUES },
      paidThrough: "paid_through",
      renewsAt: "renews_at",
      startsAt: "starts_at",
      trialEndsAt: "trial_ends_at",
      pausesAt: "pauses_at",
      endsAt: "ends_at",
      priceMovesAt: "price_moves_at",
      way: "way",
      legal: { version: "legal_version", acceptedAt: "terms_accepted_at", earlyStart: "early_start" },
    },
    periods: {
      table: "membership_periods",
      membership: "membership_id",
      plan: "level_id",
      kind: "kind",
      trials: true,
      start: "starts_on",
      end: "ends_on",
      amount: "amount",
      due: "due",
      state: { column: "state", due: "due", paid: "paid", refunded: "refunded", disputed: "disputed", void: "void" },
    },
    pauses: {
      table: "membership_pauses",
      membership: "membership_id",
      from: "from_on",
      until: "until_on",
      state: { column: "state", booked: "booked", running: "running", over: "over", dropped: "dropped" },
    },
    requests: { table: "serious_requests", ref: "ref", membership: "membership_id", state: { column: "state", open: "open", decided: "decided" }, counted: [TEAM_ROLE] },
    returnTo: MEMBERSHIP_RETURN,
  },
];

export const PAYMENTS = {
  // A transfer the owner found on the bank's statement.
  handWays: ["bank-transfer"],
  payables: [
    {
      table: "membership_periods",
      label: "ref",
      amount: { column: "amount" },
      currency: CURRENCY,
      due: { column: "due" },
      payments: {
        kind: "table",
        table: "payments",
        link: "period_id",
        amount: "amount",
        paidAt: "paid_at",
        method: { column: "method", values: { "*": "online", "bank-transfer": "bank" } },
        reference: "payment_ref",
        refunded: "refunded",
        provider: "provider",
        currency: "currency",
        voided: "voided",
        country: "country",
        fee: "fee",
        events: { table: "money_events", payment: "payment_id", ref: "ref", kind: "kind", amount: "amount", at: "at", currency: "currency", source: "source" },
      },
      status: { column: "state", paid: "paid", refunded: "refunded", from: ["due"] },
      customerEmail: "holder_email",
      payableWhen: [{ column: "state", eq: "due" }],
      returnTo: MEMBERSHIP_RETURN,
      receipt: "engine",
    },
  ],
};
