/** The team's events: what is to come and what was, and the one that is open beside the list. */
import { useState, type ReactNode } from "react";

import { teamHref } from "../../../app/address.ts";
import type { TeamScreenProps } from "../../../app/screens.ts";
import { Nothing } from "../../../components/States.tsx";
import { Back, Btn, Go, Icon, Tag } from "../../../components/ui.tsx";
import { num, str } from "../../../data/core/rows.ts";
import { lacksLink, PAST_PAGE, readEvent, readEvents, readZones, type EventLine } from "../../../data/people/events.ts";
import { readPlaces, type Place } from "../../../data/people/spaces.ts";
import { cardOf, myCard } from "../../../data/run/start.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { goTeam } from "../../../staff/state.ts";
import { Day } from "../../member/events/pieces.tsx";
import "../../member/post/parts/talk.css";
import "../member/people.css";
import { Read, useNames } from "../settings/parts/shared.tsx";
import { Editor } from "./parts/Editor.tsx";
import { Cancelled, Over } from "./parts/Over.tsx";

export default function Events({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const [most, setMost] = useState(PAST_PAGE);
  const add = port.me().can("events", "create") && rest !== "new" ? <Go className="btn btn-p start" href={teamHref("event", "new")} onGo={() => goTeam("event", "new")}><Icon name="plus" size={18} /><span>{t("pe.newEvent")}</span></Go> : null;
  const lists = (
    <Read read={() => readEvents(port, most)} on={[most]}>
      {(now) => (now.ahead.length + now.past.length === 0 ? <Nothing title={t("pe.noEvents")} {...(add === null ? {} : { action: add })}>{t("pe.noEventsSub")}</Nothing> : (
        <div className={rest === null ? "pe-events two" : "pe-events"}>
          <Lines port={port} title={t("pe.evAhead")} list={now.ahead} on={rest} none={t("pe.evNone")} />
          {now.past.length === 0 ? null : <Lines port={port} title={t("pe.evPast")} list={now.past} on={rest} none="">{now.total > now.past.length ? <Btn className="start" onClick={() => setMost(most + PAST_PAGE)}>{t("pe.more")}</Btn> : null}</Lines>}
        </div>
      ))}
    </Read>
  );
  if (rest === null) return <Page title={t("team.events")} {...(add === null ? {} : { actions: add })}>{lists}</Page>;
  return (
    <Page title={t("team.events")}>
      <div className="pe-three">
        <div className="pe-inbox">{add}{lists}</div>
        <div className="pe-open">
          <span className="pe-only-small"><Back href={teamHref("events")} onGo={() => goTeam("events")}>{t("pe.allEvents")}</Back></span>
          <Read key={rest} on={[rest]} read={async () => {
            const [event, places, cards, mine, zones] = await Promise.all([rest === "new" ? null : readEvent(port, rest), readPlaces(port), port.rows("team"), myCard(port), readZones(port)]);
            return { event, places, zones, hosts: cards.map(cardOf).filter((c) => c.active || c.id === String(event?.row["team_id"] ?? "")), mine };
          }}>
            {({ event, places, zones, hosts, mine }) => {
              if (rest !== "new" && event === null) return <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing>;
              if (event?.standing === "over") return <Over port={port} event={event} />;
              if (event?.standing === "cancelled") return <Cancelled event={event} />;
              return <Editor key={`${rest}:${event?.standing ?? ""}`} port={port} event={event} places={places} hosts={hosts} zones={zones} mine={mine?.id ?? null} />;
            }}
          </Read>
        </div>
      </div>
    </Page>
  );
}

/** "Harbour and Studio", "Everybody", "Only its list". */
export function useWhoSees(): (space: Place | null) => string {
  const { t } = useI18n();
  const names = useNames();
  return (space) => (space === null ? "" : space.access === "all" ? t("pe.whoAll") : space.access === "invited" || space.levels.length === 0 ? t("pe.whoList") : names(space.levels));
}
function Lines({ port, title, list, on, none, children }: { port: TeamPort; title: string; list: EventLine[]; on: string | null; none: string; children?: ReactNode }) {
  const { t } = useI18n();
  const f = useFormat();
  const who = useWhoSees();
  const now = port.now();
  const state = ({ row, standing, recorded }: EventLine): ReactNode => {
    const [coming, places, waiting] = [num(row["coming"]) ?? 0, num(row["places"]), num(row["waiting"]) ?? 0];
    if (standing === "draft") return <Tag draft>{t("pe.draft")}</Tag>;
    if (standing === "cancelled") return t("pe.evCancelled");
    if (standing === "over") return recorded ? t("pe.evRecorded") : coming === 0 ? t("pe.evOver") : t("pe.evCame", { n: coming });
    return (
      <>
        {coming === 0 ? t("pe.evNobody") : places === null ? t("ev.coming", { n: coming }) : t("ev.comingOf", { n: coming, of: places })}
        {waiting === 0 ? null : ` · ${t("pe.evWait", { n: waiting })}`}
        {lacksLink(row, now) ? <> · <b className="b" style={{ color: "var(--warn)" }}>{t("pe.evNoLink")}</b></> : null}
      </>
    );
  };
  return (
    <section>
      <h2 className="h3" style={{ marginBottom: 8 }}>{title}</h2>
      {list.length === 0 ? <p className="mu">{none}</p> : (
        <ul className="pe-list">
          {list.map((e) => (
            <li key={e.id}>
              <Go className="pe-pick top" href={teamHref("event", e.id)} onGo={() => goTeam("event", e.id)} {...(e.id === on ? { "aria-current": "true" as const } : {})}>
                <Day event={e.row} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="rn-name pe-who" dir="auto" style={{ display: "block" }}>{str(e.row["title"])}</span>
                  <span className="s mu"><span className="num">{f.dayOf(String(e.row["starts_at"])).slice(0, 4) === f.dayOf(new Date(now).toISOString()).slice(0, 4) ? f.time(String(e.row["starts_at"])) : f.dayYear(String(e.row["starts_at"]))}</span> · {who(e.space)}</span>
                  <span className="s" style={{ display: "block" }}>{state(e)}</span>
                </span>
              </Go>
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}
