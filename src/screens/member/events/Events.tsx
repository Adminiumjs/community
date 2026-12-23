/** What is next, what comes after it, and what was. */
import { useRef, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Nothing, Note, Offline } from "../../../components/States.tsx";
import { Btn, Go, Icon, Tag } from "../../../components/ui.tsx";
import type { Space } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { idOf, num, str, type Row } from "../../../data/core/rows.ts";
import { readEvents, shelvesOf, type Answer } from "../../../data/talk/events.ts";
import { isFilm, readLibrary } from "../../../data/talk/library.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { PausedNote } from "../post/parts/Notes.tsx";
import { useMinute } from "../post/parts/useMinute.ts";
import { InCalendar } from "./Calendar.tsx";
import { ComingButton, Day, EventLine, EventWhen, HowMany } from "./pieces.tsx";
import { useReply, type Coming } from "./useReply.ts";
import "../post/parts/talk.css";

const PAST = 5;
/** The events of everything somebody is in, or of one space. */
export function EventList({ port, me, spaces, spaceId, coming, rows, more, onOlder, calendar }: { port: MemberPort; me: MemberScreenProps["me"]; spaces: readonly Space[]; spaceId?: string; coming: Coming; rows: readonly Row[]; more: boolean; onOlder: () => void; calendar: boolean }) {
  const { t } = useI18n();
  const [past, setPast] = useState(PAST);
  const recordings = useAsync(() => readLibrary(port).then((l) => new Map(l.items.filter(isFilm).map((i) => [idOf(i["event_id"]), String(i["id"])])), () => new Map<string | null, string>()), [port]);
  const held = new Set(spaces.filter((s) => s.lacks === null).map((s) => s.id));
  const shelves = shelvesOf(rows.filter((r) => held.has(idOf(r["space_id"]) ?? "") && (spaceId === undefined || idOf(r["space_id"]) === spaceId)), port.now());
  const zone = me?.timeZone ?? null;
  const { next } = shelves;
  const id = String(next?.["id"]);
  const writes = me?.standing === "active";
  return (
    <>
      {shelves.off.map((e) => (
        <Note key={String(e["id"])} tone="warn" icon="calendar-days" title={t("ev.isOff", { title: str(e["title"]) ?? "" })}>
          <p className="s"><EventWhen event={e} zone={zone} /></p>
          {str(e["cancel_note"]) !== null ? <p dir="auto">{str(e["cancel_note"])}</p> : null}
        </Note>
      ))}
      {next === null ? <Nothing title={t("ev.none")}>{t("ev.noneSub")}</Nothing> : (
        <section className="yellow row tk-next">
          <Day event={next} />
          <div className="col grow">
            <h2 className="h2 tk-big" dir="auto"><Go href={hrefOf("event", id)} onGo={() => go("event", id)} className="plain">{str(next["title"])}</Go></h2>
            <p><EventWhen event={next} zone={zone} /></p>
            {coming.is(id) === true ? <p className="b">{t("ev.youCome")} <HowMany event={next} /></p> : <p><HowMany event={next} /></p>}
            {coming.is(id) === null ? null : <ComingButton event={next} coming={coming.is(id) === true} waiting={coming.waits(id)} quiet kind="ink" busy={coming.busy === id} {...(writes ? { onReply: (on: Answer) => coming.set(next, on) } : {})} />}
          </div>
        </section>
      )}
      <div className={spaceId === undefined ? "tk-two" : "m-main"}>
      <div className="m-main">
      {shelves.later.length > 0 ? (
        <section>
          <h2 className="h3" style={{ marginBottom: 12 }}>{t("ev.afterThat")}</h2>
          {shelves.later.map((e) => <EventLine key={String(e["id"])} event={e} zone={zone} coming={writes ? coming : { ...coming, is: () => null }} />)}
        </section>
      ) : null}
      {calendar ? <InCalendar port={port} /> : null}
      </div>
      {shelves.past.length > 0 ? (
        <section>
          <h2 className="h3" style={{ marginBottom: 12 }}>{t("ev.past")}</h2>
          {shelves.past.slice(0, past).map((e) => {
            const film = recordings.status === "ready" ? recordings.value.get(String(e["id"])) : undefined;
            const came = num(e["coming"]) ?? 0;
            return (
              <EventLine key={String(e["id"])} event={e} zone={zone}>
                {e["state"] === "cancelled" ? <p className="s"><Tag>{t("ev.cancelled")}</Tag> <span className="mu" dir="auto">{str(e["cancel_note"])}</span></p> : came > 0 ? <p className="s mu num">{came === 1 ? t("ev.oneCame") : t("ev.came", { n: came })}</p> : null}
                {film !== undefined ? <p><Go href={hrefOf("item", film)} onGo={() => go("item", film)} className="btn"><Icon name="play" size={18} /><span>{t("ev.recording")}</span></Go></p> : null}
              </EventLine>
            );
          })}
          {shelves.past.length > past || more ? <Btn onClick={() => { setPast(past + 10); if (shelves.past.length <= past + 10 && more) onOlder(); }}>{t("tk.older")}</Btn> : null}
        </section>
      ) : null}
      </div>
    </>
  );
}
/** The events as they are read for a page: the newest page, and further back when asked. */
export function useEvents(port: MemberPort): { rows: Row[] | null; more: boolean; failed: boolean; reload: () => void; older: () => void } {
  const [n, setN] = useState(1);
  const read = useAsync(async () => {
    const rows: Row[] = [];
    let more = true;
    for (let k = 0; k < n && more; k += 1) {
      const page = await readEvents(port, rows.length);
      rows.push(...page.rows);
      more = page.more;
    }
    return { rows, more };
  }, [port, n]);
  const last = useRef<{ rows: Row[]; more: boolean } | null>(null);
  if (read.status === "ready") last.current = read.value;
  const shut = read.status === "error" && ["signin", "shut"].includes(troubleOf(read.error, port.now()).kind);
  const got = shut ? null : last.current;
  return { rows: got?.rows ?? null, more: got?.more ?? false, failed: read.status === "error" && got === null, reload: read.reload, older: () => setN(n + 1) };
}
export default function Events({ port, me, spaces }: MemberScreenProps) {
  const { t } = useI18n();
  const events = useEvents(port);
  const coming = useReply(port, me, events.reload);
  useMinute(async () => events.reload());
  return (
    <div className="m-main">
      <h1 className="h1">{t("nav.events")}</h1>
      <PausedNote me={me} />
      {events.failed ? <Offline onRetry={events.reload} /> : events.rows === null ? <Loading /> : <EventList port={port} me={me} spaces={spaces} coming={coming} rows={events.rows} more={events.more} onOlder={events.older} calendar />}
    </div>
  );
}
