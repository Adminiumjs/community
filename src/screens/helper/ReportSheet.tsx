/** A member says that a post, an answer or a card is wrong. It is named already, so two presses are enough. */
import { useState } from "react";

import type { ReportSheetProps } from "../../app/pieces.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Note } from "../../components/States.tsx";
import { Btn, TextBox } from "../../components/ui.tsx";
import { Refused } from "../../data/core/port.ts";
import { decideBy, deciders, decideWithin, INSIDE, NOTE_MOST, sendFromInside, whose, type Reason } from "../../data/order/reporting.ts";
import { hidePerson } from "../../data/talk/hidden.ts";
import { troubleOf } from "../../data/talk/trouble.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { say } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useTrouble } from "../member/post/parts/trouble-words.ts";
import { OneOf, REASON, useOr } from "../visitor/report/parts.tsx";

const TITLE: Record<ReportSheetProps["about"]["target"], [named: MessageKey, plain: MessageKey]> = { post: ["or.in.post", "or.in.postPlain"], comment: ["or.in.answer", "or.in.answerPlain"], card: ["or.in.person", "or.in.personPlain"] };

export default function ReportSheet({ port, about, onClose }: ReportSheetProps) {
  const { t } = useI18n();
  const f = useFormat();
  const trouble = useTrouble();
  const or = useOr();
  const read = useAsync(async () => {
    const [who, names, days] = await Promise.all([whose(port, about).catch(() => null), deciders(port).catch((): string[] => []), decideWithin(port).catch(() => 7)]);
    return { who, names, days };
  }, [port, about.target, about.id]);
  const { who, names, days } = read.status === "ready" ? read.value : { who: null, names: [], days: 7 };
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ ref: string; by: string } | null>(null);
  const name = who?.name ?? null;
  const first = name?.split(/\s+/)[0] ?? "";
  const send = async () => {
    if (reason === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      const ref = await sendFromInside(port, about, reason, note);
      setSent({ ref, by: decideBy(port.now(), reason, days) });
    } catch (cause) {
      // Five that nobody has decided yet are the most one person can have open.
      setError(cause instanceof Refused && cause.code === "PUBLIC_LIMIT_REACHED" ? t("or.in.five") : trouble(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  const hide = async () => {
    setBusy(true);
    try {
      await hidePerson(port, who!.cardId!);
      onClose(sent!.ref);
      say(t("or.in.hidden", { name: first }));
    } catch (cause) {
      setError(trouble(troubleOf(cause, port.now())));
      setBusy(false);
    }
  };
  if (sent !== null)
    return (
      <Sheet title={t("or.in.thanks")} onClose={() => onClose(sent.ref)}>
        <p className="or-big">{t("or.in.then", { names: or(names), when: f.when(sent.by) })}</p>
        <p className="mu">{t("or.in.false")}</p>
        {who?.cardId == null || who.team ? null : <><p>{t("or.in.until", { name: first })}</p><Btn large wide busy={busy} onClick={() => void hide()}>{t("pt.hide", { name: first })}</Btn></>}
        {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
        <Btn kind="primary" large wide disabled={busy} onClick={() => onClose(sent.ref)}>{t("or.in.done")}</Btn>
      </Sheet>
    );
  const [named, plain] = TITLE[about.target];
  return (
    <Sheet title={name === null ? t(plain) : t(named, { name: about.target === "card" ? name : first })} onClose={() => onClose(null)}>
      <OneOf name="reason" wide legend={t("or.in.what")} options={INSIDE.map((r) => ({ value: r, label: t(REASON[r]) }))} value={reason} onPick={setReason} />
      <TextBox className="or-box" label={t("or.in.note")} aside={t("or.in.optional")} rows={2} maxLength={NOTE_MOST} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="s mu">{t(names.length === 1 ? "or.in.seesOne" : "or.in.sees", { names: or(names, true) })}</p>
      {who?.team === true ? <p className="s mu">{t("or.in.team")}</p> : null}
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <Btn kind="primary" large wide busy={busy} disabled={reason === null} onClick={() => void send()}>{t("post.send")}</Btn>
    </Sheet>
  );
}
