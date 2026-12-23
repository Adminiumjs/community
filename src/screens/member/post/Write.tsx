/** Write a post: where, the words, pictures, files, a film. */
import { useEffect, useState } from "react";

import { Nothing } from "../../../components/States.tsx";
import { Back, Btn } from "../../../components/ui.tsx";
import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { readPeople, type People } from "../../../data/talk/people.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { PausedNote } from "./parts/Notes.tsx";
import { WriteForm } from "./parts/WriteForm.tsx";
import "./parts/talk.css";

export default function Write({ port, community, me, spaces, rest }: MemberScreenProps) {
  const { t } = useI18n();
  const [from] = useState(rest);
  const at = spaces.find((s) => s.id === from && s.lacks === null);
  const [people, setPeople] = useState<People | null>(null);
  useEffect(() => {
    let live = true;
    const show = (p: People) => {
      if (live) setPeople(p);
      return live;
    };
    // Without them no names are offered; the post can be written all the same.
    readPeople(port, show).then(show, () => undefined);
    return () => {
      live = false;
    };
  }, [port]);
  const mine = useAsync(() => port.page("my_posts", { limit: 1 }), [port]);
  if (me === null) return null;
  const back = () => (at === undefined ? go("home") : go("space", at.id));
  return (
    <div className="m-main narrow">
      <Back href={at === undefined ? hrefOf("home") : hrefOf("space", at.id)} onGo={back}>{at?.name ?? t("nav.home")}</Back>
      <h1 className="h1">{t("wr.write")}</h1>
      {me.standing === "paused" ? <PausedNote me={me} />
        : spaces.some((s) => s.mayPost) ? <WriteForm port={port} community={community} me={me} spaces={spaces} people={people} spaceId={from} first={mine.status === "ready" && mine.value.rows.length === 0} onDone={(id) => go("post", id)} onLater={back} />
          : <Nothing title={t("wr.nowhere")} action={<Btn onClick={() => go("spaces")}>{t("nav.spaces")}</Btn>}>{t("wr.nowhereSub")}</Nothing>}
    </div>
  );
}
