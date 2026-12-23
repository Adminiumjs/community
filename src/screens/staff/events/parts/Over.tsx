/** An event that is over, and one that was cancelled: what may still be written about it, and what of it goes into the library. */
import { useState } from "react";

import { Note } from "../../../../components/States.tsx";
import { Btn, TextBox, TextField } from "../../../../components/ui.tsx";
import { num, str } from "../../../../data/core/rows.ts";
import { ABOUT_MOST, saveAfter, TITLE_MOST, type EventWhole } from "../../../../data/people/events.ts";
import { keep, readKept } from "../../../../data/talk/drafts.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { Recording } from "../../library/parts/ItemSheet.tsx";
import { useSave } from "../../settings/parts/shared.tsx";

const none = (id: string) => `community.team.no-recording.${id}`;
export function Over({ port, event }: { port: TeamPort; event: EventWhole }) {
  const { t } = useI18n();
  const f = useFormat();
  const { run, busy, failed } = useSave();
  const [title, setTitle] = useState(str(event.row["title"]) ?? "");
  const [body, setBody] = useState(str(event.row["body"]) ?? "");
  const [adding, setAdding] = useState(false);
  // "There is none" is said on this device: nobody else is asked to remember it.
  const [asks, setAsks] = useState(() => readKept(none(event.id)) === null);
  const came = num(event.row["coming"]) ?? 0;
  const changed = title.trim() !== (str(event.row["title"]) ?? "") || body.trim() !== (str(event.row["body"]) ?? "");
  const add = port.me().can("library_items", "create");
  return (
    <div className="rn-form">
      <div className="col" style={{ gap: 6 }}>
        <h2 style={{ fontSize: 40 }}><bdi>{str(event.row["title"])}</bdi></h2>
        <p className="num">{f.slot(String(event.row["starts_at"]), String(event.row["ends_at"]))}{came === 0 ? "" : ` · ${t("pe.evCame", { n: came })}`}</p>
      </div>
      {event.recorded ? <Note icon="check" action={add ? <Btn onClick={() => setAdding(true)}>{t("pe.addMore")}</Btn> : undefined}>{t("pe.evRecorded")}</Note> : !add ? null : asks ? (
        <section className="yellow col" style={{ gap: 10 }}>
          <h3 style={{ fontSize: 26 }}>{t("pe.anythingToShow")}</h3>
          <p>{t("pe.anythingSub")}</p>
          <div className="row wrap"><Btn kind="ink" onClick={() => setAdding(true)}>{t("pe.addRecording")}</Btn><Btn kind="line" onClick={() => { keep(none(event.id), "1"); setAsks(false); }}>{t("pe.thereIsNone")}</Btn></div>
        </section>
      ) : <Btn className="start" icon="plus" onClick={() => setAdding(true)}>{t("pe.addRecording")}</Btn>}
      <Note title={t("pe.isPast")}>{t("pe.isPastSub")}</Note>
      <TextField label={t("pe.title")} value={title} maxLength={TITLE_MOST} dir="auto" onChange={(e) => setTitle(e.target.value)} {...(title.trim() === "" ? { error: t("pe.titleMissing") } : {})} />
      <TextBox className="pe-tall" label={t("pe.whatHappened")} value={body} maxLength={ABOUT_MOST} rows={5} onChange={(e) => setBody(e.target.value)} />
      {failed}
      {port.me().can("events", "update") ? <Btn kind="primary" large className="start" busy={busy} disabled={!changed || title.trim() === ""} onClick={() => void run(() => saveAfter(port, event.id, { title, body }), () => tell(t("pe.saved")))}>{t("pe.save")}</Btn> : null}
      {adding ? <Recording port={port} event={event.row} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
export function Cancelled({ event }: { event: EventWhole }) {
  const { t } = useI18n();
  const f = useFormat();
  const why = str(event.row["cancel_note"]);
  return (
    <div className="rn-form">
      <div className="col" style={{ gap: 6 }}><h2 style={{ fontSize: 40 }}><bdi>{str(event.row["title"])}</bdi></h2><p className="num">{f.slot(String(event.row["starts_at"]), String(event.row["ends_at"]))}</p></div>
      <Note tone="warn" icon="ban" title={t("pe.evCancelled")}>{why === null ? undefined : <p dir="auto">{why}</p>}</Note>
      <p className="mu">{t("pe.cancelledSub")}</p>
    </div>
  );
}
