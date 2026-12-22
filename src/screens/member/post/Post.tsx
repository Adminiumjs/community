/** One post: the words, the whole pictures, and what was answered. */
import { useCallback, useEffect, useMemo, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import { ANSWERS, WEEKLY_MAIL } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { LikeButton, Where } from "../../../components/posts.tsx";
import { Byline } from "../../../components/people.tsx";
import { RowPicture } from "../../../components/Pictures.tsx";
import { Sheet } from "../../../components/Sheet.tsx";
import { WithAside } from "../../../components/Shell.tsx";
import { Loading, Note, Nothing, Offline } from "../../../components/States.tsx";
import { Back, Btn, Go, TextBox } from "../../../components/ui.tsx";
import { takeBackPost } from "../../../data/core/leave.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { filesOf, idOf, num, pictureWords, str, yes, type Row } from "../../../data/core/rows.ts";
import { NO_ANSWERS, readAnswers, threadsOf, type Answers } from "../../../data/talk/answers.ts";
import { dropFeed, keptFeed, spaceOf } from "../../../data/talk/feed.ts";
import { byHidden } from "../../../data/talk/hidden.ts";
import { likeKey, readFollows, setFollow, type Marks } from "../../../data/talk/marks.ts";
import { firstOf } from "../../../data/talk/names.ts";
import { firstWords } from "../../../data/talk/news.ts";
import { mayEdit, mayTakeBack } from "../../../data/talk/send.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go, refreshMe, say } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { Answer, Edited } from "./parts/Answer.tsx";
import { AnswerBox } from "./parts/AnswerBox.tsx";
import { MayBeIn } from "./parts/MayBeIn.tsx";
import { AsOf, PausedNote } from "./parts/Notes.tsx";
import { PostMenu } from "./parts/PostMenu.tsx";
import { PostText } from "./parts/PostText.tsx";
import { useTrouble } from "./parts/trouble-words.ts";
import { useAsOf } from "./parts/useAsOf.ts";
import { useMinute } from "./parts/useMinute.ts";
import { useTalk } from "./parts/useTalk.ts";
import { WriteForm } from "./parts/WriteForm.tsx";
import "./parts/talk.css";

/** A mail when somebody answers: only once such a mail is sent, and answers can be read. */
export const FOLLOW = ANSWERS && WEEKLY_MAIL;

interface Read { post: Row | null; /** One's own, in whatever state. */ mine: Row | null; hide: Row | null }

/** Something else by them, beside the post: its picture, or its first words. */
function MoreOf({ port, row, space, by }: { port: MemberPort; row: Row; space: string; by: string }) {
  const { t } = useI18n();
  const id = String(row["id"]);
  const [picture] = filesOf(row["pictures"]);
  const words = str(row["title"]) ?? firstWords(row, 60);
  return (
    <div className="col" style={{ gap: 6 }}>
      {picture !== undefined ? <div className="tk-small"><RowPicture port={port} file={{ door: "feed", rowId: id, column: "pictures", fileId: picture.id }} alt={pictureWords(row["picture_words"])[0] ?? t("post.pictureBy", { n: 1, of: filesOf(row["pictures"]).length, name: by })} /></div> : null}
      <Go href={hrefOf("post", id)} onGo={() => go("post", id)}><bdi>{words === "" ? t("tk.aPost") : words}</bdi></Go>
      <p className="s mu"><bdi>{space}</bdi> · <Where port={port} at={String(row["created_at"])} /></p>
    </div>
  );
}

export default function Post({ port, community, me, spaces, rest }: MemberScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const words = useTrouble();
  const id = rest ?? "";
  const { talk, failed, reload: talkAgain } = useTalk(port, me);
  const read = useAsync<Read>(async () => {
    const [post, own] = await Promise.all([port.one("one_post", id), port.one("my_posts", id)]);
    const hidden = post === null && own !== null && own["state"] === "hidden";
    return { post, mine: own, hide: hidden ? ((await port.all("my_hidden_posts")).find((h) => idOf(h["post_id"]) === id) ?? null) : null };
  }, [port, id]);
  const [answers, setAnswers] = useState<Answers>(NO_ANSWERS);
  const [answersOut, setAnswersOut] = useState(false);
  const [follows, setFollows] = useState<Marks>(new Map());
  const [editing, setEditing] = useState(false);
  const [kept, setKept] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const { asOf, good, bad } = useAsOf(port);
  const post = read.status === "ready" ? read.value.post : null;
  const number = num(post?.["comments"]) ?? 0;

  const newest = useCallback(async () => {
    if (!ANSWERS) return;
    try {
      // From the newest again; what was opened further back stays.
      const next = await readAnswers(port, id);
      setAnswers((a) => (a.rows.length > next.rows.length ? { ...a, rows: [...a.rows.filter((r) => Date.parse(String(r["created_at"])) < Date.parse(String(next.rows[0]?.["created_at"] ?? 0))), ...next.rows] } : next));
      setAnswersOut(false);
    } catch {
      setAnswersOut(true);
    }
  }, [port, id]);
  useEffect(() => {
    setAnswers(NO_ANSWERS);
    setGone(false);
    setKept(null);
    void newest();
  }, [newest]);
  useEffect(() => {
    if (FOLLOW) readFollows(port).then(setFollows, () => undefined);
  }, [port]);
  useMinute(async () => {
    if (post === null) return;
    try {
      if ((await port.one("one_post", id)) === null) {
        setGone(true);
        await refreshMe();
      } else await newest();
      good();
    } catch (error) {
      if (bad(error)) setGone(true);
      throw error;
    }
  }, post !== null);

  const more = useMemo(() => (talk === null || post === null ? [] : (keptFeed(port)?.rows ?? []).filter((r) => String(r["id"]) !== id && !yes(post["by_team"]) && !yes(r["by_team"]) && idOf(r["person_id"]) === idOf(post["person_id"]) && spaces.some((s) => s.id === spaceOf(r) && s.lacks === null)).slice(0, 3)), [talk, post, port, id, spaces]);

  if ((read.status === "error" || failed) && post === null) return <><h1 className="vh">{t("nav.post")}</h1><Offline onRetry={() => { read.reload(); talkAgain(); }} /></>;
  if (read.status === "loading" || talk === null || me === null) return <><h1 className="vh">{t("nav.post")}</h1><Loading /></>;
  const { mine, hide } = read.status === "ready" ? read.value : { mine: null, hide: null };
  const spaceRow = spaces.find((s) => s.id === spaceOf(post ?? mine ?? {}) && s.lacks === null);
  const back = <Back href={spaceRow === undefined ? hrefOf("spaces") : hrefOf("space", spaceRow.id)} onGo={() => (spaceRow === undefined ? go("spaces") : go("space", spaceRow.id))}>{spaceRow?.name ?? t("nav.spaces")}</Back>;
  const out = spaceRow === undefined ? <Btn onClick={() => go("home")}>{t("nav.home")}</Btn> : <Btn onClick={() => go("space", spaceRow.id)}>{t("pt.goTo", { space: spaceRow.name })}</Btn>;

  if (post === null || gone) {
    // One's own that the team or a helper hid: its words are still theirs to read, and to object to.
    if (mine !== null && mine["state"] === "hidden")
      return (
        <div className="m-main narrow">
          {back}
          <h1 className="h2">{str(mine["title"]) ?? t("pt.yourPost")}</h1>
          <Note icon="eye-off" title={hide === null ? t("pt.hiddenOwn") : t("pt.hiddenAt", { when: f.when(String(hide["created_at"])) })} action={<><Btn kind="primary" onClick={() => go("decisions")}>{t("pt.object")}</Btn><Btn onClick={() => go("houserules")}>{t("legal.houseRules")}</Btn></>}>
            {str(hide?.["reason"]) !== null ? <p dir="auto">“{str(hide!["reason"])}”</p> : null}
            <p>{t("pt.hiddenSub")}</p>
          </Note>
          <h2 className="lab">{t("pt.yourText")}</h2>
          <PostText port={port} post={mine} door="my_posts" by={me.card?.name ?? me.name ?? ""} named={talk.people.named} />
        </div>
      );
    return (
      <div className="m-main narrow">
        {back}
        <h1 className="h1">{t("pt.gone")}</h1>
        {kept === null ? (
          <>
            <Nothing title={mine?.["state"] === "taken_back" ? t("pt.tookBack") : t("pt.goneSub")} action={out} />
            {mine === null && !gone ? <MayBeIn spaces={spaces} /> : null}
          </>
        ) : (
          <>
            <p>{t("pt.goneMeanwhile")}</p>
            <TextBox label={t("tk.yourAnswer")} readOnly rows={4} value={kept} />
            <div className="row wrap">
              <Btn kind="primary" icon="copy" onClick={() => { navigator.clipboard.writeText(kept).then(() => say(t("pt.textCopied")), () => say(t("pt.copyByHand"))); }}>{t("pt.copyText")}</Btn>
              {out}
            </div>
          </>
        )}
      </div>
    );
  }

  const by = talk.people.of(post);
  const own = mine !== null;
  const spaceId = spaceOf(post);
  const title = str(post["title"]);
  const helpfulId = idOf(post["helpful_id"]);
  const best = answers.rows.find((r) => String(r["id"]) === helpfulId);
  const helpful = best === undefined ? "" : firstWords(best, 400);
  const threads = threadsOf(answers.rows);
  const mayAnswer = ANSWERS && spaceRow?.mayAnswer === true;
  const name = by.name ?? t(by.team ? "person.team" : "person.former");
  const first = firstOf(by.name) ?? name;
  const following = follows.get(likeKey("post", id))?.on === true;
  const follow = (on: boolean) => {
    setFollow(port, follows, id, spaceId, on).then((mark) => setFollows((m) => new Map(m).set(likeKey("post", id), mark)), (error: unknown) => say(words(troubleOf(error, port.now()))));
  };
  const refresh = () => {
    dropFeed(port);
    read.reload();
    void newest();
  };
  const helped = async (answerId: string) => {
    try {
      await port.change("mark_helpful", id, { helpful_id: helpfulId === answerId ? null : answerId });
      refresh();
    } catch (error) {
      say(words(troubleOf(error, port.now())));
    }
  };
  const box = { port, me: me.id, people: talk.people, post: { id, spaceId }, onGone: (text: string) => { void port.one("one_post", id).then((row) => { if (row === null) { setKept(text); setGone(true); } }, () => undefined); } };
  const answer = (row: Row) => (
    <Answer
      key={String(row["id"])} port={port} row={row} talk={talk} me={me.id} showLikes={community.showLikes} editHours={community.editHours} helped={String(row["id"]) === helpfulId}
      {...(own && post["kind"] === "question" && me.standing === "active" && mayTakeBack(mine!) && (idOf(row["person_id"]) !== me.id || yes(row["by_team"])) ? { onHelped: () => void helped(String(row["id"])) } : {})}
      {...(mayAnswer ? { answer: { ...box, onSent: refresh } } : {})} onChanged={refresh}
    />
  );

  const article = (
    <>
      {back}
      <AsOf at={asOf} />
      <PausedNote me={me} />
      {own && (num(mine!["reported"]) ?? 0) > 0 ? <Note icon="lock" title={t("pt.locked")}>{t("pt.lockedSub")}</Note> : null}
      <article className="col" style={{ gap: 18 }}>
        <Byline
          port={port} person={by} sub={<><Where port={port} at={String(post["created_at"])} {...(spaceRow === undefined ? {} : { space: { id: spaceRow.id, name: spaceRow.name } })} /><Edited row={post} /></>}
          aside={
            <PostMenu
              port={port} about={{ target: "post", id, spaceId }} postId={id} name={by.name} own={own} team={by.team} editHours={community.editHours}
              {...(own && me.standing === "active" && mayEdit(mine!, community.editHours, port.now()) ? { onEdit: () => setEditing(true) } : {})}
              {...(own && me.standing === "active" && mayTakeBack(mine!) ? { onTakeBack: async () => { await takeBackPost(port, id).then(() => { say(t("pt.isBack")); refresh(); }, (error: unknown) => say(words(troubleOf(error, port.now())))); } } : {})}
              {...(!own && !by.team && by.cardId !== null && by.name !== null ? { onHide: async () => { await talk.hide(by.cardId!); say(t("pt.hidden", { name })); go("space", spaceId); } } : {})}
              {...(FOLLOW ? { follow: { on: following, set: follow } } : {})}
            />
          }
        />
        <h1 className={title === null ? "vh" : "h2"} dir="auto" style={title === null ? undefined : { fontSize: "clamp(28px, 3.4vw, 40px)" }}>{title ?? t("pt.by", { name })}</h1>
        <PostText port={port} post={post} door="one_post" by={name} named={talk.people.named} />
        <div className="post-acts">
          <LikeButton count={talk.likesOf("post", post)} on={talk.liked("post", id)} shown={community.showLikes} {...(talk.like === undefined ? {} : { onPress: () => talk.like!("post", post) })} />
          {FOLLOW ? <Btn kind="quiet" icon="bell" aria-pressed={following} onClick={() => follow(!following)}>{t(following ? "pt.following" : "pt.follow")}</Btn> : null}
        </div>
      </article>
      {!ANSWERS ? null : (
        <>
          {best !== undefined && !byHidden(talk.hidden, best) ? (
            <section className="yellow col">
              <h2 className="b" style={{ font: "600 17px/1.4 var(--font-text)", letterSpacing: 0 }}>{t("pt.helpedSays", { name: first })}</h2>
              {helpful.length <= 140 ? <p className="h2" style={{ fontFamily: "var(--font-heading)", fontWeight: 700 }} dir="auto">{helpful}</p> : <p className="p" dir="auto">{helpful}</p>}
              <Byline port={port} person={talk.people.of(best)} size={40} sub={<a href={`#a-${helpfulId!}`} onClick={(e) => { e.preventDefault(); document.getElementById(`a-${helpfulId!}`)?.scrollIntoView({ block: "center" }); }}><Where port={port} at={String(best["created_at"])} /></a>} />
            </section>
          ) : null}
          {number > 0 ? <h2 className="h3">{number === 1 ? t("post.oneAnswer") : t("post.answers", { n: number })}</h2> : <h2 className="h3">{mayAnswer ? t("pt.first") : t("pt.none")}</h2>}
          {answersOut ? <Offline onRetry={() => void newest()} /> : null}
          {answers.more && number > answers.rows.length && answers.rows.length > 0 ? <Btn className="start" onClick={() => { readAnswers(port, id, answers).then(setAnswers, () => setAnswersOut(true)); }}>{t("pt.older", { n: number - answers.rows.length })}</Btn> : null}
          <div className="col" style={{ gap: 32 }}>
            {threads.map((x) => (
              <div key={String(x.top["id"])} className="col" style={{ gap: 18 }}>
                {answer(x.top)}
                {x.under.map((u) => <div key={String(u["id"])} className="tk-under">{answer(u)}</div>)}
              </div>
            ))}
          </div>
          {mayAnswer ? <div className="tk-foot"><AnswerBox {...box} label={t("tk.answerTo", { name: first })} placeholder={t("tk.yourAnswer")} onSent={refresh} /></div> : null}
        </>
      )}
      {editing && own ? (
        <Sheet title={t("pt.edit")} onClose={() => setEditing(false)}>
          <WriteForm port={port} community={community} me={me} spaces={spaces} people={talk.people} spaceId={spaceId} post={mine!} onLater={() => setEditing(false)} onDone={() => { setEditing(false); refresh(); }} />
        </Sheet>
      ) : null}
    </>
  );
  return (
    <WithAside aside={more.length === 0 ? null : (
      <section className="col">
        <h2 className="lab">{t("pt.moreBy", { name: first })}</h2>
        {more.map((r) => <MoreOf key={String(r["id"])} port={port} row={r} space={spaces.find((x) => x.id === spaceOf(r))?.name ?? ""} by={name} />)}
      </section>
    )}>
      {article}
    </WithAside>
  );
}
