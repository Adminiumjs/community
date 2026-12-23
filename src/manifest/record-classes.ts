/**
 * What the community keeps, and for how long. Adminium sweeps each class; the owner may change a period, never what happens
 * at its end. Money is kept for the tax years, contracts for three.
 */
import { l } from "./labels.ts";

const cls = (key: string, label: string, tables: Record<string, string>, keep: { n: number; unit: "days" | "months" | "years"; from: string[] }, more: Record<string, unknown> = {}) => ({
  key,
  label: l(label),
  tables: Object.keys(tables),
  person: tables,
  keep,
  then: "delete",
  ...more,
});

export const RECORD_CLASSES = [
  cls("sign-ins", "Sign-ins asked for", { sign_ups: "person_id" }, { n: 30, unit: "days", from: ["created_at"] }),
  // What they said and the card they made go first: the request itself cannot go while either names it.
  // The day itself is worked out with the yes or the no (`admissions.answers_until`), as the community's settings say it.
  cls("join-answers", "Answers while joining", { join_answers: "person_id" }, { n: 1, unit: "days", from: ["admission_id", "answers_until"] }, { what: l("The day comes from the settings (\"Keep answers for\"); after a no, 90 days.") }),
  cls("not-let-in-cards", "Name cards of people who were not let in", { profiles: "person_id" }, { n: 90, unit: "days", from: ["admission_id", "refused_at"] }),
  cls("not-let-in", "People who were not let in", { admissions: "person_id" }, { n: 90, unit: "days", from: ["refused_at"] }),
  cls("invited", "Invited, never joined", { invite_list: "person_id" }, { n: 90, unit: "days", from: ["sent_at"] }),
  cls("reports", "Reports", { reports: "reporter_id" }, { n: 12, unit: "months", from: ["decided_at"] }),
  cls("decisions", "Decisions", { decisions: "person_id" }, { n: 12, unit: "months", from: ["given_at"] }),
  cls("objections", "Objections", { objections: "person_id" }, { n: 12, unit: "months", from: ["answered_at"] }),
  cls("hides", "Quick hidings", { hides: "post_author_id" }, { n: 12, unit: "months", from: ["created_at"] }),
  // What a removed post said stays with its decision, and goes with it; that there was one stays.
  cls("removed-posts", "Posts that were removed", { posts: "person_id" }, { n: 12, unit: "months", from: ["words_from"] }, { then: "empty", empties: ["title", "body", "pictures", "picture_words", "files", "film_link"] }),
  cls("removed-answers", "Answers that were removed", { comments: "person_id" }, { n: 12, unit: "months", from: ["words_from"] }, { then: "empty", empties: ["body", "picture", "picture_words"] }),
  cls("mail", "E-mails sent", { outbox: "person_id" }, { n: 12, unit: "months", from: ["created_at"] }),
  cls("offers", "Offers as sold", { offer_copies: "" }, { n: 13, unit: "years", from: ["created_at"] }, { person: undefined }),
];
