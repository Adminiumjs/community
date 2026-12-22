/** Posts in a list, as every page of the members draws them. */
import { hrefOf } from "../../../../app/address.ts";
import { ANSWERS } from "../../../../app/features.ts";
import { Where, type PostProps } from "../../../../components/posts.tsx";
import { PostCard, PostRow } from "../../../../components/posts.tsx";
import { RowPicture } from "../../../../components/Pictures.tsx";
import { PersonName, PersonPicture } from "../../../../components/people.tsx";
import { Go, Tag } from "../../../../components/ui.tsx";
import type { Community, Space } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { filesOf, idOf, num, str, type Row } from "../../../../data/core/rows.ts";
import { isPinned, isWaiting, spaceOf } from "../../../../data/talk/feed.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { go } from "../../../../state/app.ts";
import type { Talk } from "./useTalk.ts";

export interface ListOf { port: MemberPort; talk: Talk; spaces: readonly Space[]; community: Community; rows: readonly Row[]; /** Named where posts of many spaces stand together. */ named?: boolean; /** One large picture near the top. */ large?: boolean }

export function Posts({ port, talk, spaces, community, rows, named = true, large = true }: ListOf) {
  const name = new Map(spaces.map((s) => [s.id, s.name]));
  const first = large ? rows.findIndex((r) => filesOf(r["pictures"]).length > 0) : -1;
  return (
    <div className="col" style={{ gap: 20 }}>
      {rows.map((row, i) => {
        const id = String(row["id"]);
        const space = spaceOf(row);
        const props: PostProps = {
          port, post: { ...row, likes: talk.likesOf("post", row) }, by: talk.people.of(row), liked: talk.liked("post", id), showLikes: community.showLikes, answers: ANSWERS,
          ...(named && name.has(space) ? { space: { id: space, name: name.get(space)! } } : {}), ...(talk.like === undefined ? {} : { onLike: () => talk.like!("post", row) }),
        };
        return i === first && i < 2 ? <PostCard key={id} {...props} /> : <PostRow key={id} {...props} />;
      })}
    </div>
  );
}
/** "7 answers · Most helpful: Ines" */
export function AnswersLine({ row, talk }: { row: Row; talk: Talk }) {
  const { t } = useI18n();
  if (!ANSWERS) return null;
  const n = num(row["comments"]) ?? 0;
  const helper = talk.people.byCard(idOf(row["helped_profile_id"]) ?? "")?.name ?? null;
  const id = String(row["id"]);
  return (
    <span className="s">
      <Go href={hrefOf("post", id)} onGo={() => go("post", id)}>{n === 0 ? t("post.firstAnswer") : n === 1 ? t("post.oneAnswer") : t("post.answers", { n })}</Go>
      {helper !== null ? <span className="mu"> · {t("tk.helpedBy", { name: helper })}</span> : null}
    </span>
  );
}
/** A question in its space: title first, then who asks. The one that waits longest for somebody is marked. */
export function QuestionRow({ port, row, talk, marked = false }: { port: MemberPort; row: Row; talk: Talk; marked?: boolean }) {
  const { t } = useI18n();
  const id = String(row["id"]);
  const by = talk.people.of(row);
  const [picture] = filesOf(row["pictures"]);
  const title = str(row["title"]);
  const body = str(row["body"]);
  return (
    <article className={marked && isWaiting(row) ? "tk-line tk-mark" : "tk-line"}>
      <div className="grow col" style={{ gap: 6 }}>
        {isPinned(row) ? <span><Tag>{t("tk.pinned")}</Tag></span> : null}
        <h3 className="h3" dir="auto"><Go href={hrefOf("post", id)} onGo={() => go("post", id)} className="plain">{title ?? body?.slice(0, 90) ?? t("tk.aPost")}</Go></h3>
        {title !== null && body !== null ? <p className="p clamp mu" style={{ WebkitLineClamp: 2 }} dir="auto">{body}</p> : null}
        <div className="row wrap s" style={{ gap: "4px 10px" }}>
          <PersonPicture port={port} person={by} size={24} />
          <PersonName person={by} />
          <span className="su"><Where port={port} at={String(row["created_at"])} /></span>
        </div>
        <AnswersLine row={row} talk={talk} />
      </div>
      {picture !== undefined ? <div className="tk-side"><RowPicture port={port} file={{ door: "feed", rowId: id, column: "pictures", fileId: picture.id }} alt={t("post.pictureBy", { n: 1, of: filesOf(row["pictures"]).length, name: by.name ?? t("person.former") })} /></div> : null}
    </article>
  );
}
