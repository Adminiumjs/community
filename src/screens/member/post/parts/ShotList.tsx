/** The pictures or files of a post being written, with how far each is, and what was not taken. */
import { useRef } from "react";

import { Note } from "../../../../components/States.tsx";
import { RowPicture, type FileOfRow } from "../../../../components/Pictures.tsx";
import { Btn, Icon, type IconName } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { Shots } from "./useShots.ts";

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
  return (
    <>
      {n === 0 ? null : (
        <ul className={pictures ? "tk-shots" : "col"} style={{ gap: pictures ? undefined : 8 }}>
          {shots.shots.map((s, i) => (
            <li key={s.key} className={pictures ? "col" : "row wrap"} style={{ gap: 6 }}>
              {!pictures ? <><Icon name="file-text" /><bdi className="grow" style={{ overflowWrap: "anywhere" }}>{s.name === "" ? t("tk.fileN", { n: i + 1 }) : s.name}</bdi></>
                : s.preview !== null ? <img src={s.preview} alt={t("wr.pictureN", { n: i + 1, of: n })} />
                  : of !== undefined && s.value !== null ? <RowPicture port={port} file={{ ...of, fileId: s.value }} alt={t("wr.pictureN", { n: i + 1, of: n })} /> : null}
              <span className="s mu" role="status">{s.state === "going" ? t("wr.going", { n: i + 1, of: n }) : s.state === "waiting" ? t("wr.waiting") : s.state === "failed" ? <b className="danger">{t("wr.failed")}</b> : t("wr.there")}</span>
              <span className="row wrap" style={{ gap: 4 }}>
                {s.state === "failed" ? <Btn kind="quiet" onClick={() => shots.again(s.key)}>{t("common.tryAgain")}</Btn> : null}
                {i > 0 ? <Btn kind="quiet" icon="arrow-left" aria-label={t("wr.earlierN", { n: i + 1 })} onClick={() => shots.earlier(s.key)} /> : null}
                <Btn kind="quiet" aria-label={t("wr.removeN", { n: i + 1 })} onClick={() => shots.remove(s.key)}>{t(s.state === "going" ? "wr.stop" : "wr.remove")}</Btn>
              </span>
            </li>
          ))}
        </ul>
      )}
      {shots.problems.map((wrong) => (
        <Note key={wrong.name} tone="warn" icon="image" alert title={wrong.why === "large" ? t("wr.large", { mb: wrong.mb }) : wrong.why === "heic" ? t("wr.heic") : t(pictures ? "wr.kind" : "wr.fileKind", { name: wrong.name })}>
          {wrong.why === "kind" ? null : <p className="s mu" style={{ overflowWrap: "anywhere" }}><bdi>{wrong.name}</bdi></p>}
          <p>{wrong.why === "heic" ? t("wr.heicSub") : t(pictures ? "wr.pictureRule" : "wr.fileRule")}</p>
        </Note>
      ))}
      {shots.tooMany ? <p className="s b" role="alert">{t(pictures ? "wr.mostPictures" : "wr.mostFiles")}</p> : null}
    </>
  );
}
