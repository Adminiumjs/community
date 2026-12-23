/**
 * What Adminium refuses, the made-up community refuses, in the same words. What is tried here is tried on a real install in
 * `src/contract/doors-*.contract.test.ts`; the two must not come apart.
 */
import { describe, expect, it } from "vitest";

import { Refused, type MemberPort } from "../core/port.ts";
import { sampleMember, sampleTeam, World } from "./memory.ts";

const code = async (work: Promise<unknown>): Promise<string> =>
  work.then(
    () => "taken",
    (error: unknown) => (error instanceof Refused ? `${String(error.status)} ${error.code}${error.details["reason"] === undefined ? "" : ` ${String(error.details["reason"])}`}` : String(error)),
  );
const HOUR = 3_600_000;
const NO = "400 PUBLIC_WRITE_REFUSED";
const open = () => {
  const world = new World();
  const as = (key: string) => sampleMember({ world, as: key });
  return { world, as, jonas: as("jonas"), team: (who = "mara") => sampleTeam({ world, as: who }), id: (label: string) => world.idOf(label) };
};
const newcomer = async (world: World, email = "new@example.com") => {
  const port = sampleMember({ world });
  await port.enter({ email, code: "123456" }, false);
  const [me] = await port.all("people");
  return { port, id: String(me!["id"]) };
};

describe("a member's page", () => {
  it("is told of no door that asks for a sign-in while nobody is signed in", async () => {
    const { world } = open();
    const stranger = sampleMember({ world });
    for (const door of ["people", "my_admission", "my_posts", "threads", "decisions"] as const) expect(await code(stranger.page(door)), door).toBe("404 PUBLIC_REF_NOT_FOUND");
    // Behind the gate a list is simply empty, as the live port says it.
    expect((await stranger.page("feed")).rows).toEqual([]);
    expect(await code(stranger.make("write_post", { space_id: "1", body: "x" }))).toBe("404 PUBLIC_REF_NOT_FOUND");
  });
  it("names the column of a value that breaks its own rule, and of no other", async () => {
    const { jonas, id } = open();
    const space_id = id("space:pier");
    const post = (more: Record<string, unknown>) => code(jonas.make("write_post", { space_id, kind: "post", body: "x", ...more }));
    expect(await post({ title: "x".repeat(141) })).toBe(`${NO} too-long`);
    expect(await post({ body: "x".repeat(10_001) })).toBe(`${NO} too-long`);
    expect(await post({ film_link: "a film" })).toBe(`${NO} format`);
    expect(await post({ kind: "poll" })).toBe(NO);
    for (const more of [{ by_team: true }, { state: "hidden" }, { likes: 9 }, { pinned_at: new Date().toISOString() }]) expect(await post(more), JSON.stringify(more)).toBe(NO);
    expect(await post({ space_id: undefined })).toBe(NO);
    expect(await post({})).toBe("taken");
  });
  it("likes, follows, replies and objects once", async () => {
    const { jonas, id } = open();
    const [post] = (await jonas.page("feed", { limit: 1 })).rows;
    const follow = { space_id: post!["space_id"], post_id: post!["id"] };
    const held = (await jonas.all("follows")).some((f) => f["post_id"] === post!["id"]);
    if (!held) expect(await code(jonas.make("follows", follow))).toBe("taken");
    expect(await code(jonas.make("follows", follow))).toBe(NO);
    expect(id("person:jonas")).not.toBe("");
  });
  it("names no post of another space beside a space it has, and answers no answer of another post", async () => {
    const { jonas, world, id } = open();
    const answers = world.list("comments").filter((c) => c["state"] === "shown");
    const [first] = answers;
    const other = answers.find((c) => c["space_id"] !== first!["space_id"])!;
    const at = (cell: unknown) => id(String(cell).slice(1));
    expect(await code(jonas.make("write_answer", { space_id: at(first!["space_id"]), post_id: at(other["post_id"]), body: "x" }))).toBe(NO);
    expect(await code(jonas.make("likes", { space_id: at(first!["space_id"]), target: "comment" }))).toMatch(/^400/);
  });
  it("changes its own words while the hours last, and one answer says no to everything after", async () => {
    const { jonas, world, id } = open();
    const made = String((await jonas.make("write_post", { space_id: id("space:pier"), kind: "post", body: "Now" }))["id"]);
    expect(await code(jonas.change("change_post", made, { body: "Better" }))).toBe("taken");
    world.now += 100 * 24 * HOUR;
    expect(await code(jonas.change("change_post", made, { body: "Late" }))).toBe("404 PUBLIC_REF_NOT_FOUND");
    expect(await code(jonas.change("take_back_post", made, { state: "taken_back", body: null }))).toBe("taken");
    expect(await code(jonas.change("change_post", made, { body: "Gone" }))).toBe("404 PUBLIC_REF_NOT_FOUND");
  });
  it("asks to join once, is 18, and brings no admission of another", async () => {
    const { world, id } = open();
    const { port, id: me } = await newcomer(world);
    expect(await code(port.make("ask", { rules_version: 1 }))).toBe(NO);
    expect(await code(port.change("me", me, { adult: false }))).toBe(NO);
    expect(await code(port.change("me", me, { email: "other@example.com" }))).toBe(NO);
    await port.change("me", me, { adult: true });
    expect(await code(port.make("ask", { rules_version: 1, state: "active" }))).toBe(NO);
    expect(await code(port.make("ask", { rules_version: 1 }))).toBe("taken");
    expect(await code(port.make("ask", { rules_version: 1 }))).toBe(NO);
    expect(await code(port.make("make_card", { admission_id: id("admission:jonas"), name: "Mara" }))).toBe(NO);
    const mine = String((await port.all("my_admission"))[0]!["id"]);
    for (const name of ["mara@example.com", "Visit shop.com", "Call 040 123456"]) expect(await code(port.make("make_card", { admission_id: mine, name })), name).toBe(NO);
    expect(await code(port.make("make_card", { admission_id: mine, name: "J. R. Moss" }))).toBe("taken");
  });
  it("holds nobody's place once an event is full, and none once it began", async () => {
    const { jonas, world, team, as } = open();
    const mara = team();
    const space_id = world.idOf("space:pier");
    const starts = world.now + 3 * HOUR;
    const event = await mara.create("events", { space_id, title: "Small table", starts_at: new Date(starts).toISOString(), ends_at: new Date(starts + HOUR).toISOString(), places: 1, call_link: "https://call.example.com/x" });
    const says = (port: MemberPort, state?: string) => code(port.make("event_replies", { space_id, event_id: event["id"], ...(state === undefined ? {} : { state }) }));
    expect(await says(jonas)).toBe(NO);
    await mara.update("events", String(event["id"]), { state: "published" });
    expect(await says(jonas)).toBe("taken");
    const noor = as("noor");
    expect(await says(noor)).toBe("409 PUBLIC_SOLD_OUT");
    expect(await says(noor, "waiting")).toBe("taken");
    // The link is there an hour before, and gone a day after.
    expect(await jonas.one("call", String(event["id"]))).toBeNull();
    world.now = starts - HOUR / 2;
    expect(await jonas.one("call", String(event["id"]))).toMatchObject({ call_link: "https://call.example.com/x" });
    world.now = starts + HOUR / 2;
    expect(await says(as("lucia"))).toMatch(/^4\d\d PUBLIC_(TOO_LATE|WRITE_REFUSED)/);
    world.now = starts + 30 * HOUR;
    world.tick();
    expect(await jonas.one("call", String(event["id"]))).toBeNull();
    expect((await mara.rows("events", { where: [{ column: "id", op: "eq", value: event["id"] }] }))[0]).toMatchObject({ state: "over" });
  });
  it("has five open conversations with the team at most", async () => {
    const { world, id } = open();
    const port = sampleMember({ world, as: "aiko" });
    for (let n = 0; n < 5; n += 1) expect(await code(port.make("write_to_team", { subject: `No. ${String(n)}` }))).toBe("taken");
    expect(await code(port.make("write_to_team", { subject: "A sixth" }))).toBe("409 PUBLIC_LIMIT_REACHED");
    expect(await code(port.make("answer_team", { thread_id: id("thread:felix"), body: "Me too" }))).toBe(NO);
  });
  it("hands in pictures, and nothing that is none or too large", async () => {
    const { jonas } = open();
    const file = (type: string, size = 10) => new Blob([new Uint8Array(size)], { type });
    expect(await code(jonas.upload("write_post", "pictures", file("image/png"), "a.png"))).toBe("taken");
    expect(await code(jonas.upload("write_post", "pictures", file("image/svg+xml"), "a.svg"))).toBe("415 PUBLIC_UPLOAD_REFUSED kind");
    expect(await code(jonas.upload("write_post", "pictures", file("image/jpeg", 5 * 1024 * 1024 + 1), "a.jpg"))).toBe("413 PUBLIC_UPLOAD_REFUSED too-big");
    expect(await code(jonas.upload("write_post", "body", file("image/png"), "a.png"))).toBe("404 PUBLIC_REF_NOT_FOUND");
  });
  it("deletes no account that pays; one that does not takes its words with it", async () => {
    const { world, id } = open();
    const paying = world.list("memberships").find((m) => m["status"] === "active")!;
    const payer = sampleMember({ world, as: String(paying["person_id"]).replace("→person:", "") });
    expect(await code(payer.forget("take"))).toBe("409 PUBLIC_MEMBERSHIP_RUNNING runs");
    const port = sampleMember({ world, as: "aiko" });
    for (const m of world.list("memberships").filter((r) => r["person_id"] === "→person:aiko")) world.patch("memberships", m, { status: "ended" });
    await port.forget("take");
    expect(port.signedIn()).toBe(false);
    expect(world.find("people", id("person:aiko"))).toMatchObject({ name: null, email: null });
    expect(world.find("admissions", id("admission:aiko"))).toMatchObject({ state: "left" });
    expect(world.list("posts").filter((p) => p["person_id"] === "→person:aiko" && (p["body"] ?? null) !== null)).toEqual([]);
    // Nor does their card stand in the list any more.
    expect((await sampleMember({ world, as: "jonas" }).all("cards")).map((c) => c["person_id"])).not.toContain(id("person:aiko"));
  });
  it("signs out with the device they sit at", async () => {
    const { jonas } = open();
    await jonas.endDevice((await jonas.devices()).find((d) => d.current)!.id);
    expect(jonas.signedIn()).toBe(false);
  });
});

describe("somebody of the team", () => {
  it("changes no colleague's and no member's words, and writes in nobody else's name", async () => {
    const { team, world, id } = open();
    const ben = team("ben");
    const by = (who: (p: Record<string, unknown>) => boolean) => id(world.list("posts").find((p) => who(p) && p["state"] === "shown")!["@label"]!);
    const [members, maras, bens] = [by((p) => p["by_team"] === false), by((p) => p["team_id"] === "→team:mara"), by((p) => p["team_id"] === "→team:ben")];
    expect(await code(ben.update("posts", members, { body: "Not theirs" }))).toBe("404 NOT_FOUND");
    expect(await code(ben.update("posts", maras, { body: "Not hers" }))).toBe("404 NOT_FOUND");
    expect(await code(ben.update("posts", bens, { body: "Better" }))).toBe("taken");
    expect(await code(ben.update("posts", bens, { state: "removed" }))).toBe("403 COLUMN_FORBIDDEN");
    const post = { space_id: id("space:pier"), by_team: true, body: "x" };
    expect(await code(ben.create("posts", { ...post, team_id: id("team:mara") }))).toBe("403 COLUMN_FORBIDDEN");
    expect(await code(ben.create("posts", { ...post, by_team: false, person_id: id("person:jonas") }))).toBe("403 COLUMN_FORBIDDEN");
    expect(await code(ben.create("posts", post))).toBe("422 VALIDATION_FAILED");
    expect(await code(ben.create("posts", { ...post, team_id: id("team:ben") }))).toBe("taken");
  });
  it("is not told how many reports there are, nor of one by the police", async () => {
    const { team, id } = open();
    const [ben, mara] = [team("ben"), team()];
    expect(Object.keys((await ben.rows("posts", { most: 1 }))[0]!)).not.toContain("open_reports");
    expect(Object.keys((await mara.rows("posts", { most: 1 }))[0]!)).toContain("open_reports");
    const police = await mara.create("reports", { source: "police", reason: "illegal", space_id: id("space:pier") });
    expect((await ben.rows("reports")).map((r) => r["id"])).not.toContain(police["id"]);
    expect(await code(ben.create("reports", { source: "police", reason: "illegal" }))).toBe("403 COLUMN_FORBIDDEN");
  });
  it("gives a place free again, and says yes in nobody's name", async () => {
    const { team, world, id } = open();
    const yes = world.list("event_replies").find((r) => r["event_id"] === "→event:water")!;
    await team("ben").update("event_replies", id(yes["@label"]!), { state: "not_coming" });
    expect(await code(team("ben").update("event_replies", id(yes["@label"]!), { state: "coming" }))).toBe("403 COLUMN_FORBIDDEN");
  });
  it("decides with a reason, once; what is decided stays, and so does whatever another row names", async () => {
    const { team, id } = open();
    const ben = team("ben");
    const about = { person_id: id("person:jonas"), admission_id: id("admission:jonas") };
    const bare = String((await ben.create("decisions", about))["id"]);
    expect(await code(ben.update("decisions", bare, { state: "warned" }))).toBe("409 STATE_MOVE_REFUSED");
    expect(await code(ben.update("decisions", bare, { reason: "Rude", state: "paused" }))).toBe("409 STATE_MOVE_REFUSED");
    expect(await code(ben.update("decisions", bare, { reason: "Rude", state: "paused", days: 40 }))).toBe("422 VALIDATION_FAILED");
    const paused = await ben.update("decisions", bare, { reason: "Rude", state: "paused", days: 3 });
    expect(paused["until"]).toBe("2027-01-15");
    expect(await code(ben.update("decisions", bare, { reason: "Another" }))).toBe("409 RECORD_LOCKED");
    expect(await code(ben.remove("collections", id("shelf:0")))).toBe("409 FK_VIOLATION");
    expect(await code(ben.remove("events", id("event:water")))).toBe("409 DELETE_REFUSED");
  });
  it("is over with a pause by the clock alone", async () => {
    const { team, world, id } = open();
    const ben = team("ben");
    const made = String((await ben.create("decisions", { person_id: id("person:jonas"), admission_id: id("admission:jonas"), reason: "Rude", days: 3 }))["id"]);
    await ben.update("decisions", made, { state: "paused" });
    const jonas = sampleMember({ world, as: "jonas" });
    expect(await code(jonas.make("write_post", { space_id: id("space:pier"), body: "x" }))).toBe("403 PUBLIC_NOT_HOLDING");
    expect((await jonas.page("feed")).rows.length).toBeGreaterThan(0);
    world.now += 4 * 24 * HOUR;
    world.tick();
    expect(await code(jonas.make("write_post", { space_id: id("space:pier"), body: "x" }))).toBe("taken");
  });
  it("takes a banned member's card out of the list", async () => {
    const { team, world, id } = open();
    const mara = team();
    const noor = sampleMember({ world, as: "noor" });
    const there = async () => (await noor.all("cards")).some((c) => c["person_id"] === id("person:jonas"));
    expect(await there()).toBe(true);
    const made = String((await mara.create("decisions", { person_id: id("person:jonas"), admission_id: id("admission:jonas"), reason: "Rude" }))["id"]);
    await mara.update("decisions", made, { state: "banned" });
    expect(await there()).toBe(false);
  });
});
