/** How the members' pages look: one of three looks, one colour for links and buttons, the logo. */
import { useState, type CSSProperties } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, Radio, TextField } from "../../../../components/ui.tsx";
import { idOf, str } from "../../../../data/core/rows.ts";
import { heldAccent } from "../../../../lib/accent.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { SaveRow, useForm, type PartProps } from "./form.tsx";
import { PictureField, TeamPicture } from "./shared.tsx";

const LOOKS = ["sketchbook", "soft", "editorial"] as const;
type Look = (typeof LOOKS)[number];
/** The looks whose colours and letters the members' pages have. */
export const READY: readonly Look[] = ["sketchbook"];
/** A small picture of each, in its own colours, whatever the page around it wears. */
const PAINT: Record<Look, { bg: string; fg: string; mark: string; markFg: string; accent: string; radius: number; pill: number; font: string; weight: number }> = {
  sketchbook: { bg: "#f2f4f3", fg: "#1c2321", mark: "#ffd166", markFg: "#1c2321", accent: "#6a2c5f", radius: 6, pill: 6, font: '"Bricolage Grotesque", sans-serif', weight: 700 },
  soft: { bg: "#fbf6f2", fg: "#2b2131", mark: "#dfeee4", markFg: "#244a37", accent: "#a83c62", radius: 12, pill: 999, font: 'ui-rounded, "Nunito", sans-serif', weight: 700 },
  editorial: { bg: "#f4f0e8", fg: "#17150f", mark: "#1f3a5f", markFg: "#ffffff", accent: "#8a1d14", radius: 2, pill: 2, font: 'Fraunces, Georgia, serif', weight: 400 },
};

function Try({ look, accent, name, line }: { look: Look; accent: string | null; name: string; line: string }) {
  const { t } = useI18n();
  const p = PAINT[look];
  return (
    <span aria-hidden="true" className="rn-try" style={{ background: p.bg, color: p.fg } as CSSProperties}>
      <span style={{ fontFamily: p.font, fontWeight: p.weight, fontSize: 27, lineHeight: 1.08, letterSpacing: "-.02em", overflowWrap: "anywhere" }}>{name}</span>
      <span style={{ background: p.mark, color: p.markFg, borderRadius: p.radius, padding: "8px 12px", fontSize: 14, fontWeight: 600 }}>{line}</span>
      <span style={{ marginTop: "auto", background: accent ?? p.accent, color: "#ffffff", borderRadius: p.pill, padding: "8px 16px", fontSize: 14, fontWeight: 600 }}>{t("rn.sayHello")}</span>
    </span>
  );
}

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
  const line = str(row["tagline"]) ?? t("rn.sampleLine");
  return (
    <div className="col" style={{ gap: 34 }}>
      <fieldset className="rn-set">
        <legend>{t("rn.look3")}</legend>
        <div className="rn-three">
          {LOOKS.map((l) => (
            <div key={l} className="rn-look" data-on={l === look}>
              <Try look={l} accent={l === look ? held : null} name={name} line={line} />
              <div className="pick"><Radio name="look" checked={l === look} disabled={!READY.includes(l)} onChange={() => form.put("look", l)} label={t(`rn.look.${l}`)} sub={READY.includes(l) ? t(`rn.lookSub.${l}`) : t("rn.lookLater")} /></div>
            </div>
          ))}
        </div>
      </fieldset>
      <div className="rn-parts" style={{ alignItems: "start" }}>
        <section className="col" style={{ gap: 14 }}>
          <div className="row" style={{ alignItems: "flex-end", gap: 14 }}>
            <input type="color" className="rn-swatch" aria-label={t("rn.pickColour")} value={/^#[0-9a-f]{6}$/i.test(typed) ? typed : PAINT[look].accent} onChange={(e) => form.put("accent", e.target.value)} />
            <div className="grow"><TextField label={t("rn.accent")} maxLength={7} dir="ltr" placeholder={PAINT[look].accent} value={typed} onChange={(e) => form.put("accent", e.target.value)} /></div>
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
          <div style={{ background: PAINT[look].bg, color: PAINT[look].fg, border: "1px solid var(--border)", borderRadius: PAINT[look].radius, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <p className="row" style={{ fontFamily: PAINT[look].font, fontWeight: 700 }}>{shownLogo === null ? <span aria-hidden="true" style={{ width: 32, height: 32, display: "grid", placeItems: "center", background: held ?? PAINT[look].accent, color: "#fff", borderRadius: PAINT[look].radius }}>{name.slice(0, 1).toUpperCase()}</span> : <span style={{ width: 32 }}><TeamPicture port={port} id={shownLogo} /></span>}{name}</p>
            <p style={{ fontFamily: PAINT[look].font, fontWeight: PAINT[look].weight, fontSize: 32, lineHeight: 1.1 }}>{line}</p>
            <p style={{ background: PAINT[look].mark, color: PAINT[look].markFg, borderRadius: PAINT[look].radius, padding: "10px 14px" }}>{t("rn.prevMark")}</p>
            <p>{t("rn.prevText")} <span style={{ color: held ?? PAINT[look].accent, textDecoration: "underline" }}>{t("rn.prevLink")}</span></p>
            <span style={{ alignSelf: "flex-start", background: held ?? PAINT[look].accent, color: "#fff", borderRadius: PAINT[look].pill, padding: "10px 18px", fontWeight: 600 }}>{t("rn.sayHello")}</span>
          </div>
          <p className="s mu">{t("rn.prevNote")}</p>
        </Sheet>
      ) : null}
    </div>
  );
}
