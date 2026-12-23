/** The made-up community, for the tests of keeping order: its people by their keys. Tests only. */
import { sampleMember, sampleTeam, World } from "../sample/memory.ts";
import { readMe, readSpaces, type Me } from "../core/community.ts";
import type { Row } from "../core/rows.ts";

export function readCommunityFor() {
  const world = new World();
  const team = (as: string) => sampleTeam({ world, as });
  const member = (as: string | null) => sampleMember({ world, as });
  const person = (key: string) => world.idOf(`person:${key}`);
  return {
    world, team, member, person,
    admission: (key: string) => world.idOf(`admission:${key}`),
    signedIn: async (as: string) => {
      const port = member(as);
      const me = (await readMe(port)) as Me;
      return { port, me, spaces: await readSpaces(port, me) };
    },
    report: (values: Row) => world.insert("reports", values),
    /** Somebody who is in and pays nothing. */
    free: () => {
      const paying = new Set(world.list("memberships").map((m) => JSON.stringify(m["person_id"])));
      const hit = world.list("admissions").find((a) => a["state"] === "active" && !paying.has(JSON.stringify(a["person_id"])));
      return String(hit!["@label"]).replace("admission:", "");
    },
  };
}
