/** A name that is only a name, as Adminium holds it (`plainText`): letters and a sentence's marks, few digits, no address. */
export interface PlainText { digits: number; max: number }

/** The endings of an address people type; Adminium's own list is longer. */
const ENDINGS = new Set(["com", "net", "org", "info", "biz", "io", "co", "app", "dev", "shop", "online", "site", "me", "tv", "link", "club", "live", "art", "studio", "design", "uk", "de", "fr", "nl", "eu", "us", "at", "ch", "it", "es", "pl", "dk", "se", "cz", "be"]);

export function linkFree(text: string, { digits, max }: PlainText): boolean {
  if (text.length > max || !/^[\p{L}\p{M}\p{Nd} .,'’()&\-!?:;"¿¡«»„“”，。、！？：；「」『』・،؛؟]*$/u.test(text)) return false;
  if ((text.match(/\p{Nd}/gu)?.length ?? 0) > digits) return false;
  if (/[@/]/.test(text) || /www\./i.test(text)) return false;
  return [...text.matchAll(/[\p{L}\p{Nd}-]+(?:\.[\p{L}\p{Nd}-]+)+/gu)].every(([dotted]) => {
    const parts = dotted.split(".");
    // "J. R. Ng", "K.Y.Ng": initials before a name.
    if (parts.slice(0, -1).every((p) => /^\p{Lu}$/u.test(p)) && /^\p{Lu}\p{Ll}+$/u.test(parts.at(-1)!)) return true;
    return !ENDINGS.has(parts.at(-1)!.toLowerCase());
  });
}
