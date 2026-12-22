/** "Part of Harbour": which level opens it, what it costs, and where to look. Never a word of what is inside. */
import { useState } from "react";

import { StartNow } from "../../../../app/pieces.tsx";
import { Btn, Card } from "../../../../components/ui.tsx";
import type { Community, Me, Space } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { offerFor, type Offer } from "../../../../data/talk/offer.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { go } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";

/** "First 7 days free, then €19.00 a month." */
export function usePrice(): (offer: Offer) => string {
  const { t } = useI18n();
  const f = useFormat();
  return (o) => {
    const per: MessageKey = o.period === "year" ? "tk.perYear" : "tk.perMonth";
    const price = t(per, { price: f.money(o.price) });
    return o.trialDays > 0 ? t("tk.trialThen", { days: f.count(o.trialDays, "day"), price }) : t("tk.priceOnly", { price });
  };
}
export const useLevels = (space: Space): string => {
  const { locale } = useI18n();
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(space.lacks?.levels.map((l) => l.name) ?? []);
};

export function LackPanel({ port, community, me, space, title }: { port: MemberPort; community: Community; me: Me | null; space: Space; /** What it is about, where it is not the space itself. */ title?: string }) {
  const { t } = useI18n();
  const price = usePrice();
  const levels = useLevels(space);
  const [open, setOpen] = useState(false);
  const offer = useAsync(() => offerFor(port, space), [port, space]);
  if (offer.status !== "ready") return null;
  const o = offer.value;
  const { seller } = community;
  return (
    <Card>
      <h2 className="h3">{title ?? (levels === "" ? t("tk.notYours") : t("space.partOf", { levels }))}</h2>
      {o === null ? <p className="mu">{t("tk.notOnSale")}</p> : (
        <>
          {o.about !== null ? <p className="p" dir="auto">{t("tk.levelIs", { level: o.name, about: o.about })}</p> : null}
          <p className="b">{price(o)}</p>
          <div className="row wrap">
            <Btn kind="primary" onClick={() => setOpen(true)}>{t("tk.lookAt", { level: o.name })}</Btn>
            <Btn kind="quiet" onClick={() => go("levels")}>{t("tk.allLevels")}</Btn>
          </div>
          {seller.name !== null ? <p className="s su">{t("tk.soldBy", { seller: seller.name })}</p> : null}
          {open ? <StartNow port={port} community={community} me={me} levelId={o.levelId} backTo={{ view: "space", id: space.id }} onClose={() => setOpen(false)} /> : null}
        </>
      )}
    </Card>
  );
}
