/** The spaces of the signed-in person, and under them the ones a level would open: by name, never with what is in them. The
 * space that holds the name cards is no place to talk: the way to it is the link "Members". */
import { hrefOf } from "../app/address.ts";
import type { Me, Space } from "../data/core/community.ts";
import type { MemberPort } from "../data/core/port.ts";
import { readHelpers } from "../data/talk/people.ts";
import { useI18n } from "../i18n/index.tsx";
import { go } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import { Go } from "./ui.tsx";

export function SpaceList({ spaces, active = null, fresh = new Set() }: { spaces: readonly Space[]; active?: string | null; /** Spaces with something new. */ fresh?: ReadonlySet<string> }) {
  const { t, locale } = useI18n();
  const list = new Intl.ListFormat(locale, { type: "disjunction" });
  return (
    <ul className="spaces">
      {spaces.filter((s) => s.kind !== "members").map((s) => (
        <li key={s.id} className={s.lacks === null ? undefined : "lacks"}>
          <Go href={hrefOf("space", s.id)} onGo={() => go("space", s.id)} className="plain" aria-current={s.id === active ? "page" : undefined}>
            <span className="grow">
              <bdi className="name">{s.name}</bdi>
              {s.lacks !== null && s.lacks.levels.length > 0 ? <span className="sub">{t("space.partOf", { levels: list.format(s.lacks.levels.map((l) => l.name)) })}</span> : null}
            </span>
            {fresh.has(s.id) && s.id !== active ? <span className="new">{t("space.new")}</span> : null}
          </Go>
        </li>
      ))}
    </ul>
  );
}
/** Whether this person keeps order in a space: only then is there a way to what was reported. */
export function useKeepsOrder(port: MemberPort | null, me: Me | null): boolean {
  const card = me?.standing === "active" ? (me.card?.id ?? null) : null;
  const read = useAsync(async () => port !== null && card !== null && [...(await readHelpers(port)).values()].some((cards) => cards.includes(card)), [port, card]);
  return read.status === "ready" && read.value;
}
