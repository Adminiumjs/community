/** Whether there is a decision about this person, or a quick hiding of something of theirs: what the page "Decisions about you" shows. */
import type { MemberPort } from "./port.ts";

const DOORS = ["decisions", "my_hidden_posts", "my_hidden_answers"] as const;
export const wasDecided = async (port: MemberPort): Promise<boolean> => (await Promise.all(DOORS.map((door) => port.page(door, { limit: 1 })))).some((page) => page.rows.length > 0);
