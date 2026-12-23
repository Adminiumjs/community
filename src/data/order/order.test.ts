/** Reporting, deciding, objecting, pausing and banning, on the community in memory: each as the person who does it. */
import { describe, expect, it } from "vitest";

import { Refused } from "../core/port.ts";
import { readCommunityFor } from "./testing.ts";
import { ban, pause, readStanding, settle, type Along } from "./ban.ts";
import { addressOf, beganWith, findThings, readCase, readDesk, readThing, refIn } from "./cases.ts";
import { Already, answerObjection, decide, Moved, notYou, stepsFor, undoOf, usualFor } from "./decide.ts";
import { hide, readFlagged, readMySpaces } from "./helping.ts";
import { linesOf, object, readHouseRules, readMine } from "./mine.ts";
import { decideBy, missingIn, sendFromInside, sendFromOutside, whose } from "./reporting.ts";

const RULE = { law: false, rule: "Talk about the drawing, not about the person.", version: 1, reason: "It is about a person." };
const today = "2027-01-12";
const nothing: Along = { one: null, reportId: null, removeWords: false };

describe("saying that something is wrong", () => {
  it("asks for what somebody needs to answer it, and for less when it is an intimate picture", () => {
    const form = { link: "", reason: null, note: "", name: "", email: "", honest: false };
    expect(missingIn(form)).toEqual(["link", "reason", "note", "email", "true"]);
    expect(missingIn({ ...form, link: "x", reason: "intimate", honest: true })).toEqual([]);
    expect(missingIn({ ...form, link: "x", reason: "other", note: "y", email: "rosa@", honest: true })).toEqual(["email"]);
    expect(decideBy(0, "intimate", 7)).toBe(new Date(48 * 3_600_000).toISOString());
    expect(decideBy(0, "rude", 5)).toBe(new Date(5 * 86_400_000).toISOString());
  });
  it("comes from outside with a number, and says nothing about who sent it to anybody but the team", async () => {
    const c = readCommunityFor();
    const ref = await sendFromOutside(c.member(null), { link: "https://pencil-harbour.example/posts/1", reason: "copyright", note: "My poster.", name: "Rosa", email: "Rosa@Example.com", language: "de-DE" });
    expect(ref).toMatch(/^R-/);
    const row = c.world.list("reports").at(-1)!;
    expect(row).toMatchObject({ source: "outside", state: "open", reporter_email: "rosa@example.com", language: "de-DE", good_faith: true });
  });
  it("comes from inside with the post named, and the sheet knows whose it is", async () => {
    const c = readCommunityFor();
    const jonas = c.member("jonas");
    const [post] = (await jonas.page("feed", { limit: 5 })).rows.filter((r) => r["by_team"] !== true && r["person_id"] !== c.person("jonas"));
    const about = { target: "post" as const, id: String(post!["id"]), spaceId: String(post!["space_id"]) };
    expect((await whose(jonas, about)).name).not.toBeNull();
    await sendFromInside(jonas, about, "spam", " an advert ");
    expect(c.world.list("reports").at(-1)).toMatchObject({ source: "member", reason: "spam", note: "an advert", target: "post", state: "open" });
  });
});

describe("a helper", () => {
  it("sees what is reported in their spaces, never their own, and hides with a reason", async () => {
    const c = readCommunityFor();
    const { port, me, spaces } = await c.signedIn("tomasz");
    const mine = await readMySpaces(port, me, spaces);
    expect(mine.map((s) => s.name)).toEqual(["The Pier"]);
    const flagged = await readFlagged(port, me, mine);
    expect(flagged).toHaveLength(1);
    expect(JSON.stringify(flagged[0])).not.toMatch(/reporter|note/);
    expect(await hide(port, flagged[0]!, "It is about a person.")).toBe("done");
    expect(await readFlagged(port, me, mine)).toEqual([]);
    expect(await hide(port, flagged[0]!, "Again")).toBe("already");
    const oskar = await c.signedIn("oskar");
    const [first] = await readMine(oskar.port);
    expect(first).toMatchObject({ kind: "hide", state: "hidden", reason: "It is about a person." });
    expect(first!.about!.words).toContain("talking as if you were");
  });
  it("is nobody else, and nobody while paused", async () => {
    const c = readCommunityFor();
    for (const who of ["jonas", "oskar"]) {
      const { port, me, spaces } = await c.signedIn(who);
      expect(await readMySpaces(port, me, spaces)).toEqual([]);
    }
  });
});

describe("the team's desk", () => {
  it("knows every kind of page by its address", () => {
    for (const began of [{ kind: "report", id: "7" }, { kind: "objection", id: "7" }, { kind: "hide", id: "7" }, { kind: "thing", ref: { target: "comment", id: "7" } }] as const) expect(beganWith(addressOf(began))).toEqual(began);
    expect(refIn("https://here.example/c/posts/12?x=1", "here.example")).toEqual({ target: "post", id: "12" });
    expect(refIn("here/members/9#a", "here.example")).toEqual({ target: "card", id: "9" });
    for (const link of ["https://elsewhere.example/posts/12", "in the feed, yesterday", "", null]) expect(refIn(link, "here.example")).toBeNull();
  });
  it("shows what waits, by its day, and what was decided", async () => {
    const c = readCommunityFor();
    const desk = await readDesk(c.team("ben"));
    expect(desk.open).toHaveLength(1);
    expect(desk.open[0]).toMatchObject({ about: { target: "comment" }, name: "Oskar Lindt", space: "The Pier", reasons: ["rude"], n: 1 });
    expect(desk.objections).toHaveLength(1);
    expect(desk.done.map((d) => d.state)).toEqual(["banned", "paused"]);
  });
  it("counts several reports of the same words as one", async () => {
    const c = readCommunityFor();
    const [first] = (await readDesk(c.team("mara"))).open;
    const thing = (await readThing(c.team("mara"), first!.about!))!;
    await sendFromInside(c.member("priya"), { target: "comment", id: thing.id, spaceId: thing.spaceId! }, "off_topic", "").catch(() => c.report({ target: "comment", comment_id: thing.id, space_id: thing.spaceId, reason: "off_topic", source: "member", reporter_id: c.person("priya") }));
    const desk = await readDesk(c.team("mara"));
    expect(desk.open).toHaveLength(1);
    expect(desk.open[0]).toMatchObject({ n: 2, reasons: ["rude", "off_topic"] });
    const one = (await readCase(c.team("mara"), desk.open[0]!.rest))!;
    expect(one.reports).toHaveLength(2);
    await decide(c.team("mara"), one, { ...RULE, step: "removed" });
    expect((await readDesk(c.team("mara"))).open).toEqual([]);
  });
  it("a hiding of the reported post itself is not something from before", async () => {
    const c = readCommunityFor();
    const team = c.team("mara");
    expect((await readCase(team, c.world.idOf("report:2")))!.hidden).toBe(0);
    const [hide] = await team.rows("hides", {});
    const posts = await team.rows("posts", { where: [{ column: "person_id", op: "eq", value: c.person("viktor") }] });
    const other = posts.find((p) => p["id"] !== hide!["post_id"])!;
    await team.create("hides", { space_id: other["space_id"], target: "post", post_id: other["id"], reason: "Too loud" });
    expect((await readCase(team, c.world.idOf("report:2")))!.hidden).toBe(1);
  });
  it("has the words, what was said around them, who said so, and what came before", async () => {
    const c = readCommunityFor();
    const team = c.team("mara");
    const one = (await readCase(team, (await readDesk(team)).open[0]!.rest))!;
    expect(one.thing).toMatchObject({ target: "comment", state: "shown", space: "The Pier", by: { kind: "member" } });
    expect(one.thing!.thread[0]!.target).toBe("post");
    expect(one.thing!.thread.some((s) => s.id === one.thing!.id)).toBe(true);
    expect(one.reports[0]!.by.name).not.toBeNull();
    expect(one.before.map((d) => d.state)).toEqual(["paused"]);
    expect(one.rules!.lines.length).toBeGreaterThan(2);
    expect(await readCase(team, "99999")).toBeNull();
    expect(await readCase(team, "p-99999")).toBeNull();
  });
  it("finds the words a report from outside means", async () => {
    const c = readCommunityFor();
    const found = await findThings(c.team("ben"), "talking as if you were");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ target: "comment", name: "Oskar Lindt" });
  });
  it("offers only what can follow, and marks what is usual", async () => {
    const c = readCommunityFor();
    const team = c.team("mara");
    const { thing } = (await readCase(team, (await readDesk(team)).open[0]!.rest))!;
    const steps = stepsFor(thing, false);
    expect(steps).toEqual(["no_action", "hidden_now", "removed", "warned", "paused", "banned"]);
    expect(usualFor(steps, "rude", thing)).toBe("removed");
    expect(usualFor(steps, "off_topic", thing)).toBe("hidden_now");
    expect(usualFor(steps, "other", thing)).toBeNull();
    expect(stepsFor(thing, true)).toEqual(["no_action", "hidden_now", "removed"]);
    expect(stepsFor({ ...thing!, state: "hidden" }, false).slice(0, 3)).toEqual(["kept_hidden", "put_back", "removed"]);
    expect(stepsFor({ ...thing!, by: { kind: "gone" } }, false)).toEqual(["no_action", "removed"]);
    expect(stepsFor(null, false)).toEqual(["no_action"]);
  });
});

describe("a decision", () => {
  const open = async (c = readCommunityFor(), as = "mara") => {
    const team = c.team(as);
    return { c, team, one: (await readCase(team, (await readDesk(team)).open[0]!.rest))! };
  };
  it("of nothing tells nobody that they were reported", async () => {
    const { c, team, one } = await open();
    await decide(team, one, { ...RULE, step: "no_action" });
    const { port } = await c.signedIn("oskar");
    expect((await readMine(port)).map((m) => m.state)).toEqual(["paused"]);
    expect(c.world.list("reports")[0]).toMatchObject({ state: "decided", acted: false });
  });
  it("hides at once and brings back whole", async () => {
    const { c, team, one } = await open();
    await decide(team, one, { ...RULE, step: "hidden_now" });
    const now = (await readThing(team, one.thing!))!;
    expect(now.state).toBe("hidden");
    const again = (await readCase(team, addressOf({ kind: "thing", ref: one.thing! })))!;
    await decide(team, again, { ...RULE, step: "put_back" });
    expect((await readThing(team, one.thing!))!).toMatchObject({ state: "shown", said: { body: one.thing!.said.body } });
    const { port } = await c.signedIn("oskar");
    expect((await readMine(port)).map((m) => m.state).sort()).toEqual(["hidden", "kept_hidden", "paused", "put_back"]);
  });
  it("counts once when two press at the same time", async () => {
    const { c, one } = await open();
    const [mara, ben] = [c.team("mara"), c.team("ben")];
    await decide(ben, one, { ...RULE, step: "removed" });
    const second = await decide(mara, one, { ...RULE, step: "warned" }).catch((e: unknown) => e);
    expect(second).toBeInstanceOf(Already);
    expect((second as Already).by).toBe("Ben Okafor");
    expect(c.world.list("decisions").filter((d) => d["state"] !== "draft")).toHaveLength(3);
  });
  it("that was begun and not finished is taken up again in the same row", async () => {
    const { c, team, one } = await open();
    const failing = { ...team, update: async (table: string, id: string, patch: Record<string, unknown>) => { if (table === "decisions") throw new Error("offline"); return team.update(table, id, patch); } };
    await expect(decide(failing, one, { ...RULE, step: "removed" })).rejects.toThrow();
    const again = (await readCase(team, one.reports[0]!.id))!;
    expect(again.reports[0]!.open).toBe(false);
    expect(again.draft).not.toBeNull();
    expect(again.made).toEqual([]);
    const n = c.world.list("decisions").length;
    await decide(team, again, { ...RULE, step: "removed" });
    expect(c.world.list("decisions")).toHaveLength(n);
    expect((await readThing(team, one.thing!))!.state).toBe("removed");
  });
  it("says so when the words moved on", async () => {
    const { team, one } = await open();
    await decide(team, { ...one, reports: [] }, { ...RULE, step: "removed" });
    await expect(decide(team, { ...one, reports: [] }, { ...RULE, step: "hidden_now" })).rejects.toBeInstanceOf(Moved);
  });
});

describe("an objection", () => {
  const of = async (c: ReturnType<typeof readCommunityFor>, as: string) => {
    const team = c.team(as);
    return { team, one: (await readCase(team, (await readDesk(team)).objections[0]!.rest))! };
  };
  it("is not for whoever decided, while somebody else could look", async () => {
    const c = readCommunityFor();
    c.world.list("decisions")[1]!["by_user"] = "ben";
    const ben = await of(c, "ben");
    expect(await notYou(ben.team, ben.one)).toMatchObject({ why: "decided", other: "Mara Lindqvist" });
    expect((await readDesk(ben.team)).objections[0]!.mine).toBe(true);
    const mara = await of(c, "mara");
    expect(await notYou(mara.team, mara.one)).toBeNull();
    // Alone, there is nobody else to ask.
    for (const card of c.world.list("team")) if (card["user_id"] !== "ben") card["active"] = false;
    expect(await notYou(ben.team, ben.one)).toBeNull();
  });
  it("that is right ends the pause", async () => {
    const c = readCommunityFor();
    const { team, one } = await of(c, "mara");
    expect(undoOf(one)).toMatchObject({ what: "pause" });
    await answerObjection(team, one, true, "You are right.");
    const { port, me } = await c.signedIn("oskar");
    expect(me.standing).toBe("active");
    const mine = await readMine(port);
    expect(mine.find((m) => m.state === "paused")!.objection).toMatchObject({ state: "upheld", answer: "You are right." });
    expect(mine[0]).toMatchObject({ state: "lifted", objectUntil: null });
    await expect(answerObjection(c.team("ben"), one, false, "No.")).rejects.toBeInstanceOf(Already);
  });
  it("that is not keeps it, in words", async () => {
    const c = readCommunityFor();
    const { team, one } = await of(c, "mara");
    await answerObjection(team, one, false, "We read it again.");
    expect((await c.signedIn("oskar")).me.standing).toBe("paused");
  });
  it("is made once, within six months, and not to good news", async () => {
    const c = readCommunityFor();
    const { port } = await c.signedIn("viktor");
    const banned = (await readMine(port)).find((m) => m.state === "banned")!;
    expect(banned.objectUntil).not.toBeNull();
    await object(port, banned, "It was a gift.");
    expect((await readMine(port)).find((m) => m.state === "banned")).toMatchObject({ objectUntil: null, objection: { state: "open", text: "It was a gift." } });
  });
});

describe("a pause and a ban", () => {
  const RUNS = "jonas";
  const who = (c: ReturnType<typeof readCommunityFor>, key: string) => ({ id: c.person(key), admissionId: c.admission(key) });
  it("say what they mean for the money before anything is pressed", async () => {
    const c = readCommunityFor();
    const now = (await readStanding(c.team("mara"), c.person(RUNS), today))!;
    expect(now).toMatchObject({ inTeam: null, banned: null, money: { level: "Harbour" } });
    expect(now.money!.panel!.unused).toBeGreaterThan(0);
    expect(now.money!.paid!.left).toBeLessThan(now.money!.paid!.days);
    expect((await readStanding(c.team("mara"), c.person("viktor"), today))!.banned).not.toBeNull();
  });
  it("a pause leaves the membership alone", async () => {
    const c = readCommunityFor();
    const before = c.world.list("memberships").map((m) => m["status"]);
    await pause(c.team("ben"), who(c, RUNS), nothing, RULE, 7);
    expect((await c.signedIn(RUNS)).me).toMatchObject({ standing: "paused" });
    expect(c.world.list("memberships").map((m) => m["status"])).toEqual(before);
  });
  it("a ban by the owner ends the membership and gives the unused days back", async () => {
    const c = readCommunityFor();
    const team = c.team("mara");
    const { money } = (await readStanding(team, c.person(RUNS), today))!;
    const sum = money!.panel!.unused!;
    const { decisionId, open } = await ban(team, who(c, RUNS), nothing, RULE, money, "end_refund", "");
    expect(open).toBeNull();
    expect((await team.rows("decisions", { where: [{ column: "id", op: "eq", value: decisionId }] }))[0]).toMatchObject({ state: "banned", money: "end_refund", settled: "refunded", settled_sum: sum.toFixed(2) });
    expect((await team.money(money!.id))!.status).toBe("ended");
    const { me, port } = await c.signedIn(RUNS);
    expect(me.standing).toBe("banned");
    expect((await readMine(port))[0]).toMatchObject({ state: "banned", money: { settled: "refunded" } });
  });
  it("a ban by the team stops the renewal and leaves the rest to the owner", async () => {
    const c = readCommunityFor();
    const team = c.team("ben");
    const { money } = (await readStanding(team, c.person(RUNS), today))!;
    const { decisionId, open } = await ban(team, who(c, RUNS), nothing, RULE, money, null, "");
    expect(open).toBeNull();
    expect((await team.money(money!.id))!.actions).not.toContain("cancel");
    expect((await team.rows("decisions", { where: [{ column: "id", op: "eq", value: decisionId }] }))[0]).toMatchObject({ settled: null, was_member: true });
  });
  it("says what did not work with the money, and goes on from there", async () => {
    const c = readCommunityFor();
    const team = c.team("mara");
    const { money } = (await readStanding(team, c.person(RUNS), today))!;
    const { decisionId, open } = await ban({ ...team, act: async () => { throw new Refused(502, "PROVIDER", "no"); } }, who(c, RUNS), nothing, RULE, money, "end_refund", "");
    expect(open).toBe("renewal");
    expect((await c.signedIn(RUNS)).me.standing).toBe("banned");
    const noMoney = { ...team, act: async (id: string, input: { action: string }) => ({ ...(await team.act(id, input)), ...(input.action === "cancel-now" ? { refunded: false } : {}) }) };
    expect(await settle(noMoney, decisionId, money!, "end_refund", "")).toBe("back");
    expect(await settle(team, decisionId, money!, "end_refund", "")).toBe("back");
  });
  it("without a membership there is nothing to settle", async () => {
    const c = readCommunityFor();
    const free = c.free();
    const team = c.team("mara");
    expect((await readStanding(team, c.person(free), today))!.money).toBeNull();
    expect((await ban(team, who(c, free), nothing, RULE, null, null, "")).open).toBeNull();
  });
});

describe("the house rules", () => {
  it("are read a line each, without a number typed before them", async () => {
    expect(linesOf("1. Be kind.\n\n2) No adverts.\n- Ask first.\n2027 is a year.")).toEqual(["Be kind.", "No adverts.", "Ask first.", "2027 is a year."]);
    expect(await readHouseRules(readCommunityFor().member(null))).toMatchObject({ version: 1, rules: expect.arrayContaining(["No advertising."]) });
  });
});
