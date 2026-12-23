/** Pictures as they are: whole, never cut to a square; from two on, two in a row. */
import type { MemberPort } from "../../../../data/core/port.ts";
import { RowPicture, type FileOfRow } from "../../../../components/Pictures.tsx";
import { useI18n } from "../../../../i18n/index.tsx";

export function WholePictures({ port, door, rowId, column = "pictures", files, by, words = {} }: { port: MemberPort; door: FileOfRow["door"]; rowId: string; column?: string; files: readonly { id: string }[]; by: string; /** What they show, by their place. */ words?: Readonly<Record<number, string>> }) {
  const { t } = useI18n();
  if (files.length === 0) return null;
  return (
    <div className="tk-whole tk-edge" data-n={Math.min(files.length, 2)}>
      {files.map((f, i) => <RowPicture key={`${String(i)}:${f.id}`} port={port} file={{ door, rowId, column, ...(column === "pictures" ? { fileId: f.id, n: i } : {}) }} alt={words[i] ?? t("post.pictureBy", { n: i + 1, of: files.length, name: by })} />)}
    </div>
  );
}
