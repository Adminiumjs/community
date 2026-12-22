/**
 * A film or a sound kept by the community itself. It waits for Adminium to ask at the gate for every piece of it
 * (`manifest/waits.ts`); until then no such item is handed out and none is drawn. Where somebody stopped stays on this device.
 */
import { useEffect, useRef, useState } from "react";

import { Note } from "../../../components/States.tsx";
import { Btn } from "../../../components/ui.tsx";
import { Refused, type MemberPort } from "../../../data/core/port.ts";
import { str, type Row } from "../../../data/core/rows.ts";
import { keepPlace, readPlaces } from "../../../data/talk/library.ts";
import { useI18n } from "../../../i18n/index.tsx";

const SPEEDS = [1, 1.25, 1.5, 0.75];
export function OwnFilm({ port, me, item, poster }: { port: MemberPort; me: string; item: Row; poster: string | null }) {
  const { t, locale } = useI18n();
  const id = String(item["id"]);
  const sound = item["kind"] === "sound";
  const player = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [captions, setCaptions] = useState<string | null>(null);
  const [state, setState] = useState<"" | "slow" | "ran-out" | "cannot" | "making">("");
  const [speed, setSpeed] = useState(1);
  const [n, setN] = useState(0);
  const hasCaptions = str(item["captions"]) !== null;
  useEffect(() => {
    let live = true;
    port.film(id, sound ? "sound" : "film").then((url) => { if (live) { setAddress(url); setState(""); } }, (error: unknown) => live && setState(error instanceof Refused && error.code === "FILM_NOT_READY" ? "making" : "ran-out"));
    if (hasCaptions) port.file("library_items", id, "captions").then((url) => live && setCaptions(url), () => undefined);
    return () => { live = false; };
  }, [port, id, sound, hasCaptions, n]);
  const last = useRef(0);
  const shared = {
    ref: player, controls: true, preload: "metadata" as const, src: address ?? undefined, "aria-label": str(item["title"]) ?? "",
    onLoadedMetadata: () => {
      const place = readPlaces(me).find((p) => p.itemId === id);
      if (player.current !== null) {
        if (place !== undefined) player.current.currentTime = place.at;
        player.current.playbackRate = speed;
      }
    },
    onTimeUpdate: () => {
      const el = player.current;
      if (el === null || Math.abs(el.currentTime - last.current) < 5) return;
      last.current = el.currentTime;
      keepPlace(me, { itemId: id, at: Math.floor(el.currentTime), of: Number.isFinite(el.duration) ? el.duration : null, when: port.now() });
    },
    onWaiting: () => setState("slow"),
    onPlaying: () => setState(""),
    onError: () => setState(player.current?.error?.code === 4 && last.current === 0 ? "cannot" : "ran-out"),
  };
  if (state === "cannot") return <Note icon="film" title={t("li.cannot")}>{t("li.cannotSub")}</Note>;
  if (state === "making") return <Note icon="film" title={t("li.making")} action={<Btn icon="refresh-cw" onClick={() => setN(n + 1)}>{t("common.tryAgain")}</Btn>}>{t("li.makingSub")}</Note>;
  return (
    <div className="col" style={{ gap: 8 }} dir="ltr">
      {sound ? <audio {...shared} style={{ width: "100%" }} /> : (
        <div className="tk-player tk-edge">
          <video {...shared} poster={poster ?? undefined} playsInline>{captions !== null ? <track kind="captions" src={captions} srcLang={locale} label={t("li.captions")} default /> : null}</video>
        </div>
      )}
      <div className="col" style={{ gap: 6 }} role="status">
        {state === "slow" ? <p className="s">{t("li.slow")}</p> : null}
        {state === "ran-out" ? <p className="row wrap"><span>{t("li.ranOut")}</span><Btn icon="play" onClick={() => setN(n + 1)}>{t("li.again")}</Btn></p> : null}
      </div>
      <div className="row wrap">
        <Btn onClick={() => { const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!; setSpeed(next); if (player.current !== null) player.current.playbackRate = next; }}>{t("li.speed", { n: speed })}</Btn>
        {!sound && !hasCaptions ? <span className="s mu">{t("li.noCaptions")}</span> : null}
      </div>
    </div>
  );
}
