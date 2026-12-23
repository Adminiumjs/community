/** The parts that are only fields: the name, talking and order, e-mail, money, and who answers for it. */
import { useState } from "react";

import { teamHref } from "../../../../app/address.ts";
import { Note } from "../../../../components/States.tsx";
import { Btn, Go, Tag, TextField } from "../../../../components/ui.tsx";
import { idOf } from "../../../../data/core/rows.ts";
import { BOUND } from "../../../../data/run/who.ts";
import { sellerMissing } from "../../../../data/run/settings.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { Drafts, Points } from "../../../../legal/Drafts.tsx";
import type { Readiness, WeeklyMail } from "../../../../staff/port.ts";
import { goTeam, tell } from "../../../../staff/state.ts";
import { LEGAL_NAMES, ReadOnce } from "../../levels/parts/Selling.tsx";
import { Pick, SaveRow, Text, useForm, Yes, type PartProps } from "./form.tsx";
import { lacksOf } from "./lacks.ts";
import { Ask, PictureField, Read, useSave } from "./shared.tsx";

const COUNTRIES = "AD AE AL AM AR AT AU AZ BA BD BE BG BH BR BY CA CH CL CN CO CR CY CZ DE DK DZ EC EE EG ES FI FR GB GE GR GT HK HR HU ID IE IL IN IQ IR IS IT JO JP KE KR KW KZ LB LI LK LT LU LV LY MA MC MD ME MK MT MX MY NG NL NO NZ OM PE PH PK PL PS PT PY QA RO RS RU SA SE SG SI SK SM SY TH TN TR TW TZ UA US UY UZ VE VN XK YE ZA".split(" ");
const CURRENCIES = "EUR USD GBP CHF AED AUD BGN BRL CAD CNY CZK DKK EGP HKD HUF ILS INR JPY KRW MAD MXN MYR NOK NZD PHP PLN QAR RON SAR SEK SGD THB TND TRY TWD UAH ZAR".split(" ");
/** Codes with the names people know, in the order of the names; one that is not in the list but stands in the row stays. */
function useCodes(type: "region" | "currency", codes: readonly string[], now: string): { value: string; label: string }[] {
  const { locale, t } = useI18n();
  const names = new Intl.DisplayNames([locale], { type, fallback: "code" });
  const all = now === "" || codes.includes(now) ? codes : [now, ...codes];
  const list = all.map((value) => ({ value, label: /^[A-Z]{2,3}$/.test(value) ? `${names.of(value) ?? value}${type === "currency" ? ` (${value})` : ""}` : value }));
  return type === "region" ? [{ value: "", label: t("rn.choose") }, ...list.sort((a, b) => a.label.localeCompare(b.label, locale))] : list;
}

export function NamePart(props: PartProps) {
  const { t } = useI18n();
  const form = useForm(props, ["name", "tagline", "about"]);
  const { port, row } = props;
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  const more = cover === undefined ? {} : { cover };
  return (
    <div className="rn-form">
      <Text form={form} column="name" label={t("rn.communityName")} hint={t("rn.communityNameHint")} />
      <Text form={form} column="tagline" label={t("rn.tagline")} hint={t("rn.taglineHint")} />
      <Text form={form} column="about" label={t("rn.about")} hint={t("rn.aboutHint")} />
      <PictureField port={port} table="settings" column="cover" label={t("rn.cover")} hint={t("rn.coverHint")} value={cover === undefined ? idOf(row["cover"]) : cover} onPick={setCover} />
      <SaveRow form={cover === undefined ? form : { ...form, patch: { ...form.patch, ...more } }} onSave={() => form.save(more, () => setCover(undefined))} />
    </div>
  );
}
export function TalkingPart(props: PartProps) {
  const { t } = useI18n();
  const form = useForm(props, ["show_likes", "edit_hours", "quiet_after_days", "report_days", "strikes_months", "contact_reports"]);
  return (
    <div className="rn-form">
      <Yes form={form} column="show_likes" label={t("rn.showLikes")} sub={t("rn.showLikesSub")} />
      <Text form={form} column="edit_hours" label={t("rn.editHours")} hint={t("rn.editHoursHint")} />
      <Text form={form} column="quiet_after_days" label={t("rn.quietAfter")} hint={t("rn.quietAfterHint")} />
      <h2 className="h3">{t("rn.order")}</h2>
      <Text form={form} column="report_days" label={t("rn.reportDays")} hint={t("rn.reportDaysHint")} />
      <Text form={form} column="strikes_months" label={t("rn.strikes")} hint={t("rn.strikesHint")} />
      <Text form={form} column="contact_reports" label={t("rn.authorities")} hint={t("rn.authoritiesHint")} />
      <SaveRow form={form} />
    </div>
  );
}
/** The postal address is Adminium's own setting: one for every mail to many people, whatever app it is from. */
function Postal({ port, mail }: { port: PartProps["port"]; mail: WeeklyMail }) {
  const { t } = useI18n();
  const saving = useSave();
  const [address, setAddress] = useState(mail.postal ?? "");
  const missing = lacksOf(t, { ...mail, lacks: mail.lacks.filter((l) => l !== "postal") });
  return (
    <div className="rn-form">
      {missing.length === 0 ? null : <Note tone="warn" icon="mail">{t("rn.lacks")} {missing.join(" ")}</Note>}
      <TextField label={t("rn.postal")} hint={t("rn.postalHint")} value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} />
      {saving.failed}
      <Btn busy={saving.busy} disabled={address.trim() === (mail.postal ?? "")} onClick={() => void saving.run(() => port.setPostal(address), () => tell(t("rn.saved")))}>{t("rn.postalSave")}</Btn>
    </div>
  );
}
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
export function MailPart(props: PartProps) {
  const { t, locale } = useI18n();
  const form = useForm(props, ["mails_on", "event_reminder_hours", "quiet_from", "quiet_to", "weekly_on", "weekly_day", "weekly_at"]);
  const [sure, setSure] = useState(false);
  const day = (i: number) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 0, 4 + i)));
  return (
    <>
      <div className="rn-form">
        <Yes form={form} column="mails_on" label={t("rn.mailsOn")} sub={t("rn.mailsOnSub")} />
        <Text form={form} column="event_reminder_hours" label={t("rn.remindEvents")} hint={t("rn.remindEventsHint")} />
        <div className="rn-pair">
          <Text form={form} column="quiet_from" label={t("rn.quietFrom")} />
          <Text form={form} column="quiet_to" label={t("rn.quietTo")} />
        </div>
        <p className="s mu">{t("rn.quietHint", { zone: props.port.zone() })}</p>
        <h2 className="h3">{t("rn.weekly")}</h2>
        <Yes form={form} column="weekly_on" label={t("rn.weeklyOn")} sub={t("rn.weeklyOnSub")} />
        <div className="rn-pair">
          <Pick form={form} column="weekly_day" label={t("rn.weeklyDay")} options={DAYS.map((value, i) => ({ value, label: day(i) }))} />
          <Text form={form} column="weekly_at" label={t("rn.weeklyAt")} />
        </div>
        <SaveRow form={form} onSave={() => (form.patch["mails_on"] === false ? setSure(true) : form.save())} />
        {sure ? <Ask title={t("rn.mailsOffTitle")} label={t("rn.mailsOffDo")} danger busy={form.busy} failed={form.failed} onClose={() => setSure(false)} onDo={() => form.save({}, () => setSure(false))}><p>{t("rn.mailsOffSays")}</p></Ask> : null}
      </div>
      <Read read={() => props.port.weekly()}>{(mail) => (mail === null ? <p className="s mu">{t("rn.postalElse")}</p> : <Postal port={props.port} mail={mail} />)}</Read>
    </>
  );
}
export const MoneyPart = (props: PartProps) => <Read read={() => Promise.all([props.port.page("memberships", { where: [{ column: "status", op: "in", value: BOUND }], limit: 1 }), props.port.page("levels", { limit: 1 })])}>{([held, levels]) => <Money {...props} held={held.total} levels={levels.total} />}</Read>;
function Money({ held, levels, ...props }: PartProps & { /** Memberships that run. */ held: number; levels: number }) {
  const { t } = useI18n();
  const form = useForm(props, ["currency", "vat_rate"]);
  const currencies = useCodes("currency", CURRENCIES, String(form.draft["currency"]));
  const [sure, setSure] = useState(false);
  const pay = props.port.payments();
  return (
    <div className="rn-form">
      <div className="row wrap between">
        <div className="grow" style={{ minWidth: 220 }}><p className="b">{t("rn.whereMoney")}</p><p className="mu">{pay.on && pay.online ? t("rn.moneyOn") : t("rn.moneyOff")}</p></div>
        <a className="btn" href="/studio/payments" target="_top">{t("rn.toPayments")}</a>
      </div>
      <Pick form={form} column="currency" label={t("rn.currency")} disabled={held > 0} options={currencies} hint={held > 0 ? t("rn.currencyFixed") : t("rn.currencyHint")} />
      <Text form={form} column="vat_rate" label={t("rn.vat")} hint={t("rn.vatHint")} />
      <SaveRow form={form} onSave={() => (form.patch["currency"] !== undefined && levels > 0 ? setSure(true) : form.save())}><Go href={teamHref("levels")} onGo={() => goTeam("levels")}>{t("rn.toLevels")}</Go></SaveRow>
      {sure ? <Ask title={t("rn.currencyTitle", { code: String(form.draft["currency"]) })} label={t("rn.save")} busy={form.busy} failed={form.failed} onClose={() => setSure(false)} onDo={() => form.save({}, () => setSure(false))}><p>{t("rn.currencySays")}</p></Ask> : null}
    </div>
  );
}
export function LawPart(props: PartProps & { ready: Readiness | null }) {
  const { t } = useI18n();
  const form = useForm(props, ["legal_name", "address", "email", "phone", "country", "sells_eu"]);
  const countries = useCodes("region", COUNTRIES, String(form.draft["country"]));
  const { row, port, ready } = props;
  const missing = sellerMissing(row);
  const texts = (ready?.legal ?? []).filter((l) => LEGAL_NAMES[l.kind] !== undefined);
  return (
    <>
      <section className="yellow col" style={{ gap: 6, padding: "26px 30px" }}><h2 style={{ fontSize: 32 }}>{t("rn.areDrafts")}</h2><p style={{ fontSize: 19 }}>{t("rn.youAnswer")}</p></section>
      <div className="rn-two">
        <div className="rn-stack">
          <section className="col">
            <h2 className="h2">{t("rn.whoRuns")}</h2>
            <p className="mu">{missing.length === 0 ? t("rn.whoRunsSub") : t("rn.whoRunsMissing")}</p>
            <div className="rn-form">
              <Text form={form} column="legal_name" label={t("rn.legalName")} hint={t("rn.legalNameHint")} />
              <Text form={form} column="address" label={t("rn.address")} hint={t("rn.addressHint")} />
              <div className="rn-pair rn-long"><Text form={form} column="email" label={t("rn.email")} hint={t("rn.emailHint")} /><Text form={form} column="phone" label={t("rn.phone")} aside={t("rn.optional")} type="tel" /></div>
              <Pick form={form} column="country" label={t("rn.country")} options={countries} hint={t("rn.countryHint")} />
              <Pick form={form} column="sells_eu" label={t("rn.sellsEu")} hint={t("rn.sellsEuHint")} options={[{ value: "", label: t("rn.byCountry") }, { value: "yes", label: t("rn.yes") }, { value: "no", label: t("rn.no") }]} />
              <SaveRow form={form} />
            </div>
          </section>
        </div>
        <div className="rn-stack">
          <section className="col">
            <h2 className="h2">{t("rn.texts")}</h2>
            <ul>
              {texts.map((l) => <li key={l.kind} className="rn-line row between" style={{ padding: "12px 0" }}><span className="b" style={{ fontSize: 18 }}>{t(LEGAL_NAMES[l.kind]!)}</span>{l.published ? <span className="s mu">{t("rn.published")}</span> : <Tag draft>{t("rn.draft")}</Tag>}</li>)}
              <li className="rn-line row between" style={{ padding: "12px 0" }}><span className="b" style={{ fontSize: 18 }}>{t("legal.houseRules")}</span><Go href={teamHref("settings", "rules")} onGo={() => goTeam("settings", "rules")}>{t("rn.edit")}</Go></li>
            </ul>
            <a className="btn start" href="/studio/legal" target="_top">{t("rn.readEdit")}</a>
            <p className="mu s">{t("rn.textsSub")}</p>
          </section>
          <Drafts port={port} settings={row} />
        </div>
      </div>
      <Points settings={row} />
      <ReadOnce port={port} now={{ settings: row }} all />
    </>
  );
}
