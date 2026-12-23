/**
 * The life of every row that has one, kept by Adminium for every writer: a move not listed here is refused, whoever sends it.
 */
import { DECIDED, SETTLED } from "./tables/order.ts";
import { NOBODY } from "./role-keys.ts";

const states = (initial: string, moves: Record<string, unknown[]>, more: Record<string, unknown> = {}) => ({ column: "state", initial, moves, ...more });
/** Made by the effect of another row alone, never by somebody writing the state itself. */
const byEffect = (...to: string[]) => to.map((state) => ({ to: state, roles: [NOBODY] }));

/** Posts and answers live alike. Hidden, removed or taken back, nobody changes what was there. */
const talk = (own: string, more: Record<string, unknown> = {}) =>
  states(
    "shown",
    {
      // Taken back by whoever wrote it, never while somebody waits for a decision about it.
      shown: [...byEffect("hidden", "removed"), { to: "taken_back", requires: { where: [{ column: "reported", eq: 0 }] } }],
      hidden: byEffect("shown", "removed"),
      // An objection that is right brings it back, as long as the words are there (`record-classes.ts`).
      removed: [{ to: "shown", roles: [NOBODY], requires: { time: { before: { column: "removed_at", plus: { days: 360 } } } } }],
      taken_back: [],
    },
    {
      lock: { when: ["hidden", "removed", "taken_back"], except: ["edited_at", "removed_at", "words_from"] },
      children: { hides: { via: own, moveOnCreate: "hidden" } },
      ...more,
    },
  );

const BEFORE_IT_STARTS = { requires: { time: { before: { column: "starts_at", via: "event_id" } } } };
const SIX_MONTHS = { days: 184 };
const REASON = { column: "reason", isNull: false };
const filled = (column: string) => ({ column, isNull: false });
/** Nobody of the team is paused or banned as a member: first the owner says that they are on the team no more. */
const NOT_ON_TEAM = { column: "team_id", isNull: true };
const NEEDS: Record<string, unknown[]> = {
  paused: [filled("days"), filled("admission_id"), NOT_ON_TEAM],
  banned: [filled("admission_id"), NOT_ON_TEAM],
  lifted: [filled("admission_id")],
  card_emptied: [filled("profile_id")],
};

export const STATES: Record<string, Record<string, unknown>> = {
  house_rules: states("draft", { draft: ["current"], current: ["replaced"], replaced: [] }, { lock: { when: ["current", "replaced"] }, noDelete: { when: ["current", "replaced"] } }),
  admissions: states(
    "applied",
    {
      applied: ["active", "refused", "left"],
      // Taken back, it waits again as if nobody had said anything, and then it is decided the usual way.
      refused: [{ to: "applied", undo: true, clears: ["refusal_note"] }],
      active: [...byEffect("paused", "banned"), "left"],
      paused: byEffect("active", "banned"),
      banned: byEffect("active"),
      left: [],
    },
    {
      create: { requires: { linked: [{ via: "person_id", where: [{ column: "adult", eq: true }] }] } },
      timed: [
        { from: "paused", to: "active", at: { column: "paused_until", time: "00:00" } },
        // The account was deleted. A paused one becomes active at the end of the pause and leaves then.
        { from: "active", to: "left", at: { column: "forgotten_at" } },
        { from: "applied", to: "left", at: { column: "forgotten_at" } },
      ],
      noDelete: { when: ["active", "paused", "banned"] },
    },
  ),
  // Emptied by a decision; shown again once the person writes a new card.
  profiles: states("shown", { shown: byEffect("emptied"), emptied: ["shown"] }),
  invitations: states("active", { active: ["over"], over: ["active"] }, { timed: [{ from: "active", to: "over", at: { column: "ends_on", plus: { days: 1 }, time: "00:00" } }] }),
  invite_list: states("ready", { ready: ["sent", "stopped", "joined"], sent: ["joined", "stopped"], joined: [], stopped: [] }),
  posts: talk("post_id"),
  // An answer only under a post that is shown.
  comments: talk("comment_id", { create: { requires: { linked: [{ via: "post_id", where: [{ column: "state", eq: "shown" }] }] } } }),
  events: states(
    "draft",
    { draft: ["published"], published: ["over", "cancelled"], over: [], cancelled: [] },
    { timed: [{ from: "published", to: "over", at: { column: "ends_at" } }], noDelete: { when: ["published", "over", "cancelled"] } },
  ),
  event_replies: states(
    "coming",
    {
      coming: ["not_coming"],
      not_coming: ["coming", "waiting"].map((to) => ({ to, ...BEFORE_IT_STARTS })),
      // Nobody moves up by themself: the team gives a place that got free, in the order people asked.
      waiting: [{ to: "coming", ...BEFORE_IT_STARTS }, "not_coming"],
    },
    { starts: ["waiting"], create: BEFORE_IT_STARTS },
  ),
  change_notices: states(
    "draft",
    { draft: [{ to: "sent", requires: { children: { notice_levels: 1 } } }], sent: [] },
    { lock: { when: ["sent"] }, noDelete: { when: ["sent"] }, children: { notice_levels: { via: "notice_id", lock: true } } },
  ),
  reports: states("open", { open: ["decided"], decided: [] }, { lock: { when: ["decided"] } }),
  decisions: states(
    "draft",
    {
      draft: DECIDED.map((to) => ({ to, requires: { where: [REASON, ...(NEEDS[to] ?? [])] } })),
      ...Object.fromEntries(DECIDED.map((state) => [state, []])),
    },
    {
      // What is still written: how the membership stands, that the owner was reminded, and what became of the money.
      lock: { when: DECIDED, except: ["membership_status", "reminded", ...SETTLED] },
      noDelete: { when: DECIDED },
      effects: [
        { on: { to: "put_back" }, via: "post_id", set: { state: "shown" } },
        { on: { to: "put_back" }, via: "comment_id", set: { state: "shown" } },
        { on: { to: "removed" }, via: "post_id", set: { state: "removed" } },
        { on: { to: "removed" }, via: "comment_id", set: { state: "removed" } },
        { on: { to: "paused" }, via: "admission_id", set: { state: "paused" } },
        { on: { to: "banned" }, via: "admission_id", set: { state: "banned" } },
        { on: { to: "lifted" }, via: "admission_id", set: { state: "active" } },
        { on: { to: "card_emptied" }, via: "profile_id", set: { state: "emptied" } },
      ],
    },
  ),
  // An objection that is right is answered with a new decision ("put back" or "lifted"); one that is not, in words.
  objections: states(
    "open",
    { open: ["upheld", { to: "kept", requires: { where: [filled("answer")] } }], upheld: [], kept: [] },
    {
      // Within six months of what it is about.
      create: { requires: { time: { before: { column: "given_at", via: "decision_id", plus: SIX_MONTHS, or: ["post_hide_id", "comment_hide_id"].map((via) => ({ column: "created_at", via, plus: SIX_MONTHS })) } } } },
      lock: { when: ["upheld", "kept"] },
    },
  ),
  threads: states(
    "open",
    { open: ["answered", "closed"], answered: ["open", "closed"], closed: ["open"] },
    // A new message opens it again, the team's too: the page marks it answered after the team wrote.
    { children: { thread_messages: { via: "thread_id", moveOnCreate: "open" } } },
  ),
};
