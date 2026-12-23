/** The made-up community, for the tests of joining, paying and the membership: `stops` leaves the payment page, `way` is how it is paid. */
import { sampleMember, type MemberOptions } from "../sample/memory.ts";
import type { SampleMoney } from "./sample-money.ts";

export const withMoney = ({ stops, way, ...options }: MemberOptions & Pick<SampleMoney, "stops" | "way"> = {}) =>
  sampleMember({ ...options, pay: { ...(stops === undefined ? {} : { stops }), ...(way === undefined ? {} : { way }) } });
