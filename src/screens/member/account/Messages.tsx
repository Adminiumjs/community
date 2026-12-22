/** One's messages with the team. Open to everybody with an account, whatever became of their membership. */
import { useState, type FormEvent } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Offline } from "../../../components/States.tsx";
import { Btn, Go, Icon, Tag, TextBox, TextField } from "../../../components/ui.tsx";
import type { MemberPort } from "../../../data/core/port.ts";
import { BODY_MAX, readThreads, SUBJECT_MAX, writeToTeam } from "../../../data/join/account.ts";
import { take } from "../../../data/join/handover.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { You } from "./parts/You.tsx";

/** So many messages may wait for an answer at once (`public.ts`, write_to_team). */
const MOST_OPEN = 5;

export default function Messages({ port, me }: MemberScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const [wish] = useState(() => take("message"));
  const read = useAsync(() => readThreads(port), [port, me?.id]);
  if (me === null) return null;
  const threads = read.status === "ready" ? read.value : [];
  const full = threads.filter((th) => th.state === "open").length >= MOST_OPEN;
  return (
    <You me={me} on="messages">
      <h1 className="h1 jn-mid">{t("nav.writeToTeam")}</h1>
      {full ? <Note icon="info">{t("jn.manyOpen", { n: MOST_OPEN })}</Note> : <Write port={port} subject={wish?.subject ?? ""} noticeId={wish?.noticeId ?? null} />}
      {read.status === "error" ? <Offline onRetry={read.reload} /> : read.status === "loading" ? <Loading /> : threads.length === 0 ? null : (
        <section className="col">
          <h2 className="h2">{t("jn.earlier")}</h2>
          <ul className="you-hub">
            {threads.map((th) => (
              <li key={th.id}>
                <Go href={hrefOf("message", th.id)} onGo={() => go("message", th.id)} className="plain">
                  <span className="grow"><span className="b" dir="auto">{th.subject}</span><span className="s mu" style={{ display: "block", fontWeight: 400 }}>{f.date(th.at)}</span></span>
                  {th.state === "answered" ? <Tag tone="pos">{t("jn.answered")}</Tag> : th.state === "closed" ? <Tag>{t("jn.closed")}</Tag> : null}
                  <Icon name="chevron-right" />
                </Go>
              </li>
            ))}
          </ul>
        </section>
      )}
    </You>
  );
}
function Write({ port, subject: first, noticeId }: { port: MemberPort; subject: string; noticeId: string | null }) {
  const { t } = useI18n();
  const words = useTrouble();
  const [subject, setSubject] = useState(first);
  const [body, setBody] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (subject.trim() === "" || body.trim() === "" || busy) return;
    setBusy(true);
    setError(null);
    try {
      go("message", await writeToTeam(port, subject, body, noticeId));
    } catch (cause) {
      setError(words(troubleOf(cause, port.now())));
      setBusy(false);
    }
  };
  return (
    <form className="col" style={{ gap: 20 }} noValidate onSubmit={(e) => void submit(e)}>
      <p className="jn-lead">{t("jn.onlyTeam")}</p>
      <TextField label={t("jn.about")} value={subject} maxLength={SUBJECT_MAX} dir="auto" onChange={(e) => setSubject(e.target.value)} error={tried && subject.trim() === "" ? t("jn.aboutMissing") : undefined} />
      <TextBox label={t("jn.message")} rows={6} value={body} maxLength={BODY_MAX} onChange={(e) => setBody(e.target.value)} error={tried && body.trim() === "" ? t("jn.messageMissing") : undefined} />
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <Btn kind="primary" type="submit" icon="send" busy={busy} className="start">{t("post.send")}</Btn>
    </form>
  );
}
