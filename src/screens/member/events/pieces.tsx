/** The parts an event is drawn from, in the list, beside the feed and on its own page. */
import type { ReactNode } from "react";

import { hrefOf } from "../../../app/address.ts";
import { Btn, Go, Icon } from "../../../components/ui.tsx";
import { num, str, type Row } from "../../../data/core/rows.ts";
import { inCall, isFull, mustWait, startOf, type Answer } from "../../../data/talk/events.ts";
import { formatFor, type Format } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import type { Coming } from "./useReply.ts";

/** The clock of the reader, where it is not the community's at that hour; else null. */
export function useOwnTime(zone: string | null): (event: Row) => Format | null {
  const { locale } = useI18n();
  const f = useFormat();
  return (event) => {
    const mine = zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const at = new Date(startOf(event)).toISOString();
    try {
      const own = formatFor(locale, mine, "EUR");
      return own.when(at) === f.when(at) ? null : own;
    } catch {
      return null;
    }
  };
}
/** "Thu 14 Jan, 18:00 to 19:30", by the community's clock, and under it the reader's own. */
export function EventWhen({ event, zone, long = false }: { event: Row; zone: string | null; long?: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const own = useOwnTime(zone)(event);
  const start = new Date(startOf(event)).toISOString();
  const end = str(event["ends_at"]);
  const said = (g: Format) => (long && end !== null ? t("ev.fromTo", { when: g.when(start), end: g.time(end) }) : g.when(start));
  return (
    <>
      <span className="num">{said(f)}</span>
      {" · "}
      {inCall(event) ? t(long ? "ev.inCall" : "ev.call") : <bdi>{long ? t("ev.atPlace") : (str(event["place"]) ?? t("ev.atPlace"))}</bdi>}
      {own !== null ? <span className="num" style={{ display: "block" }}>{t("ev.yourTime", { when: said(own) })}</span> : null}
    </>
  );
}
/** The day as a figure, for a list. */
export function Day({ event }: { event: Row }) {
  const { locale } = useI18n();
  const f = useFormat();
  const at = new Date(startOf(event)).toISOString();
  const latin = locale.startsWith("ar") ? `${locale}-u-nu-latn-ca-gregory` : locale;
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(latin, { ...o, timeZone: f.zone }).format(new Date(at));
  return (
    <span className="tk-day" aria-hidden="true">
      <span className="s b">{part({ weekday: "short" })}</span>
      <span className="n num">{Number(f.dayOf(at).slice(8))}</span>
      <span className="s b">{part({ month: "short" })}</span>
    </span>
  );
}
/** "21 of 40 coming"; nobody yet: nothing. */
export function HowMany({ event }: { event: Row }) {
  const { t } = useI18n();
  const n = num(event["coming"]) ?? 0;
  const places = num(event["places"]);
  if (n === 0) return null;
  return <span className="num">{places === null ? t("ev.coming", { n }) : t("ev.comingOf", { n, of: places })}</span>;
}
/** The one press an event has: yes, no longer, or onto the waiting list and off it. */
export function ComingButton({ event, coming, waiting = false, busy = false, onReply, kind = "primary", quiet = false }: { event: Row; coming: boolean; waiting?: boolean; busy?: boolean; onReply?: (answer: Answer) => void; kind?: "primary" | "plain" | "ink"; /** Without the words beside it. */ quiet?: boolean }) {
  const { t } = useI18n();
  if (coming)
    return (
      <span className="row wrap">
        {quiet ? null : <span className="row b" style={{ gap: 6 }}><Icon name="check" size={18} />{t("ev.youCome")}</span>}
        {onReply !== undefined ? <Btn kind={kind === "ink" ? "line" : "plain"} busy={busy} onClick={() => onReply("not_coming")}>{t("ev.notAnyMore")}</Btn> : null}
      </span>
    );
  if (mustWait(event, waiting))
    return (
      <span className="col" style={{ gap: 8, alignItems: "flex-start" }}>
        <span><b>{isFull(event) ? t("ev.full", { n: num(event["places"])! }) : t("ev.others")}</b>{waiting ? ` ${t("ev.youWait")}` : null}</span>
        {onReply !== undefined ? <Btn kind={waiting ? (kind === "ink" ? "line" : "plain") : kind} busy={busy} onClick={() => onReply(waiting ? "not_coming" : "waiting")}>{t(waiting ? "ev.waitOff" : "ev.wait")}</Btn> : null}
      </span>
    );
  return onReply === undefined ? null : <Btn kind={kind} busy={busy} onClick={() => onReply("coming")}>{t("ev.imComing")}</Btn>;
}
export function EventLine({ event, zone, coming, children }: { event: Row; zone: string | null; coming?: Coming; children?: ReactNode }) {
  const id = String(event["id"]);
  const known = coming?.is(id) ?? null;
  return (
    <article className="tk-line">
      <Day event={event} />
      <div className="grow col" style={{ gap: 6 }}>
        <h3 className="h3" dir="auto"><Go href={hrefOf("event", id)} onGo={() => go("event", id)} className="plain">{str(event["title"])}</Go></h3>
        <p className="s"><EventWhen event={event} zone={zone} /></p>
        {children}
        {coming !== undefined && known !== null ? (
          <>
            <p className="s mu"><HowMany event={event} /></p>
            <ComingButton event={event} coming={known} waiting={coming.waits(id)} busy={coming.busy === id} kind="plain" onReply={(on) => coming.set(event, on)} />
          </>
        ) : null}
      </div>
    </article>
  );
}
/** "Next at the table": beside the feed and a space. */
export function NextCard({ event, zone, coming, writes }: { event: Row; zone: string | null; coming: Coming; writes: boolean }) {
  const { t } = useI18n();
  const id = String(event["id"]);
  const known = coming.is(id);
  return (
    <section className="col" style={{ gap: 8 }}>
      <h2 className="lab">{t("ev.next")}</h2>
      <h3 className="h3" dir="auto"><Go href={hrefOf("event", id)} onGo={() => go("event", id)} className="plain">{str(event["title"])}</Go></h3>
      <p className="s mu"><EventWhen event={event} zone={zone} /></p>
      <p className="s"><HowMany event={event} /></p>
      {known === null ? null : <ComingButton event={event} coming={known} waiting={coming.waits(id)} busy={coming.busy === id} kind="plain" {...(writes ? { onReply: (on: Answer) => coming.set(event, on) } : {})} />}
    </section>
  );
}
