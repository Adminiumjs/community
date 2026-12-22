/** A post in a list, in its two forms, and the field to answer in. The page that holds them reads and writes; these only draw. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../app/address.ts";
import type { Person } from "../data/core/cards.ts";
import type { MemberPort } from "../data/core/port.ts";
import { filesOf, num, pictureWords, str, type Row } from "../data/core/rows.ts";
import { agoText } from "../i18n/ago.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { go } from "../state/app.ts";
import { PictureGrid, RowPicture } from "./Pictures.tsx";
import { Byline } from "./people.tsx";
import { Btn, Go, Icon, TextBox } from "./ui.tsx";

export interface PostProps {
  port: MemberPort;
  post: Row;
  by: Person;
  /** Named where posts of many spaces stand together. */
  space?: { id: string; name: string };
  liked: boolean;
  /** Absent: likes are not theirs to give (a paused member). */
  onLike?: () => void;
  /** Counts are shown only where the community shows them. */
  showLikes: boolean;
  /** False while answers cannot be read: no number is shown, and none is asked for. */
  answers: boolean;
  /** False on somebody's own page, where every post is theirs: only when, and in which space. */
  author?: boolean;
}

export const LikeButton = ({ count, on, onPress, shown }: { count: number; on: boolean; onPress?: () => void; shown: boolean }) => {
  const { t } = useI18n();
  return (
    <button type="button" className="btn btn-q" aria-pressed={on} disabled={onPress === undefined} onClick={onPress}>
      <Icon name="heart" size={19} className="fills" />
      <span>
        {t("post.like")}
        {shown && count > 0 ? <span className="num"> {count}</span> : null}
      </span>
    </button>
  );
};
/** "Hello · 3 hours ago" */
export function Where({ port, at, space }: { port: MemberPort; at: string; space?: { id: string; name: string } }) {
  const { locale } = useI18n();
  const f = useFormat();
  return (
    <>
      {space !== undefined ? (
        <>
          <Go href={hrefOf("space", space.id)} onGo={() => go("space", space.id)} className="plain"><bdi>{space.name}</bdi></Go>
          {" · "}
        </>
      ) : null}
      <bdi className="num">{agoText(locale, f, at, port.now())}</bdi>
    </>
  );
}
function Acts({ post, liked, onLike, showLikes, answers }: PostProps) {
  const { t } = useI18n();
  const id = String(post["id"]);
  const n = num(post["comments"]) ?? 0;
  return (
    <div className="post-acts">
      {answers ? (
        <Go href={hrefOf("post", id)} onGo={() => go("post", id)} className="btn btn-q">
          <Icon name="message-square" size={19} />
          <span className="num">{n === 0 ? t("post.firstAnswer") : n === 1 ? t("post.oneAnswer") : t("post.answers", { n })}</span>
        </Go>
      ) : null}
      <LikeButton count={num(post["likes"]) ?? 0} on={liked} onPress={onLike} shown={showLikes} />
    </div>
  );
}
function Words({ post }: { post: Row }) {
  const id = String(post["id"]);
  const title = str(post["title"]);
  const body = str(post["body"]);
  return (
    <div className="col" style={{ gap: 6 }} dir="auto">
      {title !== null ? <h3 className="post-title"><Go href={hrefOf("post", id)} onGo={() => go("post", id)} className="plain">{title}</Go></h3> : null}
      {body !== null ? <p className="p clamp">{body}</p> : null}
    </div>
  );
}
function Author({ port, post, by, space, author = true, size }: PostProps & { size?: number }) {
  const when = <Where port={port} at={String(post["created_at"])} space={space} />;
  return author ? <Byline port={port} person={by} size={size} sub={when} /> : <p className="s mu">{when}</p>;
}
/** Large, with its pictures over everything. At most one a list. */
export function PostCard(props: PostProps) {
  const { t } = useI18n();
  const { port, post, by } = props;
  const id = String(post["id"]);
  return (
    <article className="card">
      <PictureGrid port={port} door="feed" rowId={id} files={filesOf(post["pictures"])} by={by.name ?? t("person.former")} words={pictureWords(post["picture_words"])} />
      <div className="post-body col">
        <Author {...props} />
        <Words post={post} />
        <Acts {...props} />
      </div>
    </article>
  );
}
/** Small, between two lines: one picture stands beside it, more stand in a row under it. */
export function PostRow(props: PostProps) {
  const { t } = useI18n();
  const { port, post, by } = props;
  const id = String(post["id"]);
  const pictures = filesOf(post["pictures"]);
  const words = pictureWords(post["picture_words"]);
  const name = by.name ?? t("person.former");
  return (
    <article className="post-line col">
      <div className="row" style={{ alignItems: "flex-start", gap: 24 }}>
        <div className="grow col">
          <Author {...props} size={36} />
          <Words post={post} />
        </div>
        {pictures.length === 1 ? <div className="one"><RowPicture port={port} file={{ door: "feed", rowId: id, column: "pictures", fileId: pictures[0]!.id }} alt={words[0] ?? t("post.pictureBy", { n: 1, of: 1, name })} /></div> : null}
      </div>
      {pictures.length > 1 ? <PictureGrid port={port} door="feed" rowId={id} files={pictures} by={name} words={words} small /> : null}
      <Acts {...props} />
    </article>
  );
}
/** The first post with a picture large when it stands near the top, everything after it small. */
export function PostList({ posts }: { posts: readonly PostProps[] }) {
  const large = posts.findIndex((p) => filesOf(p.post["pictures"]).length > 0);
  return (
    <div className="col" style={{ gap: 20 }}>
      {posts.map((p, i) => (i === large && i < 2 ? <PostCard key={String(p.post["id"])} {...p} /> : <PostRow key={String(p.post["id"])} {...p} />))}
    </div>
  );
}
/** One line that grows. It empties only once the answer was taken; a refusal stays under it, with the words still there. */
export function AnswerField({ label, onSend, aside }: { label: string; onSend: (text: string) => Promise<ReactNode | null>; aside?: ReactNode }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode | null>(null);
  const send = async () => {
    setBusy(true);
    const wrong = await onSend(text.trim()).catch(() => t("state.notSent"));
    setBusy(false);
    setError(wrong);
    if (wrong === null) setText("");
  };
  return (
    <form
      className="col"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() !== "" && !busy) void send();
      }}
    >
      <TextBox label={label} rows={2} maxLength={5000} value={text} error={error} onChange={(e) => setText(e.target.value)} />
      <div className="row wrap between">
        <span>{aside}</span>
        <Btn type="submit" kind="primary" icon="send" busy={busy} disabled={text.trim() === ""}>{t("post.send")}</Btn>
      </div>
    </form>
  );
}
