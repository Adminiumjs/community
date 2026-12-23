/**
 * Pictures from inside. The page asks for the address of each when it comes into view. Adminium asks at the gate every time a
 * browser loads one, so a picture that is no longer theirs to see is simply not drawn.
 */
import { useEffect, useRef, useState } from "react";

import type { Door, MemberPort } from "../data/core/port.ts";
import { useI18n } from "../i18n/index.tsx";

/** `n` and `fileId`: which of several, by its place and by its number. `small`: enough for a list. */
export interface FileOfRow { door: Door; rowId: string; column: string; fileId?: string; n?: number; small?: boolean }

export function useFile(port: MemberPort, file: FileOfRow | null, wanted = true): string | null {
  return usePicture(port, file, wanted).url;
}
/** The address, and what to do when the browser refuses it: an address lasts a quarter of an hour, so it is asked for once more. */
function usePicture(port: MemberPort, file: FileOfRow | null, wanted: boolean): { url: string | null; onError: () => void } {
  const [url, setUrl] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const { door, rowId, column, fileId, n, small } = file ?? {};
  useEffect(() => {
    setUrl(null);
    if (door === undefined || rowId === undefined || column === undefined || !wanted) return;
    let live = true;
    let made: string | null = null;
    const drop = (address: string) => address.startsWith("blob:") && URL.revokeObjectURL(address);
    port.shot(door, rowId, column, { ...(fileId === undefined ? {} : { file: fileId }), ...(n === undefined ? {} : { n }), small: small === true, anew: turn > 0 }).then(
      (address) => {
        if (address === null) return;
        if (live) setUrl((made = address));
        else drop(address);
      },
      () => undefined,
    );
    return () => {
      live = false;
      if (made !== null) drop(made);
    };
  }, [port, door, rowId, column, fileId, n, small, wanted, turn]);
  return { url, onError: () => (turn === 0 ? setTurn(1) : setUrl(null)) };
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
  const { url, onError } = usePicture(port, file, near);
  return url === null ? <span className="hole" ref={hole} /> : <img src={url} alt={alt} onError={onError} />;
}

/** The pictures of a post, before anybody's name: one large, or the first large and the others under it. `small`: one row. */
export function PictureGrid({ port, door, rowId, files, by, words = {}, small = false }: { port: MemberPort; door: Door; rowId: string; files: readonly { id: string }[]; /** Whose they are, for the words a reader hears. */ by: string; /** What they show, by their place (`pictureWords`). */ words?: Record<number, string>; small?: boolean }) {
  const { t } = useI18n();
  if (files.length === 0) return null;
  return (
    <div className="pics" data-n={Math.min(files.length, 4)} {...(small ? { "data-small": "" } : {})}>
      {files.slice(0, 4).map((f, i) => (
        <RowPicture key={f.id} port={port} file={{ door, rowId, column: "pictures", fileId: f.id, n: i, small: files.length > 1 || small }} alt={words[i] ?? t("post.pictureBy", { n: i + 1, of: files.length, name: by })} />
      ))}
    </div>
  );
}
