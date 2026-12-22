/**
 * One search over everything somebody may open. It waits for Adminium to search a list for a member (`manifest/waits.ts`);
 * `port.page` is given the words then. Until that is in, nobody is led here, and the address says so.
 */
import { useState, type FormEvent } from "react";

import { hrefOf } from "../../../app/address.ts";
import { SEARCH } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { PersonTile } from "../../../components/people.tsx";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Go, TextField } from "../../../components/ui.tsx";
import type { Door, Page } from "../../../data/core/port.ts";
import { str, type Row } from "../../../data/core/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { EventLine } from "../events/pieces.tsx";
import { ItemLine } from "../library/pieces.tsx";
import { Posts } from "../post/parts/Posts.tsx";
import { useTalk } from "../post/parts/useTalk.ts";
import "../post/parts/talk.css";

const WHERE: Door[] = ["feed", "events", "library_items", "member_list"];
export default function Search({ port, community, me, spaces }: MemberScreenProps) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const [words, setWords] = useState("");
  const { talk } = useTalk(port, me);
  const found = useAsync(async (): Promise<Page[] | null> => {
    if (!SEARCH || words === "") return null;
    const ask = port.page as (door: Door, at: { limit: number; search: string }) => Promise<Page>;
    return Promise.all(WHERE.map((door) => ask(door, { limit: 10, search: words })));
  }, [port, words]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setWords(typed.trim());
  };
  const title = <h1 className="h1">{t("nav.search")}</h1>;
  if (!SEARCH) return <div className="m-main narrow">{title}<Nothing title={t("se.notYet")} action={<Btn onClick={() => go("spaces")}>{t("nav.spaces")}</Btn>}>{t("se.notYetSub")}</Nothing></div>;
  const [posts, events, items, people] = found.status === "ready" && found.value !== null ? found.value : [];
  const some = (p: Page | undefined): p is Page => p !== undefined && p.rows.length > 0;
  const part = (label: string, page: Page | undefined, draw: (rows: Row[]) => React.ReactNode) => (some(page) ? <section className="col"><h2 className="h3">{label}{page.more ? <span className="s mu"> · {t("se.more")}</span> : null}</h2>{draw(page.rows)}</section> : null);
  return (
    <div className="m-main narrow">
      {title}
      <form role="search" className="col" onSubmit={submit}>
        <TextField label={t("se.words")} type="search" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <Btn type="submit" kind="primary" icon="search" className="start" disabled={typed.trim().length < 2}>{t("nav.search")}</Btn>
      </form>
      {words === "" ? null : found.status === "loading" || talk === null ? <Loading /> : found.status === "error" ? <Offline onRetry={found.reload} /> : ![posts, events, items, people].some(some) ? <Nothing title={t("se.none", { words })}>{t("se.noneSub")}</Nothing> : (
        <>
          {part(t("se.posts"), posts, (rows) => <Posts port={port} talk={talk} spaces={spaces} community={community} rows={rows} large={false} />)}
          {part(t("nav.events"), events, (rows) => rows.map((e) => <EventLine key={String(e["id"])} event={e} zone={me?.timeZone ?? null} />))}
          {part(t("nav.library"), items, (rows) => rows.map((i) => <ItemLine key={String(i["id"])} port={port} item={i} />))}
          {part(t("nav.members"), people, (rows) => rows.map((r) => <PersonTile key={String(r["id"])} port={port} person={talk.people.byCard(String(r["id"])) ?? talk.people.of(r)} about={str(r["place"]) ?? undefined} />))}
        </>
      )}
      {words !== "" ? <p className="s"><Go href={hrefOf("spaces")} onGo={() => go("spaces")}>{t("nav.spaces")}</Go></p> : null}
    </div>
  );
}
