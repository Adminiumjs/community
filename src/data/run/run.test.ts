import { describe, expect, it } from "vitest";

import { sampleMember, sampleTeam, World } from "../sample/memory.ts";
import { firstRun } from "../core/first-run.ts";
import { askable, counting, crowded } from "./testing.ts";
import { changeOf, firstNoticeDay, forkLevel, levelDraftOf, levelProblems, makeLevel, mayDoNow, movePrices, NEW_LEVEL, priceStep, readLevels, saveLevel, sendNotice, sumOf } from "./levels.ts";
import { fieldProblem, moveToLevels, publishRules, readJoining, readRules, settingsPatch } from "./settings.ts";
import { draftOf, makeSpace, moveSpace, NEW_SPACE, putOnList, readSpaces, rulesWith, saveSpace, setOpen, spaceProblem, takeOffList } from "./spaces.ts";
import { inviteAddress, LAW_FIRST, makeInvitation, published, reachable, readStart, saveQuestion, saveWelcome, saveWho, tonightLeft } from "./start.ts";
import { allFailed, answer, nothingWaits, readOut, readOwners, readPost, readToday, settleOut, type Out } from "./today.ts";
import { readCrowd, whoMoves, whoSees, without } from "./crowd.ts";
import { countHears } from "./hears.ts";
import { sees } from "./who.ts";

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
    const { spaces, crowd } = await readSpaces(sampleTeam({ world }));
    for (const s of spaces) {
      const says = crowd.known.filter((p) => sees(p, s.rules)).map((p) => p.id).sort();
      expect(whoSees(crowd, s.rules).see, s.name).toBe(says.length);
      const doors: string[] = [];
      for (const key of askable(world)) if ((await sampleMember({ world, as: key }).all("inside")).some((r) => r["id"] === s.id)) doors.push(world.idOf(`person:${key}`));
      expect(says, s.name).toEqual(doors.sort());
    }
  });
  it("names who gains and who loses by a change", async () => {
    const { spaces, crowd, levels } = await readSpaces(sampleTeam());
    const talk = spaces.find((s) => s.rules.access === "all" && s.kind === "talk")!;
    const level = levels.find((l) => l.bound > 0)!;
    const after = rulesWith({ ...draftOf(talk), access: "levels", levels: [level.id] }, talk.id, true);
    const { gain, lose } = whoMoves(crowd, talk.rules, after);
    expect(gain).toEqual({ n: 0, some: [] });
    expect([lose.n, lose.some.length]).toEqual([crowd.n - whoSees(crowd, after).see, lose.n]);
    expect(whoSees(crowd, { ...after, open: false }).see).toBe(0);
  });
  it("counts as exactly when most people are only counted", async () => {
    const world = crowded(new World(), 300);
    const { spaces, crowd } = await readSpaces(sampleTeam({ world }));
    const all = await sampleTeam({ world }).rows("admissions", { where: [{ column: "state", op: "in", value: ["active", "paused"] }, { column: "let_in_at", op: "not_null" }] });
    expect(crowd.n).toBe(all.length);
    expect(crowd.known.length).toBeLessThan(200);
    const small = (await readSpaces(sampleTeam())).crowd;
    const [first] = world.list("levels");
    for (const s of spaces) {
      const more = s.rules.access === "all" ? 300 : s.rules.access === "levels" && s.rules.levels.includes(world.idOf(first!["@label"]!)) ? 60 : 0;
      expect(whoSees(crowd, s.rules).see, s.name).toBe(whoSees(small, s.rules).see + more);
    }
    expect(without(crowd)).toBe(without(small) + 240);
  });
  it("says how many hear of a post, as many as see the space and have not switched it off", async () => {
    const port = sampleTeam();
    const { spaces, crowd } = await readSpaces(port);
    const deaf = new Set((await port.rows("admissions", { where: [{ column: "announce_mails", op: "eq", value: false }] })).map((x) => String(x["person_id"])));
    for (const s of spaces) expect(await countHears(port, s.id), s.name).toBe(crowd.known.filter((p) => sees(p, s.rules) && !deaf.has(p.id)).length);
  });
});

describe("a page asks little, however many people are in", () => {
  // Adminium answers a person three hundred requests a minute. The frame around a page asks for a few of its own.
  const MOST = 9;
  it.each([["nobody", () => new World({ empty: true })], ["the sample", () => new World()], ["some hundreds more", () => crowded(new World(), 600)]] as const)("%s", async (_, make) => {
    const world = make();
    const { port, sent, reset } = counting(sampleTeam({ world }));
    const cost: Record<string, number> = {};
    const of = async (page: string, work: () => Promise<unknown>) => { reset(); await work(); cost[page] = sent(); };
    await of("today", () => readToday(port, { answers: true }));
    await of("owners", () => readOwners(port));
    await of("start", () => readStart(port));
    await of("spaces", () => readSpaces(port));
    await of("crowd", () => readCrowd(port));
    await of("hears", async () => countHears(port, String((await port.page("spaces", { limit: 1 })).rows[0]?.["id"] ?? "1")));
    await of("joining", () => readJoining(port));
    expect(cost["today"]! + cost["owners"]!).toBeLessThanOrEqual(MOST);
    // After a save only what waits is asked for again.
    expect(cost["today"]).toBeLessThanOrEqual(3);
    for (const [page, n] of Object.entries(cost)) expect(n, page).toBeLessThanOrEqual(MOST);
  }, 60_000);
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
    await putOnList(port, id, now.crowd.known[0]!.id, "helper");
    now = await readSpaces(port);
    line = now.spaces.find((s) => s.id === id)!;
    expect(line.rules.levels).toEqual([]);
    expect(now.crowd.known.filter((p) => sees(p, line.rules)).map((p) => p.id)).toEqual([now.crowd.known[0]!.id]);
    await takeOffList(port, line.list[0]!.rowId);
    await putOnList(port, id, now.crowd.known[0]!.id, "member");
    expect((await port.rows("space_people")).filter((r) => r["space_id"] === id)).toHaveLength(1);
    await setOpen(port, id, false);
    now = await readSpaces(port);
    expect(whoSees(now.crowd, now.spaces.find((s) => s.id === id)!.rules).see).toBe(0);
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
    expect(now.done).toEqual({ reach: true, who: false, welcome: false, question: false, law: published(now.ready, LAW_FIRST), invite: false });
    await saveWho(port, now, { community: "Monday choir", name: "Rosa", about: "I conduct." });
    now = await readStart(port);
    expect(now.card).toMatchObject({ name: "Rosa", userId: "mara" });
    await saveWelcome(port, now, { title: "Welcome", body: "Good that you are here." }, WORDS);
    await saveQuestion(port, now, { title: "Which song do you know by heart?", body: "" }, WORDS);
    await makeInvitation(port, { label: "First ten", levelId: null, most: "", endsOn: "" });
    now = await readStart(port);
    expect(now.done).toMatchObject({ reach: true, who: true, welcome: true, question: true, invite: false });
    expect(tonightLeft(now)).toBe(now.done.law ? 1 : 2);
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
  it("nobody is reached before the door, the address and the mail are there", async () => {
    const all = { open: true, address: "https://choir.example", mails: true };
    expect([reachable(all), reachable({ ...all, open: false }), reachable({ ...all, address: null }), reachable({ ...all, mails: false }), reachable(null)]).toEqual([true, false, false, false, false]);
    expect((await readStart(sampleTeam({ reach: { ...all, address: null } }))).done.reach).toBe(false);
  });
  it("a second press changes what the first one wrote", async () => {
    const { port } = await empty();
    await saveWelcome(port, await readStart(port), { title: "", body: "One" }, WORDS);
    await saveWelcome(port, await readStart(port), { title: "", body: "Two" }, WORDS);
    expect((await port.rows("posts")).map((p) => p["body"])).toEqual(["Two"]);
  });
  it("sends people to the members' side", () => {
    const reach = { open: true, address: "https://choir.example/", mails: true };
    // The team may sit at another address than the people outside do.
    expect(inviteAddress("ABC", "/apps/community/staff/today", "http://192.168.1.5:4600", reach)).toBe("https://choir.example/apps/community/customer/join/ABC");
    expect(inviteAddress("ABC", "/today", "https://x.example", reach)).toBe("https://x.example/join/ABC");
  });
});

describe("today", () => {
  it("shows the owner what waits, and the team no money and no police", async () => {
    const [mara, ben] = [await readToday(sampleTeam(), { answers: true }), await readToday(sampleTeam({ as: "ben" }), { answers: true })];
    for (const now of [mara, ben]) expect([now.decide, now.settle, now.waiting, now.asking, now.messages, now.quiet, now.week].every((p) => p.ok)).toBe(true);
    expect(nothingWaits(mara)).toBe(false);
    expect(mara.waiting.ok && mara.waiting.value.list.some((w) => w.first)).toBe(true);
    expect(ben.settle.ok && ben.settle.value.withdrawals).toEqual([]);
    expect(ben.decide.ok && ben.decide.value.reports.some((r) => r.police)).toBe(false);
  });
  /** Somebody in this state, with a level that runs. */
  const outside = (world: World, state: string | null, more: Record<string, unknown> = {}) => {
    const level = world.list("levels").find((l) => l["on_shop"] === true || l["on_shop"] === 1)!;
    const person = world.insert("people", { email: `out-${state ?? "none"}@example.org`, name: `Out ${state ?? "none"}`, adult: state !== null });
    const id = world.idOf(person["@label"]!);
    if (state !== null) world.insert("admissions", { person_id: id, state });
    const row = world.insert("memberships", { person_id: id, level_id: world.idOf(level["@label"]!), status: "active", renews_at: "2027-02-01T11:00:00.000Z", ...more });
    return { person: id, membership: world.idOf(row["@label"]!) };
  };
  const listed = async (port: Parameters<typeof readToday>[0]) => { const { settle } = await readToday(port); if (!settle.ok) throw new Error("not read"); return settle.value; };
  it("lists everybody who is not in and has a level all the same", async () => {
    const world = new World();
    const port = sampleTeam({ world });
    const before = (await listed(port)).out.length;
    const all = Object.fromEntries((["applied", "refused", "banned", "left", null] as const).map((state) => [String(state), outside(world, state)]));
    const { out } = await listed(port);
    const by = (state: string) => out.find((o) => o.personId === all[state]!.person);
    expect([by("applied")?.by, by("refused")?.by, by("banned")?.by, by("left")?.by, by("null")?.by]).toEqual(["waiting", "refused", "banned", "left", "young"]);
    expect(out).toHaveLength(before + 5);
    expect(by("applied")).toMatchObject({ renews: true, name: "Out applied", nextOn: expect.stringContaining("2027-02-01"), next: expect.any(Number) });
    // The team sees it as well, since somebody of them may be the one who knows them.
    expect((await listed(sampleTeam({ world, as: "ben" }))).out).toHaveLength(before + 5);
  });
  it("is quiet about whoever left and has what they paid for until its end", async () => {
    const world = new World();
    const { person } = outside(world, "left", { status: "ending", ends_at: "2027-02-01T11:00:00.000Z", renews_at: null });
    expect((await listed(sampleTeam({ world }))).out.some((o) => o.personId === person)).toBe(false);
  });
  it("takes one off when it is ended, stopped and left alone, or left with a reason, and lists it again when it renews", async () => {
    const world = new World();
    const port = sampleTeam({ world });
    const one = outside(world, "refused");
    const find = async (): Promise<Out | undefined> => (await listed(port)).out.find((o) => o.personId === one.person);
    await settleOut(port, (await find())!, await readOut(port, one.membership), "stop", "");
    expect(await find()).toMatchObject({ renews: false });
    await settleOut(port, (await find())!, null, "leave", " Agreed on the phone. ");
    expect(world.open("memberships", world.find("memberships", one.membership)!)).toMatchObject({ let_run: "ending", let_run_reason: "Agreed on the phone." });
    expect(await find()).toBeUndefined();
    await port.act((await port.money(one.membership))!.id, { action: "undo-cancel" });
    expect(await find()).toMatchObject({ renews: true });
    await settleOut(port, (await find())!, await readOut(port, one.membership), "end", "");
    expect(await find()).toBeUndefined();
  });
  it("one part that cannot be read takes no other with it", async () => {
    const port = sampleTeam();
    const now = await readToday({ ...port, ask: async (q) => { const a = await port.ask(q); for (const k of Object.keys(q) as (keyof typeof q)[]) if (q[k].table === "join_answers") a[k] = { ok: false }; return a; } });
    expect(now.asking.ok).toBe(false);
    expect(now.week.ok && now.waiting.ok).toBe(true);
    expect(allFailed(now)).toBe(false);
    // Nothing at all came back: the page says so, and tries again.
    await expect(readToday(sampleTeam({ offline: true }))).rejects.toThrow();
  });
  it("an answer stands under the card of whoever gave it", async () => {
    const port = sampleTeam();
    // Not before the team can answer from here.
    expect((await readToday(port)).waiting).toEqual({ ok: true, value: { n: 0, list: [] } });
    const now = await readToday(port, { answers: true });
    const [post] = now.waiting.ok ? now.waiting.value.list : [];
    await answer(port, post!, " Welcome! ", port.world.idOf("team:mara"));
    expect((await readPost(port, post!.id))!.answers.at(-1)).toMatchObject({ team: true, by: "Mara Lindqvist", body: "Welcome!" });
    const after = await readToday(port, { answers: true });
    expect(after.waiting.ok && after.waiting.value.list.some((w) => w.id === post!.id)).toBe(false);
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
