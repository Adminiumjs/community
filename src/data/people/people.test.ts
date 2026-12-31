import { describe, expect, it } from "vitest";

import { Refused } from "../core/port.ts";
import { sampleTeam, World } from "../sample/memory.ts";
import type { TeamPort } from "../../staff/port.ts";
import { like } from "./ask.ts";
import { decide, readDoor } from "./approve.ts";
import { cityOf, draftOf, lacksLink, momentsOf, newEvent, problemsOf, readEvents, readZones, standingOf, tellsPeople } from "./events.ts";
import { guess, lookAt, NOTHING_SENT, parseList, readBatches, readInvited, sendInvitations, sendRest, tryOut } from "./invite.ts";
import { homeOf, itemDraft, lacks, moveTo, newItem, readLibrary, wrongFile } from "./library.ts";
import { endNow, NotGivenBack, readByHand, readMember } from "./member.ts";
import { FILTERS, readHead, readMembers } from "./members.ts";
import { readTeamPosts, writePost } from "./posts.ts";
import { countHears, readPlaces } from "./spaces.ts";
import { readInbox, readWhole, writeTo } from "./threads.ts";

const look = (raw: string) => { const sheet = parseList(raw); return { sheet, m: guess(sheet), ...lookAt(sheet, guess(sheet)) }; };

describe("a list somebody brings", () => {
  it("is read however a program saves it", () => {
    for (const mark of [",", ";", "\t"]) expect(look(`\uFEFFName${mark}Mail\r\nAda${mark}ada@example.com\r\n`).ready).toEqual([{ line: 2, email: "ada@example.com", name: "Ada" }]);
    expect(look("ada@example.com\nbo@example.com").ready.map((r) => [r.line, r.email, r.name])).toEqual([[1, "ada@example.com", null], [2, "bo@example.com", null]]);
    expect(parseList("").rows).toEqual([]);
    expect(parseList("\n\n  \n").rows).toEqual([]);
  });
  it("keeps what stands in quotes together, with its commas, quotes and lines", () => {
    const { sheet, ready } = look('Name,Note,Mail\n"Lovelace, Ada","said ""yes""\nand came",ada@example.com\nBo,,bo@example.com');
    expect(sheet.rows[0]!.cells).toEqual(["Lovelace, Ada", 'said "yes"\nand came', "ada@example.com"]);
    // The number is the line in the file, where somebody looks for it.
    expect(ready.map((r) => r.line)).toEqual([2, 4]);
  });
  it("finds the columns by their names, else by what stands in them", () => {
    expect(look("Vorname;Nachname;E-Mail-Adresse\nAda;Nowak;ada@example.com").ready[0]!.name).toBe("Ada Nowak");
    expect(look("Family name,Given name,Contact\nNowak,Ada,ada@example.com").ready[0]).toMatchObject({ email: "ada@example.com", name: "Ada Nowak" });
    expect(look("Mail,Second mail\n,ada@example.com\n,bo@example.com").m.email).toBe(1);
    expect(look("Surname,Mail\nNowak,ada@example.com").m).toEqual({ email: 1, name: 0, surname: -1 });
  });
  it("says of each line what is wrong with it", () => {
    const { faults, ready } = look("Mail\nada@example.com\nADA@example.com \nnobody\nbo@example\nx y@example.com\n\nCleo <cleo@example.com>\nmailto:dia@example.com\n");
    expect(faults).toEqual([
      { line: 3, email: "ADA@example.com", fault: { is: "twice", line: 2 } }, { line: 4, email: "nobody", fault: { is: "none", typed: "nobody" } }, { line: 5, email: "bo@example", fault: { is: "wrong", typed: "bo@example" } },
      { line: 6, email: "x y@example.com", fault: { is: "wrong", typed: "x y@example.com" } }, { line: 7, email: "", fault: { is: "empty" } },
    ]);
    expect(ready.map((r) => r.email)).toEqual(["ada@example.com", "cleo@example.com", "dia@example.com"]);
  });
  it("is tried out without a word written, and leaves out whoever is known already", async () => {
    const port = sampleTeam();
    const people = await port.rows("people");
    const state = async (s: string) => { const a = (await port.rows("admissions")).find((x) => x["state"] === s)!; return String(people.find((p) => String(p["id"]) === String(a["person_id"]))!["email"]); };
    const [member, asking, banned] = [await state("active"), await state("applied"), await state("banned")];
    const count = () => ["people", "invitations", "invite_list", "admissions"].map((t) => port.world.list(t).length);
    const before = count();
    const got = await tryOut(port, look(`${member}\n${asking.toUpperCase()}\n${banned}\nnew.one@example.com`));
    expect(got.ready.map((r) => r.email)).toEqual(["new.one@example.com"]);
    expect(got.faults.map((f) => f.fault.is)).toEqual(["member", "asking", "banned"]);
    expect(count()).toEqual(before);
  });
  it("is sent once: a press after a broken line goes on, and the same list again finds nobody", async () => {
    const port = sampleTeam();
    const { ready } = look("a@example.com\nb@example.com\nc@example.com");
    const how = { label: "Old choir", levelId: null, basis: "asked" as const };
    const now = NOTHING_SENT();
    let left = 2;
    const broken: TeamPort = { ...port, update: (table, id, patch) => (table === "invite_list" && (left -= 1) < 0 ? Promise.reject(new Error("line")) : port.update(table, id, patch)) };
    await expect(sendInvitations(broken, ready, how, now, () => undefined)).rejects.toThrow();
    expect(now.sent.size).toBe(2);
    const [half] = (await readBatches(port, 10)).batches;
    expect(half).toMatchObject({ label: "Old choir", total: 3, ready: 1, works: true });
    await sendInvitations(port, ready, how, now, () => undefined);
    const [whole] = (await readBatches(port, 10)).batches;
    expect(whole).toMatchObject({ total: 3, ready: 0 });
    expect((await port.rows("invitations")).filter((i) => i["label"] === "Old choir")).toHaveLength(1);
    expect((await tryOut(port, look("a@example.com\nB@example.com"))).ready).toEqual([]);
    expect((await readInvited(port, whole!.id, 2)).people).toHaveLength(2);
  });
  it("what was left can be sent later", async () => {
    const port = sampleTeam();
    const i = await port.create("invitations", { label: "Half", uses_most: 2 });
    await port.create("invite_list", { invitation_id: i["id"], email: "z@example.com", basis: "asked" });
    await sendRest(port, (await readBatches(port, 10)).batches.find((b) => b.label === "Half")!);
    expect((await port.rows("invite_list")).find((r) => r["email"] === "z@example.com")!["state"]).toBe("sent");
  });
});

describe("the door", () => {
  it("says who was first when two answer", async () => {
    const port = sampleTeam({ as: "ben" });
    const [first] = (await readDoor(port, 50)).asking;
    await port.update("admissions", first!.id, { state: "active" });
    expect(await decide(port, first!.id, "refused", "x")).toMatchObject({ to: "already", state: "active" });
    expect(await decide(port, "999999", "active")).toEqual({ to: "gone" });
  });
  it("tells a refusal between the look and the word from a broken line", async () => {
    const port = sampleTeam();
    const [first] = (await readDoor(port, 50)).asking;
    const late = (error: unknown): TeamPort => ({ ...port, update: async () => { port.world.patch("admissions", port.world.list("admissions").find((a) => port.world.idOf(a["@label"]!) === first!.id)!, { state: "active" }); throw error; } });
    await expect(decide({ ...port, update: () => Promise.reject(new Error("line")) }, first!.id, "active")).rejects.toThrow("line");
    expect(await decide(late(new Refused(409, "TRANSITION_REFUSED", "no")), first!.id, "refused")).toMatchObject({ to: "already", state: "active" });
  });
});

describe("the members", () => {
  it("each filter holds as many as its chip says", async () => {
    const port = sampleTeam();
    const { counts } = await readHead(port);
    for (const filter of FILTERS) expect((await readMembers(port, { filter })).total, filter).toBe(counts[filter]);
  });
  it("every page together is everybody once", async () => {
    const port = sampleTeam();
    const seen: string[] = [];
    for (let at: number | null = 0; at !== null;) { const page: Awaited<ReturnType<typeof readMembers>> = await readMembers(port, { offset: at, limit: 20 }); seen.push(...page.rows.map((r) => r.id)); at = page.next; }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength((await readMembers(port)).total);
  });
  it("a sign that means something in a pattern is any letter", () => {
    expect(like("50%_a\\")).toBe("%50__a_%");
  });
  it("a sum that did not go back is said", async () => {
    const port = { act: async () => ({ offered: false, refunded: false }) } as unknown as TeamPort;
    await expect(endNow(port, "1", 5)).rejects.toBeInstanceOf(NotGivenBack);
    await expect(endNow(port, "1", null)).resolves.toBeUndefined();
  });
  it("nobody of that number is nobody", async () => {
    expect(await readMember(sampleTeam(), "999999")).toBeNull();
    expect((await readByHand(sampleTeam())).levels.length).toBeGreaterThan(0);
  });
});

describe("messages", () => {
  it("a second press writes to nobody twice", async () => {
    const port = sampleTeam({ as: "ben" });
    const ids = (await readMembers(port)).rows.slice(0, 3).map((r) => r.id);
    const { sent, firstId } = await writeTo(port, ids.slice(0, 2), "Saturday", "Chairs?");
    await writeTo(port, ids, "Saturday", "Chairs?", sent);
    expect((await port.rows("threads")).filter((t) => t["subject"] === "Saturday")).toHaveLength(3);
    expect((await readWhole(port, firstId!))!.state).toBe("answered");
    expect((await readInbox(port, 25)).others.some((o) => o.subject === "Saturday")).toBe(true);
    expect(await readWhole(port, "999999")).toBeNull();
  });
  it("of messages from the same second, the inbox shows the one that came last, and the conversation keeps their order", async () => {
    const port = sampleTeam({ as: "ben" });
    const { firstId } = await writeTo(port, [(await readMembers(port)).rows[0]!.id], "Saturday", "No 0");
    const [first] = (await port.rows("thread_messages")).filter((m) => String(m["thread_id"]) === firstId);
    // Past a number with one more digit: 10 comes after 9.
    for (let i = 1; i <= 12; i += 1) await port.create("thread_messages", { thread_id: firstId, person_id: first!["person_id"], from_team: true, team_id: first!["team_id"], body: `No ${String(i)}` });
    const whole = (await readWhole(port, firstId!))!;
    expect(new Set(whole.messages.map((m) => m.at)).size).toBe(1);
    expect(whole.messages.map((m) => m.body)).toEqual(Array.from({ length: 13 }, (_, i) => `No ${String(i)}`));
    expect(whole.last).toBe("No 12");
    const inbox = await readInbox(port, 25);
    expect([...inbox.open, ...inbox.others].find((o) => o.id === firstId)?.last).toBe("No 12");
  });
});

describe("events", () => {
  const zone = "Europe/Berlin";
  const day = { day: "2027-03-27", from: "22:00", until: "03:30" };
  it("an end before the beginning is after midnight, and a night the clocks change is as long as it is", () => {
    expect(momentsOf(day, zone)).toEqual({ start: "2027-03-27T21:00:00.000Z", end: "2027-03-28T01:30:00.000Z" });
    expect(momentsOf({ ...day, until: "04:00" }, zone)!.end).toBe("2027-03-28T02:00:00.000Z");
    expect(momentsOf({ ...day, until: "" }, zone)).toBeNull();
  });
  it("a draft may lack what a published one needs", async () => {
    const port = sampleTeam();
    const d = newEvent(port, await readPlaces(port), null);
    expect([...problemsOf(d, port, false)]).toEqual(["title"]);
    const place = { ...d, title: "Walk", kind: "place" as const };
    expect([...problemsOf(place, port, false)]).toEqual([]);
    expect([...problemsOf(place, port, true)]).toEqual(["place"]);
    expect([...problemsOf({ ...d, title: "Old", day: "2020-01-01", link: "javascript:x", places: "0", spaceId: "" }, port, true)].sort()).toEqual(["link", "past", "places", "space"]);
    expect(problemsOf({ ...d, title: "x", places: "3" }, port, true, 5).has("places")).toBe(true);
  });
  it("only another beginning or another place is worth a mail", () => {
    const row = { starts_at: "2027-03-01T17:00:00.000Z", ends_at: "2027-03-01T18:30:00.000Z", where_kind: "place", place: "Town hall", title: "x", space_id: 1 };
    const d = draftOf(row, zone);
    expect(tellsPeople(row, d, zone)).toBe(false);
    expect(tellsPeople(row, { ...d, until: "20:00" }, zone)).toBe(false);
    expect(tellsPeople(row, { ...d, from: "17:30" }, zone)).toBe(true);
    expect(tellsPeople(row, { ...d, place: "Library" }, zone)).toBe(true);
    expect(tellsPeople(row, { ...d, kind: "call" }, zone)).toBe(true);
  });
  it("stands by the clock", async () => {
    const e = { state: "published", starts_at: "2027-01-12T18:00:00Z", ends_at: "2027-01-12T19:00:00Z", where_kind: "call", call_link: null };
    const at = (t: string) => Date.parse(`2027-01-12T${t}:00Z`);
    expect(["17:00", "18:30", "19:00"].map((t) => standingOf(e, at(t)))).toEqual(["coming", "on", "over"]);
    expect([lacksLink(e, at("17:00")), lacksLink({ ...e, call_link: "https://a.example" }, at("17:00")), lacksLink(e, at("19:00")), lacksLink(e, at("17:00") - 3 * 86_400_000)]).toEqual([true, false, false, false]);
    const port = sampleTeam();
    const { ahead, past, total } = await readEvents(port, 2);
    expect(past).toHaveLength(2);
    expect(total).toBeGreaterThan(2);
    expect(ahead.every((x) => ["draft", "coming", "on"].includes(x.standing))).toBe(true);
    expect(await readZones(port)).toHaveLength(3);
    // A clock is any text a member's page sends: one that is none breaks no page of the team's.
    for (const p of await port.rows("people")) await port.update("people", String(p["id"]), { time_zone: "Mars/Base" });
    expect(await readZones(port)).toEqual([]);
    expect(cityOf("America/New_York")).toBe("New York");
  });
});

describe("the library", () => {
  it("says what a thing still lacks", () => {
    const of = (kind: Parameters<typeof newItem>[0], more = {}) => [...lacks({ ...newItem(kind, null), title: "T", ...more }, null)];
    expect([of("link"), of("link", { link: "http://x.example" }).length > 1, of("film_link", { filmLink: "https://example.com/a" }), of("file"), of("file", { file: "f1" }), of("post"), of("post", { postId: "3" })]).toEqual([["link"], false, ["film"], ["file"], [], ["post"], []]);
    // The file that is there counts, until it is taken away.
    expect([...lacks({ ...itemDraft({ kind: "file", title: "T" }, "UTC") }, { file: [{ id: "f1" }] })]).toEqual([]);
    expect([...lacks({ ...itemDraft({ kind: "file", title: "T" }, "UTC"), file: null }, { file: [{ id: "f1" }] })]).toEqual(["file"]);
  });
  it("looks at a file before it goes up", () => {
    const file = (name: string, size = 10) => ({ name, size }) as File;
    expect(wrongFile(file("a.PDF"), "file")).toBeNull();
    expect(wrongFile(file("a.exe"), "file")).toEqual({ why: "kind" });
    expect(wrongFile(file("a"), "sound")).toEqual({ why: "kind" });
    expect(wrongFile(file("a.mp4", 101 * 1024 * 1024), "film")).toEqual({ why: "large", mb: 101 });
  });
  it("one place up writes the order where it differs, and past the end nothing", async () => {
    const port = sampleTeam();
    const shelf = (await readLibrary(port)).shelves.find((s) => s.items.length > 2)!;
    const ids = shelf.items.map((i) => i.id);
    await moveTo(port, "library_items", shelf.items, ids[0]!, -1);
    await moveTo(port, "library_items", shelf.items, ids[1]!, -1);
    expect((await readLibrary(port)).shelves.find((s) => s.id === shelf.id)!.items.map((i) => i.id)).toEqual([ids[1], ids[0], ...ids.slice(2)]);
    expect(homeOf([])).toBe("");
  });
});

describe("a post of the team", () => {
  it("is told to whoever sees the space and wants such mails, and to nobody while mails are off", async () => {
    const port = sampleTeam();
    const [place] = (await readPlaces(port)).filter((p) => p.access === "all" && p.open);
    const n = (await countHears(port, place!.id))!;
    const [person] = await port.rows("people", { where: [{ column: "announce_mails", op: "eq", value: true }] });
    expect(n).toBeGreaterThan(5);
    const levels = (await readPlaces(port)).find((p) => p.access === "levels")!;
    expect(await countHears(port, levels.id)).toBeLessThan(n);
    expect(person).toBeDefined();
    const id = await writePost(port, { spaceId: place!.id, question: false, title: "", body: " Hello ", film: "", pinned: true, pictures: [], words: [], files: [] }, true);
    expect((await readTeamPosts(port, place!.id, 5)).posts.find((p) => p.id === id)).toMatchObject({ body: "Hello", pinned: true, told: true, mine: true });
    const [settings] = await port.rows("settings");
    await port.update("settings", String(settings!["id"]), { mails_on: false });
    expect(await countHears(port, place!.id)).toBeNull();
    expect(await countHears(sampleTeam({ world: new World({ empty: true }) }), "1")).toBeNull();
  });
});
