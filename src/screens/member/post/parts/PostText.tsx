/** A post's own words, pictures, files and film. The same for a reader and for its author's own hidden one. */
import type { MemberPort } from "../../../../data/core/port.ts";
import { filesOf, pictureWords, str, type Row } from "../../../../data/core/rows.ts";
import { isEmptied } from "../../../../data/talk/feed.ts";
import { filmOf } from "../../../../data/talk/film.ts";
import type { Named } from "../../../../data/talk/people.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { FileList } from "./Files.tsx";
import { WholePictures } from "./Pictures.tsx";
import { Player } from "./Player.tsx";
import { Words } from "./Words.tsx";

export function PostText({ port, post, door, by, named }: { port: MemberPort; post: Row; door: "one_post" | "my_posts"; by: string; named: readonly Named[] }) {
  const { t } = useI18n();
  const id = String(post["id"]);
  const body = str(post["body"]);
  const film = filmOf(str(post["film_link"]));
  return (
    <>
      {isEmptied(post) ? <p className="mu">{t("pt.wordsGone")}</p> : null}
      {body !== null ? <Words text={body} named={named} /> : null}
      <WholePictures port={port} door={door} rowId={id} files={filesOf(post["pictures"])} by={by} words={pictureWords(post["picture_words"])} />
      {film !== null ? <Player film={film} title={str(post["title"]) ?? by} /> : null}
      <FileList port={port} door={door} rowId={id} files={filesOf(post["files"])} />
    </>
  );
}
