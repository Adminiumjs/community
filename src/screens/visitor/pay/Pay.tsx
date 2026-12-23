/** Check and pay: what is bought, when it starts, what it costs and when, and one button that says it costs money. */
import { useEffect } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Offline } from "../../../components/States.tsx";
import { Back, Btn } from "../../../components/ui.tsx";
import { isIn, type Community } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { hadTrial, readMine, stands } from "../../../data/join/membership.ts";
import { hand } from "../../../data/join/handover.ts";
import { noOrder, readShop, readTeam, type Level } from "../../../data/join/offer.ts";
import { want } from "../../../data/join/wanted.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { JoinForm } from "../join/parts/JoinForm.tsx";
import { OneColumn } from "../join/parts/Side.tsx";
import { Stands } from "../join/parts/Stands.tsx";
import { LegalText } from "./parts/LegalText.tsx";
import { useMoney } from "./parts/money.ts";
import { MoneyPanel, NO_ORDER, OrderButton, OrderStop, StartBox, useOrder } from "./parts/Order.tsx";
import { useNames } from "./parts/useNames.ts";
import "./parts/join.css";

export default function Pay({ port, community, me, rest }: MemberScreenProps) {
  const { t } = useI18n();
  const isNew = me?.standing === "new";
  if (isNew && rest !== null) want({ levelId: rest }, port.now());
  const read = useAsync(async () => {
    const [shop, team, had, mine] = await Promise.all([readShop(port), readTeam(port).catch(() => []), hadTrial(port), readMine(port).catch(() => [])]);
    return { shop, team, had, held: mine.find(stands) ?? null };
  }, [port, me?.id, me?.standing]);
  const names = useNames(read.status === "ready" ? read.value.team : []);
  if (me === null) return null;
  // Whoever is new says who they are first; what they came for waits.
  if (isNew) return <OneColumn community={community}><JoinForm port={port} community={community} me={me} /></OneColumn>;
  if (read.status === "error") return <><h1 className="h1">{t("nav.pay")}</h1><Offline onRetry={read.reload} /></>;
  if (read.status === "loading") return <><h1 className="vh">{t("nav.pay")}</h1><Loading /></>;
  const { shop, had, held } = read.value;
  const level = shop.levels.find((l) => l.id === rest);
  if (me.standing === "applied" && level !== undefined)
    return (
      <OneColumn community={community}>
        <h1 className="h1">{t("jn.firstYes", { names: names.or })}</h1>
        <p className="jn-lead">{t("jn.firstYesSub", { names: names.or, level: level.name })}</p>
        <p className="mu">{t("jn.payNothing")}</p>
      </OneColumn>
    );
  if (!isIn(me)) return <OneColumn community={community}><Stands port={port} community={community} me={me} /></OneColumn>;
  const levels = <Btn onClick={() => go("levels")}>{t("nav.levels")}</Btn>;
  if (level === undefined) return <OneColumn community={community}><h1 className="h1 jn-mid">{t("jn.noLevel")}</h1><div className="row wrap">{levels}</div></OneColumn>;
  if (held !== null) return <OneColumn community={community}><Held level={level} same={held.plan === level.id} /></OneColumn>;
  const stop = noOrder(shop, level);
  if (stop !== null)
    return (
      <OneColumn community={community}>
        <h1 className="h1 jn-mid">{stop === "away" ? t("jn.payAway") : t("jn.notSold", { level: level.name })}</h1>
        <p className="jn-lead">{t(NO_ORDER[stop])}</p>
        <div className="row wrap">{stop === "away" ? <Btn icon="refresh-cw" onClick={read.reload}>{t("common.tryAgain")}</Btn> : levels}</div>
      </OneColumn>
    );
  return <Check port={port} community={community} level={level} had={had} />;
}
function Held({ level, same }: { level: Level; same: boolean }) {
  const { t } = useI18n();
  const change = () => {
    hand({ what: "change", levelId: level.id });
    go("membership");
  };
  return (
    <>
      <h1 className="h1 jn-mid">{same ? t("jn.have", { level: level.name }) : t("jn.haveOther")}</h1>
      <p className="jn-lead">{same ? t("jn.haveSub") : t("jn.haveOtherSub")}</p>
      <div className="row wrap">{same ? <Btn kind="primary" onClick={() => go("membership")}>{t("nav.membership")}</Btn> : <Btn kind="primary" onClick={change}>{t("jn.changeTo", { level: level.name })}</Btn>}</div>
    </>
  );
}
function Check({ port, community, level, had }: { port: MemberPort; community: Community; level: Level; had: boolean }) {
  const { t } = useI18n();
  const money = useMoney();
  const state = useOrder({ port, level, space: null });
  const stopped = state.stop !== null || state.error !== null;
  useEffect(() => {
    if (stopped) document.querySelector(".jn [role=alert]")?.scrollIntoView?.({ block: "center" });
  }, [stopped]);
  return (
    <div className="jn jn-pay">
      <div>
        <Back href={hrefOf("levels")} onGo={() => go("levels")}>{t("jn.levels")}</Back>
        <OrderStop state={state} />
        <h1 className="h1" style={{ fontSize: "clamp(33px, 4.4vw, 56px)" }}>{money.by(level.name, level.period, level.every)}</h1>
        <Opens level={level} />
        <div>
          <LegalText kind="terms" page="terms" label={t("legal.terms")} />
          <LegalText kind="withdrawal_info" page="withdrawal" label={t("jn.howMind")} />
        </div>
      </div>
      <div className="jn-side jn-keep">
        <StartBox port={port} state={state} had={had} />
        <MoneyPanel port={port} community={community} state={state} had={had} />
        <OrderButton community={community} state={state} />
      </div>
    </div>
  );
}
export function Opens({ level }: { level: Pick<Level, "opens" | "opensAny" | "about"> }) {
  const { t } = useI18n();
  return (
    <>
      {level.about === null ? null : <p className="jn-lead" dir="auto">{level.about}</p>}
      {level.opens.length === 0 ? (level.opensAny ? <p>{t("jn.opensUnnamed")}</p> : null) : <ul className="jn-lines">{level.opens.map((s) => <li key={s.id}><p className="b" dir="auto">{s.name}</p>{s.about === null ? null : <p className="mu" dir="auto">{s.about}</p>}</li>)}</ul>}
    </>
  );
}
