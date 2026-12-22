/**
 * Writing a post, or changing one's own. The words are kept on this device from the first letter; what is refused says why,
 * and nothing typed is lost over it.
 */
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import { Note } from "../../../../components/States.tsx";
import { Btn, Chips, Icon, TextField } from "../../../../components/ui.tsx";
import type { Community, Me, Space } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { filesOf, pictureWords, pictureWordsOf, str, type Row } from "../../../../data/core/rows.ts";
import { type Draft, draftKey, keepDraft, readDraft } from "../../../../data/talk/drafts.ts";
import { dropFeed } from "../../../../data/talk/feed.ts";
import { filmOf } from "../../../../data/talk/film.ts";
import { cardsNamed, MOST_NAMES } from "../../../../data/talk/names.ts";
import type { People } from "../../../../data/talk/people.ts";
import { send } from "../../../../data/talk/send.ts";
import { troubleOf, type Trouble } from "../../../../data/talk/trouble.ts";
import { FILE_TYPES, fileProblem, MOST_FILES, MOST_PICTURES, PICTURE_TYPES, pictureProblem } from "../../../../data/talk/upload.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { refreshMe, say, signInThen } from "../../../../state/app.ts";
import { NameList, useNaming } from "./Naming.tsx";
import { Chooser, ShotList } from "./ShotList.tsx";
import { useTrouble } from "./trouble-words.ts";
import { useDraft } from "./useDraft.ts";
import { useSaid } from "./useSaid.ts";
import { useShots } from "./useShots.ts";
import { WordBox } from "./WordBox.tsx";

export const MOST_LETTERS = 10_000;
export interface WriteFormProps {
  port: MemberPort;
  community: Community;
  me: Me;
  spaces: readonly Space[];
  people: People | null;
  /** The space it was opened from. */
  spaceId: string | null;
  /** The post being changed; absent: a new one. */
  post?: Row;
  /** Their first one ever. */
  first?: boolean;
  onDone: (id: string) => void;
  onLater: () => void;
}
/** A space's question field stands only where questions are asked. */
const asks = (s: Space | undefined) => s?.kind === "questions";

export function WriteForm({ port, me, spaces, people, spaceId, post, first = false, onDone, onLater }: WriteFormProps) {
  const { t } = useI18n();
  const words = useTrouble();
  const open = useMemo(() => spaces.filter((s) => s.mayPost), [spaces]);
  const key = draftKey(me.id, post === undefined ? "new" : `edit:${String(post["id"])}`);
  const start = post === undefined ? undefined : { spaceId: String(post["space_id"]), title: str(post["title"]) ?? "", body: str(post["body"]) ?? "", film: str(post["film_link"]) ?? "", files: 0, said: [], tried: null };
  const { draft, change: put, clear, found } = useDraft(key, start);
  // The words keep the space they were begun in, however somebody comes back to them.
  const from = post === undefined && draft.spaceId === null && open.some((x) => x.id === spaceId) ? spaceId : null;
  const change = useCallback((more: Partial<Draft>) => put(from === null ? more : { spaceId: from, ...more }), [put, from]);
  const [lost] = useState(() => (found && post === undefined ? draft.files : 0));
  const door = post === undefined ? "write_post" : "change_post";
  const pictures = useShots(port, door, "pictures", MOST_PICTURES, pictureProblem, post === undefined ? [] : filesOf(post["pictures"]).map((x, i) => ({ ...x, words: pictureWords(post["picture_words"])[i] ?? "" })), draft.said);
  const files = useShots(port, door, "files", MOST_FILES, fileProblem, post === undefined ? [] : filesOf(post["files"]));
  useSaid(pictures, files.shots.length, change);
  const [film, setFilm] = useState(draft.film !== "");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<{ title: string; more: ReactNode; tone: "warn" | "danger" } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const naming = useNaming(box, people, (body) => change({ body }));

  // The space from the address, unless something was begun for another one.
  const at = open.find((s) => s.id === (draft.spaceId ?? spaceId)) ?? (post !== undefined ? spaces.find((s) => s.id === String(post["space_id"])) : draft.spaceId === null && spaceId === null && open.length === 1 ? open[0] : undefined);
  const closed = post === undefined && draft.spaceId !== null && at === undefined ? spaces.find((s) => s.id === draft.spaceId) : undefined;
  const question = asks(at);
  const badFilm = draft.film.trim() !== "" && filmOf(draft.film) === null;
  const empty = draft.title.trim() === "" && draft.body.trim() === "" && pictures.shots.length + files.shots.length === 0 && draft.film.trim() === "";
  const ready = at !== undefined && !empty && !badFilm && pictures.ready && files.ready && !(question && draft.title.trim() === "");

  const fail = (x: Trouble) => {
    if (x.kind === "signin") {
      signInThen("write", at?.id ?? null);
      return;
    }
    if (x.kind === "shut") {
      // The space may have closed, or a pause begun: what is open to them is asked again.
      void refreshMe();
      setTrouble({ tone: "warn", title: t("wr.closed", { space: at?.name ?? "" }), more: t("wr.closedSub") });
    } else if (x.kind === "offline") setTrouble({ tone: "warn", title: t("tk.youOffline"), more: t("wr.offlineSub") });
    else setTrouble({ tone: "danger", title: x.kind === "limit" ? words(x) : t("tk.notSent"), more: x.kind === "limit" ? t("wr.stays") : null });
  };
  const submit = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setTrouble(null);
    const text = (v: string) => (v.trim() === "" ? null : v.trim());
    const [title, body, film_link] = [text(draft.title), text(draft.body), text(draft.film)];
    if (post !== undefined) {
      try {
        await port.change("change_post", String(post["id"]), { title, body, film_link, pictures: pictures.values.length === 0 ? null : pictures.values, picture_words: pictureWordsOf(pictures.words), files: files.values.length === 0 ? null : files.values });
        clear();
        dropFeed(port);
        say(t("wr.changed"));
        onDone(String(post["id"]));
      } catch (error) {
        const x = troubleOf(error, port.now());
        // Its hours may just have run out, or somebody reported it: then it stays as it is.
        if (x.kind === "shut" || x.kind === "gone") setTrouble({ tone: "warn", title: t("wr.tooLate"), more: t("wr.stays") });
        else fail(x);
      }
      setBusy(false);
      return;
    }
    const values: Row = { space_id: at.id, kind: question ? "question" : "post", ...(title === null ? {} : { title }), ...(body === null ? {} : { body }), ...(film_link === null ? {} : { film_link }), ...(pictures.values.length === 0 ? {} : { pictures: pictures.values, picture_words: pictureWordsOf(pictures.words) }), ...(files.values.length === 0 ? {} : { files: files.values }) };
    const sent = await send(port, { key, draft: { ...draft, spaceId: at.id, files: pictures.shots.length + files.shots.length, tried: readDraft(key).tried ?? draft.tried }, door: "write_post", values, mentions: cardsNamed(body ?? "", people?.named ?? [], me.id).map((id) => ({ space_id: at.id, profile_id: id })) });
    setBusy(false);
    if (sent.ok) {
      clear();
      dropFeed(port);
      say(t(sent.before ? "wr.before" : "wr.in"));
      onDone(sent.id);
    } else if (sent.trouble === "elsewhere") setTrouble({ tone: "warn", title: t("wr.elsewhere"), more: t("wr.stays") });
    else fail(sent.trouble);
  };
  const later = () => {
    if (!empty) keepDraft(key, { ...draft, spaceId: at?.id ?? null, files: pictures.shots.length + files.shots.length });
    if (!empty) say(t("wr.kept"));
    onLater();
  };

  return (
    <form
      className="col"
      style={{ gap: 20 }}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {closed !== undefined ? <Note tone="warn" title={t("wr.closed", { space: closed.name })}>{t("wr.closedSub")}</Note> : null}
      {lost > 0 ? <Note icon="image" title={t("wr.found")}>{t("wr.filesLost", { n: lost })}</Note> : null}
      {first ? <p className="mu">{t("wr.first")}</p> : null}
      {post !== undefined ? null : (
        <div className="col" style={{ gap: 8 }}>
          <p className="b" id="wr-where">{t("wr.where")}</p>
          <Chips label={t("wr.where")} value={at?.id ?? ""} onPick={(id) => change({ spaceId: id })} options={open.map((s) => ({ value: s.id, label: <bdi>{s.name}</bdi> }))} />
          {at?.about != null ? <p className="s mu" dir="auto">{at.about}</p> : null}
        </div>
      )}
      <TextField className="tk-title" label={question ? t("wr.question") : t("wr.title")} placeholder={question ? t("wr.oneQuestion") : undefined} dir="auto" maxLength={140} value={draft.title} onChange={(e) => change({ title: e.target.value })} />
      <WordBox
        box={box} label={question ? t("wr.know") : t("wr.text")} rows={5} maxLength={MOST_LETTERS} value={draft.body}
        hint={draft.body.length >= MOST_LETTERS ? t("wr.full") : draft.body.length > MOST_LETTERS - 500 ? t("tk.lettersLeft", { n: MOST_LETTERS - draft.body.length }) : undefined}
        onChange={(e) => { change({ body: e.target.value }); naming.look(); }} onClick={naming.look} onKeyUp={naming.look}
      />
      <NameList port={port} people={people} naming={naming} hint={t("wr.namesHint", { n: MOST_NAMES })} />
      <ShotList port={port} shots={pictures} pictures {...(post === undefined ? {} : { of: { door: "my_posts" as const, rowId: String(post["id"]), column: "pictures" } })} />
      <ShotList port={port} shots={files} pictures={false} />
      {film ? <TextField label={t("wr.film")} type="url" inputMode="url" dir="ltr" maxLength={300} placeholder="https://" hint={t("wr.filmHint")} error={badFilm ? t("wr.filmWrong") : undefined} value={draft.film} onChange={(e) => change({ film: e.target.value })} /> : null}
      <div className="row wrap" style={{ gap: 8 }}>
        <Chooser label={t("wr.picture")} icon="image" accept={PICTURE_TYPES} disabled={pictures.shots.length >= MOST_PICTURES} onFiles={pictures.add} />
        <Chooser label={t("wr.file")} icon="file-text" accept={FILE_TYPES} disabled={files.shots.length >= MOST_FILES} onFiles={files.add} />
        {film ? null : <Btn icon="film" onClick={() => setFilm(true)}>{t("wr.film")}</Btn>}
        <Btn icon="at-sign" onClick={naming.begin}>{t("wr.name")}</Btn>
      </div>
      {trouble === null ? null : <Note tone={trouble.tone} alert title={trouble.title}>{trouble.more ?? undefined}</Note>}
      <div className="row wrap between" style={{ borderTop: "1px solid var(--border-strong)", paddingTop: 20 }}>
        <span className="row wrap">
          <Btn onClick={later}>{t(post === undefined ? "wr.later" : "tk.leaveIt")}</Btn>
          <span className="s mu row" style={{ gap: 6 }}>{empty || post !== undefined ? null : <><Icon name="check" size={16} />{t("wr.keptHere")}</>}</span>
        </span>
        <Btn type="submit" kind="primary" large busy={busy} disabled={!ready}>{t(post === undefined ? "wr.post" : "wr.save")}</Btn>
      </div>
    </form>
  );
}
