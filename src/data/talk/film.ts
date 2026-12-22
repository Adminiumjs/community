/**
 * A film at YouTube or Vimeo, read out of its address. The player's own address is made here from the film's number alone,
 * so nothing somebody typed reaches a frame; and no frame is there before a press.
 */
import { safeLink } from "./text.ts";

export interface Film { service: "YouTube" | "Vimeo"; id: string; /** The player. */ player: string; /** The page over there. */ page: string }

export function filmOf(raw: string | null): Film | null {
  const link = raw === null ? null : safeLink(raw);
  if (link === null) return null;
  const url = new URL(link.href);
  const host = link.host.replace(/^m\./, "");
  const steps = url.pathname.split("/").filter((s) => s !== "");
  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = host === "youtu.be" ? steps[0] : ["embed", "shorts", "live"].includes(steps[0] ?? "") ? steps[1] : url.searchParams.get("v");
    if (id == null || !/^[\w-]{11}$/.test(id)) return null;
    return { service: "YouTube", id, player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, page: `https://www.youtube.com/watch?v=${id}` };
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const at = steps.findIndex((s) => /^\d{6,12}$/.test(s));
    if (at === -1) return null;
    const id = steps[at]!;
    // An unlisted film carries a second key, after its number or as `h`.
    const key = steps[at + 1] ?? url.searchParams.get("h");
    const secret = key != null && /^[0-9a-f]{6,20}$/i.test(key) ? key : null;
    return { service: "Vimeo", id, player: `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1${secret === null ? "" : `&h=${secret}`}`, page: `https://vimeo.com/${id}${secret === null ? "" : `/${secret}`}` };
  }
  return null;
}
