/** Drafts of the legal texts for the law the owner chose: read here, copied from here, and published by nobody but the owner. */
import { useState } from "react";

import { Sheet } from "../components/Sheet.tsx";
import { Note } from "../components/States.tsx";
import { Btn, TextBox } from "../components/ui.tsx";
import type { Row } from "../data/core/rows.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import type { TeamPort } from "../staff/port.ts";
import "../screens/visitor/report/order.css";
import { draftsFor, filled, profileOf, type Draft } from "./drafts.ts";
import { countryOf, inWords, pointsFor, type Point } from "./points.ts";

const LABEL: Record<Draft["kind"], MessageKey> = { legal_notice: "legal.notice", terms: "legal.terms", withdrawal_info: "or.k.withdrawal", privacy: "legal.privacy", accessibility: "legal.accessibility" };

export function Drafts({ settings }: { port: TeamPort; settings: Row }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState<Draft | null>(null);
  const [said, setSaid] = useState<MessageKey | null>(null);
  const profile = profileOf(settings);
  const drafts = profile === null ? [] : draftsFor(profile);
  const text = open === null ? "" : filled(open, settings);
  // A browser may refuse, or have no clipboard at all on a plain address.
  const copy = () => void Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => setSaid("or.k.copied"), () => setSaid("or.k.copyFailed"));
  return (
    <section className="col" style={{ gap: 10 }}>
      <h2 className="h3">{t("or.k.drafts")}</h2>
      <p className="mu">{t(drafts.length === 0 ? "or.k.noDrafts" : "or.k.draftsSub")}</p>
      {drafts.length === 0 ? null : <div className="row wrap">{drafts.map((d) => <Btn key={d.kind} onClick={() => { setSaid(null); setOpen(d); }}>{t(LABEL[d.kind])}</Btn>)}</div>}
      {open === null ? null : (
        <Sheet title={t(LABEL[open.kind])} onClose={() => setOpen(null)} foot={<><Btn kind="primary" large onClick={copy}>{t("or.k.copy")}</Btn><Btn large onClick={() => setOpen(null)}>{t("common.close")}</Btn></>}>
          <Note tone="warn" icon="triangle-alert" title={t("or.k.noLawyer")}>{t("or.k.draftIn", { language: new Intl.DisplayNames([locale], { type: "language" }).of(open.language.slice(0, 2)) ?? open.language })}</Note>
          <div lang={open.language} dir="ltr"><TextBox label={t(LABEL[open.kind])} value={text} rows={18} readOnly dir="ltr" /></div>
          <p role="status" className="mu">{said === null ? "" : t(said)}</p>
        </Sheet>
      )}
    </section>
  );
}

/** What may be different where the community is: what the app does, why it may not be enough, and what we would do. */
export function Points({ settings }: { settings: Row }) {
  const { t, locale } = useI18n();
  const { here, everywhere } = pointsFor(countryOf(settings["country"], profileOf(settings)));
  const list = (points: Point[]) => (
    <div>
      {points.map((p) => (
        <details key={p.key} className="or-line">
          <summary className="row" style={{ minHeight: 56, cursor: "pointer" }}><span className="b grow">{inWords(p.title, locale)}</span><span className="s mu">{t(p.ask === "tax" ? "or.k.askTax" : "or.k.askLaw")}</span></summary>
          <div className="col" style={{ paddingBottom: 16, gap: 8 }}><p>{inWords(p.does, locale)}</p><p>{inWords(p.why, locale)}</p><p><b className="b">{t("or.k.pick")} </b>{inWords(p.choice, locale)}</p></div>
        </details>
      ))}
    </div>
  );
  return (
    <section className="col" style={{ gap: 14 }}>
      <div className="col" style={{ gap: 4 }}><h2 className="h3">{t("or.k.points")}</h2><p className="mu">{t("or.k.pointsSub")}</p></div>
      <div className="or-points">
        {here.length === 0 ? null : <div className="col" style={{ gap: 4 }}><h3 className="lab">{t("or.k.here")}</h3>{list(here)}</div>}
        <div className="col" style={{ gap: 4 }}><h3 className="lab">{t("or.k.everywhere")}</h3>{list(everywhere)}</div>
      </div>
    </section>
  );
}
