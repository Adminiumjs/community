/**
 * Pictures from inside. Adminium hands each one out to the signed-in person as a file of its row, so the page fetches it when
 * it comes into view and gives it back when it is gone. A picture that is no longer theirs to see is simply not drawn.
 */
import { useEffect, useRef, useState } from "react";

import type { Door, MemberPort } from "../data/core/port.ts";
import { useI18n } from "../i18n/index.tsx";

export interface FileOfRow { door: Door; rowId: string; column: string; fileId?: string }

export function useFile(port: MemberPort, file: FileOfRow | null, wanted = true): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const { door, rowId, column, fileId } = file ?? {};
  useEffect(() => {
    setUrl(null);
    if (door === undefined || rowId === undefined || column === undefined || !wanted) return;
    let live = true;
    let made: string | null = null;
    const drop = (address: string) => address.startsWith("blob:") && URL.revokeObjectURL(address);
    port.file(door, rowId, column, fileId).then(
      (address) => {
        if (live) setUrl((made = address));
        else drop(address);
      },
      () => undefined,
    );
    return () => {
      live = false;
      if (made !== null) drop(made);
    };
  }, [port, door, rowId, column, fileId, wanted]);
  return url;
}

export function RowPicture({ port, file, alt }: { port: MemberPort; file: FileOfRow; alt: string }) {
  const hole = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || hole.current === null) return;
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "400px" });
    seen.observe(hole.current);
    return () => seen.disconnect();
  }, [near]);
  const url = useFile(port, file, near);
  return url === null ? <span className="hole" ref={hole} /> : <img src={url} alt={alt} />;
}

/** The pictures of a post, before anybody's name: one large, or the first large and the others under it. `small`: one row. */
export function PictureGrid({ port, door, rowId, files, by, words = {}, small = false }: { port: MemberPort; door: Door; rowId: string; files: readonly { id: string }[]; /** Whose they are, for the words a reader hears. */ by: string; /** What they show, by their place (`pictureWords`). */ words?: Record<number, string>; small?: boolean }) {
  const { t } = useI18n();
  if (files.length === 0) return null;
  return (
    <div className="pics" data-n={Math.min(files.length, 4)} {...(small ? { "data-small": "" } : {})}>
      {files.slice(0, 4).map((f, i) => (
        <RowPicture key={f.id} port={port} file={{ door, rowId, column: "pictures", fileId: f.id }} alt={words[i] ?? t("post.pictureBy", { n: i + 1, of: files.length, name: by })} />
      ))}
    </div>
  );
}
