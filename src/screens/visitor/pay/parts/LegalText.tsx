/** One of the community's legal texts, opened where it is needed. Said when nobody has written it yet. */
import { inline, parse, type Block } from "@adminiumjs/legal-kit";

import { hrefOf } from "../../../../app/address.ts";
import { Go, Icon } from "../../../../components/ui.tsx";
import type { LegalKind } from "../../../../data/core/port.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { go, useApp } from "../../../../state/app.ts";
import "./join.css";

type Words = ReturnType<typeof inline>;
const Line = ({ words }: { words: Words }) => <>{words.map((w, i) => (w.kind === "link" ? <a key={i} href={w.href} target="_blank" rel="noopener noreferrer">{w.text}</a> : <span key={i}>{w.text}</span>))}</>;
const Part = ({ block }: { block: Block }) => {
  if (block.kind === "heading") return <h3 className="b">{block.text}</h3>;
  if (block.kind === "para") return <p className="p"><Line words={block.text} /></p>;
  const items = block.items.map((words, i) => <li key={i}><Line words={words} /></li>);
  return block.ordered ? <ol className="jn-ol">{items}</ol> : <ul className="jn-ul">{items}</ul>;
};
export function LegalText({ kind, label, page }: { kind: LegalKind; label: string; page: string }) {
  const { t, locale } = useI18n();
  const text = useApp((s) => s.legal.texts[kind]);
  return (
    <details className="jn-open">
      <summary><span className="b grow">{label}</span><Icon name="chevron-down" /></summary>
      <div className="col" style={{ paddingBottom: 18 }}>
        {text === undefined ? <p className="mu">{t("jn.noText")}</p> : (
          <>
            {text.language !== null && text.language.slice(0, 2) !== locale.slice(0, 2) ? <p className="s mu">{t("jn.otherLanguage")}</p> : null}
            <div className="col" lang={text.language ?? undefined} dir="auto">{parse(text.body).map((b, i) => <Part key={i} block={b} />)}</div>
            <p className="s"><Go href={hrefOf("legal", page)} onGo={() => go("legal", page)}>{t("jn.asPage")}</Go></p>
          </>
        )}
      </div>
    </details>
  );
}
