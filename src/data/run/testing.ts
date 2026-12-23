import type { TeamPort } from "../../staff/port.ts";
import type { World } from "../sample/memory.ts";
import { link, type Row } from "../sample/worked.ts";

/** For tests: everybody of the sample who can sign in, by their key. */

export const askable = (world: World): string[] => world.list("people").map((p) => String(p["@label"])).filter((l) => l.startsWith("person:")).map((l) => l.slice("person:".length));

/** A port that counts what it would send: forty questions or two hundred rows go in one request. */
export function counting<P extends TeamPort>(port: P): { port: P; sent: () => number; reset: () => void } {
  let n = 0;
  const once = <A extends unknown[], R>(work: (...a: A) => R, costs = 1) => (...a: A): R => { n += costs; return work(...a); };
  const all: Partial<TeamPort> = {
    ask: (questions) => { n += Math.ceil(Object.keys(questions).length / 40); return port.ask(questions); },
    rows: async (table, query) => { const rows = await port.rows(table, query); n += Math.max(1, Math.ceil(rows.length / 200)); return rows; },
    page: once(port.page), create: once(port.create), update: once(port.update), remove: once(port.remove), upload: once(port.upload), money: once(port.money), act: once(port.act), staff: once(port.staff), sample: once(port.sample),
    readiness: once(port.readiness, 2), reach: once(port.reach, 2), file: once(port.file),
  };
  return { port: { ...port, ...all }, sent: () => n, reset: () => { n = 0; } };
}
/** So many more people who are in, a fifth of them on the first level, as rows and without a word of theirs. */
export function crowded(world: World, n: number): World {
  const [level] = world.list("levels");
  const add = (table: string, make: (i: number) => Row) => {
    const rows = Array.from({ length: n }, (_, i) => make(i));
    for (const row of rows) (world as unknown as { name(table: string, row: Row): void }).name(table, row);
    world.rows.set(table, [...world.list(table), ...rows]);
  };
  const day = "2026-11-02T09:00:00.000Z";
  add("people", (i) => ({ "@label": `person:crowd${String(i)}`, name: `Person ${String(i)}`, email: `crowd${String(i)}@example.org`, adult: true, seen_at: day, created_at: day }));
  add("admissions", (i) => ({ person_id: link(`person:crowd${String(i)}`), state: "active", let_in_at: day, created_at: day }));
  n = Math.floor(n / 5);
  if (level !== undefined) add("memberships", (i) => ({ person_id: link(`person:crowd${String(i)}`), level_id: link(level["@label"]!), status: "active", created_at: day }));
  world.settle();
  return world;
}
