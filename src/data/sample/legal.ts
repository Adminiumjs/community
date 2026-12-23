/** Pencil Harbour's own legal texts, short and made up: what a visitor of the sample reads under Terms, and on the legal pages. */
import type { LegalShelf } from "../core/port.ts";

const SELLER = "Pencil Harbour, Mara Lindqvist, Große Elbstraße 1, 22767 Hamburg, Germany. E-mail: hello@example.com";
const TEXTS: Record<"legal_notice" | "privacy" | "terms" | "withdrawal_info", string> = {
  legal_notice: `## Who runs this community\n\n${SELLER}\n\nPencil Harbour is made up. Nothing here is sold, and nobody is charged.`,
  privacy: `## What we keep about you\n\n- Your name, your e-mail address and what you write here.\n- Which membership you have, and since when. The payment service keeps your card; we never see it.\n\n## How long\n\nUntil you delete your account. Invoices stay for as long as the tax office asks.\n\n## Your rights\n\nDownload everything or delete your account under "Your account", or write to us: hello@example.com`,
  terms: `## What you get\n\nThe spaces, evenings and recordings your level opens, for as long as your membership runs.\n\n## What it costs\n\nThe price beside your level, VAT included, once a month or once a year in advance.\n\n## How it ends\n\nCancel at any time in your account, in two steps. It then runs until the end of the time you have paid for.\n\n## How we talk to each other\n\nThe house rules are part of these terms. Whoever breaks them hears why, and may object.\n\n${SELLER}`,
  withdrawal_info: `## You can change your mind\n\nYou have 14 days from the day you order to withdraw from this contract, without giving a reason. Press "Withdraw from contract" on this page or write to us:\n\n${SELLER}\n\n## What then happens\n\nWe pay back what you paid within 14 days, the way you paid it. If you asked us to start at once, we keep the part for the days until you withdrew.`,
};
export const LEGAL: LegalShelf = { version: "1", texts: Object.fromEntries(Object.entries(TEXTS).map(([kind, body]) => [kind, { body, language: "en" }])) };
