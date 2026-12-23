import { withdrawalPeopleCopies } from "@adminiumjs/legal-kit/manifest";

/**
 * The community's people, as Adminium is told of them: one table, and every copy of a name, an address or their words kept
 * elsewhere. Deleting an account empties them all.
 */
const words = (table: string, columns: string[], via = "person_id") => columns.map((column) => ({ table, column, holds: "name", via }));
const details = (table: string, columns: string[], via = "person_id") => columns.map((column) => ({ table, column, holds: "details", via }));

export const PEOPLE = [
  {
    table: "people",
    kind: "people",
    email: "email",
    name: "name",
    language: "language",
    consent: { column: "weekly_ok", purpose: "newsletter" },
    copies: [
      { table: "sign_ups", column: "email", holds: "email", via: "person_id" },
      { table: "outbox", column: "to_address", holds: "email", via: "person_id" },
      { table: "memberships", column: "email", holds: "email", via: "person_id" },
      { table: "invite_list", column: "email", holds: "email", via: "person_id" },
      { table: "invite_list", column: "name", holds: "name", via: "person_id" },
      // What the team wrote about them, and what they and the team wrote to each other.
      ...details("admissions", ["staff_note", "refusal_note"]),
      ...details("join_answers", ["answer"]),
      ...details("threads", ["subject"]),
      ...details("thread_messages", ["body"]),
      // What they reported and what they objected, in their words. The reasons of a decision stay as long as the decision does:
      // the team has to be able to say later why somebody was shut out (`record-classes.ts`).
      { table: "reports", column: "reporter_email", holds: "email", via: "reporter_id" },
      { table: "reports", column: "reporter_name", holds: "name", via: "reporter_id" },
      ...details("reports", ["note", "link"], "reporter_id"),
      ...details("objections", ["text"]),
      ...words("profiles", ["name", "about", "place", "ask_me", "link"]),
      ...details("profiles", ["picture"]),
      // What they wrote is asked of them as they leave (`public.ts`: forget.choices). Pictures and files go either way.
      ...details("posts", ["pictures", "picture_words", "files"]),
      ...details("comments", ["picture_words"]),
      ...details("comments", ["picture"]),
      // Found by the address they hold: a withdrawal sent with no sign-in names nobody's account.
      ...withdrawalPeopleCopies("withdrawal_notices"),
    ],
  },
];
