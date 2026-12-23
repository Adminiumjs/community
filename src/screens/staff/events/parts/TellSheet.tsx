/** Telling everybody of an event's space about it: a post of the team there, with a mail to whoever wants such mails. */
import { useState } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Btn, TextBox, TextField } from "../../../../components/ui.tsx";
import { idOf, str } from "../../../../data/core/rows.ts";
import type { EventWhole } from "../../../../data/people/events.ts";
import { TEXT_MOST, TITLE_MOST, writePost } from "../../../../data/people/posts.ts";
import { countHears } from "../../../../data/people/spaces.ts";
import { memberAddress } from "../../../../data/run/start.ts";
import { teamHref } from "../../../../app/address.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { useSave } from "../../settings/parts/shared.tsx";

export function TellSheet({ port, event, spaceName, onClose }: { port: TeamPort; event: EventWhole; spaceName: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const spaceId = idOf(event.row["space_id"]) ?? "";
  const { run, busy, failed } = useSave();
  const count = useAsync(() => countHears(port, spaceId), [spaceId]);
  const [title, setTitle] = useState(() => str(event.row["title"]) ?? "");
  const [body, setBody] = useState(() => {
    const where = event.row["where_kind"] === "place" ? (str(event.row["place"]) ?? "") : t("pe.inCall");
    return `${f.slot(String(event.row["starts_at"]), String(event.row["ends_at"]))}, ${where}\n\n${memberAddress(`events/${event.id}`, teamHref("today"), location.origin)}`;
  });
  const n = count.status === "ready" ? count.value : 0;
  return (
    <Sheet
      title={t("pe.tellTitle")} onClose={onClose}
      foot={<><Btn kind="primary" large icon="send" busy={busy} disabled={count.status !== "ready" || title.trim() === ""} onClick={() => void run(() => writePost(port, { spaceId, question: false, title, body, film: "", pinned: false, pictures: [], words: [], files: [] }, n !== null && n > 0), () => { tell(t(n === null || n === 0 ? "pe.postIsIn" : "pe.mailsGo")); onClose(); })}>{n === null || n === 0 ? t("pe.onlyPost") : t(n === 1 ? "pe.sendMailOne" : "pe.sendMails", { n })}</Btn><Btn large onClick={onClose}>{t("pe.tellLater")}</Btn></>}
    >
      {count.status === "loading" ? <Loading /> : count.status === "error" ? <Offline onRetry={count.reload} /> : <p style={{ fontSize: 18 }}>{n === null ? t("pe.mailsOff") : n === 0 ? t("pe.mailsNobody") : t("pe.tellSub", { space: spaceName })}</p>}
      <TextField label={t("pe.title")} value={title} maxLength={TITLE_MOST} dir="auto" onChange={(e) => setTitle(e.target.value)} />
      <TextBox className="pe-tall" label={t("pe.text")} value={body} maxLength={TEXT_MOST} rows={5} onChange={(e) => setBody(e.target.value)} />
      {n !== null && n > 0 ? <Note>{t("pe.noWayBack")}</Note> : null}
      {failed}
    </Sheet>
  );
}
