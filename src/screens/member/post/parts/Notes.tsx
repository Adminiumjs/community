/** What stands over a page of posts: paused, a payment that did not go through, no line, and two new ones. */
import { useAsync } from "../../../../state/useAsync.ts";
import { Note } from "../../../../components/States.tsx";
import { Btn, Icon } from "../../../../components/ui.tsx";
import type { Me } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { latePayment } from "../../../../data/talk/offer.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { go } from "../../../../state/app.ts";

export function PausedNote({ me }: { me: Me | null }) {
  const { t } = useI18n();
  const f = useFormat();
  if (me?.standing !== "paused") return null;
  return (
    <Note icon="circle-pause" title={me.pausedUntil === null ? t("tk.paused") : t("tk.pausedUntil", { day: f.day(me.pausedUntil) })} action={<Btn onClick={() => go("decisions")}>{t("tk.pausedWhy")}</Btn>} />
  );
}
export function LateNote({ port, on }: { port: MemberPort; /** Only somebody with a level can be late. */ on: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const late = useAsync(() => (on ? latePayment(port) : Promise.resolve(null)), [port, on]);
  if (late.status !== "ready" || late.value === null) return null;
  const { level, price, since, until } = late.value;
  return (
    <Note tone="warn" icon="credit-card" title={since === null ? t("tk.late") : t("tk.lateOn", { day: f.day(since) })} action={<Btn kind="primary" onClick={() => go("membership")}>{t("tk.pay", { price: f.money(price) })}</Btn>}>
      {until === null ? t("tk.lateOpen", { level }) : t("tk.lateUntil", { level, day: f.day(until) })}
    </Note>
  );
}
export function AsOf({ at }: { at: number | null }) {
  const { t } = useI18n();
  const f = useFormat();
  if (at === null) return null;
  return (
    <p className="row note" role="status">
      <Icon name="wifi-off" />
      <span className="b">{t("tk.asOf", { time: f.time(new Date(at).toISOString()) })}</span>
    </p>
  );
}
/** Never a jump by itself: what came waits until it is asked for. */
export function FreshStrip({ n, onShow }: { n: number; onShow: () => void }) {
  const { t } = useI18n();
  return (
    <div role="status" className={n === 0 ? "vh" : undefined}>
      {n === 0 ? null : (
        <div className="note row between" style={{ alignItems: "center", padding: "8px 16px" }}>
          <span className="b">{n === 1 ? t("tk.freshOne") : t("tk.fresh", { n })}</span>
          <Btn onClick={onShow}>{t("tk.show")}</Btn>
        </div>
      )}
    </div>
  );
}
