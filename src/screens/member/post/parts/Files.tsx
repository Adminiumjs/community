/** Files that hang on a post or lie in the library: fetched when somebody asks, with a name that says what it is. */
import { useState } from "react";

import { Btn, Icon } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { Refused } from "../../../../data/core/port.ts";
import type { FileOfRow } from "../../../../components/Pictures.tsx";
import { useI18n } from "../../../../i18n/index.tsx";
import { say } from "../../../../state/app.ts";

/** Hands the file to the browser under its own name; nothing of it opens in the page. */
export function useDownload(port: MemberPort): { busy: boolean; load: (file: FileOfRow, name: string) => void } {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    load: (file, name) => {
      if (busy) return;
      setBusy(true);
      port.file(file.door, file.rowId, file.column, file.fileId).then(
        (url) => {
          const a = document.createElement("a");
          a.href = url;
          a.download = name;
          a.rel = "noopener";
          document.body.append(a);
          a.click();
          a.remove();
          if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        (error: unknown) => say(t(error instanceof Refused ? "tk.fileGone" : "tk.offline")),
      ).finally(() => setBusy(false));
    },
  };
}
export function FileList({ port, door, rowId, files }: { port: MemberPort; door: FileOfRow["door"]; rowId: string; files: readonly { id: string; name: string | null }[] }) {
  const { t } = useI18n();
  const { busy, load } = useDownload(port);
  if (files.length === 0) return null;
  return (
    <ul className="col" style={{ gap: 8 }}>
      {files.map((f, i) => {
        const name = f.name ?? t("tk.fileN", { n: i + 1 });
        return (
          <li key={f.id} className="row">
            <Icon name="file-text" />
            <span className="grow" style={{ overflowWrap: "anywhere" }}><bdi>{name}</bdi></span>
            <Btn icon="download" busy={busy} onClick={() => load({ door, rowId, column: "files", fileId: f.id }, name)} aria-label={t("tk.loadName", { name })}>{t("tk.load")}</Btn>
          </li>
        );
      })}
    </ul>
  );
}
