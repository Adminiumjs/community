/** One thing for the library: a film's address, a file, a link or a post, with a title and, if somebody likes, a picture. */
import { useRef, useState, type ReactNode } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Btn, Chips, Find, Icon, SelectField, TextBox, TextField } from "../../../../components/ui.tsx";
import { filesOf, idOf, num, type Row } from "../../../../data/core/rows.ts";
import {
  ABOUT_MOST, CAPTION_TYPES, eventsOver, FILE_TYPES, FILM_TYPES, findPosts, homeOf, itemDraft, lacks, newItem, readFound, readLibrary, saveItem, saveShelf, SHELF_MOST, SOUND_TYPES, TITLE_MOST, wrongFile,
  type Found, type ItemDraft, type ItemKind, type Lacks, type LibraryNow,
} from "../../../../data/people/library.ts";
import type { NotTaken } from "../../../../data/talk/upload.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { PictureField, useSave } from "../../settings/parts/shared.tsx";
import { KINDS } from "../Library.tsx";

/** What is there of an event, from the event's own page. */
export function Recording({ port, event, onClose }: { port: TeamPort; event: Row; onClose: () => void }) {
  const { t } = useI18n();
  const now = useAsync(() => readLibrary(port), []);
  if (now.status !== "ready") return <Sheet title={t("pe.addRecording")} onClose={onClose}>{now.status === "error" ? <Offline onRetry={now.reload} /> : <Loading />}</Sheet>;
  const near = now.value.shelves.find((s) => s.space?.id === idOf(event["space_id"])) ?? null;
  return <ItemSheet port={port} kind="film_link" item={null} now={now.value} shelfId={near?.id ?? now.value.shelves[0]?.id ?? null} event={event} onClose={onClose} />;
}

const NEW = "new";
const TITLES: Record<ItemKind, MessageKey> = { film: "pe.k.film", film_link: "pe.k.film_link", sound: "pe.k.sound", file: "pe.k.file", link: "pe.k.link", post: "pe.k.post" };
/** `onClose` gets the collection it stands in, or null when nothing was saved. */
export function ItemSheet({ port, kind, item, now, shelfId, event, onClose }: { port: TeamPort; kind: ItemKind; item: Row | null; now: LibraryNow; shelfId: string | null; event: Row | null; onClose: (shelfId: string | null) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const { run, busy, failed } = useSave();
  const [d, setD] = useState<ItemDraft>(() => (item === null ? newItem(kind, event) : itemDraft(item, port.zone())));
  const [shelf, setShelf] = useState(shelfId ?? NEW);
  const [shelfName, setShelfName] = useState("");
  const [spaceId, setSpaceId] = useState(() => (event === null ? homeOf(now.places) : (idOf(event["space_id"]) ?? homeOf(now.places))));
  const [tried, setTried] = useState(false);
  const [going, setGoing] = useState(false);
  const events = useAsync(() => eventsOver(port), []);
  const change = (more: Partial<ItemDraft>) => setD((all) => ({ ...all, ...more }));
  const missing = lacks(d, item);
  const no = (what: Lacks): MessageKey | null => (tried && missing.has(what) ? (`pe.lacks.${what}` as const) : null);
  const error = (what: Lacks) => { const key = no(what); return key === null ? {} : { error: t(key) }; };
  const isOn = item !== null && (item["published_at"] ?? null) !== null;
  const makes = shelf === NEW;
  const save = (publish?: boolean) => {
    setTried(true);
    if (missing.size > 0 || going || (makes && (shelfName.trim() === "" || spaceId === ""))) return;
    void run(async () => {
      const old = now.shelves.find((s) => s.id === shelf);
      const id = makes ? await saveShelf(port, null, { title: shelfName, about: "", spaceId, active: true }, (now.shelves.at(-1)?.position ?? 0) + 1) : shelf;
      // A second press, after the shelf was made and the rest was not, does not make another one.
      if (makes) setShelf(id);
      await saveItem(port, item, { id, spaceId: makes ? spaceId : (old?.space?.id ?? spaceId), last: old?.items.at(-1)?.position ?? 0 }, d, publish);
      return id;
    }, (id) => { tell(t(publish === true ? "pe.published" : "pe.saved")); onClose(id); });
  };
  const file = (column: "file" | "film" | "sound" | "captions", label: MessageKey, types: string) => (
    <FileField port={port} column={column} label={t(label)} types={types} value={d[column] === undefined ? (filesOf(item?.[column])[0] ?? null) : d[column] === null ? null : { id: d[column]!, name: null }} wrong={column === "captions" ? null : no("file")} onBusy={setGoing}
      onPick={(value, name) => change({ [column]: value, ...(d.title === "" && name !== null && column !== "captions" ? { title: name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, TITLE_MOST) } : {}) })} />
  );
  const chosen = events.status === "ready" ? events.value : [];
  const told = d.eventId !== "" && !isOn;
  return (
    <Sheet
      title={item === null ? (event === null ? t(TITLES[d.kind]) : t("pe.addRecording")) : t("pe.editItem")} onClose={() => onClose(null)}
      foot={<>
        <Btn kind="primary" large busy={busy} disabled={going} onClick={() => save(isOn ? undefined : true)}>{t(isOn ? "pe.save" : "pe.publish")}</Btn>
        <Btn large busy={busy} disabled={going} onClick={() => save(isOn ? false : undefined)}>{t(isOn ? "pe.offShelf" : "pe.saveDraft")}</Btn>
      </>}
    >
      {event === null || item !== null ? null : <Chips label={t("pe.whatIsIt")} value={d.kind} onPick={(k) => change({ kind: k })} options={KINDS.filter((k) => k.kind !== "post").map((k) => ({ value: k.kind, label: t(k.label) }))} />}
      {d.kind === "film_link" ? <TextField label={t("pe.filmLink")} type="url" inputMode="url" dir="ltr" placeholder="https://" maxLength={300} value={d.filmLink} onChange={(e) => change({ filmLink: e.target.value })} hint={t("pe.filmLinkHint")} {...error("film")} /> : null}
      {d.kind === "link" ? <TextField label={t("pe.link")} type="url" inputMode="url" dir="ltr" placeholder="https://" maxLength={500} value={d.link} onChange={(e) => change({ link: e.target.value })} {...error("link")} /> : null}
      {d.kind === "file" ? file("file", "pe.theFile", FILE_TYPES) : null}
      {d.kind === "film" ? <>{file("film", "pe.theFilm", FILM_TYPES)}{file("captions", "pe.captions", CAPTION_TYPES)}</> : null}
      {d.kind === "sound" ? file("sound", "pe.theSound", SOUND_TYPES) : null}
      {d.kind === "post" ? <PickPost port={port} now={now} value={d.postId} wrong={no("post")} onPick={(p) => change({ postId: p?.id ?? null, ...(d.title === "" && p !== null ? { title: p.title } : {}) })} /> : null}
      <TextField label={t("pe.title")} value={d.title} maxLength={TITLE_MOST} dir="auto" onChange={(e) => change({ title: e.target.value })} {...error("title")} />
      <TextBox label={t("pe.about")} aside={t("pe.ifYouLike")} value={d.about} maxLength={ABOUT_MOST} rows={2} onChange={(e) => change({ about: e.target.value })} />
      <PictureField port={port} table="library_items" column="picture" label={t("pe.picture")} hint={t("pe.ifYouLike")} value={d.picture === undefined ? (filesOf(item?.["picture"])[0]?.id ?? null) : d.picture} onPick={(picture) => change({ picture })} />
      {item !== null ? null : now.shelves.length === 0 ? null : <SelectField label={t("pe.shelf")} value={shelf} onPick={setShelf} options={[...now.shelves.map((s) => ({ value: s.id, label: s.title })), { value: NEW, label: t("pe.aNewShelf") }]} />}
      {!makes ? null : (
        <div className="rn-pair">
          <TextField label={t("pe.shelfName")} value={shelfName} maxLength={SHELF_MOST} dir="auto" placeholder={t("pe.shelfNameLike")} onChange={(e) => setShelfName(e.target.value)} {...(tried && shelfName.trim() === "" ? { error: t("pe.lacks.shelf") } : {})} />
          <SelectField label={t("pe.space")} value={spaceId} onPick={setSpaceId} options={now.places.filter((p) => p.open).map((p) => ({ value: p.id, label: p.name }))} />
        </div>
      )}
      <div className="rn-pair">
        {d.kind === "post" ? null : <SelectField label={t("pe.recordingOf")} value={d.eventId} onPick={(eventId) => change({ eventId })} options={[{ value: "", label: t("pe.noEvent") }, ...(event === null || chosen.some((e) => e.id === String(event["id"])) ? [] : [{ value: String(event["id"]), label: String(event["title"]) }]), ...chosen.map((e) => ({ value: e.id, label: `${e.title}, ${f.day(e.at)}` }))]} />}
        <TextField label={t("pe.shownUntil")} aside={t("pe.ifYouLike")} type="date" value={d.until} onChange={(e) => change({ until: e.target.value })} />
      </div>
      {told ? <Note icon="mail">{event !== null && (num(event["coming"]) ?? 0) === 0 ? t("pe.recordingNobody") : t("pe.recordingTells")}</Note> : null}
      {failed}
    </Sheet>
  );
}

/** A file handed in when it is chosen. What cannot be taken says why before anything goes up. */
function FileField({ port, column, label, types, value, wrong, onBusy, onPick }: { port: TeamPort; column: "file" | "film" | "sound" | "captions"; label: ReactNode; types: string; value: { id: string; name: string | null } | null; wrong: MessageKey | null; onBusy: (on: boolean) => void; onPick: (value: string | null, name: string | null) => void }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [state, setState] = useState<{ is: "idle" | "busy" } | { is: "failed"; file: File } | { is: "wrong"; why: NotTaken; name: string }>({ is: "idle" });
  const take = async (file: File | undefined) => {
    if (file === undefined) return;
    const why = wrongFile(file, column);
    if (why !== null) return setState({ is: "wrong", why, name: file.name });
    setState({ is: "busy" });
    onBusy(true);
    try {
      onPick(await port.upload("library_items", column, file, file.name), file.name);
      setName(file.name);
      setState({ is: "idle" });
    } catch {
      setState({ is: "failed", file });
    }
    onBusy(false);
  };
  return (
    <div className="col" style={{ gap: 8 }}>
      <p className="b">{label}</p>
      <div className="row wrap" style={{ gap: 12 }}>
        {value === null ? null : <span className="row" style={{ gap: 8, overflowWrap: "anywhere" }}><Icon name="file-text" /><bdi>{name ?? value.name ?? t("pe.fileThere")}</bdi></span>}
        <Btn icon="file-up" busy={state.is === "busy"} onClick={() => input.current?.click()}>{t(value === null ? "pe.chooseFile" : "pe.otherFile")}</Btn>
        <input ref={input} type="file" accept={types} hidden aria-hidden="true" tabIndex={-1} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {state.is === "busy" ? <p className="s mu" role="status">{t("pe.uploading")}</p> : null}
      {state.is === "failed" ? <Note tone="warn" icon="wifi-off" alert title={t("pe.uploadStopped")} action={<Btn onClick={() => void take(state.file)}>{t("common.tryAgain")}</Btn>}>{t("pe.uploadStoppedSub")}</Note> : null}
      {state.is === "wrong" ? <Note tone="danger" icon="file-text" alert title={state.why.why === "large" ? t("pe.fileLarge", { mb: state.why.mb }) : t("pe.fileKind", { name: state.name })}>{t("pe.fileRule", { types: types.replaceAll(".", "").replaceAll(",", ", ").toUpperCase(), mb: column === "file" ? 25 : column === "captions" ? 5 : 100 })}</Note> : null}
      {wrong !== null && state.is === "idle" ? <p className="s b danger" role="alert">{t(wrong)}</p> : null}
    </div>
  );
}
function PickPost({ port, now, value, wrong, onPick }: { port: TeamPort; now: LibraryNow; value: string | null; wrong: MessageKey | null; onPick: (p: Found | null) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [typed, setTyped] = useState("");
  const held = useAsync(() => (value === null ? Promise.resolve(null) : readFound(port, value)), [value]);
  const hits = useAsync(() => findPosts(port, typed), [typed]);
  const where = (p: Found) => `${now.places.find((s) => s.id === p.spaceId)?.name ?? ""} · ${f.day(p.at)}`;
  if (value !== null)
    return <div className="col" style={{ gap: 6 }}><p className="b">{t("pe.thePost")}</p><div className="row wrap between"><span>{held.status !== "ready" ? null : held.value === null ? t("pe.postGone") : <><span dir="auto">{held.value.title}</span><br /><span className="s mu">{where(held.value)}</span></>}</span><Btn onClick={() => onPick(null)}>{t("pe.otherPost")}</Btn></div><p className="s mu">{t("pe.postGate")}</p></div>;
  return (
    <div className="col" style={{ gap: 6 }}>
      <Find label={t("pe.findPost")} value={typed} onChange={setTyped} />
      <ul className="rn-people">{(hits.status === "ready" ? hits.value : []).map((p) => <li key={p.id}><Btn kind="quiet" onClick={() => onPick(p)}><span style={{ textAlign: "start" }}><span className="clamp1" dir="auto">{p.title}</span><span className="s mu" style={{ fontWeight: 400 }}>{where(p)}</span></span></Btn></li>)}</ul>
      {hits.status === "ready" && hits.value.length === 0 ? <p className="mu">{t("pe.noPost")}</p> : null}
      {wrong !== null ? <p className="s b danger" role="alert">{t(wrong)}</p> : null}
    </div>
  );
}
