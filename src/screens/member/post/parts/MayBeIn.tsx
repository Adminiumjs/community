/**
 * Somebody opened a link that leads nowhere for them. Whether it is gone or in a space they lack is not known here, and not
 * said: these are the spaces they lack, and what holds each.
 */
import { hrefOf } from "../../../../app/address.ts";
import { Go } from "../../../../components/ui.tsx";
import type { Space } from "../../../../data/core/community.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { go } from "../../../../state/app.ts";
import { useLevels } from "./Lack.tsx";

function One({ space }: { space: Space }) {
  const { t } = useI18n();
  const levels = useLevels(space);
  return (
    <li><Go href={hrefOf("space", space.id)} onGo={() => go("space", space.id)} className="b"><bdi>{space.name}</bdi></Go>{levels === "" ? null : <span className="mu"> · {t("space.partOf", { levels })}</span>}</li>
  );
}
export function MayBeIn({ spaces }: { spaces: readonly Space[] }) {
  const { t } = useI18n();
  const lacked = spaces.filter((s) => s.lacks !== null);
  if (lacked.length === 0) return null;
  return (
    <section className="col" style={{ gap: 8 }}>
      <p>{t("tk.mayBeIn")}</p>
      <ul className="col" style={{ gap: 6 }}>{lacked.map((s) => <One key={s.id} space={s} />)}</ul>
    </section>
  );
}
