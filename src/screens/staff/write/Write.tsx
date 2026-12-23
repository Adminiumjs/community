/** Writing to members: a post in any space, with a mail to everybody there if the team wants, and what was written before. */
import { useEffect, useMemo, useState } from "react";

import type { TeamScreenProps } from "../../../app/screens.ts";
import { Nothing, Note } from "../../../components/States.tsx";
import { Btn, Check, Go, SelectField, Switch, Tag, TextBox, TextField } from "../../../components/ui.tsx";
import { teamHref } from "../../../app/address.ts";
import type { Door, MemberPort } from "../../../data/core/port.ts";
import { filesOf, pictureWords } from "../../../data/core/rows.ts";
import { NoCard } from "../../../data/people/threads.ts";
import { refusedBy } from "../../../data/people/ask.ts";
import { changePost, pinPost, POSTS_PAGE, readTeamPosts, takeBackPost, TEXT_MOST, TITLE_MOST, writePost, type PostDraft, type TeamPost } from "../../../data/people/posts.ts";
import { countHears, readPlaces, type Place } from "../../../data/people/spaces.ts";
import { keep, readKept } from "../../../data/talk/drafts.ts";
import { filmOf } from "../../../data/talk/film.ts";
import { FILE_TYPES, FILES, MOST_FILES, MOST_PICTURES, PICTURE_TYPES, PICTURES } from "../../../data/talk/upload.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { goTeam, tell } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { Chooser, ShotList } from "../../member/post/parts/ShotList.tsx";
import { useShots } from "../../member/post/parts/useShots.ts";
import "../../member/post/parts/talk.css";
import { useWhoSees } from "../events/Events.tsx";
import { useMoment } from "../member/shared.tsx";
import { Ask, Read, useSave } from "../settings/parts/shared.tsx";

export default function Write({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<TeamPost | null>(null);
  const [round, setRound] = useState(0);
  return (
    <Page title={t("team.write")}>
      <Read read={() => readPlaces(port)}>
        {(places) => (places.every((p) => !p.open) ? <Nothing title={t("pe.wr.noSpace")} action={<Go className="btn btn-p" href={teamHref("spaces")} onGo={() => goTeam("spaces")}>{t("team.spaces")}</Go>}>{t("pe.wr.noSpaceSub")}</Nothing> : (
          <div className="rn-two">
            <Form key={`${editing?.id ?? "new"}:${rest ?? ""}:${String(round)}`} port={port} places={places} spaceId={rest} post={editing} onDone={() => { setEditing(null); setRound(round + 1); }} />
            <Written port={port} places={places} editing={editing?.id ?? null} onEdit={(p) => { setEditing(p); document.getElementById("main")?.scrollIntoView(); }} />
          </div>
        ))}
      </Read>
    </Page>
  );
}
/** The pictures' own parts speak to a member's port; here the same two questions go to the team's. */
const forShots = (port: TeamPort): MemberPort =>
  ({
    upload: (_: Door, column: string, file: Blob, name: string) => port.upload("posts", column, file, name),
    // Whoever asked gives the address back when it is done with it, and the team's port keeps its own.
    file: async (_: Door, _row: string, _column: string, id: string) => {
      const url = await port.file(id);
      return url.startsWith("blob:") ? URL.createObjectURL(await (await fetch(url)).blob()) : url;
    },
  }) as unknown as MemberPort;

interface Kept { spaceId: string; title: string; body: string }
function Form({ port, places, spaceId, post, onDone }: { port: TeamPort; places: Place[]; spaceId: string | null; post: TeamPost | null; onDone: () => void }) {
  const { t } = useI18n();
  const who = useWhoSees();
  const { run, busy, failed } = useSave();
  const key = `community.team.post.${port.me().id ?? ""}`;
  const [kept] = useState<Kept | null>(() => { try { return post === null ? (JSON.parse(readKept(key) ?? "null") as Kept | null) : null; } catch { return null; } });
  const open = places.filter((p) => p.open);
  const home = (open.find((p) => p.kind === "announcements") ?? open[0])?.id ?? "";
  const [at, setAt] = useState(post?.spaceId ?? (open.some((p) => p.id === spaceId) ? spaceId! : open.some((p) => p.id === kept?.spaceId) ? kept!.spaceId : home));
  const [title, setTitle] = useState(post?.title ?? kept?.title ?? "");
  const [body, setBody] = useState(post?.body ?? kept?.body ?? "");
  const [film, setFilm] = useState(post?.film ?? "");
  const [filmOpen, setFilmOpen] = useState((post?.film ?? "") !== "");
  const [question, setQuestion] = useState(post?.question ?? null);
  const [pinned, setPinned] = useState(post?.pinned ?? false);
  const [mail, setMail] = useState(false);
  const [noCard, setNoCard] = useState(false);
  const shotPort = useMemo(() => forShots(port), [port]);
  const pictures = useShots(shotPort, "write_post", "pictures", MOST_PICTURES, PICTURES, post === null ? [] : filesOf(post.row["pictures"]).map((x, i) => ({ ...x, words: pictureWords(post.row["picture_words"])[i] ?? "" })));
  const files = useShots(shotPort, "write_post", "files", MOST_FILES, FILES, post === null ? [] : filesOf(post.row["files"]));
  useEffect(() => { if (post === null) keep(key, title.trim() === "" && body.trim() === "" ? null : JSON.stringify({ spaceId: at, title, body } satisfies Kept)); }, [post, key, at, title, body]);
  const space = places.find((p) => p.id === at) ?? null;
  const hears = useAsync(async () => (post !== null || at === "" ? { at, n: 0 as number | null } : { at, n: await countHears(port, at) }), [at, post === null]);
  // Not the number of the space chosen before.
  const counted = hears.status === "ready" && hears.value.at === at;
  const n = counted ? hears.value.n : null;
  const asks = question ?? space?.kind === "questions";
  const badFilm = film.trim() !== "" && filmOf(film) === null;
  const empty = title.trim() === "" && body.trim() === "" && pictures.shots.length + files.shots.length === 0 && film.trim() === "";
  const ready = at !== "" && !empty && !badFilm && pictures.ready && files.ready && !(asks && title.trim() === "");
  const tells = mail && n !== null && n > 0;
  const submit = () => {
    if (!ready) return;
    setNoCard(false);
    const d: PostDraft = { spaceId: at, question: asks, title, body, film, pinned, pictures: pictures.values, words: pictures.words, files: files.values };
    void run(async () => {
      try {
        if (post === null) await writePost(port, d, tells);
        else await changePost(port, post, d);
        return true;
      } catch (error) {
        if (!(error instanceof NoCard)) throw error;
        setNoCard(true);
        return false;
      }
    }, (done) => {
      if (!done) return;
      if (post === null) keep(key, null);
      tell(t(post !== null ? "pe.saved" : tells ? "pe.mailsGo" : "pe.postIsIn"));
      onDone();
    });
  };
  return (
    <form className="rn-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {post === null ? null : <Note icon="pencil" action={<Btn onClick={onDone}>{t("pe.leaveIt")}</Btn>}>{t("pe.wr.changing")}</Note>}
      <SelectField label={t("pe.wr.where")} value={at} disabled={post !== null} onPick={setAt} options={places.filter((p) => p.open || p.id === at).map((p) => ({ value: p.id, label: p.name }))} hint={space === null ? undefined : space.access === "all" ? t("pe.seesAll") : t("pe.seesSome", { who: who(space) })} />
      {post !== null ? null : <Check checked={asks} onChange={setQuestion} label={t("pe.wr.question")} sub={t("pe.wr.questionSub")} />}
      <TextField className="tk-title" label={asks ? t("pe.wr.theQuestion") : t("pe.title")} {...(asks ? {} : { aside: t("pe.ifYouLike") })} value={title} maxLength={TITLE_MOST} dir="auto" onChange={(e) => setTitle(e.target.value)} />
      <TextBox className="pe-tall" label={t("pe.text")} value={body} maxLength={TEXT_MOST} rows={6} onChange={(e) => setBody(e.target.value)} />
      <ShotList port={shotPort} shots={pictures} pictures {...(post === null ? {} : { of: { door: "my_posts" as const, rowId: post.id, column: "pictures" } })} />
      <ShotList port={shotPort} shots={files} pictures={false} />
      {filmOpen ? <TextField label={t("pe.filmLink")} type="url" inputMode="url" dir="ltr" placeholder="https://" maxLength={300} value={film} onChange={(e) => setFilm(e.target.value)} {...(badFilm ? { error: t("pe.lacks.film") } : {})} /> : null}
      <div className="row wrap" style={{ gap: 8 }}>
        <Chooser label={t("wr.picture")} icon="image" accept={PICTURE_TYPES} disabled={pictures.shots.length >= MOST_PICTURES} onFiles={pictures.add} />
        <Chooser label={t("wr.file")} icon="file-text" accept={FILE_TYPES} disabled={files.shots.length >= MOST_FILES} onFiles={files.add} />
        {filmOpen ? null : <Btn icon="film" onClick={() => setFilmOpen(true)}>{t("wr.film")}</Btn>}
      </div>
      <Switch checked={pinned} onChange={setPinned} label={t("pe.wr.pin")} sub={t("pe.wr.pinSub")} />
      {post !== null ? null : <Switch checked={tells} disabled={n === null || n === 0} onChange={setMail} label={t("pe.wr.mail")} sub={!counted ? t(hears.status === "error" ? "state.notSent" : "common.loading") : n === null ? t("pe.mailsOff") : n === 0 ? t("pe.mailsNobody") : `${t(n === 1 ? "pe.wr.mailOne" : "pe.wr.mailMany", { n })} ${t("pe.noWayBack")}`} />}
      {failed}
      {noCard ? <Note tone="warn" icon="user-round" alert>{t("pe.needCard")}</Note> : null}
      <div className="rn-foot"><Btn type="submit" kind="primary" large busy={busy} disabled={!ready}>{post !== null ? t("pe.save") : tells ? t(n === 1 ? "pe.wr.postMailOne" : "pe.wr.postMail", { n: n ?? 0 }) : t("pe.wr.post")}</Btn></div>
    </form>
  );
}

function Written({ port, places, editing, onEdit }: { port: TeamPort; places: Place[]; editing: string | null; onEdit: (p: TeamPost) => void }) {
  const { t } = useI18n();
  const when = useMoment(port);
  const { run, busy, failed } = useSave();
  const [most, setMost] = useState(POSTS_PAGE);
  const [gone, setGone] = useState<TeamPost | null>(null);
  const [held, setHeld] = useState(false);
  return (
    <section className="pe-block" style={{ minWidth: 0 }}>
      <h2>{t("pe.wr.before")}</h2>
      <Read read={() => readTeamPosts(port, null, most)} on={[most]}>
        {({ posts, total }) => (posts.length === 0 ? <p className="mu">{t("pe.wr.nothing")}</p> : (
          <>
            <ul>
              {posts.map((p) => (
                <li key={p.id} {...(p.id === editing ? { "aria-current": "true" as const } : {})}>
                  <p className="b clamp1"><bdi>{p.title === "" ? p.body : p.title}</bdi></p>
                  <p className="s mu">{places.find((s) => s.id === p.spaceId)?.name ?? ""} · {when(p.at)}{p.by === null ? "" : ` · ${p.by}`}{p.told ? ` · ${t("pe.wr.told")}` : ""}{p.pinned ? <> <Tag>{t("pe.wr.pinned")}</Tag></> : null}</p>
                  {p.mine ? <div className="row wrap" style={{ gap: 4 }}><Btn kind="quiet" onClick={() => onEdit(p)} aria-label={t("pe.editNamed", { title: p.title || p.body.slice(0, 60) })}>{t("pe.edit")}</Btn><Btn kind="quiet" busy={busy} onClick={() => void run(() => pinPost(port, p.id, !p.pinned))}>{t(p.pinned ? "pe.wr.unpin" : "pe.wr.pinIt")}</Btn><Btn kind="quiet" onClick={() => { setHeld(false); setGone(p); }}>{t("pe.wr.takeBack")}</Btn></div> : null}
                </li>
              ))}
            </ul>
            {failed}
            {total > posts.length ? <Btn className="start" onClick={() => setMost(most + POSTS_PAGE)}>{t("pe.more")}</Btn> : null}
          </>
        ))}
      </Read>
      {gone === null ? null : <Ask title={t("pe.wr.backTitle")} label={t("pe.wr.takeBack")} danger busy={busy} failed={held ? <Note tone="warn" icon="flag" alert>{t("pe.wr.reported")}</Note> : failed} onClose={() => setGone(null)} onDo={() => void run(() => takeBackPost(port, gone.id).then(() => true, (error: unknown) => { if (refusedBy(error)) return false; throw error; }), (done) => { setHeld(!done); if (done) { setGone(null); tell(t("pe.wr.isBack")); } })}><p>{t(gone.told ? "pe.wr.backTold" : "pe.wr.backSub")}</p></Ask>}
    </section>
  );
}
