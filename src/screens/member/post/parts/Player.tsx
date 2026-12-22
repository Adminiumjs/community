/**
 * A film at YouTube or Vimeo. Until somebody presses play nothing over there is asked: no picture, no script, no frame. The
 * owner decides in Adminium which players its pages may open; where this one is not among them, the way out is a link.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Btn } from "../../../../components/ui.tsx";
import { Note } from "../../../../components/States.tsx";
import type { Film } from "../../../../data/talk/film.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { WebLink } from "./Words.tsx";

export function Player({ film, title, poster }: { film: Film; title: string; poster?: ReactNode }) {
  const { t } = useI18n();
  const [on, setOn] = useState(false);
  const [shut, setShut] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!on) return;
    const refused = (e: SecurityPolicyViolationEvent) => {
      if (/^(frame|child|default)-src/.test(e.effectiveDirective) && e.blockedURI.startsWith(new URL(film.player).origin)) setShut(true);
    };
    document.addEventListener("securitypolicyviolation", refused);
    frame.current?.focus();
    return () => document.removeEventListener("securitypolicyviolation", refused);
  }, [on, film.player]);
  const out = <WebLink href={film.page}>{t("tk.filmThere", { service: film.service })}</WebLink>;
  if (shut) return <Note icon="film" title={t("tk.filmShut", { service: film.service })}>{out}</Note>;
  return (
    <figure className="col" style={{ gap: 8 }}>
      <div className="tk-player">
        {on ? (
          <iframe ref={frame} src={film.player} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />
        ) : (
          <>
            {poster}
            <Btn kind="primary" large icon="play" onClick={() => setOn(true)} aria-label={t("tk.playName", { title })}>{t("tk.play")}</Btn>
          </>
        )}
      </div>
      <figcaption className="s mu">
        {on ? null : <>{t("tk.filmLoads", { service: film.service })} </>}
        {out}
      </figcaption>
    </figure>
  );
}
