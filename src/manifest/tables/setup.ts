/**
 * The community itself: its settings (one row), the cards of whoever writes for the team, and the house rules by version.
 */
import { euSettingsColumns } from "@adminiumjs/legal-kit/manifest";

import { at, bool, choice, createdAt, date, decimal, fk, hhmm, id, int, longText, OPEN_WORDS, opt, picture, staffUser, table, text, WEEKDAYS, type Column, type Table } from "../columns.ts";

export const JOINING = { open: "Anyone may join", approval: "The team says yes first", invitation: "By invitation only" };
export const LOOKS = { sketchbook: "Sketchbook", soft: "Soft", editorial: "Editorial" };

export const SETTINGS: Table = table(
  "settings",
  "Community settings",
  "Community settings",
  [
    id,
    // ── name and looks ── Empty until the creator types them: nothing is made up.
    text("name", 80, "Name", { ...opt, rules: OPEN_WORDS }),
    text("tagline", 160, "In one sentence", { ...opt, rules: OPEN_WORDS }),
    longText("about", "What members find here", { rules: OPEN_WORDS }),
    picture("logo", "Logo"),
    picture("cover", "Cover picture"),
    text("accent", 7, "Accent colour", opt),
    choice("look", "Look", LOOKS, { default: "sketchbook" }),
    text("legal_name", 140, "Legal name", { ...opt, rules: OPEN_WORDS }),
    text("address", 200, "Address", { ...opt, rules: OPEN_WORDS }),
    text("email", 254, "E-mail members write to", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "email" } } }),
    text("phone", 32, "Phone", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "phone" } } }),
    text("country", 2, "Country", { ...opt, rules: { validation: { minLength: 2, maxLength: 2 } } }),
    text("currency", 3, "Currency", { default: "EUR" }),
    decimal("vat_rate", "VAT in the prices (%)", 2, { default: 0, rules: { ...OPEN_WORDS, validation: { min: 0, max: 50 } } }),
    // ── joining ──
    choice("joining", "Who may join", JOINING, { default: "open" }),
    // Off: nothing opens until a membership runs, and no space may be open to all.
    bool("free_joining", "Join for free", true),
    int("answers_days", "Keep answers for (days after somebody was let in)", { default: 90, rules: { validation: { min: 1, max: 365 } } }),
    int("keep_signed_in_days", "Keep me signed in (days)", { default: 60, rules: { validation: { min: 1, max: 60 } } }),
    int("idle_days", "Signed out after idle (days)", { default: 14, rules: { validation: { min: 1, max: 14 } } }),
    // ── talking ──
    bool("show_likes", "Show how many people liked something", true),
    int("edit_hours", "A post can be changed for (hours)", { default: 24, rules: { validation: { min: 1, max: 168 } } }),
    int("quiet_after_days", "Gone quiet after (days)", { default: 30, rules: { validation: { min: 7, max: 365 } } }),
    int("unanswered_after_hours", "Waiting too long after (hours)", { default: 48, rules: { validation: { min: 1, max: 336 } } }),
    // ── keeping order ──
    fk("members_space_id", "spaces", "The space with the member list", true),
    int("report_days", "Decide a report within (days)", { default: 7, rules: { validation: { min: 1, max: 30 } } }),
    int("strikes_months", "A warning counts for (months)", { default: 12, rules: { validation: { min: 1, max: 36 } } }),
    text("contact_reports", 254, "Where courts and the police write to", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "email" } } }),
    // ── e-mail ──
    bool("mails_on", "Send e-mails", true),
    bool("weekly_on", "Offer the weekly e-mail", false),
    choice("weekly_day", "The weekly e-mail goes out on", WEEKDAYS, { default: "sunday" }),
    // Never empty: without an hour the mail would stay put, and nobody would be told.
    { ...hhmm("weekly_at", "The weekly e-mail goes out at"), default: "18:00" },
    int("event_reminder_hours", "Reminder before an event (hours)", { default: 24, rules: { validation: { min: 1, max: 72 } } }),
    hhmm("quiet_from", "Quiet hours from", true),
    hhmm("quiet_to", "Quiet hours to", true),
    // ── law ──
    choice("legal_profile", "Legal profile", { de: "Germany", uk: "United Kingdom", us: "United States", other: "Another country" }, { default: "other" }),
    // When the owner read each warning beside a level's offer.
    at("warned_teaching_at", "Read: teaching", opt),
    at("warned_money_at", "Read: money advice", opt),
    at("warned_health_at", "Read: health", opt),
    ...(euSettingsColumns({ switch: "sells_eu", country: "country" }) as unknown as Column[]),
  ],
  { keyField: "name" },
);

/** Whoever writes for the community: the card beside what the team writes, never the staff account. */
export const TEAM: Table = table(
  "team",
  "Team member",
  "Team",
  [
    id,
    createdAt,
    staffUser("user_id", "Signs in as", { ...opt, unique: true }),
    // Their own account as a member, said by the owner: a decision never pauses or bans somebody of the team.
    fk("person_id", "people", "As a member", true, { unique: true }),
    text("name", 80, "Name", { rules: OPEN_WORDS }),
    picture("picture", "Picture"),
    text("about", 300, "In a few words", { ...opt, rules: OPEN_WORDS }),
    bool("active", "Shown", true),
  ],
  { keyField: "name" },
);

export const HOUSE_RULES: Table = table(
  "house_rules",
  "House rules",
  "House rules",
  [
    id,
    createdAt,
    int("version", "Version", { unique: true, rules: { sequence: { start: 1 } } }),
    longText("body", "The rules", { rules: OPEN_WORDS }),
    // The first ones changed nothing: nobody is mailed about them.
    int("again", "Changed before", { ...opt, rules: { formula: { if: [{ gt: ["version", 1] }, 1, 0] } } }),
    text("what_changed", 500, "What changed", { ...opt, rules: OPEN_WORDS }),
    date("from_on", "In force from", { ...opt, rules: { stamp: { set: "today", on: { column: "state", values: ["current"] } } } }),
    // Finds every admission by its own "all", for the mail. Never written.
    choice("everybody", "Reaches", { all: "Everybody" }, { default: "all" }),
    choice("state", "Status", { draft: "Draft", current: "In force", replaced: "Replaced" }, { default: "draft", tones: { draft: "neutral", current: "pos", replaced: "neutral" } }),
  ],
  { keyField: "version" },
);

export const SETUP_TABLES: Table[] = [SETTINGS, TEAM, HOUSE_RULES];
