import { withdrawalPeopleCopies } from "@adminiumjs/legal-kit/manifest";

/**
 * The community's people, as Adminium is told of them: one table, and every copy of a name, an address or their words kept
 * elsewhere. Deleting an account empties them all. What they wrote goes with them: that they may choose waits for Adminium
 * (`waits.ts`), and between keeping somebody's words and emptying them, emptying is the safe one.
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
      ...words("profiles", ["name", "about", "place", "ask_me", "link"]),
      ...words("posts", ["title", "body", "picture_words", "film_link"]),
      ...words("comments", ["body", "picture_words"]),
      // Found by the address they hold: a withdrawal sent with no sign-in names nobody's account.
      ...withdrawalPeopleCopies("withdrawal_notices"),
    ],
  },
];
