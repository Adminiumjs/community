/** A thing in the library, as a line on its shelf. */
import { hrefOf } from "../../../app/address.ts";
import { RowPicture } from "../../../components/Pictures.tsx";
import { Go, Icon, type IconName } from "../../../components/ui.tsx";
import type { MemberPort } from "../../../data/core/port.ts";
import { idOf, str, type Row } from "../../../data/core/rows.ts";
import { filmOf } from "../../../data/talk/film.ts";
import { safeLink } from "../../../data/talk/text.ts";
import { useI18n, type T } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";

const ICON: Record<string, IconName> = { film: "film", film_link: "film", sound: "play", file: "file-text", link: "link", post: "message-square" };
/** The kind in words: "Film on YouTube", "Link to example.com". Never a word the community did not write itself. */
export function kindOf(t: T, item: Row): string {
  switch (item["kind"]) {
    case "film_link": {
      const film = filmOf(str(item["film_link"]));
      return film === null ? t("li.film") : t("li.filmOn", { service: film.service });
    }
    case "film": return t("li.film");
    case "sound": return t("li.sound");
    case "file": return t("li.file");
    case "post": return t("li.post");
    default: return t("li.linkTo", { host: safeLink(str(item["link"]) ?? "")?.host ?? "" });
  }
}
/** The picture the team gave it: decoration beside its title. */
export const ItemPoster = ({ port, item }: { port: MemberPort; item: Row }) => (str(item["picture"]) === null ? null : <RowPicture port={port} file={{ door: "library_items", rowId: String(item["id"]), column: "picture" }} alt="" />);

export function ItemLine({ port, item, large = false }: { port: MemberPort; item: Row; large?: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const id = String(item["id"]);
  const until = str(item["until"]);
  const picture = str(item["picture"]) !== null;
  const post = item["kind"] === "post" ? idOf(item["post_id"]) : null;
  const [view, at] = post === null ? (["item", id] as const) : (["post", post] as const);
  const about = str(item["about"]);
  return (
    <article className={large ? "col" : "tk-line"}>
      {picture ? <div className={large ? "tk-player" : "tk-side"}><ItemPoster port={port} item={item} /></div> : large ? null : <span style={{ paddingTop: 3 }}><Icon name={ICON[String(item["kind"])] ?? "file-text"} size={24} /></span>}
      <div className="grow col" style={{ gap: 2 }}>
        <h3 className={large ? "h2" : "h3"} dir="auto"><Go href={hrefOf(view, at)} onGo={() => go(view, at)} className="plain">{str(item["title"])}</Go></h3>
        <p className="s mu">{kindOf(t, item)}{about !== null && about.length < 40 ? <> · <bdi>{about}</bdi></> : null}</p>
        {until !== null ? <p className="s b">{t("li.until", { day: f.day(until) })}</p> : null}
      </div>
      {post !== null ? <Icon name="chevron-right" /> : null}
    </article>
  );
}
