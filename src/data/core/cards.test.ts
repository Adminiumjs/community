/** Names in a community of thousands: a page asks for the cards of the people on it, and never for all of them. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { nextMembers, NOBODY_YET } from "../talk/members.ts";
import { readPeople } from "../talk/people.ts";
import { CardBook, readCards } from "./cards.ts";
import { Refused, type MemberPort, type Asked } from "./port.ts";
import type { Row } from "./rows.ts";

const card = (n: number): Row => ({ id: String(n), person_id: `p${String(n)}`, name: `Name ${String(n).padStart(4, "0")}`, picture: n % 2 === 0 ? "f" : null, helped: 0, created_at: `2027-01-01T00:00:${String(n % 60).padStart(2, "0")}Z` });
function town(size: number) {
  const asked: string[] = [];
  const all = Array.from({ length: size }, (_, i) => card(size - i));
  const port = {
    page: async (door: string, { offset = 0, limit = 20, where, search }: Asked = {}) => {
      asked.push(`${door} ${where !== undefined ? [where["id"]].flat().join(",") : search !== undefined && search !== "" ? `"${search}"` : String(offset)}`);
      const fit = all.filter((c) => (where === undefined || [where["id"]].flat().includes(String(c["id"]))) && String(c["name"]).toLowerCase().includes(search ?? ""));
      return { rows: fit.slice(offset, offset + limit), more: fit.length > offset + limit };
    },
    all: async () => [{ id: "9", name: "Mara" }],
    picture: () => null,
  } as unknown as MemberPort;
  return { port, asked };
}
const by = (n: number): Row => ({ person_id: `p${String(n)}`, card_id: String(n) });

describe("names beside posts", () => {
  it("in a small community come in one request, and whoever is not among them is gone", async () => {
    const { port, asked } = town(40);
    const people = await readPeople(port);
    expect(people.of(by(3)).name).toBe("Name 0003");
    expect(people.of(by(77))).toMatchObject({ name: null, cardId: null });
    expect(people.of({ by_team: true, team_id: "9" })).toMatchObject({ name: "Mara", team: true });
    expect(asked).toEqual(["cards 0"]);
  });
  it("in a big one are asked for by those on the page, in one request", async () => {
    const { port, asked } = town(5000);
    let told = 0;
    const book = await CardBook.of(port).hears(() => void (told += 1)).open();
    for (let i = 0; i < 3; i += 1) {
      expect(book.of(by(5000)).name).toBe("Name 5000");
      expect(book.of(by(17))).toMatchObject({ name: null, asked: true });
      expect(book.of({ person_id: "p18", card_id: "99999" })).toMatchObject({ asked: true });
    }
    await expect.poll(() => told).toBe(1);
    expect(book.of(by(17))).toMatchObject({ name: "Name 0017", cardId: "17", picture: null });
    expect(book.of({ person_id: "p18", card_id: "99999" })).toMatchObject({ name: null, cardId: null });
    expect(book.of({ person_id: "p18", card_id: null }).asked).toBeUndefined();
    expect(asked).toEqual(["cards 0", "cards 17,99999"]);
  });
  it("are looked for by what somebody types, and no words twice", async () => {
    const { port, asked } = town(5000);
    const people = await readPeople(port);
    await people.find("");
    await Promise.all([people.find("Name 0017"), people.find("name 0017")]);
    await people.find("name 00171");
    await people.find("name 01");
    await people.find("name 012");
    expect(asked).toEqual(["cards 0", 'cards "name 0017"', 'cards "name 01"', 'cards "name 012"']);
    expect((await readPeople(port)).named.map((n) => n.name)).toContain("Name 0017");
    const small = town(40);
    await (await readPeople(small.port)).find("Name");
    expect(small.asked).toEqual(["cards 0"]);
  });
  it("a page that names a few waits for them alone", async () => {
    const { port, asked } = town(5000);
    const cards = await readCards(port, ["12", null, "12"]);
    expect(cards.of(by(12)).name).toBe("Name 0012");
    expect(asked).toEqual(["cards 0", "cards 12"]);
  });
});
describe("names, when Adminium does not answer", () => {
  afterEach(() => void vi.useRealTimers());
  const holding = async (no: () => Error) => {
    vi.useFakeTimers();
    const { port, asked } = town(5000);
    const { page } = port;
    let fails = true;
    port.page = async (door, query) => {
      if (fails && query?.where !== undefined) throw no();
      return page(door, query);
    };
    const book = await CardBook.of(port).open();
    expect(book.of(by(7)).asked).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    return { book, asked, answers: () => (fails = false) };
  };
  it("somebody is not called gone because the page asked too fast: they are asked for again after the wait it names", async () => {
    const { book, asked, answers } = await holding(() => new Refused(429, "RATE_LIMITED", "too fast", {}, 20));
    expect(book.of(by(7))).toMatchObject({ asked: true, name: null });
    answers();
    await vi.advanceTimersByTimeAsync(19_000);
    expect(asked).toEqual(["cards 0"]);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(book.of(by(7)).name).toBe("Name 0007");
  });
  it("nor because the line broke", async () => {
    const { book, answers } = await holding(() => new TypeError("Failed to fetch"));
    expect(book.of(by(7)).asked).toBe(true);
    answers();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(book.of(by(7)).name).toBe("Name 0007");
  });
  it("and who was on one page is not asked for again on the next", async () => {
    const { port, asked } = town(5000);
    await readCards(port, ["12", "13"]);
    const people = await readPeople(port);
    expect(people.of(by(12)).name).toBe("Name 0012");
    await readCards(port, ["13", "14"]);
    expect(asked).toEqual(["cards 0", "cards 12,13", "cards 14"]);
  });
  it("a page that is gone is not told any more", async () => {
    const { port } = town(5000);
    let told = 0;
    const people = await readPeople(port, () => ((told += 1), false));
    people.of(by(7));
    await expect.poll(() => told).toBe(1);
    people.of(by(8));
    await expect.poll(() => people.of(by(8)).name).toBe("Name 0008");
    expect(told).toBe(1);
  });
});
describe("the list of members", () => {
  it("comes a page at a time, and says who has a picture", async () => {
    const { port } = town(150);
    const one = await nextMembers(port, NOBODY_YET);
    expect([one.tiles.length, one.more, one.tiles[0]!.picture, one.tiles[1]!.picture]).toEqual([99, true, true, false]);
    const two = await nextMembers(port, one);
    expect([two.tiles.length, two.more]).toEqual([150, false]);
  });
});
