/**
 * `manifest.json`, assembled from the modules beside this file: the tables and their rules, the pages, the roles and the
 * public doors. The file is checked in; `manifest-drift.test.ts` fails when it and the modules disagree.
 */
import { SAMPLE_FILE } from "../data/sample/bundle.ts";
import { samplePeople } from "../data/sample/harbour.ts";
import { POINTS_BLOCK } from "../legal/points.ts";
import { ADD_ONS } from "./add-ons.ts";
import { AUTOMATIONS } from "./automations.ts";
import { doorNames, doorPages, doorPictures } from "./doors.ts";
import { emailTemplates } from "./emails.ts";
import { untranslated } from "./labels.ts";
import { MEMBERSHIPS, PAYMENTS } from "./memberships.ts";
import { OUTBOX_WORD } from "./outbox.ts";
import { NAV_GROUPS, pages } from "./pages.ts";
import { PEOPLE } from "./people.ts";
import { PUBLIC_ACCESS, PUBLIC_KEYS } from "./public.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";

export const KEY = "community";
export const VERSION = "0.1.3";
/** The Adminium release that first reads everything below; the validator's pin moves with it. */
export const MIN_ADMINIUM = "0.4.34";

const LEGAL = {
  kinds: ["legal_notice", "privacy", "terms", "withdrawal_info", "accessibility"],
  whenEu: ["withdrawal_info"],
  eu: { table: "settings", column: "eu_on" },
  identity: { table: "settings", name: "name", address: ["address"], email: "email", phone: "phone" },
};
const ENV = {
  VITE_ADMINIUM_API_BASE_URL: { required: false, example: "https://admin.example.com" },
  VITE_ADMINIUM_PUBLISHABLE_KEY: { required: false, example: "adm_pub_..." },
};

export function buildManifest(): Record<string, unknown> {
  return {
    kind: "app",
    manifestVersion: 1,
    key: KEY,
    name: "Community",
    version: VERSION,
    publisher: { id: "adminium", name: "Adminium", url: "https://adminium.dev" },
    license: "MIT",
    description: {
      key: "mft.community.desc",
      fallback: "A private place for a creator and their paying members, on your own database: spaces to talk in, events, a library of recordings and files, levels with a monthly price, and the tools to keep order fairly.",
    },
    categories: ["commerce", "operations"],
    compatibility: { minAdminiumVersion: MIN_ADMINIUM, engines: ["sqlite", "postgres", "mysql"] },
    capabilities: ["email-delivery"],
    frontends: [
      { side: "staff", kind: "spa", entry: "index.html", env: ENV, placement: "internal", instances: true, routes: { today: "/today" } },
      { side: "customer", kind: "spa", entry: "index.html", env: ENV, instances: true, routes: { home: "/", membership: "/membership", events: "/events" } },
    ],
    navGroups: NAV_GROUPS,
    addOns: ADD_ONS,
    requiredSchema: { prefixed: true, tables: TABLES },
    pages: pages(),
    roles: ROLES,
    people: PEOPLE,
    recordClasses: RECORD_CLASSES,
    publicKeys: PUBLIC_KEYS,
    publicAccess: PUBLIC_ACCESS,
    payments: PAYMENTS,
    memberships: MEMBERSHIPS,
    legal: LEGAL,
    points: POINTS_BLOCK,
    outbox: OUTBOX_WORD,
    emailTemplates: emailTemplates(),
    automations: AUTOMATIONS,
    sampleData: { file: SAMPLE_FILE, people: samplePeople(), memberships: true },
  };
}

/** The manifest as it is released: every label in the eight languages. */
export function manifestText(): string {
  const text = `${JSON.stringify(buildManifest(), null, 2)}\n`;
  const missing = untranslated();
  if (missing.length > 0) throw new Error(`these labels have no translation in translations/manifest, so the manifest would show English in seven languages:\n  ${missing.join("\n  ")}`);
  return text;
}
/** The manifest while some words are still English only: to try a change, and never checked in. */
export const draftText = (): string => `${JSON.stringify(buildManifest(), null, 2)}\n`;

/** Every public door's name on the wire, for the pages. */
export const doorsText = (): string => `${JSON.stringify(doorNames(KEY), null, 2)}\n`;
/** And how many rows each gives at most. */
export const doorPagesText = (): string => `${JSON.stringify(doorPages(), null, 2)}\n`;
/** And which pictures those behind a sign-in show by an address. */
export const doorPicturesText = (): string => `${JSON.stringify(doorPictures(KEY), null, 2)}\n`;
