/** Every table, with the life of its rows (`states.ts`) and whose they are (`belongs.ts`) put on it. */
import { BELONGS } from "./belongs.ts";
import type { Table } from "./columns.ts";
import { STATES } from "./states.ts";
import { MAIL_TABLES } from "./tables/mail.ts";
import { ORDER_TABLES } from "./tables/order.ts";
import { PEOPLE_TABLES } from "./tables/people.ts";
import { SELLING_TABLES } from "./tables/selling.ts";
import { SETUP_TABLES } from "./tables/setup.ts";
import { TALK_TABLES } from "./tables/talk.ts";

/** An event with a number of places takes no more yeses than that. */
const CAPACITY: Record<string, Record<string, unknown>> = {
  event_replies: { kind: "parent", via: "event_id", size: { column: "places" }, countWhere: { column: "state", values: ["coming"] }, window: { closes: "starts_at" } },
};

export const TABLES: Table[] = [...SETUP_TABLES, ...PEOPLE_TABLES, ...SELLING_TABLES, ...TALK_TABLES, ...ORDER_TABLES, ...MAIL_TABLES].map((t) => ({
  ...t,
  ...(STATES[t.ref] === undefined ? {} : { states: STATES[t.ref] }),
  ...(BELONGS[t.ref] === undefined ? {} : { belongs: BELONGS[t.ref] }),
  ...(CAPACITY[t.ref] === undefined ? {} : { capacity: CAPACITY[t.ref] }),
}));
for (const ref of [...Object.keys(STATES), ...Object.keys(BELONGS), ...Object.keys(CAPACITY)]) if (!TABLES.some((t) => t.ref === ref)) throw new Error(`there is no table "${ref}"`);
