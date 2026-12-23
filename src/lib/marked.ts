/** The community's sentence with one part marked: `A *big table* for people who draw`. Without stars its last word is the marked one. */
export function marked(text: string): { before: string; mark: string | null; after: string } {
  const line = text.trim().replace(/\s+/g, " ");
  const hit = /^([^*]*)\*([^*]+)\*(.*)$/.exec(line);
  if (hit !== null) return { before: hit[1]!, mark: hit[2]!.trim(), after: plain(hit[3]!) };
  const whole = plain(line);
  const cut = whole.lastIndexOf(" ");
  return cut === -1 ? { before: whole, mark: null, after: "" } : { before: whole.slice(0, cut + 1), mark: whole.slice(cut + 1), after: "" };
}
/** The same sentence where nothing is marked. */
export const plain = (text: string): string => text.replaceAll("*", "");
