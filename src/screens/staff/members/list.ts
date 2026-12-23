/** The list of members as a file for a spreadsheet: the same columns as the page, everybody the filter shows. */
import { PAGE, readMembers, type Filter, type Member } from "../../../data/people/members.ts";
import type { TeamPort } from "../../../staff/port.ts";

/** A cell a spreadsheet would run as a formula is written as text. */
export const cell = (value: string | number | null): string => {
  const text = value === null ? "" : String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};
export const csvOf = (head: readonly string[], rows: readonly (string | number | null)[][]): string => `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;

export async function everybody(port: TeamPort, filter: Filter, search: string): Promise<Member[]> {
  const out: Member[] = [];
  for (let offset: number | null = 0; offset !== null; ) {
    const page = await readMembers(port, { filter, search, offset, limit: PAGE * 5 });
    out.push(...page.rows);
    offset = page.next;
  }
  return out;
}
export function save(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
