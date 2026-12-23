/** A new conversation, with one person or with each of several: everybody gets their own, and sees nobody else in it. */
import { useRef, useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Note } from "../../../components/States.tsx";
import { Avatar, Btn, Find, TextBox, TextField } from "../../../components/ui.tsx";
import type { Face } from "../../../data/people/ask.ts";
import { readMembers } from "../../../data/people/members.ts";
import { BODY_MOST, NoCard, SUBJECT_MOST, TOGETHER, writeTo } from "../../../data/people/threads.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { changed, tell } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { FacePic, useNamed } from "../member/shared.tsx";
import { useNames } from "../settings/parts/shared.tsx";

/** `to`: whom, or null to choose somebody first. */
export function NewMessage({ port, to, onClose }: { port: TeamPort; to: readonly Pick<Face, "id" | "name">[] | null; onClose: (threadId: string | null) => void }) {
  const { t } = useI18n();
  const named = useNamed();
  const names = useNames();
  const [chosen, setChosen] = useState(to);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "failed" | "card">("idle");
  const sent = useRef(new Set<string>());
  const people = (chosen ?? []).slice(0, TOGETHER);
  const send = async () => {
    if (state === "busy") return;
    setState("busy");
    try {
      const { firstId } = await writeTo(port, people.map((p) => p.id), subject, body, sent.current);
      tell(people.length === 1 ? t("pe.msgSentOne", { name: named(people[0]!.name) }) : t("pe.msgSent", { n: people.length }));
      changed();
      onClose(people.length === 1 ? firstId : null);
    } catch (error) {
      setState(error instanceof NoCard ? "card" : "failed");
    }
  };
  if (chosen === null) return <Sheet title={t("pe.msgWhom")} onClose={() => onClose(null)}><Whom port={port} onPick={(p) => setChosen([p])} /></Sheet>;
  return (
    <Sheet
      title={people.length === 1 ? t("pe.msgTo", { name: named(people[0]!.name) }) : t("pe.msgToMany", { n: people.length })}
      onClose={() => onClose(null)}
      foot={<><Btn kind="primary" large icon="send" busy={state === "busy"} disabled={subject.trim() === "" || body.trim() === ""} onClick={() => void send()}>{people.length === 1 ? t("pe.send") : t("pe.sendN", { n: people.length })}</Btn><Btn large onClick={() => onClose(null)}>{t("pe.back")}</Btn></>}
    >
      {people.length > 1 ? <p className="mu">{t("pe.msgEach")} <bdi>{t("common.sentence", { words: names([...people.slice(0, 3).map((p) => named(p.name)), ...(people.length > 3 ? [t("pe.andMore", { n: people.length - 3 })] : [])]) })}</bdi></p> : <p className="mu">{t("pe.msgOne")}</p>}
      {(chosen.length > TOGETHER) ? <Note icon="info">{t("pe.msgFirstOnly", { n: TOGETHER })}</Note> : null}
      <TextField label={t("pe.msgAbout")} value={subject} maxLength={SUBJECT_MOST} onChange={(e) => setSubject(e.target.value)} dir="auto" />
      <TextBox className="pe-tall" label={t("pe.msgText")} rows={6} value={body} maxLength={BODY_MOST} onChange={(e) => setBody(e.target.value)} />
      {state === "failed" ? <Note tone="danger" icon="circle-alert" alert>{sent.current.size === 0 ? t("state.notSent") : t("pe.msgSome", { n: sent.current.size, total: people.length })}</Note> : null}
      {state === "card" ? <Note tone="warn" icon="user-round" alert>{t("pe.needCard")}</Note> : null}
    </Sheet>
  );
}

/** Somebody by name or address, found by the server. */
export function Whom({ port, onPick }: { port: TeamPort; onPick: (p: Face) => void }) {
  const { t } = useI18n();
  const named = useNamed();
  const [asked, setAsked] = useState("");
  const hits = useAsync(() => readMembers(port, { search: asked, limit: 20 }), [asked]);
  return (
    <div className="col">
      <Find label={t("pe.search")} value={asked} onChange={setAsked} />
      <ul className="rn-people">
        {(hits.status === "ready" ? hits.value.rows : []).slice(0, 20).map((p) => (
          <li key={p.id}><Btn kind="quiet" onClick={() => onPick(p)}><span className="row">{p.picture === null ? <Avatar name={p.name} size={32} /> : <FacePic port={port} name={p.name} picture={p.picture} size={32} />}{named(p.name)}{p.name === null ? <bdi className="mu s">{p.email}</bdi> : null}</span></Btn></li>
        ))}
      </ul>
      {hits.status === "ready" && hits.value.rows.length === 0 ? <p className="mu">{t("pe.noHit", { typed: asked.trim() })}</p> : null}
      {hits.status === "ready" && hits.value.next !== null ? <p className="mu s">{t("pe.moreFit")}</p> : null}
    </div>
  );
}
