import { describe, expect, it } from "vitest";

import { sampleMember, sampleTeam, World } from "../sample/memory.ts";
import { firstRun } from "../core/first-run.ts";
import { askable } from "./testing.ts";
import { changeOf, firstNoticeDay, forkLevel, levelDraftOf, levelProblems, makeLevel, mayDoNow, movePrices, NEW_LEVEL, priceStep, readLevels, saveLevel, sendNotice, sumOf } from "./levels.ts";
import { fieldProblem, moveToLevels, publishRules, readJoining, readRules, settingsPatch } from "./settings.ts";
import { draftOf, makeSpace, moveSpace, NEW_SPACE, putOnList, readSpaces, rulesWith, saveSpace, setOpen, spaceProblem, takeOffList } from "./spaces.ts";
import { inviteAddress, makeInvitation, readStart, saveQuestion, saveWelcome, saveWho, tonightLeft } from "./start.ts";
import { allFailed, answer, nothingWaits, readPost, readToday } from "./today.ts";
import { whoMoves, whoSees } from "./who.ts";

const WORDS = { newsName: "Announcements", talkName: "Talk" };
const FIRST = { hello: "Hello", helloAbout: "", talk: "Talk", talkAbout: "", news: "Announcements", newsAbout: "", members: "Members" };
const empty = async () => {
  const world = new World({ empty: true });
  const port = sampleTeam({ world });
  await firstRun(port, FIRST);
  return { world, port };
};

describe("who can see a space", () => {
  it("counts exactly the people whom the doors show it to", async () => {
    const world = new World();
    const { spaces, people } = await readSpaces(sampleTeam({ world }));
    for (const s of spaces) {
      const says = whoSees(people, s.rules).see.map((p) => p.id).sort();
      const doors: string[] = [];
      for (const key of askable(world)) if ((await sampleMember({ world, as: key }).all("inside")).some((r) => r["id"] === s.id)) doors.push(world.idOf(`person:${key}`));
      expect(says, s.name).toEqual(doors.sort());
    }
  });
  it("names who gains and who loses by a change", async () => {
    const { spaces, people, levels } = await readSpaces(sampleTeam());
    const talk = spaces.find((s) => s.rules.access === "all" && s.kind === "talk")!;
    const level = levels.find((l) => l.paying > 0)!;
    const after = rulesWith({ ...draftOf(talk), access: "levels", levels: [level.id] }, talk.id, true);
    const { gain, lose } = whoMoves(people, talk.rules, after);
    expect(gain).toEqual([]);
    expect(lose.length).toBe(people.length - whoSees(people, after).see.length);
    expect(whoSees(people, { ...after, open: false }).see).toEqual([]);
  });
});

describe("spaces", () => {
  it("are made, narrowed to levels, given a helper, closed and moved", async () => {
    const port = sampleTeam();
    const { levels } = await readSpaces(port);
    const id = await makeSpace(port, { ...NEW_SPACE, name: " Life drawing ", access: "levels", levels: [levels[0]!.id] }, true, 9);
    let now = await readSpaces(port);
    let line = now.spaces.find((s) => s.id === id)!;
    expect(line).toMatchObject({ name: "Life drawing", rules: { access: "levels", open: true, levels: [levels[0]!.id] } });
    await saveSpace(port, line, { ...draftOf(line), access: "invited" });
    await putOnList(port, id, now.people[0]!.id, "helper");
    now = await readSpaces(port);
    line = now.spaces.find((s) => s.id === id)!;
    expect(line.rules.levels).toEqual([]);
    expect(whoSees(now.people, line.rules).see.map((p) => p.id)).toEqual([now.people[0]!.id]);
    await takeOffList(port, line.list[0]!.rowId);
    await putOnList(port, id, now.people[0]!.id, "member");
    expect((await port.rows("space_people")).filter((r) => r["space_id"] === id)).toHaveLength(1);
    await setOpen(port, id, false);
    now = await readSpaces(port);
    expect(whoSees(now.people, now.spaces.find((s) => s.id === id)!.rules).see).toEqual([]);
    await moveSpace(port, now.spaces, id, -1);
    expect((await readSpaces(port)).spaces.findIndex((s) => s.id === id)).toBe(now.spaces.findIndex((s) => s.id === id) - 1);
  });
  it("ask for a name, and for a level where only levels see it", () => {
    expect(spaceProblem(NEW_SPACE)).toBe("name");
    expect(spaceProblem({ ...NEW_SPACE, name: "x", access: "levels" })).toBe("levels");
    expect(spaceProblem({ ...NEW_SPACE, name: "x", reminder: "80" })).toBe("reminder");
    expect(spaceProblem({ ...NEW_SPACE, name: "x" })).toBeNull();
  });
});

describe("levels", () => {
  it("read sums as people type them", () => {
    expect(["19", "19.5", "19,50", "€1.190,00", "1,190", "abc", "-3"].map(sumOf)).toEqual([19, 19.5, 19.5, 1190, 1190, null, null]);
    expect(levelProblems(NEW_LEVEL)).toEqual(["name", "price"]);
  });
  it("know what a change means for whoever has the level", async () => {
    const now = await readLevels(sampleTeam());
    const l = now.levels.find((x) => x.members.length > 5 && x.spaces.length > 1)!;
    const d = levelDraftOf(l);
    expect(changeOf(l, d)).toMatchObject({ kind: "none", any: false });
    expect(changeOf(l, { ...d, about: "Other words" })).toMatchObject({ kind: "words", words: true });
    expect(changeOf(l, { ...d, price: String(l.price + 2) })).toMatchObject({ kind: "words", price: { from: l.price, to: l.price + 2 } });
    expect(changeOf(l, { ...d, spaces: d.spaces.slice(1) })).toMatchObject({ kind: "rules", loses: [d.spaces[0]] });
    expect(changeOf(l, { ...d, minimum: "6" }).kind).toBe("rules");
    expect(changeOf({ ...l, members: [] }, { ...d, minimum: "6" }).kind).toBe("none");
  });
  it("for new people only: the old one leaves the shop and keeps its people and spaces", async () => {
    const port = sampleTeam();
    const now = await readLevels(port);
    const l = now.levels.find((x) => x.members.length > 5 && x.spaces.length > 1 && x.onShop)!;
    const id = await forkLevel(port, now, l, { ...levelDraftOf(l), spaces: l.spaces.slice(1) });
    const after = await readLevels(port);
    expect(after.levels.find((x) => x.id === l.id)).toMatchObject({ onShop: false, spaces: l.spaces, members: l.members });
    expect(after.levels.find((x) => x.id === id)).toMatchObject({ onShop: true, spaces: l.spaces.slice(1), members: [] });
  });
  it("a save writes the offer whoever buys from now on keeps", async () => {
    const port = sampleTeam();
    const now = await readLevels(port);
    const l = now.levels.find((x) => x.members.length > 5)!;
    await saveLevel(port, now, l, { ...levelDraftOf(l), price: "23" });
    const after = (await readLevels(port)).levels.find((x) => x.id === l.id)!;
    expect(after.offerId).not.toBe(l.offerId);
    expect((await port.rows("offer_copies")).find((o) => o["id"] === after.offerId)).toMatchObject({ level_id: l.id, name: l.name });
    // Everybody else pays what they bought until they agree.
    const step = await priceStep(port, after, now.settings);
    expect(step).toMatchObject({ step: "ask", open: 0 });
    expect(step.ids.length).toBeGreaterThan(5);
    expect(await movePrices(port, step.ids)).toEqual({ asked: step.ids.length, moved: 0, same: 0, failed: 0 });
    expect(await priceStep(port, after, now.settings)).toMatchObject({ step: "none", open: step.ids.length });
  });
  it("never moves a dearer price in Germany while nobody is asked for a yes", async () => {
    const port = sampleTeam();
    const now = await readLevels(port);
    const l = { ...now.levels.find((x) => x.members.length > 5)!, price: 99 };
    const deaf = { ...port, money: async (id: string) => ({ ...(await port.money(id))!, priceConsent: false }) };
    expect((await priceStep(deaf, l, { country: "DE" })).step).toBe("switch");
    expect((await priceStep(deaf, l, { country: "AT" })).step).toBe("move");
  });
  it("a notice reaches its levels, and is due on its day until the level is saved", async () => {
    const port = sampleTeam();
    const now = await readLevels(port);
    const l = now.levels.find((x) => x.members.length > 5 && x.spaces.length > 1)!;
    await sendNotice(port, { title: "Fewer evenings", body: "One a month.", from: firstNoticeDay(port), worse: true, levels: [l.id] });
    expect(mayDoNow(await readLevels(port), l.id)).toBe(false);
    port.world.now += 31 * 86_400_000;
    const then = await readLevels(port);
    expect(mayDoNow(then, l.id)).toBe(true);
    await saveLevel(port, then, l, { ...levelDraftOf(l), spaces: l.spaces.slice(1) });
    expect(mayDoNow(await readLevels(port), l.id)).toBe(false);
  });
});

describe("from nothing", () => {
  it("a community that a first member can join: name, welcome, question, link, level", async () => {
    const { world, port } = await empty();
    let now = await readStart(port);
    expect(now.done).toEqual({ who: false, welcome: false, question: false, invite: false });
    await saveWho(port, now, { community: "Monday choir", name: "Rosa", about: "I conduct." });
    now = await readStart(port);
    expect(now.card).toMatchObject({ name: "Rosa", userId: "mara" });
    await saveWelcome(port, now, { title: "Welcome", body: "Good that you are here." }, WORDS);
    await saveQuestion(port, now, { title: "Which song do you know by heart?", body: "" }, WORDS);
    await makeInvitation(port, { label: "First ten", levelId: null, most: "", endsOn: "" });
    now = await readStart(port);
    expect(now.done).toEqual({ who: true, welcome: true, question: true, invite: false });
    expect(tonightLeft(now)).toBe(1);
    const levels = await readLevels(port);
    await makeLevel(port, levels, { ...NEW_LEVEL, name: "Friends", price: "5" });
    expect((await readLevels(port)).levels[0]).toMatchObject({ name: "Friends", price: 5, onShop: false, offerId: expect.any(String) });

    // Somebody comes in and finds the welcome and the question.
    const member = sampleMember({ world });
    await member.enter({ email: "tomas@example.org", code: "123456" } as never, false);
    await member.change("me", String((await member.all("people"))[0]!["id"]), { adult: true });
    await member.make("ask", { rules_version: 0 } as never);
    expect((await member.all("feed")).map((p) => p["title"]).sort()).toEqual(["Welcome", "Which song do you know by heart?"]);
    expect((await readStart(port)).people).toHaveLength(1);
  });
  it("a second press changes what the first one wrote", async () => {
    const { port } = await empty();
    await saveWelcome(port, await readStart(port), { title: "", body: "One" }, WORDS);
    await saveWelcome(port, await readStart(port), { title: "", body: "Two" }, WORDS);
    expect((await port.rows("posts")).map((p) => p["body"])).toEqual(["Two"]);
  });
  it("sends people to the members' side", () => {
    expect(inviteAddress("ABC", "/apps/community/staff/today", "https://x.example")).toBe("https://x.example/apps/community/customer/join/ABC");
    expect(inviteAddress("ABC", "/today", "https://x.example")).toBe("https://x.example/join/ABC");
  });
});

describe("today", () => {
  it("shows the owner what waits, and the team no money and no police", async () => {
    const [mara, ben] = [await readToday(sampleTeam()), await readToday(sampleTeam({ as: "ben" }))];
    expect(Object.values(mara).every((p) => p.ok)).toBe(true);
    expect(Object.values(ben).every((p) => p.ok)).toBe(true);
    expect(nothingWaits(mara)).toBe(false);
    expect(mara.waiting.ok && mara.waiting.value.some((w) => w.first)).toBe(true);
    expect(ben.settle.ok && ben.settle.value.withdrawals).toEqual([]);
    expect(ben.decide.ok && ben.decide.value.reports.some((r) => r.police)).toBe(false);
  });
  it("one part that cannot be read takes no other with it", async () => {
    const port = sampleTeam();
    const now = await readToday({ ...port, rows: async (t, q) => { if (t === "join_answers") throw new Error("down"); return port.rows(t, q); } });
    expect(now.asking.ok).toBe(false);
    expect(now.week.ok && now.waiting.ok).toBe(true);
    expect(allFailed(await readToday(sampleTeam({ offline: true })))).toBe(true);
  });
  it("an answer stands under the card of whoever gave it", async () => {
    const port = sampleTeam();
    const now = await readToday(port);
    const [post] = now.waiting.ok ? now.waiting.value : [];
    await answer(port, post!, " Welcome! ", port.world.idOf("team:mara"));
    expect((await readPost(port, post!.id))!.answers.at(-1)).toMatchObject({ team: true, by: "Mara Lindqvist", body: "Welcome!" });
    const after = await readToday(port);
    expect(after.waiting.ok && after.waiting.value.some((w) => w.id === post!.id)).toBe(false);
  });
});

describe("settings", () => {
  it("write only what changed, in the shape its column has", () => {
    const row = { id: "1", name: "Harbour", vat_rate: "19", quiet_from: null, show_likes: 1, country: "de" };
    expect(settingsPatch(row, { name: "Harbour", vat_rate: "7,5", quiet_from: "", show_likes: false, country: "at" })).toEqual({ vat_rate: 7.5, show_likes: false, country: "AT" });
    expect([fieldProblem("name", " "), fieldProblem("edit_hours", "0"), fieldProblem("email", "a@b"), fieldProblem("phone", "")]).toEqual(["needed", "number", "email", null]);
  });
  it("free joining off: spaces that were open to all move to the levels", async () => {
    const port = sampleTeam();
    const now = await readJoining(port);
    await moveToLevels(port, now, now.spacesForAll.map((s) => s.id), now.levels.map((l) => String(l["id"])));
    const after = await readSpaces(port);
    expect(after.spaces.filter((s) => s.rules.access === "all").map((s) => s.kind)).toEqual(after.spaces.some((s) => s.kind === "members") ? ["members"] : []);
  });
  it("new house rules take the place of the old ones", async () => {
    const port = sampleTeam();
    const now = await readRules(port);
    await publishRules(port, now, "Be kind.", "Shorter.");
    const after = await readRules(port);
    expect(after.current).toMatchObject({ body: "Be kind." });
    expect((await port.rows("house_rules")).filter((r) => r["state"] === "current")).toHaveLength(1);
  });
});
