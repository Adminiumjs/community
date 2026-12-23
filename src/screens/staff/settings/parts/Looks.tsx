/** How the members' pages look: one of three looks, one colour for links and buttons, the logo. */
import { useState, type CSSProperties, type ReactNode } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, Radio, TextField } from "../../../../components/ui.tsx";
import { idOf, str } from "../../../../data/core/rows.ts";
import { heldAccent } from "../../../../lib/accent.ts";
import { plain } from "../../../../lib/marked.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { SaveRow, useForm, type PartProps } from "./form.tsx";
import { PictureField, TeamPicture } from "./shared.tsx";

const LOOKS = ["sketchbook", "soft", "editorial"] as const;
type Look = (typeof LOOKS)[number];
const ACCENTS: Record<Look, string> = { sketchbook: "#6a2c5f", soft: "#a83c62", editorial: "#8a1d14" };

/** A piece of the members' side in one look, by the look's own rules: nothing here repeats a colour or a letter. */
const Worn = ({ look, accent, children, className = "" }: { look: Look; accent: string | null; children: ReactNode; className?: string }) => (
  <div aria-hidden="true" inert className={`com rn-worn ${className}`} data-side="member" data-theme="light" data-look={look} style={accent === null ? undefined : ({ "--accent": accent } as CSSProperties)}>{children}</div>
);

export function LooksPart(props: PartProps) {
  const { t } = useI18n();
  const { port, row } = props;
  const form = useForm(props, ["look", "accent"]);
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  const [preview, setPreview] = useState(false);
  const more = logo === undefined ? {} : { logo };
  const shownLogo = logo === undefined ? idOf(row["logo"]) : logo;
  const look = (LOOKS.includes(form.draft["look"] as Look) ? form.draft["look"] : "sketchbook") as Look;
  const typed = String(form.draft["accent"]).trim();
  const held = heldAccent(typed);
  const bad = typed !== "" && held === null;
  const name = str(row["name"]) ?? t("app.name");
  const said = str(row["tagline"]);
  const line = said !== null ? plain(said) : t("rn.sampleLine");
  return (
    <div className="col" style={{ gap: 34 }}>
      <fieldset className="rn-set">
        <legend>{t("rn.look3")}</legend>
        <div className="rn-three">
          {LOOKS.map((l) => (
            <div key={l} className="rn-look" data-on={l === look}>
              <Worn look={l} accent={l === look ? held : null}>
                <h3 style={{ fontSize: 27, overflowWrap: "anywhere" }}>{name}</h3>
                <p className="yellow" style={{ padding: "8px 14px", fontSize: 14, fontWeight: 600, borderRadius: "min(var(--radius-card), 14px)" }}>{line}</p>
                <span className="btn btn-p" style={{ marginTop: "auto", fontSize: 15 }}>{t("rn.sayHello")}</span>
              </Worn>
              <div className="pick"><Radio name="look" checked={l === look} onChange={() => form.put("look", l)} label={t(`rn.look.${l}`)} sub={t(`rn.lookSub.${l}`)} /></div>
            </div>
          ))}
        </div>
      </fieldset>
      <div className="rn-parts" style={{ alignItems: "start", rowGap: 28 }}>
        <section className="col" style={{ gap: 14 }}>
          <div className="row" style={{ alignItems: "flex-end", gap: 14 }}>
            <input type="color" className="rn-swatch" aria-label={t("rn.pickColour")} value={/^#[0-9a-f]{6}$/i.test(typed) ? typed : ACCENTS[look]} onChange={(e) => form.put("accent", e.target.value)} />
            <div className="grow"><TextField label={t("rn.accent")} maxLength={7} dir="ltr" placeholder={ACCENTS[look]} value={typed} onChange={(e) => form.put("accent", e.target.value)} /></div>
          </div>
          <p className={bad ? "b danger" : "mu"} role={bad ? "alert" : undefined}>{t(bad ? (/^#[0-9a-f]{6}$/i.test(typed) ? "rn.accentPale" : "rn.accentWrong") : typed === "" ? "rn.accentNone" : "rn.accentFine")}</p>
        </section>
        <section className="col" style={{ gap: 8 }}>
          <PictureField square port={port} table="settings" column="logo" label={t("rn.logo")} value={shownLogo} onPick={setLogo} />
          <p className="mu">{t("rn.logoHint")}</p>
        </section>
      </div>
      <SaveRow form={{ ...form, patch: bad ? {} : { ...form.patch, ...more } }} onSave={() => form.save(more, () => setLogo(undefined))}>
        <Btn large onClick={() => setPreview(true)}>{t("rn.previewLook")}</Btn>
        <span className="mu">{t("rn.previewLookSub")}</span>
      </SaveRow>
      {preview ? (
        <Sheet title={t("rn.previewLook")} onClose={() => setPreview(false)}>
          <Worn look={look} accent={held} className="card pad">
            <p className="row" style={{ fontFamily: "var(--font-heading)", fontWeight: 700 }}>{shownLogo === null ? <span style={{ width: 36, height: 36, display: "grid", placeItems: "center", background: "var(--accent)", color: "var(--accent-fg)", borderRadius: "min(var(--radius-card), 12px)" }}>{name.slice(0, 1).toUpperCase()}</span> : <span style={{ width: 36 }}><TeamPicture port={port} id={shownLogo} /></span>}{name}</p>
            <h3 style={{ fontSize: 32 }}>{line}</h3>
            <p className="yellow" style={{ padding: "10px 16px" }}>{t("rn.prevMark")}</p>
            <p>{t("rn.prevText")} <span style={{ color: "var(--accent)", textDecoration: "underline" }}>{t("rn.prevLink")}</span></p>
            <span className="btn btn-p">{t("rn.sayHello")}</span>
          </Worn>
          <p className="s mu">{t("rn.prevNote")}</p>
        </Sheet>
      ) : null}
    </div>
  );
}
