/** What a membership opens, how it is paid, what was paid, and the offer as it was sold. */
import { Note } from "../../../../components/States.tsx";
import { Btn, Icon, Mono, Tag } from "../../../../components/ui.tsx";
import type { Community } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { mailed, receiptsOf, type Held } from "../../../../data/join/membership.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { say } from "../../../../state/app.ts";
import { useMoney } from "../../../visitor/pay/parts/money.ts";
import { serviceName, useAct } from "./useAct.ts";
import { Part } from "./You.tsx";

export function OpensList({ held }: { held: Held }) {
  const { t } = useI18n();
  const lines = held.level?.opens.map((s) => ({ name: s.name, about: s.about })) ?? held.sold?.opens.map((name) => ({ name, about: null as string | null })) ?? [];
  if (lines.length === 0) return null;
  return <Part title={t("jn.whatOpens")}><ul className="jn-lines">{lines.map((s) => <li key={s.name}><p className="b" dir="auto">{s.name}</p>{s.about === null ? null : <p className="mu" dir="auto">{s.about}</p>}</li>)}</ul></Part>;
}
export function HowPaid({ port, community, held }: { port: MemberPort; community: Community; held: Held }) {
  const { t, locale } = useI18n();
  const { act, busy, error } = useAct(port);
  const { mine } = held;
  const service = serviceName(mine.service);
  const change = async () => {
    // The sample community has no payment service whose page could open.
    if ((await act(() => port.memberships.manage(mine.id, { locale }))) && port.source !== "live") say(t("jn.madeUpService"));
  };
  return (
    <Part title={t("jn.howPaid")}>
      <p>{mine.way === "provider" ? t("jn.keptAt", { service: service ?? t("jn.theService"), name: community.name }) : mine.way === "trial" ? t("jn.nothingKept") : t("jn.byLink")}</p>
      {mine.actions.includes("manage") ? <Btn icon="external-link" className="start" busy={busy} onClick={() => void change()}>{service === null ? t("jn.changeAtService") : t("jn.changeAt", { service })}</Btn> : null}
      {mine.actions.includes("pay") ? <Btn kind="primary" className="start" busy={busy} onClick={() => void act(() => port.memberships.pay(mine.id))}>{t("jn.payDue")}</Btn> : null}
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
    </Part>
  );
}
/** Adminium mails a receipt for each payment; no page can hand one out again. */
export function Receipts({ held }: { held: Held[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const all = held.flatMap((h) => receiptsOf(h).map((p) => ({ ...p, level: p.level === "" ? h.name : p.level }))).sort((a, b) => b.from.localeCompare(a.from));
  if (all.length === 0) return null;
  return (
    <Part title={t("jn.receipts")}>
      <ul>
        {all.map((p) => (
          <li key={p.id} className="you-receipt">
            <span>{f.date(p.from)}</span>
            <span className="b num" style={{ textAlign: "end" }}>{f.money(p.amount)}</span>
            <span className="s mu">{p.kind === "fee" ? t("jn.kindFee") : p.kind === "difference" ? t("jn.kindDifference", { level: p.level }) : <bdi>{p.level}</bdi>}{p.ref === null ? null : <> · <Mono>{p.ref}</Mono></>}</span>
            {p.state === "paid" && p.back === 0 ? <span /> : p.back > 0 && p.state !== "disputed" ? <Tag>{t("jn.backSum", { price: f.money(p.back) })}</Tag> : <Tag tone={p.state === "disputed" ? "warn" : undefined}>{t(p.state === "disputed" ? "jn.disputed" : "jn.givenBack")}</Tag>}
          </li>
        ))}
      </ul>
      <p className="s mu">{t("jn.receiptsMail")}</p>
    </Part>
  );
}
export function SoldAs({ community, held }: { community: Community; held: Held }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const { sold, soldAt } = held;
  if (sold === null || soldAt === null) return null;
  return (
    <details className="jn-open">
      <summary><span className="s mu grow">{t(community.vatRate > 0 ? "jn.soldOn" : "jn.soldOnPlain", { day: f.date(soldAt), price: money.per(sold.price, sold.period) })} <span style={{ textDecoration: "underline" }}>{t("jn.asItWas")}</span></span><Icon name="chevron-down" /></summary>
      <div className="col" style={{ paddingBottom: 18 }}>
        <h3 className="h3" dir="auto">{sold.name}</h3>
        {sold.text === null ? null : <p dir="auto">{sold.text}</p>}
        {sold.opens.length === 0 ? null : <p>{t("jn.opens", { spaces: list(sold.opens) })}</p>}
        <p>{t("jn.until", { price: money.per(sold.price, sold.period) })}</p>
        {mailed(held.mails, "welcome", held.rowId) === "sent" ? <p className="s mu">{t("jn.termsInMail")}</p> : null}
      </div>
    </details>
  );
}
