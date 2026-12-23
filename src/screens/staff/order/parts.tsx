/** What the pages of reports and the sheet for a ban share: the ground of a decision, words for what was decided, finding a post. */
import { useState, type ReactNode } from "react";

import { teamHref } from "../../../app/address.ts";
import { Sheet } from "../../../components/Sheet.tsx";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Find, Go, TextBox, TextField } from "../../../components/ui.tsx";
import { findThings, type Case, type Decided, type Found, type Ref, type Someone, type Thing } from "../../../data/order/cases.ts";
import { REASON_MOST, RULE_MOST, type Ground } from "../../../data/order/decide.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { inTheirs, speak, useI18n } from "../../../i18n/index.tsx";
import { apart } from "../../../i18n/word.ts";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { goTeam } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { OneOf, REASON } from "../../visitor/report/parts.tsx";

/** The first name, as one speaks of somebody. */
export const first = (name: string | null): string => name?.trim().split(/\s+/)[0] ?? "";
export const useWho = () => {
  const { t } = useI18n();
  return (name: string | null): string => first(name) || t("or.t.thisPerson");
};
/** "An answer by Oskar". */
export const useTitleOf = () => {
  const { t } = useI18n();
  return (ref: Pick<Ref, "target"> | null, name: string | null): string => {
    if (ref === null) return t("or.t.outside");
    if (name === null) return t(({ post: "or.t.postGone", comment: "or.t.answerGone", card: "or.t.cardGone" } as const)[ref.target]);
    return t(({ post: "or.t.post", comment: "or.t.answer", card: "or.t.card" } as const)[ref.target], { name: first(name) });
  };
};
export const useReason = () => {
  const { t } = useI18n();
  return (reason: string): string => t(REASON[reason as keyof typeof REASON] ?? "or.why.other");
};
const STATE: Record<string, MessageKey> = { no_action: "or.d.nothing", kept_hidden: "or.d.hidden", put_back: "or.d.back", removed: "or.d.removed", warned: "or.d.warned", paused: "or.d.paused", banned: "or.d.banned", lifted: "or.d.lifted", card_emptied: "or.d.emptied" };
/** "Paused for 7 days", "Removed". */
export const useStateWord = () => {
  const { t } = useI18n();
  return (d: { state: string; days: number | null }): string => (d.state === "paused" && d.days !== null ? t("or.d.pausedFor", { n: d.days }) : t(STATE[d.state] ?? "or.d.nothing"));
};
/** "Rule: No advertising." */
export const useRule = () => {
  const { t } = useI18n();
  return (d: Pick<Decided, "law" | "rule">): string | null => (d.rule === null ? (d.law ? t("or.g.law") : null) : t(d.law ? "or.d.law" : "or.d.rule", { rule: d.rule }));
};

// ── the ground ──
export interface Draft { law: boolean; picked: number | null; own: string; reason: string }
export const startOf = (reason: string | null): Draft => ({ law: reason === "illegal" || reason === "intimate" || reason === "copyright", picked: null, own: "", reason: "" });
/** `clears`: nothing was broken, so no rule is named and none has to be. */
export function groundFrom(d: Draft, rules: Case["rules"], clears = false): Ground | null {
  if (clears) return d.reason.trim() === "" ? null : { law: false, rule: "", version: null, reason: d.reason };
  const lines = rules?.lines ?? [];
  const rule = d.law || lines.length === 0 ? d.own.trim() : d.picked === null ? "" : (lines[d.picked] ?? "");
  return rule === "" || d.reason.trim() === "" ? null : { law: d.law, rule, version: d.law ? null : (rules?.version ?? null), reason: d.reason };
}
/** Against the law or a rule of the house, and which. The person reads it. */
export function LawOrRule({ value, rules, onChange }: { value: Draft; rules: Case["rules"]; onChange: (next: Draft) => void }) {
  const { t } = useI18n();
  const lines = rules?.lines ?? [];
  return (
    <>
      <OneOf name="basis" legend={t("or.g.basis")} value={value.law ? "law" : "rules"} onPick={(v) => onChange({ ...value, law: v === "law" })} options={[{ value: "law", label: t("or.g.law") }, { value: "rules", label: t("or.g.rules") }]} />
      {value.law ? <TextField label={t("or.g.whichLaw")} hint={t("or.g.whichLawHint")} value={value.own} maxLength={RULE_MOST} dir="auto" onChange={(e) => onChange({ ...value, own: e.target.value })} />
      : lines.length > 0 ? <OneOf name="rule" legend={t("or.g.which")} value={value.picked === null ? null : String(value.picked)} onPick={(v) => onChange({ ...value, picked: Number(v) })} options={lines.map((l, i) => ({ value: String(i), label: <span dir="auto">{`${String(i + 1)}. ${l}`}</span> }))} />
      : <TextField label={t("or.g.which")} hint={<>{t("or.g.noRules")} <Go href={teamHref("settings", "rules")} onGo={() => goTeam("settings", "rules")}>{t("or.g.writeRules")}</Go></>} value={value.own} maxLength={RULE_MOST} dir="auto" onChange={(e) => onChange({ ...value, own: e.target.value })} />}
    </>
  );
}
export const Say = ({ label, value, onChange }: { label: ReactNode; value: string; onChange: (value: string) => void }) => {
  const { t } = useI18n();
  return <TextBox className="or-box" label={label} rows={3} maxLength={REASON_MOST} placeholder={t("or.g.two")} value={value} onChange={(e) => onChange(e.target.value)} />;
};

export const Part = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <div className="or-part">
    <h2 className="lab">{title}</h2>
    {children}
  </div>
);

/** Looking for a post, an answer or a card: by words, or by its link. */
export function FindSheet({ port, title, start = "", onPick, onClose }: { port: TeamPort; title: string; start?: string; onPick: (found: Found) => void; onClose: () => void }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const titleOf = useTitleOf();
  const [asked, setAsked] = useState(start);
  const found = useAsync(() => findThings(port, asked), [port, asked]);
  return (
    <Sheet title={title} onClose={onClose}>
      <Find label={t("or.f.label")} value={asked} onChange={setAsked} />
      {found.status === "loading" ? <Loading /> : found.status === "error" ? <Offline onRetry={found.reload} /> : found.value.length === 0 ? <Nothing title={t("or.f.none")}>{t("or.f.noneSub")}</Nothing> : (
        <ul>
          {found.value.map((x) => (
            <li key={`${x.target}${x.id}`}>
              <button type="button" className="or-found" onClick={() => onPick(x)}>
                <span className="b">{titleOf(x, x.name)}</span>
                <span className="s mu" style={{ display: "block" }}>{[x.space, f.when(x.at)].filter((v) => v !== null).join(comma)}</span>
                <span className="clamp" dir="auto" style={{ WebkitLineClamp: 2 }}>{x.words}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** The mail somebody gets, as it goes out, in their own language. */
export function MailSheet({ who, community, kind, state, ground, more, busy, onSend, onClose }: { who: Someone; community: string; kind: "decided" | "hidden"; state: string; ground: Ground; more?: ReactNode; busy: boolean; onSend: () => void; onClose: () => void }) {
  const { t, locale, dir } = useI18n();
  const name = useWho()(who.name);
  const mail = useAsync(async () => {
    const [{ MAIL_WORDS }, { DECISION_STATES }] = await Promise.all([import("../../../manifest/mail-words/index.ts"), import("../../../manifest/tables/order.ts")]);
    const tag = who.language !== null && who.language in MAIL_WORDS ? (who.language as keyof typeof MAIL_WORDS) : "en-US";
    const word = DECISION_STATES[state as keyof typeof DECISION_STATES] ?? "";
    const labels = tag === "en-US" ? {} : ((await import(`../../../../translations/manifest/${tag}.json`)) as { default: Record<string, string> }).default;
    return { tag, words: MAIL_WORDS[tag]!, answer: labels[word] ?? word };
  }, [who.language, state]);
  const put = (text: string, tag: string) => text.replaceAll("{COMMUNITY}", apart(tag, community));
  return (
    <Sheet title={t("or.m.title", { name })} onClose={onClose} foot={<><Btn kind="primary" large busy={busy} onClick={onSend}>{t("or.m.send")}</Btn><Btn large onClick={onClose}>{t("or.m.change")}</Btn></>}>
      {mail.status === "error" ? <Offline onRetry={mail.reload} /> : mail.status === "loading" ? <Loading /> : (() => {
        const { words, answer, tag } = mail.value;
        const text = words.mail[kind];
        const { label } = words;
        const lines = [...(kind === "decided" ? [[label.answer, answer]] : []), [label.reason, ground.reason.trim()], [label.rule, ground.rule]];
        return (
          <div className="card col or-mail" {...inTheirs(tag)}>
            <p className="s mu" lang={locale} dir={dir}>{t("or.m.from", { community, email: who.email ?? "" })}</p>
            <h3>{put(text.h, tag)}</h3>
            {lines.filter(([, v]) => v !== "").map(([k, v]) => <p key={k}><b className="b">{k}{speak(tag).colon}</b><bdi>{v}</bdi></p>)}
            {text.b.map((b) => <p key={b}>{put(b, tag)}</p>)}
            {text.button === undefined ? null : <p className="b" style={{ textDecoration: "underline" }}>{put(text.button, tag)}</p>}
          </div>
        );
      })()}
      {more}
    </Sheet>
  );
}
export const nameOf = (thing: Thing | null): string | null => (thing === null ? null : thing.by.kind === "gone" ? null : thing.by.kind === "team" ? thing.by.name : thing.by.person.name);
