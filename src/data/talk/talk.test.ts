/** What the pages read and write, on the sample: as the people themselves, through the same doors. */
import { beforeEach, describe, expect, it } from "vitest";

import { Refused, type MemberPort } from "../core/port.ts";
import type { Row } from "../core/rows.ts";
import { sampleMember, World } from "../sample/memory.ts";
import { readAnswers, threadsOf } from "./answers.ts";
import { draftKey, forgetMemory, keep, keepDraft, NO_DRAFT, readDraft, type Draft } from "./drafts.ts";
import { isFull, mustWait, phaseOf, readEvents, readReplies, reply, shelvesOf } from "./events.ts";
import { EMPTY_FEED, freshSpaces, isNew, lookAgain, readOn, readPinned, spaceOf } from "./feed.ts";
import { filmOf } from "./film.ts";
import { byHidden, hidePerson, readHidden, showPerson } from "./hidden.ts";
import { clock, keepPlace, opens, readLibrary, readPlaces } from "./library.ts";
import { likeKey, readLikes, setLike } from "./marks.ts";
import { nameProblem } from "./members.ts";
import { cardsNamed, matching, namesIn, typedName } from "./names.ts";
import { folded, newOnes, readForMe, type ForMe } from "./news.ts";
import { latePayment, offerFor } from "./offer.ts";
import { readHelpers, readPeople } from "./people.ts";
import { mayEdit, send, type Letter } from "./send.ts";
import { partsOf, safeLink } from "./text.ts";
import { troubleOf } from "./trouble.ts";
import { fileProblem, pictureProblem } from "./upload.ts";
import { startVisit } from "../core/visit.ts";
import { seenNow } from "./visit.ts";
import { readMe, readSpaces } from "../core/community.ts";

type Port = MemberPort & { world: World };
const as = (key: string, world = new World()): Port => sampleMember({ world, as: key });
const spaceId = (p: Port, key: string) => p.world.idOf(`space:${key}`);
const personId = (p: Port, key: string) => p.world.idOf(`person:${key}`);
beforeEach(forgetMemory);

describe("the feed", () => {
  it("leafs on until it has enough of one space, and never shows a post twice", async () => {
    const jonas = as("jonas");
    const mine = (r: Row) => spaceOf(r) === spaceId(jonas, "feedback");
    const first = await readOn(jonas, EMPTY_FEED, mine, 10);
    expect(first.rows.filter(mine).length).toBeGreaterThanOrEqual(10);
    let feed = first;
    while (feed.more) feed = await readOn(jonas, feed, mine, 10);
    const ids = feed.rows.map((r) => String(r["id"]));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe((await jonas.all("feed")).length);
  });
  it("jumps over no post when some were taken back meanwhile", async () => {
    const jonas = as("jonas");
    const first = await readOn(jonas, EMPTY_FEED, () => true, 1);
    for (const row of jonas.world.list("posts").filter((r) => r["state"] === "shown").sort((a, b) => String(b["created_at"]).localeCompare(String(a["created_at"]))).slice(0, 2)) row["state"] = "taken_back";
    let feed = first;
    while (feed.more) feed = await readOn(jonas, feed, () => true, 49);
    const there = new Set((await jonas.all("feed")).map((r) => String(r["id"])));
    const read = new Set(feed.rows.map((r) => String(r["id"])));
    expect([...there].filter((id) => !read.has(id))).toEqual([]);
  });
  it("holds nothing of a space somebody is not in", async () => {
    const lucia = as("lucia");
    let feed = EMPTY_FEED;
    while (feed.more) feed = await readOn(lucia, feed, () => true, 49);
    const open = new Set(["hello", "pier", "announcements"].map((k) => spaceId(lucia, k)));
    expect(feed.rows.length).toBeGreaterThan(20);
    expect(feed.rows.filter((r) => !open.has(spaceOf(r)))).toEqual([]);
  });
  it("sees what came, and lets go of what is gone", async () => {
    const world = new World();
    const jonas = as("jonas", world);
    const feed = await readOn(jonas, EMPTY_FEED, () => true, 1);
    const gone = String(feed.rows[2]!["id"]);
    world.find("posts", gone)!["state"] = "hidden";
    world.now += 60_000;
    await as("samuel", world).make("write_post", { space_id: spaceId(jonas, "pier"), kind: "post", body: "A new boot." });
    const look = await lookAgain(jonas, feed);
    expect(look.fresh.map((r) => r["body"])).toEqual(["A new boot."]);
    expect(look.feed.rows.some((r) => r["id"] === gone)).toBe(false);
    expect(look.feed.rows).toHaveLength(feed.rows.length - 1);
  });
  it("gives what is pinned, of one's own spaces only, and marks where others wrote", async () => {
    const jonas = as("jonas");
    const lucia = as("lucia");
    const pinned = await readPinned(jonas);
    expect(pinned.length).toBeGreaterThan(0);
    const open = new Set((await readSpaces(lucia, await readMe(lucia))).filter((s) => s.lacks === null).map((s) => s.id));
    expect((await readPinned(lucia)).filter((r) => !open.has(spaceOf(r)))).toEqual([]);
    const me = personId(jonas, "jonas");
    const row = (space: string, person: string, at: string): Row => ({ space_id: space, person_id: person, created_at: at });
    expect([...freshSpaces([row("1", me, "2027-01-02T00:00:00Z"), row("2", "x", "2027-01-02T00:00:00Z"), row("3", "x", "2026-01-02T00:00:00Z")], "2027-01-01T00:00:00Z", me)]).toEqual(["2"]);
    expect(freshSpaces([row("2", "x", "2027-01-02T00:00:00Z")], null, me).size).toBe(0);
  });
  it("is empty at once for somebody who was banned", async () => {
    const world = new World();
    const jonas = as("jonas", world);
    const feed = await readOn(jonas, EMPTY_FEED, () => true, 1);
    world.list("admissions").find((a) => a["@label"] === "admission:jonas")!["state"] = "banned";
    expect((await lookAgain(jonas, feed)).feed.rows).toEqual([]);
  });
});

describe("a visit", () => {
  it("is new after half an hour away, and counted once", async () => {
    const world = new World();
    const jonas = as("jonas", world);
    expect(await startVisit(jonas)).toBe(false);
    world.now += 40 * 60_000;
    const later = as("jonas", world);
    const before = (await later.page("people")).rows[0]!["seen_at"];
    expect(await startVisit(later)).toBe(true);
    expect(await startVisit(later)).toBe(false);
    expect((await readMe(later))!.seenBefore).toBe(before);
    expect(isNew({ created_at: before }, String(before))).toBe(false);
  });
  it("starts anew once everything is marked as seen", async () => {
    const jonas = as("jonas");
    await seenNow(jonas, personId(jonas, "jonas"));
    expect((await readMe(jonas))!.seenBefore).toBe(new Date(jonas.now()).toISOString());
  });
  it("is nobody's when nobody is signed in", async () => {
    expect(await startVisit(sampleMember())).toBe(false);
  });
});

describe("likes and hidden people", () => {
  it("has one like a person, on and off", async () => {
    const lucia = as("lucia");
    const [post] = (await lucia.page("feed")).rows;
    const id = String(post!["id"]);
    let marks = await readLikes(lucia);
    const count = async () => Number((await lucia.one("one_post", id))!["likes"]);
    const before = await count();
    const wasOn = marks.get(likeKey("post", id))?.on === true;
    const one = await setLike(lucia, marks, "post", id, spaceOf(post!), !wasOn);
    expect(await count()).toBe(before + (wasOn ? -1 : 1));
    marks = await readLikes(lucia);
    expect(marks.get(likeKey("post", id))).toEqual(one);
    await setLike(lucia, marks, "post", id, spaceOf(post!), wasOn);
    expect(await count()).toBe(before);
  });
  it("hides somebody from one view only, and shows them again", async () => {
    const world = new World();
    const lucia = as("lucia", world);
    const samuel = personId(lucia, "samuel");
    const card = (await readPeople(lucia)).named.find((n) => n.personId === samuel)!.cardId;
    await hidePerson(lucia, card);
    const hidden = await readHidden(lucia);
    expect(byHidden(hidden, { person_id: samuel, by_team: false })).toBe(true);
    expect((await readHidden(as("jonas", world))).size).toBe(0);
    await showPerson(lucia, samuel);
    expect((await readHidden(lucia)).size).toBe(0);
    await hidePerson(lucia, card);
    expect((await readHidden(lucia)).size).toBe(1);
    expect(await lucia.all("hidden_people")).toHaveLength(1);
  });
});

describe("sending", () => {
  const letterOf = (p: Port, body: string, more: Partial<Letter> = {}): Letter => {
    const draft: Draft = { ...NO_DRAFT, spaceId: spaceId(p, "pier"), body };
    return { key: draftKey(personId(p, "jonas"), "new"), draft, door: "write_post", values: { space_id: draft.spaceId, kind: "post", body }, mentions: [], ...more };
  };
  const made = (p: Port, body: string) => p.world.list("posts").filter((r) => r["body"] === body).length;

  it("is one post after a double press, and the draft is gone", async () => {
    const jonas = as("jonas");
    const l = letterOf(jonas, "Boot number twelve.");
    keepDraft(l.key, l.draft);
    const [a, b] = await Promise.all([send(jonas, l), send(jonas, l)]);
    expect([a.ok, b.ok].filter(Boolean).length).toBeGreaterThanOrEqual(1);
    const again = await send(jonas, { ...l, draft: readDraft(l.key) });
    expect(again).toMatchObject({ ok: true, before: true });
    expect(made(jonas, "Boot number twelve.")).toBe(1);
    expect(readDraft(l.key)).toEqual(NO_DRAFT);
  });
  it("is one post from two tabs with the same text, and two when the text differs", async () => {
    const world = new World();
    const [one, two] = [as("jonas", world), as("jonas", world)];
    const first = await send(one, letterOf(one, "The same page."));
    const second = await send(two, letterOf(two, "The same page."));
    expect(first.ok && second.ok && first.id === second.id && second.before).toBe(true);
    await send(two, letterOf(two, "Another page."));
    expect([made(one, "The same page."), made(one, "Another page.")]).toEqual([1, 1]);
  });
  it("finds the post again when only the answer got lost", async () => {
    const jonas = as("jonas");
    let lost = true;
    const lossy: MemberPort = { ...jonas, make: async (...x) => { const row = await jonas.make(...x); if (lost) { lost = false; throw new TypeError("Failed to fetch"); } return row; } };
    const l = letterOf(jonas, "Sent into a tunnel.");
    expect(await send(lossy, l)).toEqual({ ok: false, trouble: { kind: "offline" } });
    const kept = readDraft(l.key);
    expect(kept.body).toBe("Sent into a tunnel.");
    expect(kept.tried).not.toBeNull();
    expect(await send(lossy, { ...l, draft: kept })).toMatchObject({ ok: true, before: true });
    expect(made(jonas, "Sent into a tunnel.")).toBe(1);
  });
  it("keeps the words after every refusal, and says which it was", async () => {
    const jonas = as("jonas");
    const l = letterOf(jonas, "Still here.");
    for (const [error, kind] of [[new Refused(429, "RATE_LIMITED", "", {}, 90), "limit"], [new Refused(401, "PUBLIC_CLAIM_REQUIRED", ""), "signin"], [new Refused(403, "PUBLIC_WRITE_NOT_ALLOWED", ""), "shut"], [new Refused(404, "NOT_FOUND", ""), "gone"], [new Refused(503, "DOWN", ""), "other"]] as const) {
      const sent = await send({ ...jonas, make: async () => { throw error; } }, l);
      expect(sent).toMatchObject({ ok: false, trouble: { kind } });
      expect(readDraft(l.key).body).toBe("Still here.");
    }
    expect(troubleOf(new Refused(429, "RATE_LIMITED", "", {}, 90), 1000)).toEqual({ kind: "limit", until: 91_000 });
  });
  it("keeps one person's draft from the next one on the same device", () => {
    keepDraft(draftKey("1", "new"), { ...NO_DRAFT, body: "Mine" });
    expect(readDraft(draftKey("2", "new"))).toEqual(NO_DRAFT);
    keep(draftKey("3", "new"), "{broken");
    expect(readDraft(draftKey("3", "new"))).toEqual(NO_DRAFT);
  });
  it("lets a post be changed for its hours, and never once it was reported", () => {
    const row = { state: "shown", reported: 0, created_at: "2027-01-12T10:00:00Z" };
    const at = (h: number) => Date.parse("2027-01-12T10:00:00Z") + h * 3_600_000;
    expect([mayEdit(row, 24, at(23)), mayEdit(row, 24, at(24)), mayEdit({ ...row, reported: 1 }, 24, at(1)), mayEdit({ ...row, state: "hidden" }, 24, at(1))]).toEqual([true, false, false, false]);
  });
});

describe("names and links in a text", () => {
  it("knows the longest name, and only whole ones", async () => {
    const people = await readPeople(as("jonas"));
    const text = "Look, @Jonas Reuter, and mail@Jonas Reuter and @Jonas Reuterling.";
    expect(namesIn(text, people.named).map((n) => n.at)).toEqual([6]);
    const jonas = as("jonas");
    expect(cardsNamed("@Jonas Reuter @Samuel Brandt @Samuel Brandt", people.named, personId(jonas, "jonas"))).toEqual([jonas.world.idOf("card:samuel")]);
  });
  it("offers names while one is typed", async () => {
    const people = await readPeople(as("jonas"));
    expect(typedName("and @Jo", 7)).toEqual({ from: 4, typed: "Jo" });
    expect(typedName("mail@Jo", 7)).toBeNull();
    expect(matching(people.named, "Jo").map((n) => n.name)).toContain("Jonas Reuter");
    expect(matching(people.named, "reu").map((n) => n.name)).toEqual(["Jonas Reuter"]);
  });
  it("opens the web and nothing else", () => {
    expect(safeLink("https://www.example.com/a?b=1")).toEqual({ href: "https://www.example.com/a?b=1", host: "example.com" });
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "https://bank.example@evil.example/", "file:///etc/passwd", "//evil.example", "http://localhost/x", "mailto:a@example.com"]) expect(safeLink(bad), bad).toBeNull();
  });
  it("takes a text apart and puts nothing in", () => {
    const parts = partsOf('See https://example.com/a_(b). <img src=x onerror=1> https://exa\u202Emple.com/x javascript:alert(1)');
    expect(parts.filter((p) => p.kind === "link").map((p) => p.text)).toEqual(["https://example.com/a_(b)"]);
    expect(parts.map((p) => p.text).join("")).toBe('See https://example.com/a_(b). <img src=x onerror=1> https://exa\u202Emple.com/x javascript:alert(1)');
  });
  it("makes the player's address from the film's number alone", () => {
    expect(filmOf("https://youtu.be/dQw4w9WgXcQ?si=track")?.player).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0");
    expect(filmOf("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x")?.id).toBe("dQw4w9WgXcQ");
    expect(filmOf("https://vimeo.com/123456789/abcdef0123")?.player).toBe("https://player.vimeo.com/video/123456789?autoplay=1&dnt=1&h=abcdef0123");
    for (const bad of ["https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=../../x", "https://vimeo.com/channels", "https://example.com/film.mp4", null]) expect(filmOf(bad), String(bad)).toBeNull();
  });
});

describe("answers, once they can be read", () => {
  it("are only of this post, oldest first, one step deep", async () => {
    const jonas = as("jonas");
    const post = (await jonas.all("feed")).find((p) => Number(p["comments"]) >= 7)!;
    const all = await readAnswers(jonas, String(post["id"]), undefined, 200, 20);
    expect(all.rows.length).toBe(Number(post["comments"]));
    const threads = threadsOf(all.rows);
    expect(threads.flatMap((t) => [t.top, ...t.under]).length).toBe(all.rows.length);
    expect(threads.every((t) => t.under.every((u) => String(u["answers_id"] ?? "") !== ""))).toBe(true);
  });
  it("puts an answer to an answer to an answer under the first, and one without a parent by itself", () => {
    const row = (id: string, to: string | null, at: number): Row => ({ id, answers_id: to, created_at: new Date(at).toISOString() });
    const threads = threadsOf([row("1", null, 1), row("2", "1", 2), row("3", "2", 3), row("4", "99", 4)]);
    expect(threads.map((t) => [t.top["id"], t.under.map((u) => u["id"])])).toEqual([["1", ["2", "3"]], ["4", []]]);
  });
  it("say who answered and who named me", async () => {
    const port = as("jonas");
    const ask = { known: (await port.page("feed", { limit: 49 })).rows, hidden: new Map<string, { row: string; cardId: string | null }>(), me: personId(port, "jonas") };
    const without = await readForMe(port, { ...ask, answers: false });
    expect(without.list.every((x) => x.kind === "mention" && x.row !== null)).toBe(true);
    expect(without.list.length).toBeGreaterThan(0);
    const withThem = await readForMe(port, { ...ask, answers: true });
    expect(new Set(withThem.list.map((x) => x.kind)).size).toBeGreaterThan(1);
    expect(withThem.list.some((x) => x.row?.["person_id"] === ask.me)).toBe(false);
    expect(newOnes(withThem.list, new Date(port.now()).toISOString())).toEqual([]);
    const nobody = await readForMe(port, { ...ask, answers: true, hidden: new Map(withThem.list.flatMap((x) => (x.row === null ? [] : [[String(x.row["person_id"]), { row: "1", cardId: null }] as const]))) });
    expect(nobody.list.filter((x) => x.row !== null && x.row["by_team"] !== true)).toEqual([]);
  });
  it("folds many to one post", () => {
    const item = (n: number, postId: string): ForMe => ({ id: String(n), kind: "question", at: "", spaceId: "", postId, row: null, post: null });
    expect(folded([item(1, "a"), item(2, "b"), item(3, "a"), item(4, "a"), item(5, "a"), item(6, "a")]).map((f) => f.kind)).toEqual(["many", "one"]);
  });
});

describe("events", () => {
  it("stand on the right shelf", async () => {
    const jonas = as("jonas");
    const shelves = shelvesOf((await readEvents(jonas)).rows, jonas.now());
    expect(shelves.next!["title"]).toBe("Drawing water, live");
    expect(shelves.past.map((e) => e["title"])).toContain("Hands, live");
  });
  it("know where in the evening they are", () => {
    const e = { state: "published", where_kind: "call", starts_at: "2027-01-14T17:00:00Z", ends_at: "2027-01-14T18:30:00Z", link_from: "2027-01-14T16:00:00Z" };
    const at = (t: string) => phaseOf(e, Date.parse(`2027-01-${t}:00Z`));
    expect([at("14T15:59"), at("14T16:00"), at("14T17:00"), at("14T18:30"), at("15T18:31")]).toEqual(["before", "open", "on", "after", "past"]);
    expect(phaseOf({ ...e, state: "cancelled" }, 0)).toBe("cancelled");
    expect(phaseOf({ ...e, where_kind: "place" }, Date.parse("2027-01-14T16:30:00Z"))).toBe("before");
  });
  it("take one yes a person, and the way back", async () => {
    const elif = as("elif");
    const next = shelvesOf((await readEvents(elif)).rows, elif.now()).next!;
    const id = String(next["id"]);
    const coming = async () => Number((await elif.one("events", id))!["coming"]);
    const was = (await readReplies(elif)).get(id)?.answer === "coming";
    const n = await coming();
    expect(await reply(elif, next, was ? "not_coming" : "coming")).toBe("done");
    expect(await reply(elif, next, was ? "not_coming" : "coming")).toBe("done");
    expect(await coming()).toBe(n + (was ? -1 : 1));
    await reply(elif, next, was ? "coming" : "not_coming");
    expect(await coming()).toBe(n);
    expect(isFull({ places: 40, coming: 40 })).toBe(true);
    expect(isFull({ places: null, coming: 400 })).toBe(false);
    // One place and nobody waits; one place and somebody waits: it is theirs; two places, and there is room for both.
    const of = (free: number, waiting: number, waits: boolean) => mustWait({ places: 10, coming: 10 - free, waiting }, waits);
    expect([of(1, 0, false), of(0, 0, false), of(1, 1, false), of(1, 1, true), of(1, 2, true), of(2, 1, false)]).toEqual([false, true, true, false, true, false]);
    expect(mustWait({ places: null, coming: 400, waiting: 0 }, false)).toBe(false);
  });
});

describe("the library", () => {
  it("has its shelves in order, and nothing for somebody without the level", async () => {
    const { shelves } = await readLibrary(as("jonas"));
    expect(shelves.length).toBeGreaterThan(1);
    expect((await readLibrary(as("lucia"))).shelves).toEqual([]);
    expect(opens({ kind: "link", link: "javascript:alert(1)" })).toBe(false);
  });
  it("remembers a place, not the first seconds and not the end", () => {
    keepPlace("1", { itemId: "a", at: 1870, of: 3500, when: 1 });
    keepPlace("1", { itemId: "b", at: 4, of: 3500, when: 2 });
    expect(readPlaces("1").map((p) => p.itemId)).toEqual(["a"]);
    keepPlace("1", { itemId: "a", at: 3495, of: 3500, when: 3 });
    expect(readPlaces("1")).toEqual([]);
    expect(readPlaces("2")).toEqual([]);
    expect([clock(1870), clock(3725)]).toEqual(["31:10", "1:02:05"]);
  });
});

describe("the rest", () => {
  it("says what opens a space somebody lacks, and no more", async () => {
    const lucia = as("lucia");
    const spaces = await readSpaces(lucia, await readMe(lucia));
    const feedback = spaces.find((s) => s.name === "Feedback")!;
    expect(await offerFor(lucia, feedback)).toMatchObject({ name: "Harbour", price: 19, trialDays: 7 });
    expect(await offerFor(lucia, spaces[0]!)).toBeNull();
  });
  it("knows a late payment", async () => {
    expect(await latePayment(as("henrik"))).toMatchObject({ level: "Harbour", price: 19 });
    expect(await latePayment(as("jonas"))).toBeNull();
  });
  it("knows who keeps order in a space, for whoever is in it", async () => {
    const jonas = as("jonas");
    const people = await readPeople(jonas);
    const helpers = await readHelpers(jonas);
    expect((helpers.get(spaceId(jonas, "feedback")) ?? []).map((id) => people.byCard(id)?.name)).toEqual(["Ines Carvalho"]);
    const lucia = as("lucia");
    expect((await readHelpers(lucia)).has(spaceId(lucia, "feedback"))).toBe(false);
  });
  it("looks at a file before it is sent", () => {
    const file = (name: string, type: string, size = 10) => { const f = new File(["x"], name, { type }); Object.defineProperty(f, "size", { value: size }); return f; };
    expect(pictureProblem(file("a.jpg", "image/jpeg"))).toBeNull();
    expect(pictureProblem(file("IMG_1.HEIC", ""))).toEqual({ why: "heic" });
    expect(pictureProblem(file("a.svg", "image/svg+xml"))).toEqual({ why: "kind" });
    expect(fileProblem(file("a.pdf", "application/pdf"))).toBeNull();
    expect(fileProblem(file("a.exe", ""))).toEqual({ why: "kind" });
    expect([nameProblem("Jo 12345"), nameProblem(" "), nameProblem("Jo 1234")]).toEqual(["digits", "empty", null]);
  });
});
