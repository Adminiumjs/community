/** Start a level now, over the page that asked for it: the same order as "Check and pay", in a sheet. */
import type { StartNowProps } from "../../../app/pieces.tsx";
import { hrefOf } from "../../../app/address.ts";
import { Sheet } from "../../../components/Sheet.tsx";
import { Loading, Offline } from "../../../components/States.tsx";
import { Btn, Go } from "../../../components/ui.tsx";
import { isIn, type Community } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { hadTrial, readMine, stands } from "../../../data/join/membership.ts";
import { hand } from "../../../data/join/handover.ts";
import { noOrder, readShop, type Level } from "../../../data/join/offer.ts";
import { want } from "../../../data/join/wanted.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { LegalText } from "./parts/LegalText.tsx";
import { useMoney } from "./parts/money.ts";
import { MoneyPanel, NO_ORDER, OrderButton, OrderStop, StartBox, useOrder } from "./parts/Order.tsx";
import { Opens } from "./Pay.tsx";
import "./parts/join.css";

export default function StartNow({ port, community, me, levelId, backTo, onClose }: StartNowProps) {
  const { t } = useI18n();
  const money = useMoney();
  const read = useAsync(async () => {
    const [shop, had, mine] = await Promise.all([readShop(port), hadTrial(port), port.signedIn() ? readMine(port).catch(() => []) : Promise.resolve([])]);
    return { shop, had, held: mine.find(stands) ?? null, level: shop.levels.find((l) => l.id === levelId) };
  }, [port, levelId]);
  const inside = () => {
    if (read.status === "error") return <Offline onRetry={read.reload} />;
    if (read.status === "loading") return <Loading />;
    const { shop, had, held, level } = read.value;
    if (level === undefined) return <p className="jn-lead">{t("jn.noLevel")}</p>;
    const stop = noOrder(shop, level);
    if (stop !== null && held === null) return <><p className="b jn-lead">{stop === "away" ? t("jn.payAway") : t("jn.notSold", { level: level.name })}</p><p>{t(NO_ORDER[stop])}</p></>;
    if (!isIn(me)) {
      const first = () => {
        want({ levelId }, port.now());
        go("join");
      };
      return <><Opens level={level} /><Btn kind="primary" className="start" onClick={first}>{t("jn.joinFirst")}</Btn></>;
    }
    if (held !== null) {
      const change = () => {
        if (held.plan !== level.id) hand({ what: "change", levelId: level.id });
        go("membership");
      };
      return <><p className="jn-lead">{held.plan === level.id ? t("jn.have", { level: level.name }) : t("jn.haveOtherSub")}</p><Btn kind="primary" className="start" onClick={change}>{held.plan === level.id ? t("nav.membership") : t("jn.changeTo", { level: level.name })}</Btn></>;
    }
    return <Ask port={port} community={community} level={level} had={had} space={backTo?.id ?? null} onDone={onClose} />;
  };
  return <Sheet title={read.status === "ready" && read.value.level !== undefined ? money.by(read.value.level.name, read.value.level.period, read.value.level.every) : t("nav.pay")} onClose={onClose}>{inside()}</Sheet>;
}
function Ask({ port, community, level, had, space, onDone }: { port: MemberPort; community: Community; level: Level; had: boolean; space: string | null; onDone: () => void }) {
  const { t } = useI18n();
  const state = useOrder({ port, level, space, onDone });
  return (
    <>
      <OrderStop state={state} />
      <Opens level={level} />
      <StartBox port={port} state={state} had={had} />
      <div>
        <LegalText kind="terms" page="terms" label={t("legal.terms")} />
        <LegalText kind="withdrawal_info" page="withdrawal" label={t("jn.howMind")} />
      </div>
      <MoneyPanel port={port} community={community} state={state} had={had} />
      <OrderButton community={community} state={state} />
      <p className="s"><Go href={hrefOf("levels")} onGo={() => go("levels")}>{t("tk.allLevels")}</Go></p>
    </>
  );
}
