/** The spaces, on a page of their own: what a phone has instead of the list beside the page. */
import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { SpaceList } from "../../../components/SpaceList.tsx";
import { Nothing } from "../../../components/States.tsx";
import { Go, Icon } from "../../../components/ui.tsx";
import type { IconName } from "../../../components/icons.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useAsync } from "../../../state/useAsync.ts";
import { isNew, spaceOf } from "../../../data/talk/feed.ts";
import { go } from "../../../state/app.ts";
import type { MemberView } from "../../../surface-nav.ts";

const MORE: { view: MemberView; label: MessageKey; icon: IconName }[] = [
  { view: "library", label: "nav.library", icon: "library" }, { view: "members", label: "nav.members", icon: "users" }, { view: "messages", label: "nav.writeToTeam", icon: "mail" },
];
export default function Spaces({ port, me, spaces }: MemberScreenProps) {
  const { t } = useI18n();
  // One read of the newest: a space with something newer than the last visit says so.
  const fresh = useAsync(async () => new Set((await port.page("feed", { limit: 49 })).rows.filter((r) => isNew(r, me?.seenBefore ?? null)).map(spaceOf)), [port, me?.seenBefore]);
  const list = spaces.filter((s) => s.kind !== "members");
  return (
    <div className="m-main narrow">
      <h1 className="h1">{t("nav.spaces")}</h1>
      {list.length === 0 ? <Nothing title={t("sp.noSpaces")}>{t("sp.noSpacesSub")}</Nothing> : <SpaceList spaces={list} fresh={fresh.status === "ready" ? fresh.value : new Set()} />}
      <ul className="spaces" style={{ borderTop: "1px solid var(--border-strong)", paddingTop: 12 }}>
        {MORE.map((m) => <li key={m.view}><Go href={hrefOf(m.view)} onGo={() => go(m.view)} className="plain b"><Icon name={m.icon} />{t(m.label)}</Go></li>)}
      </ul>
    </div>
  );
}
