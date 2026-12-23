/**
 * One's own membership: what is paid next, what it opens, and changing, pausing, cancelling or withdrawing from it. This is also
 * where a payment service sends people back to: the page then says where the payment stands, and never takes it for granted.
 */
import { useRef, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Offline } from "../../../components/States.tsx";
import { Btn, Go } from "../../../components/ui.tsx";
import { isIn, type Community, type Me } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { readNotices } from "../../../data/join/account.ts";
import { take } from "../../../data/join/handover.ts";
import { hadTrial, lastDay, readHeld, stands, type Held } from "../../../data/join/membership.ts";
import { noOrder, readShop, type Level, type Shop } from "../../../data/join/offer.ts";
import { forgetGoing, readGoing, type Going } from "../../../data/join/paying.ts";
import { giveBack, mayWithdraw } from "../../../data/join/withdraw.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useMoney } from "../../visitor/pay/parts/money.ts";
import { Break } from "./parts/Break.tsx";
import { CancelSheet } from "./parts/CancelSheet.tsx";
import { Change } from "./parts/Change.tsx";
import { HowPaid, OpensList, Receipts, SoldAs } from "./parts/Paid.tsx";
import { Back as BackFrom } from "./parts/Return.tsx";
import { Shut } from "./parts/Shut.tsx";
import { Status } from "./parts/Status.tsx";
import { Declared } from "./parts/Declared.tsx";
import { WithdrawHere } from "./parts/WithdrawHere.tsx";
import { useStep } from "./parts/useStep.ts";
import { You } from "./parts/You.tsx";

/** `?left=1`: they left the payment service without paying. Read once and taken out of the address. */
function cameBackEmpty(): boolean {
  const asked = new URLSearchParams(window.location.search);
  if (!asked.has("left")) return false;
  asked.delete("left");
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${asked.size === 0 ? "" : `?${String(asked)}`}${window.location.hash}`);
  return true;
}
export interface Loaded { held: Held[]; shop: Shop; notices: number }
type Doing = { what: "change"; levelId: string | null } | { what: "break" } | { what: "withdraw" } | null;

export default function Membership({ port, community, me, spaces }: MemberScreenProps) {
  const { t } = useI18n();
  const read = useAsync(async (): Promise<Loaded> => {
    const [held, shop, notices] = await Promise.all([readHeld(port), readShop(port), readNotices(port).catch(() => [])]);
    const today = new Date(port.now()).toISOString().slice(0, 10);
    return { held, shop, notices: notices.filter((n) => (n.leaveUntil ?? n.from ?? "") >= today).length };
  }, [port, me?.id]);
  const back = useRef<{ left: boolean; going: Going | null } | null>(null);
  back.current ??= { left: cameBackEmpty(), going: readGoing(port.now()) };
  const [returning, setReturning] = useState(back.current.left || back.current.going?.id !== undefined && back.current.going.id !== "");
  const [doing, setDoing] = useState<Doing>(() => {
    const wish = take("change");
    return wish === null ? null : { what: "change", levelId: wish.levelId };
  });
  const [cancelling, setCancelling] = useState(() => take("cancel") !== null);
  const done = () => {
    setDoing(null);
    setCancelling(false);
    read.reload();
  };
  useStep(read.status === "ready" ? [returning, doing?.what, ...read.value.held.map((h) => `${h.mine.id} ${h.mine.status} ${h.mine.pause?.state ?? ""}`)].join() : null);
  if (me === null) return null;
  if (read.status === "error") return <You me={me} on="membership"><h1 className="h1">{t("nav.membership")}</h1><Offline onRetry={read.reload} /></You>;
  if (read.status === "loading") return <You me={me} on="membership"><h1 className="vh">{t("nav.membership")}</h1><Loading /></You>;
  const { held, shop, notices } = read.value;
  const { left, going } = back.current;
  const main = held.find((h) => stands(h.mine));
  const open = held.find((h) => h.mine.status === "pending");

  // Whoever is not in any more reads what became of it. Nothing there takes it up again, however they came to this page.
  const shut = !isIn(me);
  if (returning && !shut) {
    const mine = held.find((h) => h.mine.id === going?.id) ?? (left ? open : undefined);
    const close = () => {
      forgetGoing();
      back.current = { left: false, going: null };
      setReturning(false);
    };
    if (left || mine !== undefined) return <You me={me} on="membership"><BackFrom port={port} community={community} spaces={spaces} going={going} left={left} held={mine} current={main} onLook={read.reload} onDone={close} /></You>;
  }
  // The right to withdraw outlasts the contract: it may have ended within the fourteen days.
  const from = main ?? held.find((h) => mayWithdraw(h) !== null);
  if (doing?.what === "withdraw" && from !== undefined)
    return <You me={me} on="membership"><WithdrawHere port={port} community={community} me={me} held={from} free={shop.free} onDone={done} /></You>;
  if (main !== undefined && doing !== null && !shut)
    return (
      <You me={me} on="membership">
        {doing.what === "change" ? <Change port={port} community={community} held={main} levels={shop.levels.filter((l) => shop.texts && l.opensAny)} first={doing.levelId} onDone={done} />
          : <Break port={port} held={main} free={shop.free} onDone={done} />}
      </You>
    );
  if (shut) {
    const last = from ?? held.find((h) => h.mine.status === "ended" && h.periods.length > 0);
    return (
      <You me={me} on="membership" aside={<Receipts held={held.filter((h) => h.mine.status !== "pending")} />}>
        {main === undefined ? null : <Declared port={port} held={main} onDone={done} />}
        <Shut port={port} me={me} held={last} open={open} onWithdraw={() => setDoing({ what: "withdraw" })} onDone={done} />
        {held.filter((h) => h !== main && stands(h.mine)).map((h) => <Second key={h.mine.id} held={h} port={port} onDone={done} />)}
        {last === undefined ? null : <SoldAs community={community} held={last} />}
      </You>
    );
  }
  if (main === undefined) return <Without port={port} community={community} me={me} shop={shop} held={held} from={from} onWithdraw={() => setDoing({ what: "withdraw" })} />;

  const { actions } = main.mine;
  const others = shop.levels.filter((l) => l.id !== main.mine.plan && shop.texts && l.opensAny);
  const more = held.filter((h) => h !== main && stands(h.mine));
  const pay = <HowPaid port={port} community={community} held={main} />;
  const receipts = <Receipts held={held.filter((h) => h.mine.status !== "pending")} />;
  // Withdrawn from in time: it ends, and nothing else is offered for it.
  if (main.declared !== null && !main.declared.late)
    return (
      <You me={me} on="membership" aside={receipts}>
        <h1 className="h1" dir="auto">{main.name}</h1>
        <Declared port={port} held={main} onDone={done} />
        {more.map((h) => <Second key={h.mine.id} held={h} port={port} onDone={done} />)}
        <SoldAs community={community} held={main} />
      </You>
    );
  return (
    <You me={me} on="membership" aside={<>{pay}{receipts}</>}>
      <Declared port={port} held={main} onDone={done} />
      <Status port={port} held={main} onWithdraw={() => setDoing({ what: "withdraw" })} onDone={done} />
      {notices > 0 ? <Note icon="info" title={t("jn.noticeWaits", { n: notices })} action={<Go href={hrefOf("notices")} onGo={() => go("notices")}>{t("jn.readIt")}</Go>} /> : null}
      {open !== undefined ? <StillOpen held={open} /> : null}
      <div className="row wrap">
        {actions.includes("change") && others.length > 0 ? <Btn onClick={() => setDoing({ what: "change", levelId: null })}>{t("jn.change")}</Btn> : null}
        {actions.includes("pause") ? <Btn onClick={() => setDoing({ what: "break" })}>{t("jn.break")}</Btn> : null}
        {actions.includes("cancel") ? <Btn onClick={() => setCancelling(true)}>{t("jn.cancel")}</Btn> : null}
      </div>
      <OpensList held={main} />
      {more.map((h) => <Second key={h.mine.id} held={h} port={port} onDone={done} />)}
      <SoldAs community={community} held={main} />
      {cancelling && actions.includes("cancel") ? <CancelSheet port={port} community={community} held={main} onClose={() => setCancelling(false)} onDone={done} /> : null}
    </You>
  );
}
/** A payment page nobody finished. */
function StillOpen({ held }: { held: Held }) {
  const { t } = useI18n();
  return <Note icon="credit-card" title={t("jn.openPage", { level: held.name })} action={held.level === null ? undefined : <Btn onClick={() => go("pay", held.mine.plan)}>{t("jn.payOn")}</Btn>}>{t("jn.openPageSub")}</Note>;
}
/** Adminium keeps one membership a level: whoever bought a second one can end it here, too. */
function Second({ port, held, onDone }: { port: MemberPort; held: Held; onDone: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [sheet, setSheet] = useState(false);
  const { mine } = held;
  return (
    <section className="card pad col">
      <h2 className="h3">{t("jn.alsoHave", { level: held.name })}</h2>
      <p>{mine.endsAt !== null ? t("jn.endsOn", { level: held.name, day: f.day(lastDay(mine.endsAt, port.zone)) }) : mine.renewsAt !== null ? t("jn.nextPayment", { price: f.money(held.nextPrice), day: f.day(mine.renewsAt) }) : ""}</p>
      {mine.actions.includes("cancel") ? <Btn className="start" onClick={() => setSheet(true)}>{t("jn.cancelLevel", { level: held.name })}</Btn> : null}
      {sheet ? <CancelSheet port={port} community={null} held={held} onClose={() => setSheet(false)} onDone={onDone} /> : null}
    </section>
  );
}
/** Nothing paid runs: what is free, what ended, and what there would be. */
function Without({ port, community, me, shop, held, from, onWithdraw }: { port: MemberPort; community: Community; me: Me; shop: Shop; held: Held[]; /** Ended, and still to be withdrawn from. */ from: Held | undefined; onWithdraw: () => void }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const had = useAsync(() => hadTrial(port), [port]);
  const ended = held.find((h) => h.mine.status === "ended" && h.mine.endsAt !== null && h.periods.length > 0);
  const back = ended?.periods.reduce((sum, p) => sum + p.back, 0) ?? 0;
  const open = held.find((h) => h.mine.status === "pending");
  const first: Level | undefined = shop.levels.find((l) => noOrder(shop, l) === null);
  const again = ended === undefined ? undefined : shop.levels.find((l) => l.id === ended.mine.plan && noOrder(shop, l) === null);
  const names = new Intl.ListFormat(locale, { type: "conjunction" }).format(shop.free.map((s) => s.name));
  const free = had.status === "ready" && had.value;
  return (
    <You me={me} on="membership" aside={ended === undefined ? undefined : <Receipts held={held.filter((h) => h.mine.status !== "pending")} />}>
      <div className="col" style={{ gap: 6 }}>
        <h1 className="h1">{community.freeJoining ? t("jn.hereFree") : t("jn.noneRuns")}</h1>
        {ended === undefined ? null : <p className="jn-lead" role="status">{ended.declared === null ? t("jn.endedOn", { level: ended.name, day: f.day(lastDay(ended.mine.endsAt!, port.zone)) }) : t("jn.withdrewOn", { level: ended.name, day: f.day(ended.declared.at) })}{ended.declared === null || ended.periods.every((p) => p.amount === 0) ? "" : ` ${back > 0 ? t("jn.wentBack", { price: f.money(back) }) : ended.declared.sum !== null && ended.declared.sum > 0 ? t("jn.withdrawnSum", { price: f.money(ended.declared.sum) }) : t("jn.backSoon")}`}</p>}
        {community.freeJoining ? <p className="jn-lead">{t("jn.hereFreeSub")} {names === "" ? "" : t("jn.areOpen", { spaces: names })}</p> : null}
      </div>
      {open === undefined ? null : <StillOpen held={open} />}
      {from === undefined ? null : (
        <section className="card pad col" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 24 }}>{t("jn.mindUntil", { day: f.day(mayWithdraw(from)!) })}</h2>
          <p className="jn-lead">{rich("jn.wouldGet", { price: f.money(giveBack(from.mine, from.periods, from.earlyStart, port.now()).back) })}</p>
          <div className="row" style={{ marginTop: 8 }}><Btn onClick={onWithdraw}>{t("jn.withdraw")}</Btn></div>
        </section>
      )}
      {ended !== undefined && again !== undefined ? (
        <div className="row wrap">
          <Btn kind="primary" onClick={() => go("pay", again.id)}>{t("jn.takeAgain", { level: ended.name })}</Btn>
          <Btn onClick={() => go("levels")}>{t("tk.allLevels")}</Btn>
        </div>
      ) : first === undefined ? null : (
        <section className="card pad col">
          <h2 className="h2" dir="auto">{first.name}</h2>
          {first.about === null ? null : <p dir="auto">{first.about}</p>}
          <p className="b">{first.trialDays > 0 && !free ? t("jn.trialThen", { days: f.count(first.trialDays, "day"), price: money.per(first.price, first.period, first.every) }) : t("jn.until", { price: money.per(first.price, first.period, first.every) })}</p>
          <div className="row wrap">
            <Btn onClick={() => go("pay", first.id)}>{t("jn.lookAt", { level: first.name })}</Btn>
            {shop.levels.length > 1 ? <Btn kind="quiet" onClick={() => go("levels")}>{t("tk.allLevels")}</Btn> : null}
          </div>
        </section>
      )}
      {ended === undefined ? null : <SoldAs community={community} held={ended} />}
    </You>
  );
}
