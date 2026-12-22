/** The library: shelves of what was filmed, what to print, and the best of the talk. */
import { useMemo, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import { ANSWERS } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Find, Go } from "../../../components/ui.tsx";
import type { Me, Space } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { idOf, str, type Row } from "../../../data/core/rows.ts";
import { clock, itemsSaying, readLibrary, readPlaces, type Shelf } from "../../../data/talk/library.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { LackPanel } from "../post/parts/Lack.tsx";
import { ItemLine, ItemPoster } from "./pieces.tsx";
import "../post/parts/talk.css";

const ON_A_SHELF = 5;
/** Fewer things than this are looked over faster than searched. */
const SEARCHED = 8;
function OneShelf({ port, shelf }: { port: MemberPort; shelf: Shelf }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const items = all || shelf.items.length <= ON_A_SHELF + 1 ? shelf.items : shelf.items.slice(0, ON_A_SHELF);
  return (
    <section>
      <h2 className="h2" style={{ marginBottom: 10 }} dir="auto">{shelf.title}</h2>
      {shelf.about !== null ? <p className="mu" style={{ marginBottom: 10 }} dir="auto">{shelf.about}</p> : null}
      {items.map((i) => <ItemLine key={String(i["id"])} port={port} item={i} />)}
      {items.length < shelf.items.length ? <Btn onClick={() => setAll(true)} aria-label={t("li.showAllOf", { n: shelf.items.length, shelf: shelf.title })}>{t("li.showAll", { n: shelf.items.length })}</Btn> : null}
    </section>
  );
}
/** Where somebody stopped in a film, on this device. */
function GoOn({ port, me, items }: { port: MemberPort; me: Me; items: readonly Row[] }) {
  const { t } = useI18n();
  const place = readPlaces(me.id).find((p) => items.some((i) => String(i["id"]) === p.itemId));
  const item = items.find((i) => String(i["id"]) === place?.itemId);
  if (place === undefined || item === undefined) return null;
  return (
    <section className="yellow row" style={{ gap: 16 }}>
      {str(item["picture"]) !== null ? <div className="tk-side"><ItemPoster port={port} item={item} /></div> : null}
      <div className="grow">
        <h2 className="s b">{t("li.goOn")}</h2>
        <p className="h3" style={{ fontFamily: "var(--font-heading)", fontWeight: 700 }}><Go href={hrefOf("item", place.itemId)} onGo={() => go("item", place.itemId)} className="plain">{str(item["title"])}</Go></p>
        <p className="num">{t("li.at", { time: clock(place.at) })}</p>
      </div>
    </section>
  );
}
export function Shelves({ port, me, spaceId, spaces }: { port: MemberPort; me: Me | null; spaceId?: string; spaces: readonly Space[] }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const read = useAsync(() => readLibrary(port), [port]);
  const held = useMemo(() => new Set(spaces.filter((s) => s.lacks === null).map((s) => s.id)), [spaces]);
  if (read.status === "loading") return <Loading />;
  if (read.status === "error") return <Offline onRetry={read.reload} />;
  const mine = (i: Row) => held.has(idOf(i["space_id"]) ?? "") && (spaceId === undefined || idOf(i["space_id"]) === spaceId);
  const items = read.value.items.filter(mine);
  const shelves = read.value.shelves.map((s) => ({ ...s, items: s.items.filter(mine) })).filter((s) => s.items.length > 0);
  if (items.length === 0) return <Nothing title={t("li.nothing")}>{t("li.nothingSub")}</Nothing>;
  if (items.length === 1) return <ItemLine port={port} item={items[0]!} large />;
  const words = typed.trim();
  const hits = words === "" ? null : itemsSaying(items, words);
  const ask = ANSWERS ? spaces.find((s) => s.kind === "questions" && s.mayPost) : undefined;
  return (
    <>
      {items.length >= SEARCHED ? <Find label={t("li.search")} value={typed} onChange={setTyped} /> : null}
      {hits === null ? (
        <>
          {me !== null ? <GoOn port={port} me={me} items={items} /> : null}
          {shelves.map((s) => <OneShelf key={s.id} port={port} shelf={s} />)}
        </>
      ) : hits.length === 0 ? (
        <Nothing title={t("li.noHit", { words })} action={<>{ask !== undefined ? <Btn kind="primary" onClick={() => go("write", ask.id)}>{t("li.askIn", { space: ask.name })}</Btn> : null}<Btn onClick={() => setTyped("")}>{t("tk.clear")}</Btn></>} />
      ) : (
        <div role="region" aria-label={t("li.search")}>{hits.map((i) => <ItemLine key={String(i["id"])} port={port} item={i} />)}</div>
      )}
    </>
  );
}
export default function Library({ port, community, me, spaces }: MemberScreenProps) {
  const { t } = useI18n();
  const has = spaces.some((s) => s.kind === "library" && s.lacks === null);
  const lacks = spaces.find((s) => s.kind === "library" && s.lacks !== null && s.lacks.levels.length > 0);
  return (
    <div className="m-main narrow">
      <h1 className="h1">{t("nav.library")}</h1>
      {!has && lacks !== undefined ? <LackPanel port={port} community={community} me={me} space={lacks} title={t("li.partOf", { level: lacks.lacks!.levels[0]!.name })} /> : <Shelves port={port} me={me} spaces={spaces} />}
    </div>
  );
}
