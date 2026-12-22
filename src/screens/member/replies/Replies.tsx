/** What is new for somebody by name, and what was. */
import { useEffect, useMemo, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import { ANSWERS } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { WithAside } from "../../../components/Shell.tsx";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Go } from "../../../components/ui.tsx";
import { keptFeed } from "../../../data/talk/feed.ts";
import { folded, newOnes, readForMe } from "../../../data/talk/news.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { seenNow } from "../../../data/talk/visit.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { app, go, refreshMe, say } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { sinceText } from "../home/since.ts";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { useMinute } from "../post/parts/useMinute.ts";
import { useTalk } from "../post/parts/useTalk.ts";
import { ForMeList } from "./ForMe.tsx";
import "../post/parts/talk.css";

const AT_ONCE = 10;
export default function Replies({ port, me, spaces }: MemberScreenProps) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const words = useTrouble();
  const { talk, failed, reload } = useTalk(port, me);
  const [shown, setShown] = useState(AT_ONCE);
  const [busy, setBusy] = useState(false);
  const hidden = talk?.hidden;
  const read = useAsync(async () => {
    if (hidden === undefined || me === null) return null;
    const known = keptFeed(port)?.rows ?? (await port.page("feed", { limit: 49 })).rows;
    return (await readForMe(port, { known, hidden, answers: ANSWERS, me: me.id })).list;
  }, [port, hidden, me?.id]);
  useMinute(async () => read.reload());
  const since = me?.seenBefore ?? null;
  const list = useMemo(() => (read.status === "ready" ? (read.value ?? []) : []).filter((x) => spaces.some((s) => s.id === x.spaceId && s.lacks === null)), [read, spaces]);
  const fresh = since === null ? list : newOnes(list, since);
  const old = list.filter((x) => !fresh.includes(x));
  const n = fresh.length;
  const ready = read.status === "ready" && read.value !== null;
  useEffect(() => {
    if (ready) app.set({ news: n });
  }, [ready, n]);
  const title = <h1 className="h1">{t("nav.replies")}</h1>;
  if (failed || read.status === "error") return <>{title}<Offline onRetry={() => { reload(); read.reload(); }} /></>;
  if (talk === null || !ready || me === null) return <>{title}<Loading /></>;
  const ask = spaces.find((s) => s.kind === "questions" && s.mayPost) ?? spaces.find((s) => s.mayPost);
  const seen = async () => {
    setBusy(true);
    try {
      await seenNow(port, me.id);
      await refreshMe();
    } catch (error) {
      say(words(troubleOf(error, port.now())));
    }
    setBusy(false);
  };
  return (
    <WithAside aside={<section className="col"><h2 className="lab">{t("fm.mail")}</h2><p>{t("fm.byMail")}</p><p><Go href={hrefOf("account")} onGo={() => go("account")}>{t("fm.which")}</Go></p></section>}>
      {title}
      {list.length === 0 ? (
        <Nothing title={t(ANSWERS ? "fm.nothing" : "fm.nothingNamed")} action={ask === undefined ? undefined : <Btn kind="primary" onClick={() => go("write", ask.id)}>{t(ANSWERS && ask.kind === "questions" ? "fm.ask" : "nav.write")}</Btn>}>
          {ANSWERS && ask !== undefined ? t("fm.nothingSub", { space: ask.name }) : t("fm.nothingNamedSub")}
        </Nothing>
      ) : null}
      {fresh.length > 0 ? (
        <section className="yellow col">
          <h2 className="h3">{since === null ? t("fm.new") : sinceText(t, f, locale, since, port.now()).since}</h2>
          <ForMeList port={port} list={folded(fresh)} talk={talk} spaces={spaces} />
          <Btn kind="line" icon="check" className="start" busy={busy} onClick={() => void seen()}>{t("fm.seen")}</Btn>
        </section>
      ) : null}
      {old.length > 0 ? (
        <section>
          <h2 className="h3" style={{ marginBottom: 10 }}>{t("home.earlier")}</h2>
          <ForMeList port={port} list={folded(old.slice(0, shown))} talk={talk} spaces={spaces} />
          {old.length > shown ? <Btn className="tk-mid" style={{ display: "flex", margin: "20px auto 0" }} onClick={() => setShown(shown + AT_ONCE)}>{t("tk.older")}</Btn> : null}
        </section>
      ) : null}
    </WithAside>
  );
}
