/** Posts in a list, as every page of the members draws them. */
import { hrefOf } from "../../../../app/address.ts";
import { ANSWERS } from "../../../../app/features.ts";
import { Where, type PostProps } from "../../../../components/posts.tsx";
import { PostCard, PostRow } from "../../../../components/posts.tsx";
import { RowPicture } from "../../../../components/Pictures.tsx";
import { PersonName, PersonPicture } from "../../../../components/people.tsx";
import { Go, Icon, Tag } from "../../../../components/ui.tsx";
import type { Community, Space } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { filesOf, idOf, num, pictureWords, str, yes, type Row } from "../../../../data/core/rows.ts";
import { isWaiting, spaceOf } from "../../../../data/talk/feed.ts";
import { firstOf } from "../../../../data/talk/names.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { go } from "../../../../state/app.ts";
import type { Talk } from "./useTalk.ts";

export interface ListOf { port: MemberPort; talk: Talk; spaces: readonly Space[]; community: Community; rows: readonly Row[]; /** Named where posts of many spaces stand together. */ named?: boolean; /** One large picture near the top. */ large?: boolean; /** False on somebody's own page, where every post is theirs. */ author?: boolean }

export function Posts({ port, talk, spaces, community, rows, named = true, large = true, author = true }: ListOf) {
  const name = new Map(spaces.map((s) => [s.id, s.name]));
  const first = large ? rows.findIndex((r) => filesOf(r["pictures"]).length > 0) : -1;
  return (
    <div className="col" style={{ gap: 20 }}>
      {rows.map((row, i) => {
        const id = String(row["id"]);
        const space = spaceOf(row);
        const props: PostProps = {
          port, post: { ...row, likes: talk.likesOf("post", row) }, by: talk.people.of(row), liked: talk.liked("post", id), showLikes: community.showLikes, answers: ANSWERS, author,
          ...(named && name.has(space) ? { space: { id: space, name: name.get(space)! } } : {}), ...(talk.like === undefined ? {} : { onLike: () => talk.like!("post", row) }),
        };
        return i === first && i < 2 ? <PostCard key={id} {...props} /> : <PostRow key={id} {...props} />;
      })}
    </div>
  );
}
/** "7 answers · Most helpful: Ines"; nobody yet: an invitation, and the one that stands first is marked. */
export function AnswersLine({ row, talk, marked = false }: { row: Row; talk: Talk; marked?: boolean }) {
  const { t } = useI18n();
  if (!ANSWERS) return null;
  const n = num(row["comments"]) ?? 0;
  const helper = talk.people.byCard(idOf(row["helped_profile_id"]) ?? "")?.name ?? null;
  const id = String(row["id"]);
  if (n === 0) return <p><Go href={hrefOf("post", id)} onGo={() => go("post", id)} className={marked ? "tk-marked" : "b"}>{t("post.firstAnswer")}</Go></p>;
  return <p className="b">{n === 1 ? t("post.oneAnswer") : t("post.answers", { n })}{helper !== null ? <> · {t("tk.helpedBy", { name: firstOf(helper)! })}</> : null}</p>;
}
/** A question in its space: title first, then who asks, its pictures beside it. */
export function QuestionRow({ port, row, talk, marked = false }: { port: MemberPort; row: Row; talk: Talk; marked?: boolean }) {
  const { t } = useI18n();
  const id = String(row["id"]);
  const by = talk.people.of(row);
  const pictures = filesOf(row["pictures"]);
  const said = pictureWords(row["picture_words"]);
  const title = str(row["title"]);
  const body = str(row["body"]);
  return (
    <article className="tk-line tk-question">
      <div className="grow col" style={{ gap: 10 }}>
        <h3 className="post-title" dir="auto"><Go href={hrefOf("post", id)} onGo={() => go("post", id)} className="plain">{title ?? body?.slice(0, 90) ?? t("tk.aPost")}</Go></h3>
        {title !== null && body !== null ? <p className="p clamp mu" style={{ WebkitLineClamp: 2 }} dir="auto">{body}</p> : null}
        <div className="row wrap mu" style={{ gap: "4px 8px" }}>
          <PersonPicture port={port} person={by} size={24} />
          <PersonName person={by} />
          <span className="s"><Where port={port} at={String(row["created_at"])} /></span>
        </div>
        <AnswersLine row={row} talk={talk} marked={marked && isWaiting(row)} />
      </div>
      {pictures.length === 0 ? null : (
        <div className="tk-beside" data-n={Math.min(pictures.length, 2)}>
          {pictures.slice(0, 2).map((x, i) => <RowPicture key={x.id} port={port} file={{ door: "feed", rowId: id, column: "pictures", fileId: x.id }} alt={said[i] ?? t("post.pictureBy", { n: i + 1, of: pictures.length, name: by.name ?? t("person.former") })} />)}
        </div>
      )}
    </article>
  );
}
/** What the team pinned: one quiet line above the others. */
export function PinnedRow({ row }: { row: Row }) {
  const { t } = useI18n();
  const id = String(row["id"]);
  const title = str(row["title"]);
  const body = str(row["body"]);
  return (
    <article className="note">
      <Icon name="pin" />
      <div className="grow" style={{ minWidth: 0 }}>
        <h3 className="b" style={{ font: "inherit", fontWeight: 600, letterSpacing: 0 }} dir="auto"><Go href={hrefOf("post", id)} onGo={() => go("post", id)} className="plain">{title ?? body?.slice(0, 90) ?? t("tk.aPost")}</Go></h3>
        {title !== null && body !== null ? <p className="s mu clamp" style={{ WebkitLineClamp: 2 }} dir="auto">{body}</p> : null}
      </div>
      <Tag>{t(yes(row["by_team"]) ? "person.team" : "tk.pinned")}</Tag>
    </article>
  );
}
