/** The order itself, on the page and in the sheet: the box to start now, what it costs and when, the button that costs money. */
import { buttonWords, type Locale } from "@adminiumjs/legal-kit";
import { useEffect, useMemo, useState } from "react";

import { hrefOf } from "../../../../app/address.ts";
import { Note } from "../../../../components/States.tsx";
import { Btn, Check, Go } from "../../../../components/ui.tsx";
import type { Community } from "../../../../data/core/community.ts";
import { firstDays } from "../../../../data/core/first-days.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { hand } from "../../../../data/join/handover.ts";
import type { Level, NoOrder } from "../../../../data/join/offer.ts";
import { browser, comingFrom, order, type Ordered } from "../../../../data/join/paying.ts";
import { WITHDRAW_DAYS } from "../../../../data/join/withdraw.ts";
import { mayHaveArrived, troubleOf } from "../../../../data/talk/trouble.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { apart } from "../../../../i18n/word.ts";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { app, go, refresh, refreshMe, useApp } from "../../../../state/app.ts";
import { useTrouble } from "../../../member/post/parts/trouble-words.ts";
import { useMoney } from "./money.ts";

/** What a page says of a level that is shown and can't be ordered. */
export const NO_ORDER: Record<NoOrder, MessageKey> = { texts: "jn.noTexts", empty: "jn.opensNothing", away: "jn.payAwaySub" };
type Stop = Exclude<Ordered, { to: "page" } | { to: "membership" }>;
export interface OrderState {
  level: Level;
  startNow: boolean;
  setStartNow: (on: boolean) => void;
  busy: boolean;
  stop: Stop | null;
  error: string | null;
  press: (anyway?: boolean) => Promise<void>;
  /** Their own yes to being of age, where nobody asked them before: the team brought them in. */
  ofAge: () => Promise<void>;
}
export function useOrder({ port, level: first, space, onDone }: { port: MemberPort; level: Level; space: string | null; onDone?: () => void }): OrderState {
  const { t, locale } = useI18n();
  const words = useTrouble();
  const legalVersion = useApp((s) => s.legal.version);
  const [level, setLevel] = useState(first);
  const [startNow, setStartNow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stop, setStop] = useState<Stop | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Back with the browser's own button: the page is shown as it was left, and nothing is on its way any more.
  useEffect(() => {
    const shown = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false);
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);
  const press = async (anyway = false) => {
    if (busy) return;
    setBusy(true);
    setStop(null);
    setError(null);
    try {
      comingFrom(space, port.now());
      const done = await order(port, { level, startNow, legalVersion, locale, anyway });
      if (done.to === "page" && port.source === "live") return browser.leave(done.url);
      if (done.to === "page" || done.to === "membership") {
        onDone?.();
        return go("membership");
      }
      if (done.to === "changed") setLevel({ ...level, ...done.now });
      if (done.to === "terms") await refresh();
      // Somebody shut out meanwhile sees how it stands, and no order any more.
      if (done.to === "out") await refreshMe();
      setStop(done);
    } catch (cause) {
      // No answer is not a no: the same press again finds the same order, and makes no second one.
      setError(mayHaveArrived(cause) ? t("jn.noAnswer") : words(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  const ofAge = async () => {
    const { me } = app.get();
    if (busy || me === null) return;
    setBusy(true);
    setError(null);
    try {
      await port.change("me", me.id, { adult: true });
      await refreshMe();
      setStop(null);
    } catch (cause) {
      setError(words(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  return { level, startNow, setStartNow, busy, stop, error, press, ofAge };
}

export function StartBox({ port, state, had }: { port: MemberPort; state: OrderState; had: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const { level, startNow, setStartNow } = state;
  const days = firstDays({ trial_days: level.trialDays }, startNow, port.now(), port.zone, had);
  // Free for all of the fourteen days: nothing could be owed for them, so there is nothing to agree to.
  const nothingOwed = days.freeUntil !== null && level.trialDays >= WITHDRAW_DAYS;
  if (nothingOwed) return <p className="card pad jn-lead" role="status">{t("jn.opensWithFree", { level: level.name })}</p>;
  const status = days.freeUntil !== null ? t(startNow ? "jn.opensWithFree" : "jn.freeAnyway", { level: level.name }) : startNow ? t("jn.opensOnce", { level: level.name }) : t("jn.notTicked", { level: level.name, day: f.day(days.opens) });
  return (
    <div className="card pad col" style={{ gap: 10 }}>
      <Check checked={startNow} onChange={setStartNow} label={t(days.freeUntil === null ? "jn.startNow" : "jn.startNowFree")} />
      <p className="s mu" role="status" style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>{status}</p>
    </div>
  );
}
export function MoneyPanel({ port, community, state, had }: { port: MemberPort; community: Community; state: OrderState; had: boolean }) {
  const { t, rich, comma, locale } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const { level, startNow } = state;
  const days = useMemo(() => firstDays({ trial_days: level.trialDays }, startNow, port.now(), port.zone, had), [level, startNow, port, had]);
  // With free days the joining fee does not wait for them. Before a later start, that is up to the payment service.
  const free = days.freeUntil !== null;
  const first = f.money(level.price + (free ? 0 : level.joiningFee));
  const each = level.endsAfter > 0 ? null : money.each(level.period, level.every);
  const now = days.charged === f.dayOf(new Date(port.now()).toISOString());
  return (
    <section className="yellow col" style={{ gap: 8 }} aria-label={t("jn.whatCosts")}>
      {days.freeUntil !== null ? (
        <>
          <h2 style={{ fontSize: 26 }}>{t("jn.firstFree", { days: f.count(level.trialDays, "day") })}</h2>
          <p style={{ fontSize: 19 }}>{each === null ? rich("jn.thenOnce", { price: first, day: f.dayYear(days.charged) }) : rich("jn.then", { price: first, day: f.dayYear(days.charged), each })}</p>
        </>
      ) : (
        <>
          <h2 style={{ fontSize: 26 }}>{now ? rich("jn.today", { price: first }) : rich("jn.onDay", { price: first, day: f.dayYear(days.charged) })}</h2>
          {each === null ? null : <p style={{ fontSize: 19 }}>{level.joiningFee > 0 ? rich("jn.thenEach", { price: f.money(level.price), each }) : t("jn.andEach", { each })}</p>}
          {had && level.trialDays > 0 ? <p>{t("jn.freeOnce")}</p> : null}
        </>
      )}
      {level.joiningFee > 0 ? <p>{t(free ? "jn.feeToday" : now ? "jn.withFee" : "jn.withFeeMaybe", { price: f.money(level.joiningFee) })}</p> : null}
      <p>{money.terms({ ...level, joiningFee: 0 }).slice(0, -1).join(" ")}</p>
      <p className="s">{t(community.vatRate > 0 ? "jn.taxSeller" : "jn.noTaxSeller", { seller: [community.seller.name ?? community.name, community.seller.address].filter((x) => x !== null).map((x) => apart(locale, x)).join(comma) })}</p>
    </section>
  );
}
export function OrderButton({ community, state }: { community: Community; state: OrderState }) {
  const { t, locale } = useI18n();
  return (
    <div className="col" style={{ gap: 10 }}>
      <Btn kind="primary" large wide busy={state.busy} onClick={() => void state.press()}>{buttonWords("order", locale as Locale)}</Btn>
      <p className="s mu" role="status">{state.busy ? t("jn.goingOver") : t("jn.goOver", { name: community.name })}</p>
    </div>
  );
}
/** Why nothing was ordered, and the way on. */
export function OrderStop({ state }: { state: OrderState }) {
  const { t } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const { stop, level, error } = state;
  if (error !== null) return <Note tone="warn" icon="triangle-alert" alert>{error}</Note>;
  if (stop === null) return null;
  const mine = <Btn onClick={() => go("membership")}>{t("nav.membership")}</Btn>;
  switch (stop.to) {
    case "changed": {
      const line = (x: { price: number; trialDays: number }) => (x.trialDays > 0 ? t("jn.trialThen", { days: f.count(x.trialDays, "day"), price: money.per(x.price, level.period, level.every) }) : t("common.sentence", { words: money.per(x.price, level.period, level.every) }));
      return <Note tone="warn" icon="triangle-alert" alert title={t("jn.changed")}>{t("jn.changedSub", { was: line(stop.was), now: line(stop.now) })}</Note>;
    }
    case "have": return <Note tone="warn" icon="info" alert title={stop.mine.status === "pending" ? t("jn.haveOpen", { level: level.name }) : t("jn.have", { level: level.name })} action={mine}>{t("jn.nothingOrdered")}</Note>;
    case "other": {
      const change = () => {
        hand({ what: "change", levelId: level.id });
        go("membership");
      };
      return <Note tone="warn" icon="info" alert title={t("jn.haveOther")} action={<Btn kind="primary" onClick={change}>{t("jn.changeTo", { level: level.name })}</Btn>}>{t("jn.haveOtherSub")}</Note>;
    }
    case "open": return <Note tone="warn" icon="triangle-alert" alert title={t("jn.otherOpen")} action={<><Btn onClick={() => void state.press(true)}>{t("jn.takeAnyway", { level: level.name })}</Btn>{mine}</>}>{t("jn.otherOpenSub")}</Note>;
    case "gone": return <Note tone="warn" icon="info" alert title={t("jn.goneLevel", { level: level.name })} action={<Go href={hrefOf("levels")} onGo={() => go("levels")}>{t("nav.levels")}</Go>}>{t("jn.nothingOrdered")}</Note>;
    case "texts":
    case "empty": return <Note tone="warn" icon="info" alert title={t("jn.notSold", { level: level.name })}>{t(NO_ORDER[stop.to])} {t("jn.nothingOrdered")}</Note>;
    case "out": return <Note tone="warn" icon="info" alert title={t("jn.notIn")}>{t("jn.nothingOrdered")}</Note>;
    case "adult": return <Note tone="warn" icon="info" alert title={t("jn.adultsSub")} action={<Btn busy={state.busy} onClick={() => void state.ofAge()}>{t("jn.adult")}</Btn>}>{t("jn.adultFirst")}</Note>;
    case "terms": return <Note tone="warn" icon="file-text" alert title={t("jn.newTerms")}>{t("jn.newTermsSub")}</Note>;
    case "tooMany": return <Note tone="warn" icon="clock" alert>{t("jn.tooManyOrders")}</Note>;
    case "away": return <Note tone="warn" icon="triangle-alert" alert title={t("jn.payAway")}>{t("jn.payAwaySub")}</Note>;
  }
}
