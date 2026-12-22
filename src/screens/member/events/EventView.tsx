import type { EventViewProps } from "../../../app/pieces.tsx";
import { str } from "../../../data/core/rows.ts";
import { useFormat } from "../../../i18n/useFormat.tsx";

export default function EventView({ event, spaceName }: EventViewProps) {
  const f = useFormat();
  const starts = str(event["starts_at"]);
  return (
    <article className="col">
      <p className="lab"><bdi>{spaceName}</bdi></p>
      <h1 className="h1" dir="auto">{str(event["title"])}</h1>
      {starts === null ? null : <p className="num">{f.when(starts)}</p>}
    </article>
  );
}
