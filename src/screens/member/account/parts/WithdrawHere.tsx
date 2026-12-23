/** Withdrawing from what one bought, signed in: the sum first, then one press. */
import { useState } from "react";

import { Note } from "../../../../components/States.tsx";
import { Btn } from "../../../../components/ui.tsx";
import { isIn, type Community, type Me } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { readHeld, type Held } from "../../../../data/join/membership.ts";
import type { SpaceLine } from "../../../../data/join/offer.ts";
import { declare, giveBack, withdrawNow } from "../../../../data/join/withdraw.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { go } from "../../../../state/app.ts";
import { Declared } from "./Declared.tsx";
import { Mailed } from "./Mailed.tsx";
import { useAct } from "./useAct.ts";
import { useStep } from "./useStep.ts";

export function WithdrawHere({ port, community, me, held, free, onDone }: { port: MemberPort; community: Community; me: Me; held: Held; free: SpaceLine[]; onDone: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const { act, busy, error } = useAct(port);
  const [gone, setGone] = useState<{ back: number; pending: boolean } | null>(null);
  /** Their word is on record, and the payment service did not answer. */
  const [waits, setWaits] = useState<Held | null>(null);
  useStep(gone !== null ? "done" : waits !== null ? "waits" : "asks");
  const { mine, name } = held;
  const over = mine.status === "ended";
  const sum = giveBack(mine, held.periods, held.earlyStart, port.now());
  const paidOn = held.periods.find((p) => p.amount > 0 && p.state === "paid")?.from;
  const list = (names: string[]) => new Intl.ListFormat(locale, { type: "conjunction" }).format(names);
  const opens = held.level?.opens.map((s) => s.name) ?? [];
  if (gone !== null)
    return (
      <>
        <h1 className="h1 jn-mid">{t("jn.withdrawn", { level: name })}</h1>
        <p className="jn-lead" role="status">{gone.back > 0 ? t("jn.withdrawnSum", { price: f.money(gone.back) }) : gone.pending ? null : t("jn.withdrawnNothing")} {gone.pending ? t("jn.withdrawnPending") : null} <Mailed port={port} held={held} kind="withdrawn" says="jn.mailedThis" /></p>
        <div className="row wrap"><Btn kind="primary" onClick={() => go("home")}>{t("nav.home")}</Btn><Btn onClick={onDone}>{t("nav.membership")}</Btn></div>
      </>
    );
  const withdraw = async () => {
    let said = { back: sum.back, pending: false };
    const ended = await act(async () => {
      await declare(port, held);
      const answer = await withdrawNow(port, mine.id, sum.back);
      said = answer;
      return answer;
    });
    if (ended) return setGone(said);
    // It may have ended meanwhile, in another tab or by the team: then nothing failed. Else their word waits on record.
    const now = (await readHeld(port).catch(() => [])).find((h) => h.mine.id === mine.id);
    if (now === undefined || now.declared === null) return;
    // One that was over before says nothing by being over: the reason stands there, and they press once more.
    if (over) return;
    if (now.mine.status === "ended") setGone({ back: now.declared.sum ?? sum.back, pending: false });
    else setWaits(now);
  };
  if (waits !== null)
    return (
      <>
        <h1 className="h1 jn-mid">{t("jn.declared")}</h1>
        <Declared port={port} held={waits} onDone={onDone} />
        <div className="row wrap"><Btn kind="primary" onClick={() => go("home")}>{t("nav.home")}</Btn><Btn onClick={onDone}>{t("nav.membership")}</Btn></div>
      </>
    );
  return (
    <>
      <h1 className="h1 jn-mid">{t("jn.withdrawFrom", { level: name })}</h1>
      <section className="yellow col" style={{ gap: 8 }}>
        <p className="b">{t("jn.youGet")}</p>
        <p className="jn-big num">{f.money(sum.back)}</p>
        <p>{sum.paid === 0 ? t("jn.paidNothing") : sum.used === null ? t("jn.paidAll", { price: f.money(sum.paid), day: paidOn === undefined ? "" : f.day(paidOn) }) : t("jn.paidUsed", { price: f.money(sum.paid), day: paidOn === undefined ? "" : f.day(paidOn), used: sum.used.days, of: f.count(sum.used.of, "day") })}</p>
      </section>
      {over ? null : <p className="jn-lead">{opens.length === 0 || mine.status === "scheduled" || !isIn(me) ? t("jn.closesPlain", { level: name }) : t("jn.closesNow", { level: name, spaces: list(opens) })} {community.freeJoining && isIn(me) ? t("jn.staysFree", { spaces: free.length === 0 ? community.name : list(free.map((s) => s.name)) }) : ""}</p>}
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <div className="col" style={{ gap: 10 }}>
        <Btn kind="primary" large wide busy={busy} onClick={() => void withdraw()}>{t("jn.withdrawNow")}</Btn>
        <Btn large wide onClick={onDone}>{over ? t("nav.membership") : t("jn.keep", { level: name })}</Btn>
      </div>
      {sum.paid === 0 ? null : <p className="s mu">{t("jn.sameWay")}</p>}
    </>
  );
}
