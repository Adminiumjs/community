/** One thing of the library: a film to watch, a sheet to load, a link, and what belongs to it. */
import { hrefOf } from "../../../app/address.ts";
import { ANSWERS, OWN_FILMS } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { useFile } from "../../../components/Pictures.tsx";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Back, Btn, Go, Icon, type IconName } from "../../../components/ui.tsx";
import { idOf, str, type Row } from "../../../data/core/rows.ts";
import { filmOf } from "../../../data/talk/film.ts";
import { opens, readLibrary } from "../../../data/talk/library.ts";
import { safeLink } from "../../../data/talk/text.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useDownload } from "../post/parts/Files.tsx";
import { MayBeIn } from "../post/parts/MayBeIn.tsx";
import { Player } from "../post/parts/Player.tsx";
import { WebLink, Words } from "../post/parts/Words.tsx";
import { OwnFilm } from "./OwnFilm.tsx";
import { ItemLine, ItemPoster, kindOf } from "./pieces.tsx";
import "../post/parts/talk.css";

const LineTo = ({ icon, view, at, words }: { icon: IconName; view: "post" | "event" | "write"; at: string; words: string }) => (
  <Go href={hrefOf(view, at)} onGo={() => go(view, at)} className="plain tk-line b" >
    <Icon name={icon} size={24} /><span className="grow">{words}</span><Icon name="arrow-right" />
  </Go>
);
export default function Item({ port, me, spaces, rest }: MemberScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const id = rest ?? "";
  const read = useAsync(async () => {
    const item = await port.one("library_items", id);
    if (item === null) return null;
    // What else is of the same evening.
    const eventId = idOf(item["event_id"]);
    const others = eventId === null ? [] : (await readLibrary(port)).items.filter((i) => idOf(i["event_id"]) === eventId && String(i["id"]) !== id);
    return { item, others };
  }, [port, id]);
  const { busy, load } = useDownload(port);
  const item: Row | null = read.status === "ready" ? (read.value?.item ?? null) : null;
  const poster = useFile(port, item !== null && str(item["picture"]) !== null ? { door: "library_items", rowId: id, column: "picture" } : null);
  const back = <Back href={hrefOf("library")} onGo={() => go("library")}>{t("nav.library")}</Back>;
  if (read.status === "loading") return <><h1 className="vh">{t("nav.library")}</h1><Loading /></>;
  if (read.status === "error") return <><h1 className="vh">{t("nav.library")}</h1><Offline onRetry={read.reload} /></>;
  if (item === null || me === null || !opens(item))
    return (
      <div className="m-main narrow">
        {back}
        <h1 className="h1">{t("li.gone")}</h1>
        <Nothing title={t("li.goneSub")} action={<Btn onClick={() => go("library")}>{t("nav.library")}</Btn>} />
        <MayBeIn spaces={spaces} />
      </div>
    );
  const title = str(item["title"]) ?? "";
  const kind = item["kind"];
  const film = kind === "film_link" ? filmOf(str(item["film_link"])) : null;
  const link = kind === "link" ? safeLink(str(item["link"]) ?? "") : kind === "film_link" && film === null ? safeLink(str(item["film_link"]) ?? "") : null;
  const eventId = idOf(item["event_id"]);
  const postId = idOf(item["post_id"]);
  const talk = ANSWERS ? spaces.find((s) => s.kind === "questions" && s.mayPost) : undefined;
  const about = str(item["about"]);
  // "58:20", "2.1 MB": a word about it, not a text.
  const short = about !== null && about.length < 40;
  const until = str(item["until"]);
  const others = read.value?.others ?? [];
  const belongs = others.length > 0 || eventId !== null || postId !== null || talk !== undefined;
  const isOwn = kind === "film" || kind === "sound";
  return (
    <div className="m-main tk-wide">
      {back}
      {film !== null ? <div className="tk-edge"><Player film={film} title={title} poster={<ItemPoster port={port} item={item} />} /></div> : null}
      {isOwn && OWN_FILMS ? <OwnFilm port={port} me={me.id} item={item} poster={poster} /> : null}
      {!isOwn && film === null && poster !== null ? <div className="tk-whole tk-edge"><img src={poster} alt="" /></div> : null}
      <div className={belongs ? "tk-item" : "m-main"}>
      <div className="m-main">
      <header className="col" style={{ gap: 6 }}>
        <h1 className="h1" dir="auto">{title}</h1>
        <p className="mu">{kindOf(t, item)}{short ? <> · <bdi>{about}</bdi></> : null}{str(item["published_at"]) !== null ? ` · ${f.date(String(item["published_at"]))}` : ""}</p>
        {until !== null ? <p className="b">{t("li.until", { day: f.day(until) })}</p> : null}
      </header>
      {about !== null && !short ? <Words text={about} /> : null}
      {isOwn && OWN_FILMS ? <p className="s mu">{t("li.place")}</p> : null}
      {kind === "file" ? <Btn kind="primary" className="start" icon="download" busy={busy} onClick={() => load({ door: "library_items", rowId: id, column: "file" }, title)}>{t("li.load")}</Btn> : null}
      {link !== null ? <p><WebLink href={link.href} className="btn btn-p"><Icon name="external-link" size={18} /><span>{t("li.open", { host: link.host })}</span></WebLink></p> : null}
      </div>
      {belongs ? (
        <section className="col">
          <h2 className="h3">{t("li.belongs")}</h2>
          <div>
            {others.map((i) => <ItemLine key={String(i["id"])} port={port} item={i} />)}
            {postId !== null ? <LineTo icon="message-square" view="post" at={postId} words={t("li.thePost")} /> : null}
            {eventId !== null ? <LineTo icon="calendar-days" view="event" at={eventId} words={t("li.evening")} /> : null}
            {talk !== undefined ? <LineTo icon="message-square" view="write" at={talk.id} words={t("li.talk", { space: talk.name })} /> : null}
          </div>
        </section>
      ) : null}
      </div>
    </div>
  );
}
