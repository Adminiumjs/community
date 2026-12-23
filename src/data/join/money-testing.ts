/** The made-up community with a payment service that answers, for the tests of joining, paying and the membership. */
import { sampleMember, World, type MemberOptions } from "../sample/memory.ts";
import { sampleMemberships, type SampleMoney } from "./sample-money.ts";

export function withMoney({ stops, way, ...options }: MemberOptions & Pick<SampleMoney, "stops" | "way"> = {}) {
  const world = options.world ?? new World();
  const port = sampleMember({ ...options, world });
  let who = `person:${String(options.as)}`;
  const enter = port.enter;
  const me = (): string | null => (port.signedIn() && world.idOf(who) !== "" ? world.idOf(who) : null);
  return Object.assign(port, {
    memberships: sampleMemberships({ world, me, offline: options.offline, ...(stops === undefined ? {} : { stops }), ...(way === undefined ? {} : { way }) }),
    enter: async (how: Parameters<typeof enter>[0], keep: boolean) => {
      const done = await enter(how, keep);
      if (done && "email" in how) who = String(world.list("people").find((p) => p["email"] === how.email.trim().toLowerCase())?.["@label"]);
      return done;
    },
  });
}
