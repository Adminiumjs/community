/** One's own calendar link: whoever has it sees what somebody said yes to, so it is shown to nobody else and can be replaced. */
import { useState } from "react";

import { Btn, TextField } from "../../../components/ui.tsx";
import type { MemberPort } from "../../../data/core/port.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { say } from "../../../state/app.ts";
import { SureSheet } from "../post/parts/PostMenu.tsx";
import { useTrouble } from "../post/parts/trouble-words.ts";

export function InCalendar({ port }: { port: MemberPort }) {
  const { t } = useI18n();
  const words = useTrouble();
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<"renew" | "stop" | null>(null);
  const ask = async (which: "link" | "renew") => {
    setBusy(true);
    try {
      const got = await port.calendar[which]();
      if (got === null) say(t("ev.noCalendar"));
      setLink(got);
      if (which === "renew" && got !== null) say(t("ev.newLink"));
    } catch (error) {
      say(words(troubleOf(error, port.now())));
    }
    setBusy(false);
  };
  const stop = async () => {
    setBusy(true);
    try {
      await port.calendar.stop();
      setLink(null);
      say(t("ev.calendarOff"));
    } catch (error) {
      say(words(troubleOf(error, port.now())));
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
            <Btn icon="refresh-cw" busy={busy} onClick={() => setSure("renew")}>{t("ev.calendarNew")}</Btn>
            <Btn kind="quiet" busy={busy} onClick={() => setSure("stop")}>{t("ev.calendarStop")}</Btn>
          </div>
        </>
      )}
      {sure === "renew" ? <SureSheet title={t("ev.calendarNew")} body={t("ev.calendarNewSub")} yes={t("ev.calendarNew")} no={t("ev.calendarKeep")} onClose={() => setSure(null)} onYes={async () => { setSure(null); await ask("renew"); }} /> : null}
      {sure === "stop" ? <SureSheet title={t("ev.calendarStop")} body={t("ev.calendarStopSub")} yes={t("ev.calendarStop")} no={t("ev.calendarKeep")} onClose={() => setSure(null)} onYes={async () => { setSure(null); await stop(); }} /> : null}
    </section>
  );
}
