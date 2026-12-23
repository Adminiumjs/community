/**
 * The spaces: each with who sees it in words and in number, and beside the list the one that is open. The same page has two
 * addresses; on a narrow screen the list and the space are a page each.
 */
import type { TeamScreenProps } from "../../../app/screens.ts";
import { teamHref } from "../../../app/address.ts";
import { Back, Btn, Go, Tag } from "../../../components/ui.tsx";
import { readLevels } from "../../../data/run/levels.ts";
import { readSpaces, type SpaceLine, type SpacesNow } from "../../../data/run/spaces.ts";
import { firstName, whoSees } from "../../../data/run/who.ts";
import { Nothing } from "../../../components/States.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { Face } from "../../../staff/Face.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { goTeam } from "../../../staff/state.ts";
import { Read, useNames, usePeople } from "../settings/parts/shared.tsx";
import { SpaceEditor } from "./parts/SpaceEditor.tsx";

/** Who sees it, as the table says it. */
export function useSeen(now: SpacesNow): (s: SpaceLine) => string {
  const { t } = useI18n();
  const people = usePeople();
  const names = useNames();
  return (s) => {
    if (!s.rules.open) return t("rn.onlyTeam");
    const n = whoSees(now.people, s.rules).see.length;
    if (s.rules.access === "all") return t("rn.seenAll", { people: people(n) });
    const levels = now.levels.filter((l) => s.rules.levels.includes(l.id)).map((l) => l.name);
    if (s.rules.access === "levels") return levels.length === 0 ? t("rn.seenNobody") : t("rn.seenLevels", { levels: names([...new Set(levels)]), people: people(n) });
    return t("rn.seenInvited", { n });
  };
}

function List({ port, now, openId }: { port: TeamPort; now: SpacesNow; openId: string | null }) {
  const { t } = useI18n();
  const seen = useSeen(now);
  const open = (s: SpaceLine, isOpen = s.id === openId) => <Go href={teamHref("space", s.id)} onGo={() => goTeam("space", s.id)} className="b" aria-label={t("rn.editNamed", { name: s.name })} aria-current={isOpen ? "true" : undefined}>{t(isOpen ? "rn.openNow" : "rn.edit")}</Go>;
  const helpers = (s: SpaceLine) => s.list.filter((l) => l.helper).map((l) => l.person);
  const week = (s: SpaceLine) => (s.kind === "library" ? <span className="mu">{t("rn.kindLibraryWord")}</span> : s.kind === "members" ? <span className="mu">{t("rn.kindMembersWord")}</span> : s.week);
  return (
    <>
      <table className="table rn-table not-phone">
        <caption className="vh">{t("team.spaces")}</caption>
        <thead>
          <tr><th scope="col">{t("rn.space")}</th><th scope="col">{t("rn.whoSees")}</th><th scope="col" className="end">{t("rn.postsThisWeek")}</th><th scope="col">{t("rn.helper")}</th><th scope="col"><span className="vh">{t("rn.edit")}</span></th></tr>
        </thead>
        <tbody>
          {now.spaces.map((s) => (
            <tr key={s.id} data-on={s.id === openId}>
              <td>{s.name}</td>
              <td>{s.rules.open ? null : <><Tag>{t("rn.shut")}</Tag> </>}{seen(s)}</td>
              <td className="end num">{week(s)}</td>
              <td>{helpers(s).length === 0 ? <span className="mu">{t("rn.none")}</span> : <span className="row" style={{ gap: 8 }}><Face port={port} name={helpers(s)[0]!.name} personId={helpers(s)[0]!.id} size={26} />{helpers(s).map((p) => (p.name === null ? t("rn.noName") : firstName(p.name))).join(", ")}</span>}</td>
              <td>{open(s)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="only-phone">
        {now.spaces.map((s) => (
          <li key={s.id} className="rn-line row">
            <div className="grow">
              <p className="rn-name">{s.name}</p>
              <p className="mu">{s.rules.open ? null : <><Tag>{t("rn.shut")}</Tag> </>}{seen(s)}</p>
            </div>
            {open(s, false)}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Spaces({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const isNew = rest === "new";
  const add = port.me().can("spaces", "create") ? <Btn icon="plus" onClick={() => goTeam("space", "new")}>{t("rn.newSpace")}</Btn> : undefined;
  return (
    <Page title={t("team.spaces")} actions={add}>
      <Read read={() => Promise.all([readSpaces(port), readLevels(port)])}>
        {([now, levels]) => {
          // Nothing chosen: on a wide screen the first one stands open beside the list.
          const line = isNew ? null : (now.spaces.find((s) => s.id === rest) ?? (rest === null ? now.spaces[0] : undefined));
          const editor = line === undefined ? <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing> : <SpaceEditor key={line?.id ?? "new"} port={port} now={now} levels={levels} line={line} />;
          return (
            <div className="rn-two">
              <div className={rest === null ? undefined : "not-phone"}><List port={port} now={now} openId={line?.id ?? null} /></div>
              <div className={rest === null ? "not-phone" : "col"}>
                {rest === null ? null : <span className="only-phone"><Back href={teamHref("spaces")} onGo={() => goTeam("spaces")}>{t("team.spaces")}</Back></span>}
                {editor}
              </div>
            </div>
          );
        }}
      </Read>
    </Page>
  );
}
