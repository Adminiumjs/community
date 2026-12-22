/** One's own calendar link: whoever has it sees what somebody said yes to, so it is shown to nobody else and can be replaced. */
import { useState } from "react";

import { Btn, TextField } from "../../../components/ui.tsx";
import type { MemberPort } from "../../../data/core/port.ts";
import { calendarOf, type CalendarLink } from "../../../data/talk/events.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { say } from "../../../state/app.ts";
import { SureSheet } from "../post/parts/PostMenu.tsx";

/** Drawn only where the community can make such a link. */
export function InCalendar({ port }: { port: MemberPort }) {
  const calendar = calendarOf(port);
  return calendar === null ? null : <Link calendar={calendar} />;
}
function Link({ calendar }: { calendar: CalendarLink }) {
  const { t } = useI18n();
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const ask = async (which: "link" | "renew") => {
    setBusy(true);
    try {
      const got = await calendar[which]();
      if (got === null) say(t("ev.noCalendar"));
      setLink(got);
      if (which === "renew" && got !== null) say(t("ev.newLink"));
    } catch {
      say(t("tk.offline"));
    }
    setBusy(false);
  };
  return (
    <section className="col">
      <h2 className="h3">{t("ev.calendar")}</h2>
      <p className="mu">{t("ev.calendarSub")}</p>
      {link === null ? <Btn className="start" icon="calendar-plus" busy={busy} onClick={() => void ask("link")}>{t("ev.calendarPut")}</Btn> : (
        <>
          <TextField label={t("ev.calendarLink")} hint={t("ev.calendarHow")} dir="ltr" readOnly value={link} onFocus={(e) => e.target.select()} />
          <div className="row wrap">
            <Btn kind="primary" icon="copy" onClick={() => { navigator.clipboard.writeText(link).then(() => say(t("pt.copied")), () => say(t("pt.copyByHand"))); }}>{t("ev.calendarCopy")}</Btn>
            <Btn icon="refresh-cw" busy={busy} onClick={() => setSure(true)}>{t("ev.calendarNew")}</Btn>
          </div>
        </>
      )}
      {sure ? <SureSheet title={t("ev.calendarNew")} body={t("ev.calendarNewSub")} yes={t("ev.calendarNew")} no={t("ev.calendarKeep")} onClose={() => setSure(false)} onYes={async () => { setSure(false); await ask("renew"); }} /> : null}
    </section>
  );
}
