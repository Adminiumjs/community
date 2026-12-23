/** One of the community's legal texts, as a page: whole, in the language it was written in, with its parts beside it. */
import { inline, parse, type Block } from "@adminiumjs/legal-kit";

import { hrefOf } from "../app/address.ts";
import type { MemberScreenProps } from "../app/screens.ts";
import { Nothing } from "../components/States.tsx";
import { Btn, Go } from "../components/ui.tsx";
import type { LegalKind } from "../data/core/port.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { go, useApp } from "../state/app.ts";
import "../screens/visitor/report/order.css";

export const PAGES: Record<string, { kind: LegalKind; title: MessageKey }> = {
  notice: { kind: "legal_notice", title: "legal.notice" },
  privacy: { kind: "privacy", title: "legal.privacy" },
  terms: { kind: "terms", title: "legal.terms" },
  withdrawal: { kind: "withdrawal_info", title: "or.k.withdrawal" },
  accessibility: { kind: "accessibility", title: "legal.accessibility" },
};
const idOfPart = (i: number) => `part-${String(i)}`;

export default function Legal({ community, rest }: MemberScreenProps) {
  const { t, locale } = useI18n();
  const texts = useApp((s) => s.legal.texts);
  const page = PAGES[rest ?? "notice"];
  if (page === undefined) return <div className="m-main narrow"><h1 className="h1">{t("state.notFound")}</h1><Nothing title={t("state.notFoundSub")} action={<Btn onClick={() => go("home")}>{t("nav.home")}</Btn>} /></div>;
  const text = texts[page.kind];
  const blocks = text === undefined ? [] : parse(text.body);
  const parts = blocks.flatMap((b, i) => (b.kind === "heading" ? [{ i, text: b.text }] : []));
  const other = text?.language != null && text.language.slice(0, 2) !== locale.slice(0, 2) ? text.language : null;
  const language = other === null ? "" : (new Intl.DisplayNames([locale], { type: "language" }).of(other) ?? other);
  return (
    <div className="m-main" style={{ gap: 32 }}>
      <div className="col" style={{ gap: 10 }}>
        <h1 className="or-huge">{t(page.title)}</h1>
        {other === null ? null : <p className="mu">{t("or.k.onlyIn", { language })}</p>}
      </div>
      {text === undefined ? (
        <Nothing title={t("jn.noText")} action={community?.email == null ? undefined : <a className="btn" href={`mailto:${community.email}`}>{t("nav.writeToTeam")}</a>}>{t("or.k.ask")}</Nothing>
      ) : (
        <div className="or-page">
          <div className="or-text" lang={text.language ?? undefined} dir="auto">{blocks.map((b, i) => <Piece key={i} block={b} id={idOfPart(i)} />)}</div>
          {parts.length < 3 ? null : (
            <nav className="not-phone or-contents col" style={{ gap: 0 }} aria-label={t("or.k.contents")}>
              <p className="lab">{t("or.k.contents")}</p>
              {parts.map((p) => <a key={p.i} href={`#${idOfPart(p.i)}`} dir="auto" onClick={(e) => { e.preventDefault(); const at = document.getElementById(idOfPart(p.i)); at?.scrollIntoView({ block: "start" }); at?.focus({ preventScroll: true }); }}>{p.text}</a>)}
            </nav>
          )}
        </div>
      )}
      {page.kind !== "withdrawal_info" && page.kind !== "terms" ? null : <p><Go href={hrefOf("withdraw")} onGo={() => go("withdraw")}>{t("legal.withdraw")}</Go></p>}
    </div>
  );
}
type Words = ReturnType<typeof inline>;
const Line = ({ words }: { words: Words }) => <>{words.map((w, i) => (w.kind === "link" ? <a key={i} href={w.href} target="_blank" rel="noopener noreferrer">{w.text}</a> : <span key={i}>{w.text}</span>))}</>;
export function Piece({ block, id }: { block: Block; id?: string }) {
  if (block.kind === "heading") return <h2 id={id} tabIndex={-1}>{block.text}</h2>;
  if (block.kind === "para") return <p style={{ whiteSpace: "pre-line" }}><Line words={block.text} /></p>;
  const items = block.items.map((words, i) => <li key={i}><Line words={words} /></li>);
  return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
}
