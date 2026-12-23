/**
 * What the community needs that no released Adminium can do yet, and what it does until then. A word Adminium does not know
 * stays out of `manifest.json`; where leaving it out would open something that should be shut, the feature stays off.
 */
export interface Waits {
  /** What is missing, in one line. */
  what: string;
  /** What the app does until then. */
  untilThen: string;
  /** Where the word goes, by file and entry. */
  goesInto: string[];
  /** The Adminium that brings the word, where one is named. The app asks for that release when it takes the word in. */
  comesWith?: string;
}
/** The release that brings the new words. The one before it brings corrections only. */
const WORDS = "0.4.12";
export const WAITS = {
  memberLists: { what: "A member sorts, filters and searches a list", untilThen: "Lists come newest first, in pages. No search, a space filters what is loaded, and whoever types a name has the first thousand people looked through", goesInto: ["public.ts: feed, one's own lists, events, library_items, member_list, cards", "src/data/core/cards.ts: PAGES", "src/data/talk/members.ts: MOST_PAGES"], comesWith: WORDS },
  answers: { what: "Answers seen only together with their post", untilThen: "Nobody reads other people's answers, and no page offers to answer", goesInto: ["public.ts: the entry `comments` of later.ts, beside my_answers"], comesWith: WORDS },
  approvalFirst: { what: "Only somebody who was let in may start a membership", untilThen: "No level goes on sale while the team lets people in by hand", goesInto: ["memberships.ts: the mapping"], comesWith: WORDS },
  yearly: { what: "A month's notice after a yearly term, with the unused part given back", untilThen: "No yearly level goes on sale, and the shop shows none", goesInto: ["memberships.ts: plans and member", "public.ts: the filter of levels"], comesWith: WORDS },
  trialStart: { what: "Free days that begin after the fourteen days, for somebody who did not ask to start now", untilThen: "Free days begin at once for everybody, and the page says so with the true dates", goesInto: ["memberships.ts: member.startsAt, once a trial follows it", "src/data/core/first-days.ts"] },
  films: { what: "The gate asked for every piece of a film or a sound file", untilThen: "Films by a YouTube or Vimeo link; no upload is offered", goesInto: ["public.ts: library_items", "tables/talk.ts: the film's size, 100 MB until Adminium installs more"], comesWith: WORDS },
  pictures: { what: "Members' pictures shown on the page itself", untilThen: "The page loads each picture as a file of its row", goesInto: ["public.ts: every entry with files that are pictures"], comesWith: WORDS },
  leavingChoice: { what: "Whoever leaves chooses what becomes of their posts", untilThen: "Their words go with them, and the page first takes back what nobody answered and what has a picture", goesInto: ["public.ts: people.forget", "people.ts: copies"], comesWith: WORDS },
  withdrawnAt: { what: "The moment somebody withdrew, on the membership itself (`member.withdrawnAt`)", untilThen: "The page writes a row of its own right before it withdraws, and the e-mail hangs on that row", goesInto: ["memberships.ts: the mapping, to `withdrew_at`", "tables/selling.ts: `withdrew_at` without its rollup over `withdrawals`, which then goes"] },
  perPerson: { what: "So many posts, answers and hidings an hour for each person", untilThen: "Adminium's own limit a minute for each door", goesInto: ["public.ts: write_post, write_answer, hide, likes"], comesWith: WORDS },
  readerMails: { what: "An e-mail that carries only what its reader may read, and leaves the writer out", untilThen: "E-mails from inside say where to look and carry no word of it; followers of a post get none; no weekly e-mail", goesInto: ["outbox.ts: reply, mention, news, events, recording", "automations: the weekly e-mail"], comesWith: WORDS },
} satisfies Record<string, Waits>;
export type Waiting = keyof typeof WAITS;
/** Whether a feature waits: pages ask this before they offer it. */
export const waits = (what: Waiting): boolean => what in WAITS;
