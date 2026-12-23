/** Small parts the team's pages about people share: a face with its picture, a moment as people say it, a name for whoever has none. */
import "./people.css";

import { Avatar } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { useAsync } from "../../../state/useAsync.ts";

/** Somebody's own picture, or their initials while it is read and where there is none. */
export function FacePic({ port, name, picture, size }: { port: TeamPort; name: string | null; picture: string | null; size: number }) {
  return picture === null ? <Avatar name={name} size={size} /> : <Loaded port={port} name={name} picture={picture} size={size} />;
}
function Loaded({ port, name, picture, size }: { port: TeamPort; name: string | null; picture: string; size: number }) {
  const url = useAsync(() => port.file(picture), [picture]);
  return <Avatar name={name} picture={url.status === "ready" ? url.value : null} size={size} />;
}

export const useMoment = (port: TeamPort): ((at: string) => string) => {
  const { t } = useI18n();
  const f = useFormat();
  const today = f.dayOf(new Date(port.now()).toISOString());
  return (at) => (f.dayOf(at) === today ? t("pe.todayAt", { time: f.time(at) }) : f.dayOf(at).slice(0, 4) === today.slice(0, 4) || Math.abs(port.now() - Date.parse(at)) < 120 * 86_400_000 ? f.when(at) : f.dayYear(at));
};
/** A name to write into a sentence. */
export const useNamed = (): ((name: string | null) => string) => {
  const { t } = useI18n();
  return (name) => name ?? t("pe.noName");
};
