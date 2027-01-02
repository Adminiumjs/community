/**
 * Levels, memberships and the money of them.
 *
 * Adminium keeps each membership in its own record and writes `memberships` and `membership_periods` from it (`../memberships.ts`):
 * nobody else writes a column it names there. A level opens spaces and nothing else (`level_spaces`).
 */
import { withdrawalsTable } from "@adminiumjs/legal-kit/manifest";

import { at, bool, choice, clientKey, copied, createdAt, currency, date, decimal, fk, followed, id, int, KEPT_FOR_CONTRACT, KEPT_FOR_TAX, longText, money, NOTHING, OPEN_WORDS, opt, setting, stampNow, table, taken, text, type Table } from "../columns.ts";
import { l } from "../labels.ts";

export const LEVEL_PERIODS = { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };
/** A membership's status, as Adminium writes it. */
export const MEMBER_STATUSES = {
  pending: "Sign-up open",
  scheduled: "Starts later",
  trial: "Trial",
  active: "Current",
  past_due: "Past due",
  lapsed: "Lapsed",
  paused: "Paused",
  ending: "Ending",
  ended: "Ended",
};
/** While a membership is one of these, its level's spaces are open. */
export const RUNNING = ["trial", "active", "past_due", "ending"];
const MEMBER_WAYS = { provider: "Charged by the payment service", link: "Pay link", trial: "Free trial, no card" };
const zero = (column: string) => ({ coalesce: [column, 0] });
const filled = (column: string, then: unknown, other: unknown = NOTHING) => ({ if: [{ isNull: column }, other, then] });
/** `later` is after `earlier`, both filled. */
const after = (later: string, earlier: string, hours = 0) => ({ gt: [{ hoursBetween: [earlier, later] }, hours] });
/** A payment of the time itself, not of joining or changing. */
const PERIODS = { from: "membership_periods", via: "membership_id", where: { column: "kind", eq: "period" } };

/** The running period's price for the days that are left whole, down to the cent. */
const UNUSED = { floor: [{ div: [{ mul: ["last_price", "days_left"] }, { max: [1, { daysBetween: ["last_from", "last_to"] }] }] }, 2] };

export const LEVELS: Table = table(
  "levels",
  "Level",
  "Levels",
  [
    id,
    createdAt,
    text("name", 80, "Name", { rules: OPEN_WORDS }),
    text("description", 500, "What it gives", { ...opt, rules: OPEN_WORDS }),
    money("price", "Price", { rules: { validation: { min: 1 } } }),
    currency(),
    choice("period", "Billed", LEVEL_PERIODS, { default: "month" }),
    int("period_count", "Every (periods)", { default: 1, rules: { validation: { min: 1, max: 12 } } }),
    int("trial_days", "Free trial (days)", { ...opt, rules: { validation: { min: 1, max: 90 } } }),
    int("trial_notice_hours", "Say that the trial ends (hours before)", { default: 72, rules: { validation: { min: 24, max: 336 } } }),
    money("joining_fee", "Joining fee", { ...opt, rules: { validation: { min: 0.01 } } }),
    int("minimum_periods", "Minimum term (periods)", { ...opt, rules: { validation: { min: 1, max: 60 } } }),
    // How long after a cancel a renewed year still runs. The unused part of what was paid goes back that day.
    int("notice_months", "Notice after the first term (months)", { ...opt, rules: { validation: { min: 1, max: 3 } } }),
    int("max_periods", "Ends after (periods)", { ...opt, rules: { validation: { min: 1, max: 120 } } }),
    // What the whole minimum term comes to, said beside the price.
    money("minimum_total", "Total for the minimum term", { ...opt, rules: { formula: { add: [{ mul: ["price", "minimum_periods"] }, zero("joining_fee")] } } }),
    // ── a break the member may take themself ──
    bool("pause_on", "Members may take a break", false),
    int("pauses_a_year", "Breaks a year", { ...opt, rules: { validation: { min: 1, max: 12 }, requiredWhen: { column: "pause_on", in: [true] } } }),
    int("pause_min_periods", "Shortest break (periods)", { ...opt, rules: { validation: { min: 1, max: 12 } } }),
    int("pause_max_periods", "Longest break (periods)", { ...opt, rules: { validation: { min: 1, max: 12 }, requiredWhen: { column: "pause_on", in: [true] } } }),
    int("pause_notice_days", "Notice for a break (days)", { ...opt, rules: { validation: { min: 0, max: 90 } } }),
    bool("pause_moves_term", "A break moves the end of the minimum term", false),
    // The shop is the only way in: off, nobody can buy it. Off until somebody puts it on sale.
    bool("on_shop", "On sale", false),
    bool("active", "In use", true),
    int("sort", "Position", { default: 0 }),
    // The offer a new member buys: the level screen writes it in the same save.
    fk("offer_id", "offer_copies", "Offer valid now", true),
  ],
  { keyField: "name" },
);

/** Which level opens which space. The gate reads it, so no page writes it. */
export const LEVEL_SPACES: Table = table("level_spaces", "Space a level opens", "Spaces levels open", [id, fk("level_id", "levels", "Level"), fk("space_id", "spaces", "Space")], { unique: [["level_id", "space_id"]] });

export const MEMBERSHIPS_TABLE: Table = table(
  "memberships",
  "Membership",
  "Memberships",
  [
    id,
    fk("person_id", "people", "Member"),
    text("email", 254, "E-mail", { ...opt, semantic: "email" }),
    fk("level_id", "levels", "Level"),
    fk("next_level_id", "levels", "Next level", true),
    choice("status", "Status", MEMBER_STATUSES, {
      default: "pending",
      tones: { pending: "info", scheduled: "info", trial: "info", active: "pos", past_due: "warn", lapsed: "danger", paused: "neutral", ending: "warn", ended: "neutral" },
    }),
    // Without the wish to start at once it starts after the withdrawal period, and nothing is paid before.
    at("starts_at", "Starts", opt),
    date("paid_through", "Paid up to", opt),
    at("renews_at", "Renews", opt),
    at("trial_ends_at", "Trial ends", opt),
    at("pauses_at", "Break from", opt),
    at("price_moves_at", "New price from", opt),
    choice("way", "Pays with", MEMBER_WAYS, { default: "provider" }),
    text("legal_version", 40, "Legal texts version", opt),
    at("terms_accepted_at", "Terms accepted", opt),
    bool("early_start", "Asked to start within the withdrawal period", false),
    // ── what this person pays. A level that gets dearer does so for new people: whoever is there keeps their price until it moves.
    currency(),
    money("agreed_price", "Price as agreed", { ...opt, rules: taken("level_id", "price") }),
    at("agreed_at", "Price agreed on", { ...opt, rules: { stamp: { set: "now", on: { columns: ["level_id"] } } } }),
    money("last_price", "Last charged for a period", { ...opt, rules: { rollup: { ...PERIODS, latest: { of: "amount", by: "created_at" } } } }),
    date("last_from", "Last charged from", { ...opt, rules: { rollup: { ...PERIODS, latest: { of: "starts_on", by: "created_at" } } } }),
    date("last_to", "Last charged to", { ...opt, rules: { rollup: { ...PERIODS, latest: { of: "ends_on", by: "created_at" } } } }),
    at("last_price_at", "Last charged on", { ...opt, rules: { rollup: { ...PERIODS, latest: { of: "created_at", by: "created_at" } } } }),
    at("price_moved_at", "A new price was agreed on", { ...opt, rules: { stamp: { set: "now", on: { column: "price_moves_at", filled: true } } } }),
    money("agreed_fee", "Joining fee as agreed", { ...opt, rules: taken("level_id", "joining_fee") }),
    money("first_sum", "First payment", { ...opt, rules: { formula: { add: ["agreed_price", zero("agreed_fee")] } } }),
    money("own_price", "Their price", { ...opt, rules: { formula: { if: [after("last_price_at", "agreed_at"), "last_price", "agreed_price"] } } }),
    // The next charge takes the level's present price: a new one was agreed to, was not charged yet, and is due by then.
    int("price_moves", "The new price is next", { ...opt, rules: { formula: filled("next_level_id", NOTHING, { if: [{ or: [{ isNull: "price_moved_at" }, after("last_price_at", "price_moved_at"), after("price_moves_at", "renews_at", 24)] }, NOTHING, 1] }) } }),
    // Empty where the next charge is a level's present price, not theirs: with a new price, or another level booked.
    money("next_price", "Next charge", { ...opt, rules: { formula: { if: [{ and: [{ isNull: "price_moves" }, { isNull: "next_level_id" }] }, "own_price", NOTHING] } } }),
    // ── each filled only when it is so: an e-mail says the sentence, or leaves it out ──
    int("early_mark", "Asked to start early", { ...opt, rules: { formula: { if: [{ and: [{ eq: ["early_start", true] }, { isNull: "trial_ends_at" }] }, 1, NOTHING] } } }),
    int("early_free_mark", "Asked to start early, with free days", { ...opt, rules: { formula: { if: [{ eq: ["early_start", true] }, filled("trial_ends_at", 1), NOTHING] } } }),
    // A cancel that ends it later than what is paid for, free, or not begun: a minimum term, or a day they named. What falls
    // due before is still charged. With a paid period, its length stands for the day it is paid to. One day more, no further: with a notice, Adminium
    // ends it on the very day named, and a payment in between is still taken.
    int("goes_on_mark", "Cancelled, and runs on past what is paid", { ...opt, rules: { formula: { if: [{ or: [
      { gt: [{ hoursBetween: ["last_price_at", "ends_at"] }, { mul: [24, { add: [{ daysBetween: ["last_from", "last_to"] }, 1] }] }] },
      { and: [{ isNull: "paid_through" }, after("ends_at", "trial_ends_at", 48)] },
      { and: [{ isNull: "paid_through" }, { isNull: "trial_ends_at" }, after("ends_at", "starts_at", 48)] },
    ] }, 1, NOTHING] } } }),
    int("own_minimum", "Minimum term of its level", { ...opt, rules: followed("level_id", "minimum_periods") }),
    // Cancelled, and over with what is paid, free or never begun: only then may an e-mail say that nothing is charged after it.
    int("ends_there_mark", "Cancelled, and ends with what is paid", { ...opt, rules: { formula: { if: [{ and: [{ or: [{ eq: ["status", "ending"] }, { eq: ["status", "ended"] }] }, { isNull: "goes_on_mark" }, { isNull: "own_minimum" }] }, 1, NOTHING] } } }),
    int("free_mark", "Only free days so far", { ...opt, rules: { formula: { if: [{ isNull: "paid_through" }, filled("trial_ends_at", 1), NOTHING] } } }),
    int("unbegun_mark", "Has not begun", { ...opt, rules: { formula: { if: [{ and: [{ isNull: "paid_through" }, { isNull: "trial_ends_at" }, { isNull: "goes_on_mark" }] }, filled("starts_at", 1), NOTHING] } } }),
    // ── a withdrawal. Adminium ends the membership and does not say why; what the person declared does.
    at("withdrew_at", "Withdrawn on", { ...opt, rules: { rollup: { from: "withdrawals", via: "membership_id", latest: { of: "created_at", by: "created_at" } } } }),
    money("paid_time", "Paid for the time", { default: 0, rules: { rollup: { ...PERIODS, sum: "paid_part" } } }),
    money("paid_fee", "Joining fee paid", { default: 0, rules: { rollup: { ...PERIODS, where: { column: "kind", eq: "fee" }, sum: "paid_part" } } }),
    money("paid_more", "Upgrades paid", { default: 0, rules: { rollup: { ...PERIODS, where: { column: "kind", eq: "difference" }, sum: "paid_part" } } }),
    // Fourteen days from the order, and until a later start: a withdrawal after that is a wish.
    int("late_mark", "Withdrew too late", { ...opt, rules: { formula: { if: [{ and: [{ gt: [{ hoursBetween: ["joined_at", "withdrew_at"] }, 14 * 24] }, { or: [{ isNull: "starts_at" }, { gt: [{ hoursBetween: ["starts_at", "withdrew_at"] }, 0] }] }] }, 1, NOTHING] } } }),
    // Days that are left whole of the period that ran then: one that began is used up. The first after free days began as those
    // ended; its charge is written down a little later, and is not what the days are counted from.
    int("days_left", "Days left when they withdrew", { ...opt, rules: { formula: { max: [0, { sub: [{ daysBetween: ["last_from", "last_to"] }, { ceil: { div: [{ if: [{ or: [{ isNull: "trial_ends_at" }, after("trial_ends_at", "last_price_at"), after("last_price_at", "trial_ends_at", 24)] }, { hoursBetween: ["last_price_at", "withdrew_at"] }, { hoursBetween: ["trial_ends_at", "withdrew_at"] }] }, 24] } }] }] } } }),
    // What a withdrawal gives back, fixed by the moment it was declared, however late it is settled: the page, the team's sheet
    // and the e-mail all read this one. The fee goes back whole; the time too, unless they asked to start early. Empty: declared
    // too late, or not to be said in one sum (an upgrade in between, a new period since, or it had ended before: then Adminium
    // counts to that day, and takes off what was given back since).
    money("owed_back", "Goes back after the withdrawal", { ...opt, rules: { formula: { if: [{ or: [{ isNull: "withdrew_at" }, { eq: ["late_mark", 1] }, after("withdrew_at", "ends_at")] }, NOTHING, { if: [{ or: [{ eq: ["early_start", false] }, { isNull: "last_price" }] }, { add: ["paid_time", "paid_fee", "paid_more"] }, { if: [{ gt: ["paid_more", 0] }, NOTHING, { add: [UNUSED, "paid_fee"] }] }] }] } } }),
    int("owed_mark", "Money goes back", { ...opt, rules: { formula: { if: [{ gt: ["owed_back", 0] }, 1, NOTHING] } } }),
    money("given_back", "Given back", { default: 0, rules: { rollup: { from: "membership_periods", via: "membership_id", sum: "given_back" } } }),
    int("given_mark", "Money went back", { ...opt, rules: { formula: { if: [{ gt: ["given_back", 0] }, 1, NOTHING] } } }),
    // ── somebody shut out still pays, and the owner leaves it: at which status, and why ──
    text("let_run", 16, "Left as it is while the status is", { ...opt, rules: OPEN_WORDS }),
    text("let_run_reason", 500, "Why it is left as it is", { ...opt, rules: OPEN_WORDS }),
    at("let_run_at", "Left as it is since", { ...opt, rules: { stamp: { set: "now", on: { columns: ["let_run"] } } } }),
    { ...createdAt, ref: "joined_at", label: l("Joined") },
    at("ending_at", "Cancelled on", { ...opt, rules: stampNow("status", ["ending"]) }),
    // The day it ends, as Adminium works it out from the notice; empty: with the paid period.
    at("ends_at", "Ends", opt),
    at("ended_at", "Ended", { ...opt, rules: stampNow("status", ["ended", "lapsed"]) }),
    // The offer as it was sold: copied when the membership starts, never again.
    fk("offer_id", "offer_copies", "Offer as sold", true, { rules: copied("level_id", "offer_id") }),
    text("language", 16, "Language", { ...opt, rules: followed("person_id", "language") }),
  ],
  { keyField: "email" },
);

export const MEMBERSHIP_PERIODS: Table = table(
  "membership_periods",
  "Membership payment",
  "Membership payments",
  [
    id,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "MP-", length: 6 } } }),
    fk("membership_id", "memberships", "Membership"),
    fk("person_id", "people", "Member", true, { rules: copied("membership_id", "person_id") }),
    fk("level_id", "levels", "Level", true),
    text("level_name", 80, "Level's name", { ...opt, rules: { ...OPEN_WORDS, ...copied("level_id", "name") } }),
    choice("kind", "Kind", { period: "Period", difference: "Upgrade difference", fee: "Joining fee", trial: "Free trial" }, { default: "period" }),
    date("starts_on", "From"),
    date("ends_on", "Until"),
    money("amount", "Amount", { default: 0 }),
    money("due", "Still to pay", { default: 0 }),
    currency(),
    int("fee_mark", "Is the joining fee", { ...opt, rules: { formula: { if: [{ eq: ["kind", "fee"] }, 1, NOTHING] } } }),
    money("paid_part", "Paid of it", { default: 0, rules: { formula: { if: [{ or: [{ eq: ["state", "paid"] }, { eq: ["state", "refunded"] }, { eq: ["state", "disputed"] }] }, "amount", 0] } } }),
    money("given_back", "Given back", { default: 0, rules: { rollup: { from: "payments", via: "period_id", sum: "refunded", where: { column: "voided", eq: false } } } }),
    choice("state", "Payment state", { due: "Payment due", paid: "Paid", refunded: "Refunded", disputed: "Disputed", void: "Void" }, { default: "due", tones: { due: "warn", paid: "pos", refunded: "neutral", disputed: "danger", void: "neutral" } }),
    text("holder_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "membership_id", from: "email", mode: "always" } } }),
    text("language", 16, "Language", { ...opt, rules: { copy: { via: "membership_id", from: "language", mode: "always" } } }),
    createdAt,
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

/** Each break of a membership: what "so many a year" is counted from. */
export const MEMBERSHIP_PAUSES: Table = table(
  "membership_pauses",
  "Break",
  "Breaks",
  [
    id,
    createdAt,
    fk("membership_id", "memberships", "Membership"),
    date("from_on", "From"),
    date("until_on", "Until", { ...opt, rules: { notBefore: { column: "from_on" } } }),
    choice("state", "Status", { booked: "Booked", running: "Running", over: "Over", dropped: "Dropped" }, { default: "booked", tones: { booked: "info", running: "neutral", over: "neutral", dropped: "neutral" } }),
  ],
);

export const PAYMENTS_TABLE: Table = table(
  "payments",
  "Payment",
  "Payments",
  [
    id,
    createdAt,
    clientKey,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "PA-", length: 6 } } }),
    fk("period_id", "membership_periods", "Membership payment", true),
    money("amount", "Amount"),
    text("currency", 3, "Currency", { ...opt, rules: { default: { from: setting("currency") } } }),
    decimal("vat_rate", "VAT rate (%)", 2, { ...opt, rules: { ...OPEN_WORDS, default: { from: setting("vat_rate") } } }),
    choice("method", "Paid by", { online: "Online", bank: "Bank transfer" }),
    at("paid_at", "Paid at"),
    money("fee", "The payment service's fee", opt),
    text("country", 2, "Payer's country", opt),
    money("refunded", "Given back", opt),
    text("payment_ref", 120, "Payment's reference", { ...opt, unique: true }),
    text("provider", 40, "Payment service", opt),
    bool("voided", "Taken back", false),
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

export const MONEY_EVENTS: Table = table(
  "money_events",
  "Money event",
  "Money events",
  [
    id,
    createdAt,
    fk("payment_id", "payments", "Payment"),
    text("ref", 120, "Reference", { unique: true }),
    choice("kind", "Event", { refund: "Refund", refund_undone: "Refund undone", dispute_opened: "Dispute opened", dispute_won: "Dispute won", dispute_lost: "Dispute lost" }, {
      tones: { refund: "neutral", refund_undone: "info", dispute_opened: "danger", dispute_won: "pos", dispute_lost: "danger" },
    }),
    money("amount", "Amount"),
    at("at", "When the money moved"),
    text("currency", 3, "Currency", opt),
    choice("source", "Started by", { staff: "The team", member: "The member", app: "The app", auto: "Automatic", provider: "The payment service", dispute: "A dispute" }, opt),
  ],
  { keep: KEPT_FOR_TAX },
);

/** A cancellation for a serious reason, on Adminium's list: the reason itself is never written here. */
export const SERIOUS_REQUESTS: Table = table(
  "serious_requests",
  "Request to end for a serious reason",
  "Requests to end for a serious reason",
  [
    id,
    createdAt,
    text("ref", 40, "Reference", { ...opt, unique: true }),
    fk("membership_id", "memberships", "Membership"),
    fk("person_id", "people", "Member", true, { rules: copied("membership_id", "person_id") }),
    choice("state", "Status", { open: "Undecided", decided: "Decided" }, { default: "open", tones: { open: "warn", decided: "neutral" } }),
  ],
  { keyField: "ref" },
);

/** Somebody signed in withdraws: their word, before Adminium is asked to end it. It stands even if the payment service is away. */
export const WITHDRAWALS: Table = table(
  "withdrawals",
  "Withdrawal",
  "Withdrawals",
  [id, createdAt, fk("membership_id", "memberships", "Membership", false, { unique: true, rules: { linkable: { where: [{ column: "status", in: ["scheduled", "trial", "active", "past_due", "lapsed", "paused", "ending", "ended"] }], same: [{ column: "person_id", as: "person_id" }] } } }), fk("person_id", "people", "Member"),
    fk("level_id", "levels", "Level", true, { rules: copied("membership_id", "level_id") })],
  { keep: KEPT_FOR_CONTRACT },
);

/** "Withdraw from contract", typed with no sign-in: kept as typed, looked up by nobody but the team. */
export const WITHDRAWAL_NOTICES: Table = withdrawalsTable({
  ref: "withdrawal_notices",
  orders: null,
  labels: { orderRef: l("Contract, as typed"), all: l("The whole contract") },
}) as unknown as Table;

/** What a level was when somebody bought it: name, words, price and the spaces it opened. */
export const OFFER_COPIES: Table = table(
  "offer_copies",
  "Offer as sold",
  "Offers as sold",
  [
    id,
    createdAt,
    fk("level_id", "levels", "Level"),
    text("name", 80, "Name", { rules: OPEN_WORDS }),
    text("text", 500, "What it gives", { ...opt, rules: OPEN_WORDS }),
    money("price", "Price"),
    currency(),
    choice("period", "Billed", LEVEL_PERIODS),
    int("minimum", "Minimum term (periods)", opt),
    int("notice_months", "Notice after the first term (months)", opt),
    text("opens", 1000, "Spaces it opens", { ...opt, rules: OPEN_WORDS }),
    text("legal_version", 40, "Legal texts version", opt),
    at("from_at", "Valid from", { ...opt, rules: { stamp: { set: "now", on: "create" } } }),
  ],
  { keyField: "name", keep: KEPT_FOR_CONTRACT },
);

export const CHANGE_NOTICES: Table = table(
  "change_notices",
  "Notice of a change",
  "Notices of a change",
  [
    id,
    createdAt,
    text("title", 140, "Title", { rules: OPEN_WORDS }),
    longText("body", "What changes, and why", { rules: OPEN_WORDS }),
    bool("worse", "Members get less, or pay more", false),
    date("effective_on", "From"),
    date("leave_until", "Members may leave until", { ...opt, rules: { stamp: { set: { addDays: { date: "effective_on", days: 30 } }, on: { columns: ["effective_on"] } } } }),
    at("sent_at", "Sent at", { ...opt, rules: stampNow("state", ["sent"], { strict: true }) }),
    choice("state", "Status", { draft: "Draft", sent: "Sent" }, { default: "draft", tones: { draft: "neutral", sent: "pos" } }),
  ],
  { keyField: "title", keep: KEPT_FOR_CONTRACT },
);
export const NOTICE_LEVELS: Table = table("notice_levels", "Level a notice is about", "Levels notices are about", [id, fk("notice_id", "change_notices", "Notice"), fk("level_id", "levels", "Level")], { unique: [["notice_id", "level_id"]] });

export const SELLING_TABLES: Table[] = [LEVELS, LEVEL_SPACES, OFFER_COPIES, MEMBERSHIPS_TABLE, MEMBERSHIP_PERIODS, MEMBERSHIP_PAUSES, PAYMENTS_TABLE, MONEY_EVENTS, SERIOUS_REQUESTS, WITHDRAWALS, WITHDRAWAL_NOTICES, CHANGE_NOTICES, NOTICE_LEVELS];
