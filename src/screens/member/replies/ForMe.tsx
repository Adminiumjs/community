/** One thing that is there for somebody by name, as a line that leads to it. */
import { hrefOf } from "../../../app/address.ts";
import { PersonPicture } from "../../../components/people.tsx";
import { Btn, Go, Icon } from "../../../components/ui.tsx";
import type { Space } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { str } from "../../../data/core/rows.ts";
import { firstWords, type Folded, type ForMe } from "../../../data/talk/news.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { agoText } from "../../../i18n/ago.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import type { Talk } from "../post/parts/useTalk.ts";
import { useState } from "react";

const SAID: Record<ForMe["kind"], MessageKey> = { question: "fm.question", answer: "fm.answer", mention: "fm.mention" };
export function ForMeLine({ port, item, talk, spaces }: { port: MemberPort; item: ForMe; talk: Talk; spaces: readonly Space[] }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const space = spaces.find((s) => s.id === item.spaceId && s.lacks === null)?.name ?? "";
  const when = <bdi className="num">{agoText(locale, f, item.at, port.now())}</bdi>;
  if (item.postId === null)
    return <div className="tk-line"><Icon name="at-sign" size={24} /><div className="grow"><p>{t("fm.gone")}</p><p className="s mu"><bdi>{space}</bdi> · {when}</p></div></div>;
  const by = item.row === null ? null : talk.people.of(item.row);
  const name = by?.name ?? t(by?.team === true ? "person.team" : "fm.somebody");
  const [before = "", after = ""] = t(item.kind === "question" && item.post?.["kind"] === "question" ? "fm.yourQuestion" : SAID[item.kind], { name: "\n", space }).split("\n");
  const title = str(item.post?.["title"]);
  return (
    <Go href={hrefOf("post", item.postId)} onGo={() => go("post", item.postId)} className="plain tk-line">
      {by === null ? <Icon name="at-sign" size={24} /> : <PersonPicture port={port} person={by} size={44} />}
      <span className="grow" style={{ display: "block" }}>
        <span style={{ display: "block" }}>{before}<b><bdi>{name}</bdi></b>{after}</span>
        {item.row !== null ? <span className="tk-quote" dir="auto">{t("common.quote", { words: firstWords(item.row) })}</span> : null}
        <span className="s mu" style={{ display: "block" }}><bdi>{item.kind === "question" && title !== null ? title : space}</bdi> · {when}</span>
      </span>
    </Go>
  );
}
export function ForMeList({ port, list, talk, spaces }: { port: MemberPort; list: readonly Folded[]; talk: Talk; spaces: readonly Space[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  return (
    <div>
      {list.map((x) => {
        if (x.kind === "one") return <ForMeLine key={x.item.id} port={port} item={x.item} talk={talk} spaces={spaces} />;
        if (open.has(x.postId)) return x.items.map((i) => <ForMeLine key={i.id} port={port} item={i} talk={talk} spaces={spaces} />);
        return (
          <div key={`many-${x.postId}`} className="tk-line">
            <div className="grow col" style={{ gap: 8 }}>
              <p className="b"><Go href={hrefOf("post", x.postId)} onGo={() => go("post", x.postId)} className="plain">{t("fm.many", { n: x.items.length })}</Go></p>
              <p dir="auto">{firstWords(x.items[0]!.post, 90)}</p>
              <span className="row wrap" style={{ gap: 6 }}>{x.items.slice(0, 8).map((i) => (i.row === null ? null : <PersonPicture key={i.id} port={port} person={talk.people.of(i.row)} size={32} />))}</span>
              <Btn className="start" onClick={() => setOpen(new Set([...open, x.postId]))}>{t("fm.each")}</Btn>
            </div>
          </div>
        );
      })}
    </div>
  );
}
