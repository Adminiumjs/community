/** Another level: what is charged today, what from when, and what it opens. Read from Adminium before anybody agrees to it. */
import { buttonWords, type Locale } from "@adminiumjs/legal-kit";
import { useState } from "react";

import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Btn, Radio } from "../../../../components/ui.tsx";
import type { Community } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import type { Held } from "../../../../data/join/membership.ts";
import type { Level } from "../../../../data/join/offer.ts";
import { reasonOf, refusedOf } from "../../../../data/join/paying.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { say } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { useMoney } from "../../../visitor/pay/parts/money.ts";
import { useAct } from "./useAct.ts";

export function Change({ port, community, held, levels, first, onDone }: { port: MemberPort; community: Community; held: Held; levels: Level[]; first: string | null; onDone: () => void }) {
  const { t, comma } = useI18n();
  const money = useMoney();
  const others = levels.filter((l) => l.id !== held.mine.plan);
  const [picked, setPicked] = useState<string | null>(first ?? (others.length === 1 ? others[0]!.id : null));
  const [sure, setSure] = useState(first !== null || others.length === 1);
  const level = others.find((l) => l.id === picked);
  const stay = <Btn large wide onClick={onDone}>{t("jn.stayOn", { level: held.name })}</Btn>;
  if (!held.mine.actions.includes("change")) return <><h1 className="h1 jn-mid">{t("jn.change")}</h1><p className="jn-lead">{t("jn.notNowAny")}</p>{stay}</>;
  if (sure && level !== undefined) return <Terms key={level.id} {...{ port, community, held, level, onDone, stay }} />;
  return (
    <>
      <h1 className="h1 jn-mid">{t("jn.change")}</h1>
      <fieldset className="col" style={{ gap: 10 }}>
        <legend className="vh">{t("jn.change")}</legend>
        {others.map((l) => <Radio key={l.id} boxed name="level" checked={picked === l.id} onChange={() => setPicked(l.id)} label={`${l.name}${comma}${money.per(l.price, l.period, l.every)}`} sub={l.about === null ? undefined : <bdi>{l.about}</bdi>} />)}
      </fieldset>
      <Btn kind="primary" large wide disabled={level === undefined} onClick={() => setSure(true)}>{t("jn.goOn")}</Btn>
      {stay}
    </>
  );
}
function Terms({ port, community, held, level, onDone, stay }: { port: MemberPort; community: Community; held: Held; level: Level; onDone: () => void; stay: React.ReactNode }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const { act, busy, error } = useAct(port);
  const { mine } = held;
  // At once, where it is dearer and the service can: what it costs today comes from Adminium. Else from the next payment on.
  const told = useAsync(async () => {
    if (!mine.actions.includes("upgrade")) return null;
    try {
      return await port.memberships.preview(mine.id, level.id);
    } catch (cause) {
      const why = reasonOf(cause);
      if (why === "not-an-upgrade" || why === "not-now" || why === "not-supported") return null;
      throw refusedOf(cause);
    }
  }, [port, mine.id, level.id]);
  const title = <h1 className="h1 jn-mid">{t("jn.changeTo", { level: level.name })}</h1>;
  if (told.status === "loading") return <>{title}<Loading /></>;
  if (told.status === "error") return <>{title}<Offline onRetry={told.reload} />{stay}</>;
  const now = told.value;
  const renews = mine.renewsAt === null ? "" : f.day(mine.renewsAt);
  const each = money.each(level.period, level.every);
  const costs = now !== null || level.price > held.price;
  const change = async () => {
    if (await act(() => port.memberships.change(mine.id, level.id, now === null ? "renewal" : "now"))) {
      say(now === null ? t("jn.changedLater", { level: level.name, day: renews }) : t("jn.changedNow", { level: level.name }));
      onDone();
    }
  };
  return (
    <>
      {title}
      <section className="yellow col" style={{ gap: 8 }}>
        {now === null ? (
          <><p className="b">{t("jn.fromDay", { day: renews })}</p><p className="jn-big num">{f.money(level.price)}</p><p>{t("jn.untilThenOld", { level: held.name })}</p></>
        ) : (
          <><p className="b">{t("jn.todayPlain")}</p><p className="jn-big num">{f.money(Number(now.amount))}</p><p>{now.until === null || Number(now.amount) === 0 ? t("jn.changeFree") : t("jn.changeRest", { level: level.name, old: held.name, day: f.day(now.until) })}</p></>
        )}
      </section>
      <p className="jn-lead">{now === null ? t("jn.andEach", { each }) : rich("jn.thenOnEach", { price: f.money(Number(now.then)), day: now.until === null ? renews : f.day(now.until), each })} {level.opens.length === 0 ? "" : t(now === null ? "jn.thenOpens" : "jn.opensAtOnce", { spaces: level.opens.map((s) => s.name).join(", ") })}</p>
      <p className="s mu">{t("jn.taxSeller", { seller: community.seller.name ?? community.name })}</p>
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <div className="col" style={{ gap: 10 }}>
        <Btn kind="primary" large wide busy={busy} onClick={() => void change()}>{costs ? buttonWords("order", locale as Locale) : t("jn.changeTo", { level: level.name })}</Btn>
        {stay}
      </div>
    </>
  );
}
