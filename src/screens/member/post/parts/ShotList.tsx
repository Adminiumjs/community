/** The pictures or files of a post being written, with how far each is, and what was not taken. */
import { useRef } from "react";

import { Note } from "../../../../components/States.tsx";
import { RowPicture, type FileOfRow } from "../../../../components/Pictures.tsx";
import { Btn, Icon, IconBtn, TextBox, type IconName } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { PICTURE_WORDS } from "../../../../data/core/rows.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { Shot, Shots } from "./useShots.ts";

/** A button that opens the device's own chooser. */
export function Chooser({ label, icon, accept, multiple = true, disabled, kind, onFiles }: { label: string; icon: IconName; accept: string; multiple?: boolean; disabled?: boolean; kind?: "quiet" | "plain"; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden aria-hidden="true" tabIndex={-1} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <Btn icon={icon} kind={kind ?? "plain"} disabled={disabled} onClick={() => input.current?.click()}>{label}</Btn>
    </>
  );
}
export function ShotList({ port, shots, of, pictures }: { port: MemberPort; shots: Shots; /** Where those that were there before are fetched from. */ of?: Omit<FileOfRow, "fileId">; pictures: boolean }) {
  const { t } = useI18n();
  const n = shots.shots.length;
  const state = (s: Shot, i: number) => <span className={s.state === "there" ? "vh" : "s mu"} role="status">{s.state === "going" ? t("wr.going", { n: i + 1, of: n }) : s.state === "waiting" ? t("wr.waiting") : s.state === "failed" ? <b className="danger">{t("wr.failed")}</b> : t("wr.there")}</span>;
  const again = (s: Shot) => (s.state === "failed" ? <Btn kind="quiet" onClick={() => shots.again(s.key)}>{t("common.tryAgain")}</Btn> : null);
  const out = (s: Shot, i: number) => <Btn kind="quiet" aria-label={t("wr.removeN", { n: i + 1 })} onClick={() => shots.remove(s.key)}>{t(s.state === "going" ? "wr.stop" : "wr.remove")}</Btn>;
  return (
    <>
      {n === 0 ? null : pictures ? (
        <ul>
          {shots.shots.map((s, i) => {
            const name = t("wr.pictureN", { n: i + 1, of: n });
            return (
              <li key={s.key}>
                <div className="tk-shot" role="group" aria-label={name}>
                  <div className="tk-thumb">{s.preview !== null ? <img src={s.preview} alt={name} /> : of !== undefined && s.value !== null ? <RowPicture port={port} file={{ ...of, fileId: s.value }} alt={name} /> : null}</div>
                  <div className="grow col" style={{ gap: 6 }}>
                    <TextBox label={t("wr.describe")} placeholder={t("wr.describeFor")} rows={2} maxLength={PICTURE_WORDS} value={s.words} onChange={(e) => shots.describe(s.key, e.target.value)} />
                    <div className="row wrap" style={{ gap: 4 }}>
                      {n > 1 ? (
                        <>
                          <IconBtn className="tk-up" icon="chevron-down" label={t("wr.earlierN", { n: i + 1 })} disabled={i === 0} onClick={() => shots.move(s.key, -1)} />
                          <IconBtn icon="chevron-down" label={t("wr.laterN", { n: i + 1 })} disabled={i === n - 1} onClick={() => shots.move(s.key, 1)} />
                        </>
                      ) : null}
                      {again(s)}{out(s, i)}{state(s, i)}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="col" style={{ gap: 8 }}>
          {shots.shots.map((s, i) => (
            <li key={s.key} className="row wrap" style={{ gap: 6 }}>
              <Icon name="file-text" /><bdi className="grow" style={{ overflowWrap: "anywhere" }}>{s.name === "" ? t("tk.fileN", { n: i + 1 }) : s.name}</bdi>
              {state(s, i)}<span className="row wrap" style={{ gap: 4 }}>{again(s)}{out(s, i)}</span>
            </li>
          ))}
        </ul>
      )}
      {shots.problems.map((wrong, i) => (
        <Note key={`${String(i)}:${wrong.name}`} tone="warn" icon="image" alert title={wrong.why === "large" ? t("wr.large", { mb: wrong.mb }) : wrong.why === "heic" ? t("wr.heic") : t(pictures ? "wr.kind" : "wr.fileKind", { name: wrong.name })}>
          {wrong.why === "kind" ? null : <p className="s mu" style={{ overflowWrap: "anywhere" }}><bdi>{wrong.name}</bdi></p>}
          <p>{wrong.why === "heic" ? t("wr.heicSub") : t(pictures ? "wr.pictureRule" : "wr.fileRule")}</p>
        </Note>
      ))}
      {shots.tooMany ? <p className="s b" role="alert">{t(pictures ? "wr.mostPictures" : "wr.mostFiles")}</p> : null}
    </>
  );
}
