/** What is reported in the spaces somebody keeps order in, and the one step they have: hide it, with a reason. The rest is the team's. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import type { MemberScreenProps } from "../../app/screens.ts";
import { Byline } from "../../components/people.tsx";
import { PictureGrid } from "../../components/Pictures.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, Note, Nothing, Offline } from "../../components/States.tsx";
import { Btn, Chips, Icon, TextBox } from "../../components/ui.tsx";
import { pictureWords } from "../../data/core/rows.ts";
import { writeToTeam } from "../../data/join/account.ts";
import { hide, QUICK, readFlagged, readMySpaces, WHY_MOST, type Flagged, type Quick } from "../../data/order/helping.ts";
import { deciders } from "../../data/order/reporting.ts";
import { troubleOf } from "../../data/talk/trouble.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, say } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useTrouble } from "../member/post/parts/trouble-words.ts";
import { OneOf, useOr } from "../visitor/report/parts.tsx";

const WHY: Record<Quick, MessageKey> = { insult: "or.help.insult", advert: "or.help.advert", off_topic: "or.help.offTopic", private: "or.help.private" };
const firstOf = (x: Flagged): string => x.by.name?.split(/\s+/)[0] ?? "";

export default function Reported({ port, me, spaces }: MemberScreenProps) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const or = useOr();
  const read = useAsync(async () => {
    const mine = me === null ? [] : await readMySpaces(port, me, spaces);
    const [flagged, names] = await Promise.all([me === null ? [] : readFlagged(port, me, mine), deciders(port).catch((): string[] => [])]);
    return { mine, flagged, names };
  }, [port, me?.id, me?.standing, spaces]);
  const [open, setOpen] = useState<Flagged | null>(null);
  const [wrong, setWrong] = useState<Flagged | null>(null);
  const [space, setSpace] = useState("");
  /** What became of each, until the page is left. */
  const [done, setDone] = useState<{ what: Flagged; how: "done" | "already" }[]>([]);
  const title = <h1 className="h1">{t("nav.reported")}</h1>;
  if (read.status === "error") return <>{title}<Offline onRetry={read.reload} /></>;
  if (read.status === "loading") return <>{title}<Loading /></>;
  const { mine, flagged, names } = read.value;
  if (mine.length === 0) return <>{title}<Nothing title={t("or.help.notYou")} action={<Btn onClick={() => go("home")}>{t("nav.home")}</Btn>}>{t("or.help.notYouSub")}</Nothing></>;
  const list = flagged.filter((x) => (space === "" || x.spaceId === space) && !done.some((d) => d.what.id === x.id && d.what.target === x.target));
  return (
    <>
      <div className="col" style={{ gap: 8 }}>
        {title}
        <p className="mu">{t("or.help.sub", { spaces: new Intl.ListFormat(undefined, { type: "conjunction" }).format(mine.map((s) => s.name)) })}</p>
      </div>
      {mine.length < 2 ? null : <Chips label={t("nav.spaces")} value={space} onPick={setSpace} options={[{ value: "", label: t("or.help.all") }, ...mine.map((s) => ({ value: s.id, label: s.name }))]} />}
      <div className="or-live" role="status">
        {done.map(({ what, how }) =>
          how === "done" ? (
            <section key={what.id} className="yellow col" style={{ gap: 8 }}>
              <p className="or-say">{t("or.help.hidden")}</p>
              <p>{t(what.by.name === null ? "or.help.restPlain" : "or.help.rest", { names: or(names), name: firstOf(what) })}</p>
              <Btn kind="line" className="start" onClick={() => setWrong(what)}>{t("or.help.wrongOne")}</Btn>
            </section>
          ) : <Note key={what.id} icon="eye-off" title={t("or.help.already")}>{t("or.help.alreadySub")}</Note>)}
      </div>
      {list.length === 0 ? <Nothing title={t(done.length > 0 ? "or.help.noMore" : "or.help.none")}>{t("or.help.noneSub")}</Nothing> : null}
      {list.map((x) => (
        <article key={`${x.target}${x.id}`} className="card col or-flagged">
          <p className="b row" style={{ gap: 8 }}><Icon name="flag" size={18} />{t("or.help.someone")}</p>
          <Byline port={port} person={x.by} sub={`${x.space}${comma}${f.when(x.at)}`} />
          {x.title === null ? null : <h2 className="h3" dir="auto">{x.title}</h2>}
          <p className="p" dir="auto">{x.body}</p>
          {x.target === "post" ? <PictureGrid port={port} door="reported_posts" rowId={x.id} files={x.pictures} by={x.by.name ?? t("person.former")} words={pictureWords(x.row["picture_words"])} /> : null}
          <div className="row wrap">
            <Btn kind="primary" icon="eye-off" onClick={() => setOpen(x)}>{t("or.help.hide")}</Btn>
            <a className="btn btn-q" href={hrefOf("post", x.postId)} onClick={(e) => { e.preventDefault(); go("post", x.postId); }}>{t("or.help.around")}</a>
          </div>
        </article>
      ))}
      {open === null ? null : <Why port={port} what={open} onClose={() => setOpen(null)} onDone={(how) => { setDone((d) => [{ what: open, how }, ...d]); setOpen(null); read.reload(); }} />}
      {wrong === null ? null : <WrongOne port={port} what={wrong} names={or(names, true)} onClose={() => setWrong(null)} />}
    </>
  );
}

function Why({ port, what, onClose, onDone }: { port: MemberScreenProps["port"]; what: Flagged; onClose: () => void; onDone: (how: "done" | "already") => void }) {
  const { t } = useI18n();
  const trouble = useTrouble();
  const [quick, setQuick] = useState<Quick | null>(null);
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const why = [quick === null ? "" : t("common.sentence", { words: t(WHY[quick]) }), own.trim()].filter((x) => x !== "").join(" ");
  const send = async () => {
    if (busy || why === "") return;
    setBusy(true);
    setError(null);
    try {
      const how = await hide(port, what, why);
      if (how !== "not-yours") return onDone(how);
      setError(t("or.help.notNow"));
    } catch (cause) {
      const what = troubleOf(cause, port.now());
      setError(what.kind === "limit" ? t("or.help.many") : trouble(what));
    }
    setBusy(false);
  };
  return (
    <Sheet title={t("or.help.why")} onClose={onClose}>
      <OneOf name="quick" legend={what.by.name === null ? t("or.help.willRead") : t("or.help.reads", { name: firstOf(what) })} options={QUICK.map((q) => ({ value: q, label: t(WHY[q]) }))} value={quick} onPick={setQuick} />
      <TextBox className="or-box" label={t(quick === null ? "or.help.own" : "or.help.more")} aside={t("or.in.optional")} rows={2} maxLength={WHY_MOST - 60} value={own} onChange={(e) => setOwn(e.target.value)} />
      <p className="s mu">{t("or.help.notWho")}</p>
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <Btn kind="primary" large wide busy={busy} disabled={why === ""} onClick={() => void send()}>{t("or.help.doHide")}</Btn>
    </Sheet>
  );
}
function WrongOne({ port, what, names, onClose }: { port: MemberScreenProps["port"]; what: Flagged; names: string; onClose: () => void }) {
  const { t } = useI18n();
  const trouble = useTrouble();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (busy || body.trim() === "") return;
    setBusy(true);
    try {
      // The team finds the post by its first words; a number says nothing to anybody.
      const words = `${what.title ?? what.body}`.replace(/\s+/g, " ").slice(0, 80);
      await writeToTeam(port, t("or.help.subject", { space: what.space }), `${body.trim()}\n\n${t("common.quote", { words })}`);
      onClose();
      say(t("or.help.told"));
    } catch (cause) {
      setError(trouble(troubleOf(cause, port.now())));
      setBusy(false);
    }
  };
  return (
    <Sheet title={t("or.help.wrongTitle")} onClose={onClose}>
      <p className="or-big">{t("or.help.wrongSub")}</p>
      <TextBox className="or-box" label={t("or.help.for", { names })} rows={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <Btn kind="primary" large wide busy={busy} disabled={body.trim() === ""} onClick={() => void send()}>{t("or.help.tell")}</Btn>
    </Sheet>
  );
}
