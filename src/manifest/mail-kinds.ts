/**
 * Every e-mail the community sends of its own, by kind. Adminium writes some itself, and they are not here: the sign-in
 * code, the receipt of a cancelled contract, a new price that needs a yes, and the yearly reminder's own wording of the law.
 */
export const MAIL_KINDS = {
  // joining
  invited: "Invitation",
  asked: "Request to join received",
  let_in: "Let in",
  refused: "Not let in",
  // membership
  welcome: "Membership: welcome",
  receipt: "Membership: payment received",
  trial_ends: "Membership: trial ends",
  renews: "Membership: renews soon",
  price: "Membership: new price",
  failed: "Membership: payment failed",
  lapsed: "Membership: on hold",
  ending: "Membership: cancelled",
  withdrawn: "Membership: withdrawn",
  withdrawal: "Withdrawal sent by form: receipt",
  change: "A change in the membership",
  // talk
  reply: "Reply",
  follow: "New answer to a post they follow",
  mention: "Named by somebody",
  news: "News from the team",
  // events and the library
  event_soon: "Event: starts soon",
  event_moved: "Event: moved",
  event_cancelled: "Event: cancelled",
  event_place: "Event: a place for you",
  recording: "Recording is there",
  weekly: "The week",
  // keeping order
  report_received: "Report received",
  report_decided: "Report decided, and something was done",
  report_kept: "Report decided, and nothing was done",
  hidden: "Post hidden",
  decided: "Decision about you",
  restored: "Decision in your favour",
  settled: "The money of a banned member",
  objection_received: "Objection received",
  objection_decided: "Objection decided",
  house_rules: "House rules changed",
  // to the team and the owner
  team_report: "Team: a report",
  team_order: "Team: an order by the police",
  team_hidden: "Team: a helper hid something",
  team_objection: "Team: an objection",
  team_joining: "Team: somebody wants to join",
  owner_banned: "Owner: a banned member still has a membership",
  // both ways
  message: "Answer to a message",
  team_message: "Team: a message",
};
export type MailKind = keyof typeof MAIL_KINDS;
export const templateKey = (kind: string): string => `community-${kind.replaceAll("_", "-")}`;
