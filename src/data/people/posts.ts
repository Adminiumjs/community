/** What the team writes to its members: a post in any space, under the name card of whoever writes it. */
import type { TeamPort } from "../../staff/port.ts";
import { filesOf, idOf, pictureWords, pictureWordsOf, str, yes, type Row } from "../core/rows.ts";
import { cardToWrite, myCard } from "../run/start.ts";
import { eq } from "./ask.ts";
import { NoCard } from "./threads.ts";

export const TITLE_MOST = 140;
export const TEXT_MOST = 10_000;

export interface PostDraft {
  spaceId: string;
  /** People are asked something, and their answers count. */
  question: boolean;
  title: string;
  body: string;
  film: string;
  pinned: boolean;
  pictures: string[];
  /** What each picture shows, in the same order. */
  words: (string | null)[];
  files: string[];
}
export interface TeamPost extends PostDraft {
  id: string;
  /** The name on the card it stands under. */
  by: string | null;
  /** This person of the team may change it and take it back. */
  mine: boolean;
  at: string;
  told: boolean;
  row: Row;
}
const text = (v: string): string | null => (v.trim() === "" ? null : v.trim());
const valuesOf = (d: PostDraft): Row => ({ title: text(d.title), body: text(d.body), film_link: text(d.film), pictures: d.pictures.length === 0 ? null : d.pictures, picture_words: pictureWordsOf(d.words), files: d.files.length === 0 ? null : d.files });

export const POSTS_PAGE = 10;
/** What the team wrote, newest first: everywhere, or in one space. */
export async function readTeamPosts(port: TeamPort, spaceId: string | null, most: number): Promise<{ posts: TeamPost[]; total: number }> {
  const [{ rows, total }, cards, mine] = await Promise.all([
    port.page("posts", { where: [eq("by_team", true), eq("state", "shown"), ...(spaceId === null ? [] : [eq("space_id", spaceId)])], order: "created_at.desc,id.desc", limit: most }), port.rows("team"), myCard(port),
  ]);
  // The owner may change what a colleague wrote; everybody else only their own.
  const owner = port.me().can("settings", "update");
  return {
    total,
    posts: rows.map((r): TeamPost => {
      const shows = pictureWords(r["picture_words"]);
      const pictures = filesOf(r["pictures"]).map((f) => f.id);
      return {
        id: String(r["id"]), row: r, spaceId: String(r["space_id"]), question: r["kind"] === "question", title: str(r["title"]) ?? "", body: str(r["body"]) ?? "", film: str(r["film_link"]) ?? "", pinned: str(r["pinned_at"]) !== null,
        pictures, words: pictures.map((_, i) => shows[i] ?? null), files: filesOf(r["files"]).map((f) => f.id), at: String(r["created_at"]), told: yes(r["tell_all"]),
        by: str(cards.find((c) => String(c["id"]) === idOf(r["team_id"]))?.["name"]), mine: owner || (mine !== null && idOf(r["team_id"]) === mine.id),
      };
    }),
  };
}
/** `tell`: everybody who sees the space and wants such mails gets one. It goes out with the post, and never again for it. */
export async function writePost(port: TeamPort, d: PostDraft, tell: boolean): Promise<string> {
  const card = await cardToWrite(port);
  if (card === null) throw new NoCard("nobody of the team can be named under this post");
  const made = await port.create("posts", { ...valuesOf(d), space_id: d.spaceId, kind: d.question ? "question" : "post", by_team: true, team_id: card, tell_all: tell, ...(d.pinned ? { pinned_at: new Date(port.now()).toISOString() } : {}) });
  return String(made["id"]);
}
export async function changePost(port: TeamPort, post: TeamPost, d: PostDraft): Promise<void> {
  await port.update("posts", post.id, { ...valuesOf(d), ...(d.pinned === post.pinned ? {} : { pinned_at: d.pinned ? new Date(port.now()).toISOString() : null }) });
}
export const pinPost = async (port: TeamPort, id: string, on: boolean): Promise<void> => void (await port.update("posts", id, { pinned_at: on ? new Date(port.now()).toISOString() : null }));
/** It is gone for members, with the answers under it, and its words are gone for good. Not while somebody reported it. */
export const takeBackPost = async (port: TeamPort, id: string): Promise<void> => void (await port.update("posts", id, { state: "taken_back", title: null, body: null, pictures: null, picture_words: null, files: null, film_link: null, pinned_at: null }));
