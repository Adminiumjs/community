/** One conversation with the team. */
import { useState, type FormEvent } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Nothing, Offline } from "../../../components/States.tsx";
import { Back, Btn, TextBox } from "../../../components/ui.tsx";
import { readCards } from "../../../data/core/cards.ts";
import { answerTeam, BODY_MAX, readThread } from "../../../data/join/account.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { You } from "./parts/You.tsx";

export default function Message({ port, me, rest }: MemberScreenProps) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const words = useTrouble();
  const read = useAsync(async () => {
    const [found, cards] = await Promise.all([rest === null ? Promise.resolve(null) : readThread(port, rest), readCards(port, []).catch(() => null)]);
    return { found, cards };
  }, [port, rest, me?.id]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (me === null) return null;
  const back = <Back href={hrefOf("messages")} onGo={() => go("messages")}>{t("nav.messages")}</Back>;
  if (read.status === "error") return <You me={me} on="messages" inside>{back}<Offline onRetry={read.reload} /></You>;
  if (read.status === "loading") return <You me={me} on="messages" inside>{back}<h1 className="vh">{t("nav.messages")}</h1><Loading /></You>;
  const { found, cards } = read.value;
  if (found === null) return <You me={me} on="messages" inside>{back}<h1 className="vh">{t("nav.messages")}</h1><Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing></You>;
  const { thread, messages } = found;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (body.trim() === "" || busy) return;
    setBusy(true);
    setError(null);
    try {
      await answerTeam(port, thread.id, body);
      setBody("");
      read.reload();
    } catch (cause) {
      setError(words(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  return (
    <You me={me} on="messages" inside>
      {back}
      <h1 className="h1 jn-mid" dir="auto">{thread.subject}</h1>
      <ol className="col" style={{ gap: 14 }}>
        {messages.map((m) => (
          <li key={m.id} className="you-said" {...(m.fromTeam ? { "data-team": "" } : {})}>
            <p className="s mu"><b>{m.fromTeam ? (cards?.of({ by_team: true, team_id: m.teamId }).name ?? t("person.team")) : t("nav.you")}</b>{comma}{f.when(m.at)}</p>
            <p className="p" dir="auto">{m.body}</p>
          </li>
        ))}
      </ol>
      {messages.at(-1)?.fromTeam === true || thread.state !== "open" ? null : <p className="mu" role="status">{t("jn.weAnswer")}</p>}
      {thread.state === "closed" ? <p className="mu">{t("jn.closedSub")}</p> : (
        <form className="col" onSubmit={(e) => void send(e)}>
          <TextBox label={t("jn.message")} rows={4} value={body} maxLength={BODY_MAX} onChange={(e) => setBody(e.target.value)} />
          {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
          <Btn type="submit" icon="send" busy={busy} disabled={body.trim() === ""} className="start">{t("post.send")}</Btn>
        </form>
      )}
    </You>
  );
}
