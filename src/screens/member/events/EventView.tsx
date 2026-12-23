/** An event as a member sees it: before, from an hour before, during, after, cancelled. The team's form shows it as well. */
import type { ReactNode } from "react";

import type { EventViewProps } from "../../../app/pieces.tsx";
import { Icon } from "../../../components/ui.tsx";
import { str } from "../../../data/core/rows.ts";
import { callService, inCall, mayCall, mustWait, phaseOf } from "../../../data/talk/events.ts";
import { safeLink } from "../../../data/talk/text.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { useApp } from "../../../state/app.ts";
import { Words, WebLink } from "../post/parts/Words.tsx";
import { ComingButton, EventWhen, HowMany } from "./pieces.tsx";
import "../post/parts/talk.css";

/** `picture` is of a sheet that belongs to it; `below` stands under what is written about it, `beside` under the panel with the yes. */
export default function EventView({ event, spaceName, now, onReply, coming, waiting = false, callLink, picture, below, beside }: EventViewProps & { picture?: ReactNode; below?: ReactNode; beside?: ReactNode }) {
  const { t } = useI18n();
  const f = useFormat();
  const zone = useApp((s) => s.me?.timeZone ?? null);
  const phase = phaseOf(event, now);
  const seated = mayCall(event, coming);
  const link = callLink === null || !seated ? null : safeLink(callLink);
  const service = link === null ? null : callService(link.href);
  const [start, end, from] = [String(event["starts_at"]), str(event["ends_at"]), str(event["link_from"])];
  const place = inCall(event) ? null : str(event["place"]);
  const note = str(event["cancel_note"]);
  const moved = phase === "before" || phase === "open" ? str(event["move_note"]) : null;
  const body = str(event["body"]);
  const opens = service === null ? "" : `${t("ev.opensIn", { service })} `;
  const call = link === null ? null : <WebLink href={link.href} className="btn btn-i btn-l btn-wide"><Icon name="video" size={18} /><span>{t("ev.openCall")}</span></WebLink>;
  return (
    <>
      <header className="col" style={{ gap: 8 }}>
        <h1 className="h1" dir="auto">{str(event["title"])}</h1>
        <p className="tk-when"><EventWhen event={event} zone={zone} long /></p>
        <p className="s su"><bdi>{spaceName}</bdi></p>
      </header>
      <div className="tk-event">
      <div className="m-main tk-panel">
      {phase === "cancelled" ? (
        <section className="note warn col" style={{ gap: 4 }}>
          <h2 className="h3">{t("ev.cancelled")}</h2>
          {note !== null ? <p dir="auto">{note}</p> : null}
        </section>
      ) : phase === "open" || phase === "on" ? (
        <section className="yellow col">
          <div className="col" style={{ gap: 4 }}>
            <h2 className="h3">{t(phase === "on" ? "ev.onNow" : inCall(event) ? "ev.open" : "ev.soon")}</h2>
            {phase === "on" ? <p>{end === null ? opens : `${opens}${t("ev.until", { time: f.time(end) })}`}</p> : <p>{`${opens}${t("ev.startsAt", { time: f.time(start) })}`}</p>}
          </div>
          {call ?? (inCall(event) ? <p className="s">{t(seated ? "ev.linkComing" : "ev.linkSeats")}</p> : null)}
          {phase === "open" ? <div className="tk-full"><ComingButton event={event} coming={coming} waiting={waiting} kind={call === null ? "ink" : "plain"} quiet {...(onReply === undefined ? {} : { onReply })} /></div> : null}
        </section>
      ) : phase === "after" ? (
        <section className="yellow col" style={{ gap: 4 }}><h2 className="h3">{t(coming ? "ev.thanks" : "ev.over")}</h2><p>{t("ev.thanksSub")}</p></section>
      ) : phase === "past" ? null : (
        <section className="yellow col">
          {coming ? <h2 className="h3">{t("ev.youCome")}</h2> : mustWait(event, waiting) ? null : <h2 className="h3">{t("ev.soon")}</h2>}
          <p><HowMany event={event} /></p>
          <div className="tk-full"><ComingButton event={event} coming={coming} waiting={waiting} kind="ink" quiet {...(onReply === undefined ? {} : { onReply })} /></div>
          {inCall(event) && from !== null ? <p className="s">{t("ev.linkFrom", { when: f.when(from) })}</p> : null}
        </section>
      )}
      {moved === null ? null : <section className="note col" style={{ gap: 4 }}><h2 className="h3">{t("ev.moved")}</h2><p dir="auto">{moved}</p></section>}
      {beside}
      </div>
      <div className="m-main tk-text">
      {picture}
      {place !== null ? (
        <section className="col" style={{ gap: 6 }}>
          <p className="row b" style={{ alignItems: "flex-start" }}><Icon name="map-pin" /><bdi>{place}</bdi></p>
          <p><WebLink href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(place)}`}>{t("ev.map")}</WebLink></p>
        </section>
      ) : null}
      {body !== null ? <Words text={body} /> : null}
      {below}
      </div>
      </div>
    </>
  );
}
