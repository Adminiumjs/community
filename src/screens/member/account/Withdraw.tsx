/** Withdrawing from a contract without signing in. The page never says that the right is over: whether it is, the community reads. */
import { WITHDRAW_FIELDS, WITHDRAWAL_BUTTONS, checkWithdrawal, type Locale } from "@adminiumjs/legal-kit";
import { useRef, useState, type FormEvent } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Note } from "../../../components/States.tsx";
import { Btn, Go, TextField } from "../../../components/ui.tsx";
import { sendWithdrawal, type Sent } from "../../../data/join/forms.ts";
import { readShop } from "../../../data/join/offer.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { FormDone } from "./parts/FormDone.tsx";
import "../../visitor/pay/parts/join.css";

export default function Withdraw({ port, me }: MemberScreenProps) {
  const { t, locale, colon } = useI18n();
  const words = useTrouble();
  const buttons = WITHDRAWAL_BUTTONS[locale as Locale] ?? WITHDRAWAL_BUTTONS["en-US"];
  const shop = useAsync(() => readShop(port).catch(() => null), [port]);
  const levels = shop.status === "ready" ? (shop.value?.levels ?? []) : [];
  const [name, setName] = useState(me?.name ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [contract, setContract] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const key = useRef(crypto.randomUUID());
  const wrong = checkWithdrawal({ name, email, order_ref: contract, scope: "all" });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const form = e.currentTarget as HTMLElement;
    if (Object.keys(wrong).length > 0) {
      setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setSent(await sendWithdrawal(port, { name, email, contract }, locale, key.current));
    } catch (cause) {
      setError(words(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  if (sent !== null) return <div className="narrow col" style={{ gap: 26 }}><FormDone title={t("jn.haveWithdraw")} sent={sent} email={email} sub={t("jn.haveWithdrawSub")} copy={[`${t("jn.name")}${colon}${name}`, `${t("jn.mailHere")}${colon}${email}`, `${t("jn.whichContract")}${colon}${contract}`]} /></div>;
  return (
    <div className="jn">
      <form className="col" noValidate onSubmit={(e) => void submit(e)}>
        <div className="col" style={{ gap: 8 }}>
          <h1 className="h1">{t("legal.withdraw")}</h1>
          <p className="jn-lead">{t("jn.withdrawSub")}</p>
        </div>
        {me === null ? null : <p><Go href={hrefOf("membership")} onGo={() => go("membership")}>{t("jn.withdrawHere")}</Go></p>}
        <TextField label={t("jn.name")} value={name} autoComplete="name" dir="auto" maxLength={WITHDRAW_FIELDS.name.max} onChange={(e) => setName(e.target.value)} error={tried && wrong.name !== undefined ? t("jn.nameMissing") : undefined} />
        <TextField label={t("jn.mailHere")} type="email" dir="ltr" autoComplete="email" value={email} maxLength={WITHDRAW_FIELDS.email.max} onChange={(e) => setEmail(e.target.value)} hint={t("jn.mailHint")} error={tried && wrong.email !== undefined ? t("signin.errEmail") : undefined} />
        <TextField label={t("jn.whichContract")} list="jn-levels" dir="auto" value={contract} maxLength={WITHDRAW_FIELDS.order_ref.max} onChange={(e) => setContract(e.target.value)} hint={t("jn.contractHint")} error={tried && wrong.order_ref !== undefined ? t(wrong.order_ref === "digits" ? "jn.contractDigits" : "jn.contractMissing") : undefined} />
        <datalist id="jn-levels">{levels.map((l) => <option key={l.id} value={l.name} />)}</datalist>
        {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
        <Btn kind="primary" large type="submit" busy={busy} className="start">{buttons.confirm}</Btn>
      </form>
      <div className="jn-side jn-keep">
        <section className="yellow col" style={{ gap: 8 }}>
          <h2 className="h3">{t("jn.atOnce")}</h2>
          <p>{t("jn.weGiveBack")}</p>
          <p>{t("jn.exactSum")}</p>
        </section>
      </div>
    </div>
  );
}
