/** Somebody's page: what they chose to say, and what they wrote where the reader may read. */
import { useCallback, useMemo, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import { ReportSheet } from "../../../app/pieces.tsx";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { PersonPicture } from "../../../components/people.tsx";
import { Loading, Note, Nothing, Offline } from "../../../components/States.tsx";
import { Back, Btn, Icon, Tag } from "../../../components/ui.tsx";
import type { Person } from "../../../data/core/cards.ts";
import { idOf, num, str, type Row } from "../../../data/core/rows.ts";
import { ofPerson, readMyCard } from "../../../data/talk/members.ts";
import { wholeList } from "../../../data/talk/people.ts";
import { safeLink } from "../../../data/talk/text.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go, say } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { Posts } from "../post/parts/Posts.tsx";
import { SureSheet } from "../post/parts/PostMenu.tsx";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { useFeed } from "../post/parts/useFeed.ts";
import { useTalk } from "../post/parts/useTalk.ts";
import { WebLink, Words } from "../post/parts/Words.tsx";
import { EditCard } from "./EditCard.tsx";
import "../post/parts/talk.css";

const NOBODY = new Map<string, string>();
export default function Card({ port, community, me, spaces, rest }: MemberScreenProps) {
  const { t } = useI18n();
  const words = useTrouble();
  const id = rest ?? "";
  const { talk, failed, reload } = useTalk(port, me);
  const own = me?.card?.id === id;
  const read = useAsync(async () => {
    if (own) return { row: null, listed: null, mine: await readMyCard(port) };
    const row = await port.one("cards", id);
    if (row === null) return null;
    // About, place and link come out only of the list, for somebody who is in it.
    const listed = (await port.one("member_list", id).catch(() => null)) ?? (await wholeList(port, "member_list", 49, 4)).find((r) => String(r["id"]) === id) ?? null;
    return { row, listed, mine: null };
  }, [port, id, own]);
  const personId = own ? (me?.id ?? "") : (idOf(read.status === "ready" ? read.value?.row?.["person_id"] : null) ?? "");
  const theirs = useCallback((r: Row) => ofPerson(r, personId), [personId]);
  // What somebody hid from their view stands here all the same: they opened this page.
  const feed = useFeed(port, spaces, NOBODY, useMemo(() => ({ keep: theirs, n: 5, poll: false }), [theirs]));
  const [sheet, setSheet] = useState<"hide" | "report" | "edit" | null>(null);
  const back = <Back href={hrefOf("members")} onGo={() => go("members")}>{t("nav.members")}</Back>;
  if (read.status === "error" || failed) return <><h1 className="vh">{t("nav.members")}</h1><Offline onRetry={() => { read.reload(); reload(); }} /></>;
  if (read.status === "loading" || talk === null || me === null) return <><h1 className="vh">{t("nav.members")}</h1><Loading /></>;
  if (read.value === null || (own && read.value.mine === null))
    return (
      <div className="m-main narrow">
        {back}
        <h1 className="h1">{t("mb.left")}</h1>
        <Nothing title={t("mb.leftSub")} action={<Btn onClick={() => go("members")}>{t("nav.members")}</Btn>} />
      </div>
    );
  const { mine, listed, row } = read.value;
  const said = mine !== null ? { place: mine.place, about: mine.about, askMe: mine.askMe, link: mine.link } : { place: str(listed?.["place"]) ?? "", about: str(listed?.["about"]) ?? "", askMe: str(listed?.["ask_me"]) ?? "", link: str(listed?.["link"]) ?? "" };
  const name = mine !== null ? mine.name : str(row!["name"]);
  const picture = mine !== null ? mine.picture : str(row!["picture"]);
  const person: Person = { cardId: id, name, team: false, picture: picture === null ? null : { cardId: id }, helped: 0 };
  const helped = num(row?.["helped"]) ?? talk.people.byCard(id)?.helped ?? 0;
  const link = safeLink(said.link);
  const first = (name ?? t("person.former")).split(" ")[0]!;
  const isHidden = talk.hidden.has(personId);
  const turn = async (how: "hide" | "show") => {
    try {
      await talk[how](personId);
      say(t(how === "hide" ? "pt.hidden" : "mb.shownAgain", { name: first }));
      setSheet(null);
    } catch (error) {
      say(words(troubleOf(error, port.now())));
    }
  };
  return (
    <div className="m-main">
      {back}
      {own ? <p className="note"><span className="b">{t(mine!.state === "shown" ? "mb.others" : "mb.emptied")}</span></p> : null}
      <div className="tk-card">
        <div className="tk-face"><PersonPicture port={port} person={person} size={132} /></div>
        <header className="col" style={{ gap: 8 }}>
          <h1 className="h1"><bdi>{name ?? t("mb.member")}</bdi></h1>
          {said.place !== "" ? <p className="mu" dir="auto">{said.place}</p> : null}
          {own && !mine!.listed ? <span><Tag>{t("mb.notInList")}</Tag></span> : null}
        </header>
        <div className="col" style={{ gap: 16 }}>
      {name === null ? <p className="mu">{t("mb.nothingWritten")}</p> : null}
      {said.about !== "" ? <div className="tk-about"><Words text={said.about} /></div> : null}
      {said.askMe !== "" ? <p dir="auto"><b>{t("mb.askAbout")}</b> {said.askMe}</p> : null}
      {helped > 0 ? <p className="mu">{helped === 1 ? t("mb.helpedOne") : t("mb.helped", { n: helped })}</p> : null}
      {link !== null ? <p><WebLink href={link.href}><bdi>{link.host}</bdi> <Icon name="external-link" size={18} /></WebLink></p> : null}
      {isHidden ? <Note icon="eye-off" title={t("mb.isHidden", { name: first })} action={<Btn onClick={() => void turn("show")}>{t("mb.showAgain")}</Btn>} /> : null}
      <div className="row wrap">
        {own ? <Btn kind="primary" icon="pencil" onClick={() => setSheet("edit")}>{t("pt.edit")}</Btn> : (
          <>
            {isHidden ? null : <Btn icon="eye-off" onClick={() => setSheet("hide")}>{t("mb.hide")}</Btn>}
            <Btn icon="flag" onClick={() => setSheet("report")}>{t("mb.report")}</Btn>
          </>
        )}
      </div>
        </div>
      </div>
      {feed.rows.length > 0 ? (
        <section className="col">
          <h2 className="h2">{t(own ? "mb.youWrote" : "mb.wrote", { name: first })}</h2>
          <div className="tk-wrote"><Posts port={port} talk={talk} spaces={spaces} community={community} rows={feed.rows} large={false} /></div>
          {feed.more ? <Btn className="tk-mid" busy={feed.busy} onClick={feed.older}>{t("tk.older")}</Btn> : null}
        </section>
      ) : null}
      {sheet === "hide" ? <SureSheet title={t("pt.hideSure", { name: first })} body={t("pt.hideSub")} yes={t("pt.hideYes", { name: first })} no={t("pt.hideNo")} onClose={() => setSheet(null)} onYes={() => turn("hide")} /> : null}
      {sheet === "report" ? <ReportSheet port={port} about={{ target: "card", id, spaceId: spaces.find((s) => s.kind === "members")?.id ?? "" }} onClose={(ref) => { setSheet(null); if (ref !== null) say(t("pt.reported")); }} /> : null}
      {sheet === "edit" && mine !== null ? <EditCard port={port} card={mine} onClose={(changed) => { setSheet(null); if (changed) { read.reload(); reload(); } }} /> : null}
    </div>
  );
}
