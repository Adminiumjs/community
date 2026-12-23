/** Cancelling a contract without signing in: who, which contract, when. No reason asked, nothing offered instead. */
import { CANCEL_FIELDS, CANCEL_PAGE_WORDS, checkCancellation, type Locale } from "@adminiumjs/legal-kit";
import { useState, type FormEvent } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Note } from "../../../components/States.tsx";
import { Btn, Go, Radio, SelectField, TextBox, TextField } from "../../../components/ui.tsx";
import { sendCancel, type Sent } from "../../../data/join/forms.ts";
import { hand } from "../../../data/join/handover.ts";
import { readShop } from "../../../data/join/offer.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { dayIn } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { FormDone } from "./parts/FormDone.tsx";
import "../../visitor/pay/parts/join.css";

type End = "earliest" | "day" | "now";
export default function Cancel({ port, me }: MemberScreenProps) {
  const { t, locale, colon } = useI18n();
  const f = useFormat();
  const words = useTrouble();
  const law = CANCEL_PAGE_WORDS[locale as Locale] ?? CANCEL_PAGE_WORDS["en-US"];
  // Without the list the form still goes: the community finds the contract by name and address.
  const shop = useAsync(() => readShop(port).catch(() => null), [port]);
  const levels = shop.status === "ready" ? (shop.value?.levels ?? []) : [];
  const [name, setName] = useState(me?.name ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [plan, setPlan] = useState("");
  const [end, setEnd] = useState<End>("earliest");
  const [day, setDay] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const today = dayIn(new Date(port.now()).toISOString(), port.zone);
  const kind = end === "now" ? "extraordinary" : "ordinary";
  const wrong = checkCancellation({ kind, name, email, reason: end === "now" ? reason : null, endsOn: end === "day" ? day : null });
  const badDay = end === "day" && (day === "" || day < today);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const form = e.currentTarget as HTMLElement;
    if (Object.keys(wrong).length > 0 || badDay) {
      setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setSent(await sendCancel(port, { kind, reason, name, email, plan: plan === "" ? null : plan, endsOn: end === "day" ? day : null }, locale));
    } catch (cause) {
      setError(words(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  const levelName = levels.find((l) => l.id === plan)?.name ?? t("jn.anyContract");
  const when = end === "day" ? f.dayYear(day === "" ? today : day) : end === "now" ? `${t("jn.endNow")}${colon}${reason}` : t("jn.endSoon");
  if (sent !== null) return <div className="narrow col" style={{ gap: 26 }}><FormDone title={t("jn.haveCancel")} sent={sent} email={email} sub={t("jn.haveCancelSub")} copy={[`${t("jn.name")}${colon}${name}`, `${t("jn.mailHere")}${colon}${email}`, `${t("jn.whichContract")}${colon}${levelName}`, `${t("jn.whenEnd")}${colon}${when}`]} /></div>;
  const signedIn = () => {
    hand({ what: "cancel" });
    go("membership");
  };
  return (
    <div className="jn">
      <form className="col" noValidate onSubmit={(e) => void submit(e)}>
        <div className="col" style={{ gap: 8 }}>
          <h1 className="h1">{t("legal.cancel")}</h1>
          <p className="jn-lead">{t("jn.noNeed")}</p>
        </div>
        {me === null ? null : <p><Go href={hrefOf("membership")} onGo={signedIn}>{t("jn.cancelHere")}</Go></p>}
        <TextField label={t("jn.name")} value={name} autoComplete="name" dir="auto" maxLength={CANCEL_FIELDS.name.max} onChange={(e) => setName(e.target.value)} error={tried && wrong.name !== undefined ? t("jn.nameMissing") : undefined} />
        <TextField label={t("jn.mailHere")} type="email" dir="ltr" autoComplete="email" value={email} maxLength={CANCEL_FIELDS.email.max} onChange={(e) => setEmail(e.target.value)} hint={t("jn.mailHint")} error={tried && wrong.email !== undefined ? t("signin.errEmail") : undefined} />
        {levels.length === 0 ? null : <SelectField label={t("jn.whichContract")} value={plan} onPick={setPlan} options={[{ value: "", label: t("jn.anyContract") }, ...levels.map((l) => ({ value: l.id, label: l.name }))]} />}
        <fieldset className="col" style={{ gap: 6 }}>
          <legend className="b">{t("jn.whenEnd")}</legend>
          <Radio name="end" checked={end === "earliest"} onChange={() => setEnd("earliest")} label={t("jn.endSoon")} />
          <Radio name="end" checked={end === "day"} onChange={() => setEnd("day")} label={t("jn.endDay")} />
          {end === "day" ? <TextField label={t("jn.day")} type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} error={tried && badDay ? t("jn.dayMissing") : undefined} /> : null}
          <Radio name="end" checked={end === "now"} onChange={() => setEnd("now")} label={t("jn.endNow")} sub={t("jn.endNowSub")} />
          {end === "now" ? <TextBox label={law.reason} rows={3} value={reason} maxLength={CANCEL_FIELDS.reason.max} onChange={(e) => setReason(e.target.value)} error={tried && wrong.reason !== undefined ? t("jn.reasonMissing") : undefined} /> : null}
        </fieldset>
        {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
        <Btn kind="primary" large type="submit" busy={busy} className="start">{law.confirm}</Btn>
      </form>
      <div className="jn-side jn-keep">
        <section className="yellow col" style={{ gap: 8 }}>
          <h2 className="h3">{t("jn.endsWith")}</h2>
          <p>{t("jn.mailAtOnce")}</p>
        </section>
      </div>
    </div>
  );
}
