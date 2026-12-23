/** One event: before, during and after, with its sheets and, later, its recording. */
import { useCallback, useEffect, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Byline } from "../../../components/people.tsx";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Back, Btn } from "../../../components/ui.tsx";
import { readCards } from "../../../data/core/cards.ts";
import { idOf, str, type Row } from "../../../data/core/rows.ts";
import { callLink, inCall, phaseOf, type Answer } from "../../../data/talk/events.ts";
import { filmOf } from "../../../data/talk/film.ts";
import { isFilm, readLibrary } from "../../../data/talk/library.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { ItemLine, ItemPoster } from "../library/pieces.tsx";
import { MayBeIn } from "../post/parts/MayBeIn.tsx";
import { AsOf, PausedNote } from "../post/parts/Notes.tsx";
import { Player } from "../post/parts/Player.tsx";
import { useAsOf } from "../post/parts/useAsOf.ts";
import { useMinute } from "../post/parts/useMinute.ts";
import EventView from "./EventView.tsx";
import { useReply } from "./useReply.ts";
import "../post/parts/talk.css";

export default function Event({ port, me, spaces, rest }: MemberScreenProps) {
  const { t } = useI18n();
  const id = rest ?? "";
  const event = useAsync(() => port.one("events", id), [port, id]);
  const beside = useAsync(async () => {
    const [cards, library] = await Promise.all([readCards({ ...port, all: async (door) => (door === "cards" ? [] : port.all(door)) }), readLibrary(port).catch(() => ({ items: [] }))]);
    return { cards, items: library.items.filter((i) => idOf(i["event_id"]) === id) };
  }, [port, id]);
  const [link, setLink] = useState<string | null>(null);
  const [now, setNow] = useState(port.now());
  const { asOf, good, bad } = useAsOf(port);
  const [newer, setNewer] = useState<{ id: string; row: Row | null } | null>(null);
  const look = useCallback(async () => setNewer({ id, row: await port.one("events", id) }), [port, id]);
  const coming = useReply(port, me, () => void look().catch(() => undefined));
  const row = newer?.id === id ? newer.row : event.status === "ready" ? event.value : null;
  const phase = row === null ? null : phaseOf(row, now);
  const wanted = row !== null && inCall(row) && (phase === "open" || phase === "on");
  const call = useCallback(async () => setLink(wanted ? await callLink(port, id) : null), [wanted, port, id]);
  useEffect(() => void call().catch(() => undefined), [call]);
  // The clock goes on while the page is open: the button to the call shows itself at its hour.
  useEffect(() => {
    const tick = setInterval(() => setNow(port.now()), 15_000);
    return () => clearInterval(tick);
  }, [port]);
  useMinute(async () => {
    try {
      await look();
      await call();
      good();
    } catch (error) {
      if (bad(error)) setNewer({ id, row: null });
      throw error;
    }
  }, row !== null && phase !== "past");

  const back = <Back href={hrefOf("events")} onGo={() => go("events")}>{t("nav.events")}</Back>;
  if (event.status === "loading" && row === null) return <><h1 className="vh">{t("nav.events")}</h1><Loading /></>;
  if (event.status === "error") return <><h1 className="vh">{t("nav.events")}</h1><Offline onRetry={event.reload} /></>;
  // Not there, or not theirs: which of the two is not known, and not said. The levels are where one looks next.
  if (row === null) {
    return (
      <div className="m-main narrow">
        {back}
        <h1 className="h1">{t("ev.notHere")}</h1>
        <Nothing title={t("ev.gone")} action={<Btn kind="primary" onClick={() => go("events")}>{t("ev.all")}</Btn>} />
        <MayBeIn spaces={spaces} />
      </div>
    );
  }
  const items = beside.status === "ready" ? beside.value.items : [];
  const recording = items.find(isFilm);
  const film = filmOf(str(recording?.["film_link"]));
  const sheets = items.filter((i) => i !== recording);
  const drawn = sheets.find((i) => str(i["picture"]) !== null);
  const host = beside.status === "ready" ? beside.value.cards.of({ by_team: true, team_id: row["team_id"] }) : null;
  const is = coming.is(id);
  return (
    <div className="m-main">
      {back}
      <AsOf at={asOf} />
      <PausedNote me={me} />
      {recording !== undefined && film !== null ? <Player film={film} title={str(recording["title"]) ?? ""} poster={<ItemPoster port={port} item={recording} />} /> : null}
      <EventView event={row} spaceName={spaces.find((s) => s.id === idOf(row["space_id"]))?.name ?? ""} now={now} coming={is === true} waiting={coming.waits(id)} callLink={link} {...(me?.standing === "active" && is !== null ? { onReply: (on: Answer) => coming.set(row, on) } : {})}
        picture={drawn === undefined || film !== null ? null : <div className="tk-small tk-edge"><ItemPoster port={port} item={drawn} /></div>}
        below={host !== null && host.name !== null ? <Byline port={port} person={host} sub={t("ev.host")} /> : null}
        beside={sheets.length === 0 ? null : (
          <section className="col">
            <h2 className="h3">{t(phase === "before" || phase === "open" ? "ev.sheetsFirst" : "ev.sheets")}</h2>
            <div>{sheets.map((i) => <ItemLine key={String(i["id"])} port={port} item={i} />)}</div>
          </section>
        )}
      />
    </div>
  );
}
