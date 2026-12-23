/** Around the levels: whether anybody can buy one now and what is missing, what to read once, and what was announced. */
import { Note } from "../../../../components/States.tsx";
import { Btn, Go, Tag, YellowPanel } from "../../../../components/ui.tsx";
import { teamHref } from "../../../../app/address.ts";
import { num } from "../../../../data/core/rows.ts";
import type { LevelsNow } from "../../../../data/run/levels.ts";
import { draftsLeft, markRead, readAt, sellerMissing, WARNINGS } from "../../../../data/run/settings.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { Readiness, TeamPort } from "../../../../staff/port.ts";
import { goTeam } from "../../../../staff/state.ts";
import { useNames, useSave } from "../../settings/parts/shared.tsx";

export const LEGAL_NAMES: Record<string, MessageKey> = { legal_notice: "legal.notice", privacy: "legal.privacy", terms: "legal.terms", withdrawal_info: "legal.withdraw", accessibility: "legal.accessibility" };
const SERVICES: Record<string, string> = { stripe: "Stripe", paypal: "PayPal" };
/** What keeps a visitor from buying, each with the page that mends it. */
export function Missing({ port, now, ready }: { port: TeamPort; now: LevelsNow; ready: Readiness | null }) {
  const { t } = useI18n();
  const names = useNames();
  const pay = port.payments();
  const texts = draftsLeft(ready).filter((k) => LEGAL_NAMES[k] !== undefined);
  const seller = sellerMissing(now.settings);
  const connected = pay.on && pay.online;
  return (
    <>
      {connected ? null : <Note icon="credit-card" title={t("rn.prepare")} action={<a className="btn" href="/studio/payments" target="_top">{t("rn.connectOne")}</a>}>{t("rn.prepareSub")}</Note>}
      {connected && ready !== null && !ready.selling ? <Note tone="warn" icon="credit-card" title={t("rn.sellingOff")} action={<a className="btn" href="/studio/payments?tab=memberships" target="_top">{t("rn.toPayments")}</a>}>{t("rn.sellingOffSub")}</Note> : null}
      {seller.length > 0 ? <Note icon="scale" title={t("rn.sayWhoSells")} action={<Btn onClick={() => goTeam("settings", "law")}>{t("rn.fillIn")}</Btn>}>{t("rn.sayWhoSellsSub")}</Note> : null}
      {texts.length > 0 ? <Note icon="scale" title={t("rn.textsMissing", { names: names(texts.map((k) => t(LEGAL_NAMES[k]!))) })} action={<a className="btn" href="/studio/legal" target="_top">{t("rn.toTexts")}</a>}>{t("rn.textsMissingSub")}</Note> : null}
    </>
  );
}
export function OnSale({ port, now, n, onAdd }: { port: TeamPort; now: Pick<LevelsNow, "settings">; n: number; onAdd: (() => void) | null }) {
  const { t } = useI18n();
  const names = useNames();
  const services = port.payments().services.map((s) => SERVICES[s] ?? t("rn.testService"));
  if (n === 0) return <YellowPanel title={t("rn.allFree")} action={onAdd === null ? undefined : <Btn kind="ink" icon="plus" onClick={onAdd}>{t("rn.addLevel")}</Btn>}>{t("rn.allFreeSub")}</YellowPanel>;
  return <YellowPanel title={t(n === 1 ? "rn.oneOnOffer" : "rn.someOnOffer", { n })}>{t((num(now.settings["vat_rate"]) ?? 0) > 0 ? "rn.withTax" : "rn.noTax")}{services.length === 0 ? "" : ` ${t("rn.paidBy", { services: names(services, true) })}`}</YellowPanel>;
}
/** Three things to read before selling. Read once, they go to the settings, where they can be read again. */
export function ReadOnce({ port, now, all = false }: { port: TeamPort; now: Pick<LevelsNow, "settings">; /** With the ones that were read. */ all?: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave();
  const list = WARNINGS.filter((w) => all || readAt(now.settings, w) === null);
  if (list.length === 0) return null;
  return (
    <section className="col" style={{ gap: 14 }}>
      <h2 className="h3">{t("rn.readOnce")}</h2>
      <div className="rn-three">
        {list.map((w) => {
          const at = readAt(now.settings, w);
          return (
            <div key={w} className="card pad col" style={{ gap: 6 }}>
              <h3 className="b" style={{ fontFamily: "var(--font-text)", letterSpacing: 0 }}>{t(`rn.warn.${w}`)}</h3>
              <p className="mu">{t(`rn.warnSub.${w}`)}</p>
              {at === null ? <Btn kind="quiet" icon="check" className="start" busy={save.busy} aria-label={t("rn.readNamed", { title: t(`rn.warn.${w}`) })} onClick={() => void save.run(() => markRead(port, now.settings, w))}>{t("rn.readClose")}</Btn> : <p className="s su">{t("rn.readOn", { day: f.date(at) })}</p>}
            </div>
          );
        })}
      </div>
      <p><Tag draft>{t("rn.draftText")}</Tag></p>
      {save.failed}
    </section>
  );
}
export function Announced({ now }: { now: LevelsNow }) {
  const { t } = useI18n();
  const f = useFormat();
  const names = useNames();
  if (now.notices.length === 0) return null;
  return (
    <section className="col" style={{ gap: 4 }}>
      <h2 className="h3">{t("rn.announced")}</h2>
      <ul>
        {[...now.notices].reverse().map((n) => (
          <li key={n.id} className="rn-line row wrap between">
            <div className="grow" style={{ minWidth: 240 }}>
              <p className="b">{n.title}</p>
              <p dir="auto">{n.body}</p>
              <p className="s mu">{t("rn.noticeFrom", { day: f.dayYear(n.from), levels: names([...new Set(now.levels.filter((l) => n.levels.includes(l.id)).map((l) => l.name))]) })}{n.leaveUntil === null ? null : <> {t("rn.noticeLeave", { day: f.dayYear(n.leaveUntil) })}</>}</p>
            </div>
            {n.due && n.levels[0] !== undefined ? <Go className="btn" href={teamHref("level", n.levels[0])} onGo={() => goTeam("level", n.levels[0]!)}>{t("rn.makeChange")}</Go> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
