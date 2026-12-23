/** Back from the payment service: confirmed, on its way, or left without paying. Only what Adminium says counts. */
import { useEffect, useRef, useState } from "react";

import { Btn } from "../../../../components/ui.tsx";
import type { Community, Space } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { idOf, str } from "../../../../data/core/rows.ts";
import { feeApart, firstCharge, type Held } from "../../../../data/join/membership.ts";
import type { Going } from "../../../../data/join/paying.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { go, refreshMe } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { useMoney } from "../../../visitor/pay/parts/money.ts";
import { YellowTitle } from "../../../visitor/join/parts/Side.tsx";

import { Mailed } from "./Mailed.tsx";

/** So long the page looks by itself; after that it says so, and looks when asked. */
export const LOOKS = { every: 3000, times: 20 };

export function Back({ port, community, spaces, going, left, held, current, onLook, onDone }: { port: MemberPort; community: Community; spaces: Space[]; going: Going | null; left: boolean; /** The sign-up this is about. */ held: Held | undefined; /** What runs, if anything. */ current: Held | undefined; onLook: () => void; onDone: () => void }) {
  const { t, rich, list, comma } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const [looked, setLooked] = useState(0);
  const status = held?.mine.status;
  const waiting = status === "pending" && !left;
  const opened = status === "trialing" || status === "active" || status === "past_due" || status === "cancelling";
  useEffect(() => {
    if (!waiting || looked >= LOOKS.times) return;
    const id = setTimeout(() => {
      setLooked(looked + 1);
      onLook();
    }, LOOKS.every);
    return () => clearTimeout(id);
  }, [waiting, looked]);
  // What the level opens shows in the menu at once.
  const read = useRef(false);
  useEffect(() => {
    if (!opened || read.current) return;
    read.current = true;
    void refreshMe();
  }, [opened]);
  const level = held?.name ?? "";
  const inIt = held?.level?.opens ?? [];
  const unnamed = held?.level?.opensAny === true ? <p>{t("jn.opensUnnamed")}</p> : null;
  const event = useAsync(async () => {
    if (!opened || inIt.length === 0) return null;
    const now = port.now();
    const all = (await port.page("events", { limit: 50 })).rows.filter((e) => e["state"] === "published" && Date.parse(String(e["starts_at"])) > now && inIt.some((s) => s.id === idOf(e["space_id"])));
    return all.sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])))[0] ?? null;
  }, [opened, port]);

  const target = spaces.find((s) => s.id === going?.space) ?? spaces.find((s) => inIt.some((o) => o.id === s.id));
  const on = () => {
    onDone();
    if (target !== undefined) go("space", target.id);
    else go("home");
  };
  /** The first payment, with its day and the whole sum. A trial without a card takes none. */
  const first = held === undefined ? null : firstCharge(held);
  const charge = held === undefined || first === null || held.mine.renewsAt === null || held.mine.way === "trial" ? null
    : (held.level?.endsAfter ?? 0) > 0 ? rich("jn.thenOnce", { price: f.money(first), day: f.dayYear(held.mine.renewsAt) })
    : rich("jn.then", { price: f.money(first), day: f.dayYear(held.mine.renewsAt), each: money.each(held.period, held.level?.every) });
  /** Taken with the order, whatever else waits. */
  const apart = held === undefined ? null : feeApart(held);
  const fee = apart === null ? null : t("jn.feeAtOrder", { price: f.money(apart) });
  if (opened && held !== undefined)
    return (
      <>
        <YellowTitle large title={t("jn.isOpen", { level })} action={<Btn kind="ink" large onClick={on}>{target === undefined ? t("jn.comeIn") : t("jn.goTo", { space: target.name })}</Btn>}>
          {inIt.length > 0 ? <p className="jn-lead">{t("jn.openNow", { spaces: list(inIt.map((s) => s.name)) })}</p> : unnamed}
        </YellowTitle>
        {event.status === "ready" && event.value !== null ? <p>{t("jn.nextEvent")} <b className="b" dir="auto">{str(event.value["title"])}</b>{comma}{f.when(String(event.value["starts_at"]))}</p> : null}
        {held.mine.status === "trialing" && held.mine.trialEndsAt !== null ? <p>{t("jn.freeUntil", { day: f.day(held.mine.trialEndsAt) })} {charge} {fee}</p> : null}
        <p className="mu"><Mailed port={port} held={held} kind="welcome" says="jn.termsMailed" /></p>
        <Btn className="start" onClick={onDone}>{t("nav.membership")}</Btn>
      </>
    );
  if (status === "scheduled" && held !== undefined)
    return (
      <>
        <YellowTitle title={t("jn.startsOn", { level, day: f.day(held.mine.startsAt ?? held.mine.renewsAt ?? held.mine.startedAt) })}><p className="jn-lead">{t(apart === null ? "jn.startsSub" : "jn.startsSubFee", { price: f.money(firstCharge(held) ?? held.nextPrice) })} {fee}</p></YellowTitle>
        {inIt.length > 0 ? <p>{t("jn.thenOpens", { spaces: list(inIt.map((s) => s.name)) })}</p> : unnamed}
        <p className="mu"><Mailed port={port} held={held} kind="welcome" says="jn.termsMailed" /></p>
        <Btn className="start" onClick={onDone}>{t("nav.membership")}</Btn>
      </>
    );
  if (waiting && looked < LOOKS.times)
    return (
      <>
        <h1 className="h1 jn-mid">{t("jn.confirming")}</h1>
        <div role="progressbar" aria-label={t("jn.waitingFor")} className="jn-wait" />
        <p className="jn-lead" role="status">{t("jn.confirmingSub")}</p>
      </>
    );
  if (waiting)
    return (
      <>
        <h1 className="h1 jn-mid">{t("jn.notYet")}</h1>
        <p className="jn-lead" role="status">{t("jn.notYetSub")}</p>
        <div className="row wrap">
          <Btn kind="primary" icon="refresh-cw" onClick={() => { setLooked(0); onLook(); }}>{t("jn.lookAgain")}</Btn>
          <Btn onClick={() => { onDone(); go("pay", held!.mine.plan); }}>{t("jn.payOn")}</Btn>
        </div>
      </>
    );
  const again = held?.mine.plan ?? (going?.levelId === "" ? undefined : going?.levelId);
  return (
    <>
      <h1 className="h1 jn-mid">{t("jn.nothingPaid")}</h1>
      <p className="jn-lead" role="status">{t("jn.nothingPaidSub")} {current !== undefined ? t("jn.stillOn", { level: current.name }) : community.freeJoining ? t("jn.stillFree") : ""}</p>
      <div className="row wrap">
        {again === undefined ? <Btn onClick={() => { onDone(); go("levels"); }}>{t("jn.seeLevels")}</Btn> : <Btn kind="primary" onClick={() => { onDone(); go("pay", again); }}>{t("common.tryAgain")}</Btn>}
        <Btn kind="quiet" onClick={on}>{t("jn.notNowBtn")}</Btn>
      </div>
    </>
  );
}
