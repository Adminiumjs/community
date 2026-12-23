/**
 * Spaces, and everything in them. Every row the gate judges carries its own `space_id`: the browser sends it, a create is
 * judged on it, and the link beside it proves it (`sameSpace`), so nothing can be written beside a post of another space.
 *
 * A post holds no name of its author: the page reads the name cards beside it. A comment holds no copy of its post's state.
 */
import { at, bool, choice, copied, createdAt, date, fk, id, int, OPEN_WORDS, opt, picture, pictures, sameSpace, stampNow, table, text, type Column, type Table } from "../columns.ts";
import { l } from "../labels.ts";

const MIB = 1024 * 1024;
const FILES = ["pdf", "office", "zip", "mp3", "m4a", "wav"];
const files = (ref: string, label: string, most: number): Column => ({
  ref,
  type: "json",
  nullable: true,
  label: l(label),
  rules: { file: { accept: FILES, maxBytes: 25 * MIB, maxCount: most, upload: { kinds: FILES, maxBytes: 25 * MIB, maxCount: most } } },
});
const oneFile = (ref: string, label: string, accept: string[], mib: number): Column => ({ ref, type: "text", maxLength: 500, nullable: true, label: l(label), rules: { ...OPEN_WORDS, file: { accept, maxBytes: mib * MIB } } });

export const SPACE_KINDS = { talk: "Talk", questions: "Questions", announcements: "Announcements", library: "Library", events: "Events", members: "Member list" };
const SHUT = { in: "Open", shut: "Shut" };
export const TALK_STATES = { shown: "Shown", hidden: "Hidden", removed: "Removed", taken_back: "Taken back" };
const TALK_TONES = { shown: "pos", hidden: "warn", removed: "danger", taken_back: "neutral" } as const;
const TARGETS = { post: "Post", comment: "Answer" };

export const SPACES: Table = table(
  "spaces",
  "Space",
  "Spaces",
  [
    id,
    createdAt,
    text("name", 60, "Name", { rules: OPEN_WORDS }),
    text("about", 300, "What it is for", { ...opt, rules: OPEN_WORDS }),
    choice("kind", "Kind", SPACE_KINDS, { default: "talk" }),
    choice("access", "Who may enter", { all: "Everybody who was let in", levels: "Members of certain levels", invited: "People on its list" }, { default: "invited" }),
    // Shut: a draft or closed, for everybody but the team.
    choice("door", "Door", SHUT, { default: "shut", tones: { in: "pos", shut: "neutral" } }),
    // Asked in the members' gate and not of the table, so the team can always write.
    choice("post_door", "Members start posts", SHUT, { default: "in" }),
    choice("comment_door", "Members answer", SHUT, { default: "in" }),
    bool("on_shop", "Visitors see its name", false),
    picture("picture", "Picture"),
    text("accent", 7, "Accent colour", opt),
    // Empty: as the community says.
    int("reminder_hours", "Reminder before its events (hours)", { ...opt, rules: { validation: { min: 1, max: 72 } } }),
    int("position", "Position", { default: 0 }),
  ],
  { keyField: "name" },
);

/** Who is on an invited space's list, and who keeps order where. */
export const SPACE_PEOPLE: Table = table(
  "space_people",
  "Person in a space",
  "People in spaces",
  [id, createdAt, fk("space_id", "spaces", "Space"), fk("person_id", "people", "Person"), choice("role", "Role", { member: "Member", helper: "Helper" }, { default: "member" }), at("left_at", "Taken off", opt), fk("profile_id", "profiles", "Card", true, { rules: { linkBy: { table: "profiles", on: [{ column: "person_id", equals: "person_id" }] } } })],
  { unique: [["space_id", "person_id"]] },
);

/**
 * The day the twelve months of a removed post's words are counted from. Put back, they are no removed post's any more:
 * the day moves ten years on, because Adminium has no word that empties it again.
 */
const wordsFrom: Column = date("words_from", "Words kept from", { ...opt, rules: { stamp: { set: { addDays: { date: "removed_at", days: "state", map: { shown: 3650, hidden: 3650, removed: 0, taken_back: 3650 } } }, on: { columns: ["state"] }, strict: true } } });
/** Who wrote it: a member, or the team by its card. */
/** `card_id`: the writer's card, which is what a member may ask for by its number. */
const writer = (): Column[] => [
  fk("person_id", "people", "Written by", true),
  fk("card_id", "profiles", "Writer's card", true, { rules: { linkBy: { table: "profiles", on: [{ column: "person_id", equals: "person_id" }] } } }),
  bool("by_team", "By the team", false), fk("team_id", "team", "Team member", true, { rules: { requiredWhen: { column: "by_team", in: [true] } } }),
];
const counted = (via: string): Column[] => [
  int("likes", "Likes", { default: 0, rules: { rollup: { from: "likes", via, count: true, where: { column: "on", eq: true } } } }),
  int("open_reports", "Open reports", { default: 0, rules: { rollup: { from: "reports", via, count: true, where: { column: "state", eq: "open" } } } }),
  // While somebody waits for a decision about it, nobody changes it or takes it back.
  int("reported", "Reported", { default: 0, rules: { formula: { if: [{ gt: ["open_reports", 0] }, 1, 0] } } }),
];

export const POSTS: Table = table(
  "posts",
  "Post",
  "Posts",
  [
    id,
    createdAt,
    fk("space_id", "spaces", "Space"),
    ...writer(),
    choice("kind", "Kind", { post: "Post", question: "Question" }, { default: "post" }),
    text("title", 140, "Title", { ...opt, rules: OPEN_WORDS }),
    text("body", 10000, "Text", { ...opt, rules: OPEN_WORDS }),
    pictures("pictures", "Pictures", 4),
    // For whoever cannot see them: a line for each, "2. A heron on a post". Left out when nobody wrote one.
    text("picture_words", 1300, "What the pictures show", { ...opt, rules: OPEN_WORDS }),
    files("files", "Files", 4),
    text("film_link", 300, "Film (YouTube or Vimeo)", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "url" } } }),
    at("pinned_at", "Pinned", opt),
    choice("state", "Status", TALK_STATES, { default: "shown", tones: TALK_TONES }),
    at("edited_at", "Changed", { ...opt, rules: { stamp: { set: "now", on: { columns: ["title", "body", "pictures", "picture_words", "files", "film_link"] } } } }),
    at("removed_at", "Removed", { ...opt, rules: stampNow("state", ["removed"], { strict: true }) }),
    wordsFrom,
    int("comments", "Answers", { default: 0, rules: { rollup: { from: "comments", via: "post_id", count: true, where: { column: "state", eq: "shown" } } } }),
    // Shown, never ordered by: it is empty until the first answer.
    at("last_comment_at", "Last answer", { ...opt, rules: { rollup: { from: "comments", via: "post_id", latest: { of: "created_at", by: "created_at" }, where: { column: "state", eq: "shown" } } } }),
    ...counted("post_id"),
    fk("helpful_id", "comments", "Most helpful answer", true, { rules: { linkable: { where: [{ column: "state", eq: "shown" }], same: [{ column: "post_id", as: "id" }] } } }),
    fk("helped_by_id", "people", "Helped by", true, { rules: { copy: { via: "helpful_id", from: "person_id", mode: "always" } } }),
    fk("helped_profile_id", "profiles", "Helper's card", true, { rules: { linkBy: { table: "profiles", on: [{ column: "person_id", equals: "helped_by_id" }] } } }),
    // Its writer left and took the words along. While others' answers stand under it, it stays, empty; without any it is gone.
    bool("emptied", "Words removed by the writer", false),
    int("gone", "Gone with its writer", { default: 0, rules: { formula: { if: [{ and: [{ eq: ["emptied", true] }, { lte: ["comments", 0] }] }, 1, 0] } } }),
    bool("tell_all", "Tell everybody by e-mail", false),
    // Copied once, for the mail of that moment.
    choice("space_access", "Space was open to", { all: "Everybody", levels: "Levels", invited: "Its list" }, { ...opt, rules: copied("space_id", "access") }),
    // How many posts this person had before this one.
    int("nth", "Posts before this one", { ...opt, rules: copied("person_id", "posts_made") }),
    int("others", "Answers by others", { default: 0, rules: { rollup: { from: "comments", via: "post_id", count: true, where: { column: "counts", eq: 1 } } } }),
    // A member's question, or their first post, that nobody else has answered yet.
    int("waiting", "Waiting for an answer", {
      default: 0,
      rules: { formula: { if: [{ and: [{ eq: ["state", "shown"] }, { eq: ["by_team", false] }, { eq: ["others", 0] }, { or: [{ eq: ["kind", "question"] }, { eq: ["nth", 0] }] }] }, 1, 0] } },
    }),
  ],
  { keyField: "title", indexes: [["space_id", "created_at"], ["person_id", "created_at"], ["state", "waiting"]] },
);

export const COMMENTS: Table = table(
  "comments",
  "Answer",
  "Answers",
  [
    id,
    createdAt,
    fk("space_id", "spaces", "Space"),
    fk("post_id", "posts", "Post", false, { rules: sameSpace() }),
    // One level: an answer to an answer that is none itself.
    fk("answers_id", "comments", "Answers", true, { rules: { linkable: { where: [{ column: "answers_id", isNull: true }], same: [{ column: "post_id", as: "post_id" }] } } }),
    ...writer(),
    text("body", 5000, "Text", { ...opt, rules: OPEN_WORDS }),
    picture("picture", "Picture"),
    text("picture_words", 1300, "What the picture shows", { ...opt, rules: OPEN_WORDS }),
    choice("state", "Status", TALK_STATES, { default: "shown", tones: TALK_TONES }),
    at("edited_at", "Changed", { ...opt, rules: { stamp: { set: "now", on: { columns: ["body", "picture", "picture_words"] } } } }),
    at("removed_at", "Removed", { ...opt, rules: stampNow("state", ["removed"], { strict: true }) }),
    wordsFrom,
    ...counted("comment_id"),
    fk("post_author_id", "people", "Post by", true, { rules: copied("post_id", "person_id") }),
    int("own", "By the post's author", { default: 0, rules: { formula: { if: [{ same: ["person_id", "post_author_id"] }, 1, 0] } } }),
    int("counts", "An answer by somebody else", { default: 0, rules: { formula: { if: [{ and: [{ eq: ["state", "shown"] }, { eq: ["own", 0] }] }, 1, 0] } } }),
  ],
  { indexes: [["post_id", "created_at"], ["space_id", "created_at"], ["person_id", "created_at"]] },
);

/** The post or the answer a row is about: one of the two, in the row's own space. */
export const target = (where?: Record<string, unknown>[]): Column[] => [
  choice("target", "About", TARGETS),
  fk("post_id", "posts", "Post", true, { rules: { ...sameSpace(where === undefined ? {} : { where }), requiredWhen: { column: "target", in: ["post"] } } }),
  fk("comment_id", "comments", "Answer", true, { rules: { ...sameSpace(where === undefined ? {} : { where }), requiredWhen: { column: "target", in: ["comment"] } } }),
];

export const LIKES: Table = table("likes", "Like", "Likes", [id, createdAt, fk("space_id", "spaces", "Space"), ...target([{ column: "state", eq: "shown" }]), fk("person_id", "people", "Person"), bool("on", "Likes it", true)], {
  unique: [["post_id", "person_id"], ["comment_id", "person_id"]],
});

export const MENTIONS: Table = table(
  "mentions",
  "Mention",
  "Mentions",
  [
    id,
    createdAt,
    fk("space_id", "spaces", "Space"),
    fk("post_id", "posts", "Post", true, { rules: sameSpace() }),
    fk("comment_id", "comments", "Answer", true, { rules: sameSpace() }),
    fk("profile_id", "profiles", "Card"),
    fk("person_id", "people", "Person", true, { rules: copied("profile_id", "person_id") }),
  ],
  { indexes: [["person_id", "created_at"]] },
);

export const FOLLOWS: Table = table("follows", "Follows a post", "Following", [id, createdAt, fk("space_id", "spaces", "Space"), fk("post_id", "posts", "Post", false, { rules: sameSpace() }), fk("person_id", "people", "Person"), bool("on", "Follows it", true)], {
  unique: [["post_id", "person_id"]],
});

export const EVENTS: Table = table(
  "events",
  "Event",
  "Events",
  [
    id,
    createdAt,
    fk("space_id", "spaces", "Space"),
    text("title", 140, "Title", { rules: OPEN_WORDS }),
    text("body", 5000, "What happens", { ...opt, rules: OPEN_WORDS }),
    at("starts_at", "Starts"),
    at("ends_at", "Ends", { rules: { notBefore: { column: "starts_at" } } }),
    choice("where_kind", "Where", { call: "A video call", place: "A place" }, { default: "call" }),
    text("place", 200, "Place", { ...opt, rules: OPEN_WORDS }),
    // Never in the list: it has a door of its own, open shortly before the start.
    text("call_link", 500, "Link to the call", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "url" } } }),
    at("link_from", "Link shown from", { ...opt, rules: { stamp: { set: { moment: { column: "starts_at", minus: { minutes: 60 } } }, on: { columns: ["starts_at"] } } } }),
    at("link_until", "Link shown until", { ...opt, rules: { stamp: { set: { moment: { column: "ends_at", plus: { minutes: 1440 } } }, on: { columns: ["ends_at"] } } } }),
    int("places", "Places", { ...opt, rules: { validation: { min: 1, max: 100000 } } }),
    int("coming", "Coming", { default: 0, rules: { rollup: { from: "event_replies", via: "event_id", count: true, where: { column: "state", eq: "coming" } } } }),
    int("waiting", "Waiting for a place", { default: 0, rules: { rollup: { from: "event_replies", via: "event_id", count: true, where: { column: "state", eq: "waiting" } } } }),
    fk("team_id", "team", "Host", true),
    // Visitors see that it is coming: its title and time, no link and no space.
    bool("on_shop", "Visitors see that it is coming", false),
    // On the event's page, as the next one, and never in the e-mail: somebody who lost the space since gets that too.
    // Written anew with each move, or emptied.
    text("move_note", 300, "Why it has moved", { ...opt, rules: OPEN_WORDS }),
    text("cancel_note", 300, "Why it is off", { ...opt, rules: OPEN_WORDS }),
    choice("state", "Status", { draft: "Draft", published: "Planned", over: "Over", cancelled: "Cancelled" }, { default: "draft", tones: { draft: "neutral", published: "pos", over: "neutral", cancelled: "danger" } }),
  ],
  { keyField: "title", indexes: [["space_id", "starts_at"]] },
);

export const EVENT_REPLIES: Table = table(
  "event_replies",
  "Reply to an event",
  "Replies to events",
  [
    id,
    createdAt,
    fk("space_id", "spaces", "Space"),
    // One that is over keeps its replies; the capacity's window takes no new one once an event began.
    fk("event_id", "events", "Event", false, { rules: sameSpace({ where: [{ column: "state", in: ["published", "over"] }] }) }),
    fk("person_id", "people", "Person"),
    choice("state", "Status", { coming: "Coming", not_coming: "Not coming", waiting: "On the waiting list" }, { default: "coming", tones: { coming: "pos", not_coming: "neutral", waiting: "info" } }),
    // Whose doing the newest status is: somebody who is given a place hears of it, somebody who says yes knows.
    choice("said_by", "Said by", { member: "The member", team: "The team" }, { default: "member", rules: { stamp: { set: { byOrigin: { public: "member", staff: "team" } }, on: { columns: ["state"] } } } }),
    // Who waited first is given a place first: from when they waited, not from their first yes.
    at("waiting_since", "Waiting since", { ...opt, rules: stampNow("state", ["waiting"], { strict: true }) }),
  ],
  { unique: [["event_id", "person_id"]] },
);

export const COLLECTIONS: Table = table(
  "collections",
  "Collection",
  "Collections",
  [id, createdAt, fk("space_id", "spaces", "Space"), text("title", 120, "Title", { rules: OPEN_WORDS }), text("about", 1000, "About", { ...opt, rules: OPEN_WORDS }), int("position", "Position", { default: 0 }), bool("active", "Shown", true)],
  { keyField: "title" },
);

export const LIBRARY_ITEMS: Table = table(
  "library_items",
  "Library item",
  "Library",
  [
    id,
    createdAt,
    fk("collection_id", "collections", "Collection", false, { rules: sameSpace() }),
    fk("space_id", "spaces", "Space"),
    text("title", 140, "Title", { rules: OPEN_WORDS }),
    text("about", 1000, "About", { ...opt, rules: OPEN_WORDS }),
    choice("kind", "Kind", { film: "Film", film_link: "Film at YouTube or Vimeo", sound: "Sound", file: "File", link: "Link", post: "A post" }),
    // On the shelf, for a film above all; behind the gate with its item.
    picture("picture", "Picture"),
    // 1 GB is about an hour of good film: a longer one stands better at YouTube or Vimeo.
    oneFile("film", "Film", ["mp4", "webm"], 1024),
    oneFile("captions", "Captions", ["vtt"], 5),
    oneFile("sound", "Sound", ["mp3", "m4a", "wav"], 100),
    text("film_link", 300, "Film (YouTube or Vimeo)", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "url" } } }),
    oneFile("file", "File", ["pdf", "office", "zip"], 25),
    text("link", 500, "Link", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "url" } } }),
    // The best of one space may stand in another: the item gives a title and a number, the post keeps its own gate.
    fk("post_id", "posts", "Post", true),
    fk("event_id", "events", "Recording of", true),
    int("position", "Position", { default: 0 }),
    at("published_at", "Published", opt),
    at("until", "Shown until", opt),
  ],
  { keyField: "title", indexes: [["space_id", "published_at"]] },
);

export const TALK_TABLES: Table[] = [SPACES, SPACE_PEOPLE, POSTS, COMMENTS, LIKES, MENTIONS, FOLLOWS, EVENTS, EVENT_REPLIES, COLLECTIONS, LIBRARY_ITEMS];
