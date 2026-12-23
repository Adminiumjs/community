/** What was decided about oneself: what, by which rule, why, until when, and the one objection to it. Open to somebody banned too. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../app/address.ts";
import type { MemberScreenProps } from "../app/screens.ts";
import { Loading, Note, Nothing, Offline } from "../components/States.tsx";
import { Btn, Facts, Go, TextBox } from "../components/ui.tsx";
import type { MemberPort } from "../data/core/port.ts";
import { object, OBJECTION_MOST, readMine, type Mine } from "../data/order/mine.ts";
import { troubleOf } from "../data/talk/trouble.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { useTrouble } from "../screens/member/post/parts/trouble-words.ts";
import { You } from "../screens/member/account/parts/You.tsx";
import { go } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import "../screens/visitor/report/order.css";

const WHAT: Record<string, MessageKey> = { hidden: "or.y.hidden", kept_hidden: "or.y.kept", put_back: "or.y.back", removed: "or.y.removed", warned: "or.y.warned", paused: "or.y.paused", banned: "or.y.banned", lifted: "or.y.lifted", card_emptied: "or.y.emptied", no_action: "or.d.nothing" };

export default function Decisions({ port, me, community }: MemberScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const read = useAsync(() => (me === null ? Promise.resolve([]) : readMine(port)), [port, me?.id, me?.standing]);
  if (me === null) return null;
  const mine = read.status === "ready" ? read.value : [];
  // What holds now stands first and in full: the pause or the ban, as long as it lasts.
  const now = me.standing === "paused" || me.standing === "banned" ? mine.find((m) => m.state === me.standing) : undefined;
  const rest = mine.filter((m) => m !== now);
  return (
    <You me={me} on="decisions">
      <h1 className="h1">{t(now?.state === "paused" ? "or.y.canRead" : now?.state === "banned" ? "or.y.ended" : "nav.decisions")}</h1>
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <Offline onRetry={read.reload} /> : mine.length === 0 ? <Nothing title={t("or.y.none")}>{t("or.y.noneSub")}</Nothing> : null}
      {now === undefined ? null : (
        <>
          {now.until === null ? null : <section className="yellow"><p className="b" style={{ fontSize: 20 }}>{t("or.y.until", { day: f.day(now.until) })}</p></section>}
          {now.state === "banned" ? <p className="or-big">{t("or.y.since", { when: f.when(now.at), name: community?.name ?? "" })}</p> : null}
          <One key={now.id} port={port} one={now} first onSent={read.reload} />
          {now.state !== "banned" ? null : (
            <section className="col">
              <h2 className="h3">{t("or.y.stillOpen")}</h2>
              <p>{t("or.y.stillOpenSub")}</p>
              <div className="row wrap">
                <Go className="btn" href={hrefOf("membership")} onGo={() => go("membership")}>{t("nav.membership")}</Go>
                <Go className="btn" href={hrefOf("account")} onGo={() => go("account")}>{t("or.y.data")}</Go>
                <Go className="btn" href={hrefOf("messages")} onGo={() => go("messages")}>{t("nav.writeToTeam")}</Go>
              </div>
            </section>
          )}
        </>
      )}
      {rest.length === 0 ? null : (
        <section className="or-stack">
          {now === undefined ? null : <h2 className="h2">{t("or.y.earlier")}</h2>}
          {rest.map((m, i) => (
            <article key={`${m.kind}${m.id}`} className="or-stack" style={{ borderTop: "1px solid var(--border-strong)", paddingTop: 20 }}>
              <h2 className="h3">{t(WHAT[m.state] ?? "or.d.nothing")}</h2>
              <One port={port} one={m} first={i === 0 && now === undefined} onSent={read.reload} />
            </article>
          ))}
        </section>
      )}
    </You>
  );
}
function One({ port, one, first, onSent }: { port: MemberPort; one: Mine; first: boolean; onSent: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const { about, money } = one;
  const words = about?.words?.replace(/\s+/g, " ") ?? null;
  const row = (name: ReactNode, value: ReactNode): (readonly [ReactNode, ReactNode])[] => (value === null ? [] : [[name, value] as const]);
  const moneyWords = money === null ? null : money.settled === "refunded" ? t("or.y.moneyBack", { sum: f.money(money.sum ?? 0) }) : money.settled === "kept" ? t("or.y.moneyKept", { why: money.why ?? "" }) : t(money.wish === "keep" ? "or.y.moneyRuns" : "or.y.moneyOpen");
  return (
    <>
      <Facts
        rows={[
          ...row(t("or.y.what"), about === null ? null : words === null ? t(about.target === "card" ? "or.y.yourCard" : about.target === "post" ? "or.y.aPost" : "or.y.anAnswer") : <span dir="auto">{t("common.quote", { words: words.length > 280 ? `${words.slice(0, 280)}…` : words })}</span>),
          ...row(t("or.y.rule"), one.rule === null ? (one.law ? t("or.g.law") : null) : one.law ? t("or.d.law", { rule: one.rule }) : <span dir="auto">{one.rule}</span>),
          ...row(t("or.y.why"), one.reason === null ? null : <span dir="auto">{one.reason}</span>),
          ...row(t("or.y.who"), t(one.kind === "hide" ? "or.y.whoHid" : "or.y.whoTeam")),
          ...row(t("or.y.when"), f.when(one.at)),
          ...row(t("or.y.untilWhen"), one.until === null || first ? null : f.day(one.until)),
          ...row(t("or.b.money"), moneyWords),
        ]}
      />
      {one.objection !== null ? <Answered one={one} /> : one.objectUntil === null ? null : <Objecting port={port} one={one} open={first} until={one.objectUntil} onSent={onSent} />}
    </>
  );
}
function Answered({ one }: { one: Mine }) {
  const { t } = useI18n();
  const f = useFormat();
  const o = one.objection!;
  if (o.state === "open")
    return (
      <Note icon="check" title={t("or.y.isWith")}>
        <p dir="auto">{t("common.quote", { words: o.text })}</p>
        <p className="s mu">{t("or.y.sentAt", { when: f.when(o.at) })}</p>
        {one.state === "paused" ? <p>{t("or.y.runsMeanwhile")}</p> : null}
      </Note>
    );
  return (
    <Note tone={o.state === "upheld" ? "pos" : undefined} icon={o.state === "upheld" ? "check" : "scale"} title={t(o.state === "upheld" ? "or.y.right" : "or.y.stays")}>
      {o.answer === null ? null : <p dir="auto">{o.answer}</p>}
      <p className="s mu">{o.answeredAt === null ? "" : f.when(o.answeredAt)}</p>
    </Note>
  );
}
function Objecting({ port, one, open: from, until, onSent }: { port: MemberPort; one: Mine; open: boolean; until: string; onSent: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const trouble = useTrouble();
  const [open, setOpen] = useState(from);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (busy || text.trim() === "") return;
    setBusy(true);
    setError(null);
    try {
      await object(port, one, text);
      onSent();
    } catch (cause) {
      setError(trouble(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  if (!open) return <Btn className="start" onClick={() => setOpen(true)}>{t("or.y.object")}</Btn>;
  return (
    <section className="col">
      {from ? <h2 className="h3">{t("or.y.object")}</h2> : <h3 className="h3">{t("or.y.object")}</h3>}
      <TextBox className="or-box" label={t("or.y.wrong")} rows={4} maxLength={OBJECTION_MOST} value={text} hint={t("or.y.once", { day: f.dayYear(f.dayOf(until)) })} onChange={(e) => setText(e.target.value)} />
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <Btn kind="primary" className="start" busy={busy} disabled={text.trim() === ""} onClick={() => void send()}>{t("post.send")}</Btn>
    </section>
  );
}
