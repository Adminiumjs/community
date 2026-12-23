/** A face on the team's pages: the picture on somebody's name card, or their initials while it is read and where there is none. */
import { useEffect, useState } from "react";

import { Avatar } from "../components/ui.tsx";
import { filesOf } from "../data/core/rows.ts";
import type { TeamPort } from "./port.ts";
import { useTeam } from "./state.ts";
import { useTeamFile } from "./useTeamFile.ts";

/** Whose: a member by the person, or one of the team by their card. */
type Whose = "profiles" | "team";
const KEY: Record<Whose, string> = { profiles: "person_id", team: "id" };

interface Ask { ids: Set<string>; answer: Promise<Map<string, string>> }
/** What the faces of one drawing ask for goes out as one question for each table. */
const asked = new WeakMap<TeamPort, Partial<Record<Whose, Ask>>>();
function pictureOf(port: TeamPort, whose: Whose, id: string): Promise<string | null> {
  const open = asked.get(port) ?? {};
  asked.set(port, open);
  let ask = open[whose];
  if (ask === undefined) {
    const ids = new Set<string>();
    const answer = Promise.resolve().then(async () => {
      delete open[whose];
      const rows = await port.rows(whose, { where: [{ column: KEY[whose], op: "in", value: [...ids] }] });
      return new Map(rows.flatMap((r) => filesOf(r["picture"]).slice(0, 1).map((file): [string, string] => [String(r[KEY[whose]]), file.id])));
    });
    ask = open[whose] = { ids, answer };
  }
  ask.ids.add(id);
  return ask.answer.then((all) => all.get(id) ?? null);
}

export function Face({ port, name, personId = null, cardId = null, size }: { port: TeamPort; name: string | null; personId?: string | null; /** Their card in the team. */ cardId?: string | null; size?: number }) {
  const version = useTeam((s) => s.version);
  const [file, setFile] = useState<string | null>(null);
  const [whose, id] = cardId !== null ? (["team", cardId] as const) : (["profiles", personId] as const);
  useEffect(() => {
    if (id === null) return setFile(null);
    let live = true;
    pictureOf(port, whose, id).then((found) => live && setFile(found), () => live && setFile(null));
    return () => {
      live = false;
    };
  }, [port, whose, id, version]);
  const picture = useTeamFile(port, file);
  return <Avatar name={name} picture={picture} {...(size === undefined ? {} : { size })} />;
}
