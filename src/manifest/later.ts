/**
 * Doors written down before the Adminium that can open them (`waits.ts` says which). They are not in `manifest.json`, so on a
 * live install each is a "no such door"; the community in memory opens them, and a page and its tests can be built on it.
 * When the release is there, the entry moves to `public.ts` as it stands, and gets its line in `testing/matrix.ts`.
 */
import { gate, READ } from "./gate.ts";
import { COMMENT, type Entry } from "./public.ts";

export type LaterDoor = "comments";
/** waits.ts, `answers`: an answer is there only while its post is, for whoever may read that post now. */
const comments: Entry & { name: LaterDoor } = {
  table: "comments",
  name: "comments",
  methods: ["GET"],
  select: COMMENT,
  filters: [{ column: "state", op: "eq", value: "shown" }],
  pagination: { defaultLimit: 20, maxLimit: 100, order: "created_at.desc" },
  level: "verified",
  holds: gate("space_id", READ),
  visibleWith: { table: "posts", via: "post_id", entry: "feed", holds: true },
  filterable: ["post_id"],
  files: ["picture"],
};
export const LATER: Entry[] = [comments];
