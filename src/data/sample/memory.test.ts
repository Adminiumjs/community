/** The sample in the browser keeps the same gate as Adminium: a page built on it shows no more than it would there. */
import { describe, expect, it } from "vitest";

import { readMe, readSpaces } from "../core/community.ts";
import { sampleMember, sampleTeam, World } from "./memory.ts";
import { link } from "./worked.ts";

const world = new World();
const insideOf = async (as: string | null) => {
  const port = sampleMember({ world, as });
  const spaces = await port.all("inside").catch(() => []);
  const seen = new Set(spaces.map((s) => String(s["id"])));
  for (const door of ["feed", "events", "collections", "library_items"] as const) for (const row of await port.all(door).catch(() => [])) expect(seen.has(String(row["space_id"])), `${String(as)}: ${door}`).toBe(true);
  return spaces.map((s) => String(s["name"])).sort();
};

describe("Pencil Harbour in memory", () => {
  it("a visitor and somebody who waits are in no space", async () => {
    expect(await insideOf(null)).toEqual([]);
    expect(await insideOf("malte")).toEqual([]);
  });
  it("somebody banned is in no space, and still reads why", async () => {
    expect(await insideOf("viktor")).toEqual([]);
    expect((await sampleMember({ world, as: "viktor" }).all("decisions")).map((d) => d["state"])).toContain("banned");
  });
  it("a paying member has more than somebody with nothing, and lacks what another level opens", async () => {
    const [mine, theirs] = [await insideOf("jonas"), await insideOf("lucia")];
    expect(theirs.length).toBeGreaterThan(0);
    expect(mine.length).toBeGreaterThan(theirs.length);
    expect(theirs.every((name) => mine.includes(name))).toBe(true);
    const port = sampleMember({ world, as: "jonas" });
    const spaces = await readSpaces(port, await readMe(port));
    expect(spaces.filter((s) => s.lacks !== null).map((s) => s.name)).toEqual(["Studio Rounds"]);
  });
  it("a door refuses what the manifest does not let anybody write", async () => {
    const port = sampleMember({ world: new World(), as: "jonas" });
    await expect(port.make("write_post", { space_id: "1", body: "x", by_team: true })).rejects.toThrow();
  });
  it("what somebody writes stands in the space they wrote it in, and can be answered and liked", async () => {
    const port = sampleMember({ world: new World(), as: "jonas" });
    const [space] = (await port.all("inside")).filter((s) => s["post_door"] === "in" && s["comment_door"] === "in");
    const { id } = await port.make("write_post", { space_id: space!["id"], kind: "post", title: "Mine", body: "Two words" });
    const mine = await port.one("one_post", String(id));
    expect(mine).toMatchObject({ space_id: space!["id"], title: "Mine", edited_at: mine!["created_at"] });
    await port.make("write_answer", { space_id: space!["id"], post_id: id, body: "And a third" });
    await port.make("likes", { space_id: space!["id"], target: "post", post_id: id });
    expect(await port.one("one_post", String(id))).toMatchObject({ comments: 1, likes: 1 });
    expect((await port.page("comments", { where: { post_id: String(id) } })).rows.map((r) => r["body"])).toEqual(["And a third"]);
  });
  it("answers are there only with a post one may read", async () => {
    for (const as of ["jonas", "lucia"]) {
      const port = sampleMember({ world, as });
      const posts = new Set((await port.all("feed")).map((p) => String(p["id"])));
      const answers = await port.all("comments");
      expect(answers.length).toBeGreaterThan(0);
      expect(answers.every((a) => posts.has(String(a["post_id"])))).toBe(true);
    }
    await expect(sampleMember({ world }).all("comments").then((r) => r.length)).resolves.toBe(0);
  });
  it("pinned posts and helpers, only of one's own spaces, and a helper by the card alone", async () => {
    const jonas = sampleMember({ world, as: "jonas" });
    const mine = new Set((await jonas.all("inside")).map((s) => s["id"]));
    const pinned = await jonas.all("pinned");
    expect(pinned.length).toBeGreaterThan(0);
    expect(pinned.every((p) => p["pinned_at"] !== null && mine.has(p["space_id"]))).toBe(true);
    const helpers = await jonas.all("helpers");
    const cards = new Set((await jonas.all("cards")).map((c) => c["id"]));
    expect(helpers.length).toBeGreaterThan(0);
    for (const h of helpers) {
      expect(Object.keys(h).sort()).toEqual(["id", "profile_id", "role", "space_id"]);
      expect(h["role"] === "helper" && mine.has(h["space_id"]) && cards.has(h["profile_id"])).toBe(true);
    }
  });
  it("lets somebody in by an invitation, however they type its code, and takes no code that is none", async () => {
    const joins = async (email: string, invitation_code: string) => {
      const port = sampleMember();
      await port.enter({ email, code: "123456" }, false);
      await port.change("me", String((await port.all("people"))[0]!["id"]), { adult: true });
      return { port, asked: port.make("ask", { rules_version: 1, invitation_code }) };
    };
    const wrong = await joins("a@example.com", "NOSUCHCODE");
    await expect(wrong.asked).rejects.toMatchObject({ status: 400, details: { column: "invitation_code" } });
    expect(await wrong.port.all("my_admission")).toEqual([]);
    const right = await joins("b@example.com", "ferry-draws ");
    await right.asked;
    expect((await right.port.all("my_admission"))[0]).toMatchObject({ state: "active" });
  });
  it("tells its own story: free days paid nothing, and one level is young enough to be sent back", () => {
    const world = sampleMember().world;
    const of = (id: string) => world.list("membership_periods").filter((p) => p["person_id"] === link(`person:${id}`)).map((p) => [p["kind"], p["starts_on"]]);
    expect(of("elif")).toEqual([["trial", "2027-01-12"]]);
    expect(of("noor")).toEqual([["period", "2027-01-06"]]);
  });
  it("finds words, and hands out a calendar link that ends when it is stopped", async () => {
    const port = sampleMember({ world, as: "jonas" });
    const found = (await port.page("feed", { search: "HARBOUR", limit: 50 })).rows;
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((r) => `${String(r["title"])} ${String(r["body"])}`.toLowerCase().includes("harbour"))).toBe(true);
    const link = await port.calendar.link();
    expect(await port.calendar.link()).toBe(link);
    expect(await port.calendar.renew()).not.toBe(link);
    await expect(sampleMember({ world }).calendar.link()).rejects.toThrow();
  });
  it("takes a photo as large as a phone makes them, whole", async () => {
    const photo = new Uint8Array(3_000_001).map((_, i) => i % 251);
    const url = await sampleMember({ world, as: "jonas" }).upload("write_post", "pictures", new Blob([photo], { type: "image/jpeg" }), "a.jpg");
    expect(url.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(Buffer.from(url.split(",")[1]!, "base64").equals(Buffer.from(photo))).toBe(true);
  });
  it("nobody names a row they are not shown: a person, a hidden post, a card, a decision about somebody else", async () => {
    const at = new World();
    const lucia = sampleMember({ world: at, as: "lucia" });
    const mine = new Set((await lucia.all("inside")).map((s) => s["id"]));
    const shut = at.list("posts").map((p) => at.open("posts", p)).find((p) => p["state"] === "shown" && !mine.has(p["space_id"]))!;
    const hidden = at.list("posts").map((p) => at.open("posts", p)).find((p) => p["state"] !== "shown")!;
    const theirs = at.list("decisions").map((d) => at.open("decisions", d)).find((d) => d["person_id"] !== at.idOf("person:lucia"))!;
    const goneCard = at.list("profiles").map((c) => at.open("profiles", c)).find((c) => c["person_id"] === at.idOf("person:viktor"))!;
    await expect(lucia.make("follows", { space_id: shut["space_id"], post_id: shut["id"] })).rejects.toMatchObject({ status: 400 });
    await expect(lucia.make("follows", { space_id: hidden["space_id"], post_id: hidden["id"] })).rejects.toMatchObject({ status: 400 });
    await expect(lucia.make("object", { target: "decision", decision_id: theirs["id"], text: "Not mine" })).rejects.toMatchObject({ status: 400 });
    await expect(lucia.make("hidden_people", { profile_id: goneCard["id"] })).rejects.toMatchObject({ status: 400 });
    const [space] = [...mine];
    await expect(lucia.make("write_post", { space_id: space, body: "@Viktor" }, { mentions: [{ space_id: space, profile_id: goneCard["id"] }] })).rejects.toMatchObject({ status: 400 });
  });
  it("a community on its first evening has no row, and the sample comes and goes without what somebody made", async () => {
    const port = sampleTeam({ world: new World({ empty: true }) });
    expect(await port.sample()).toEqual({ loaded: false });
    expect(await port.rows("spaces")).toEqual([]);
    const mine = await port.create("spaces", { name: "Mine", kind: "talk", access: "all" });
    await port.setSample(true);
    expect(await port.sample()).toEqual({ loaded: true });
    expect((await port.rows("spaces")).length).toBeGreaterThan(5);
    await port.setSample(false);
    expect((await port.rows("spaces")).map((s) => s["id"])).toEqual([mine["id"]]);
  });
  it("a dearer price is put to the member, by the owner alone; membership and money end as Adminium says", async () => {
    const w = new World();
    const [owner, ben] = [sampleTeam({ world: w }), sampleTeam({ world: w, as: "ben" })];
    const [held] = await owner.rows("memberships", { where: [{ column: "status", op: "eq", value: "active" }] });
    const id = String(held!["id"]);
    await expect(owner.act(id, { action: "move-price" })).rejects.toThrow();
    await owner.update("levels", String(held!["level_id"]), { price: 99 });
    await expect(ben.act(id, { action: "move-price" })).rejects.toThrow();
    expect(await owner.act(id, { action: "move-price" })).toEqual({ offered: true, refunded: null });
    expect(await owner.money(id)).toMatchObject({ priceConsent: true, priceOffer: { amount: 99, accepted: false } });
    expect(await ben.act(id, { action: "cancel" })).toEqual({ offered: false, refunded: null });
    expect(await ben.money(id)).toMatchObject({ status: "cancelling", actions: ["undo-cancel"] });
    expect([await ben.readiness(), (await owner.readiness())?.selling]).toEqual([null, true]);
  });
  it("the team's side shows a drawing and a picture just handed in, and gives codes and numbers as Adminium does", async () => {
    const port = sampleTeam({ world: new World(), pictures: { "av-mara": "/av-mara.jpg" } });
    const cards = await port.rows("team");
    expect(cards.map((c) => c["user_id"])).toEqual(["mara", "ben"]);
    expect(await port.file(String(cards[0]!["picture"]))).toBe("/av-mara.jpg");
    const kept = await port.upload("team", "picture", new Blob(["x"], { type: "image/png" }), "x.png");
    expect(await port.file(kept)).toBe(kept);
    await expect(port.file("#nobody")).rejects.toThrow();
    const codes = [await port.create("invitations", { label: "One" }), await port.create("invitations", { label: "Two" })].map((i) => String(i["code"]));
    expect(codes.every((c) => /^[A-Z2-9]{10}$/.test(c)) && codes[0] !== codes[1], codes.join()).toBe(true);
    expect((await port.create("house_rules", { body: "Be kind." }))["version"]).toBe(2);
    const [viktor] = await port.rows("memberships", { where: [{ column: "email", op: "eq", value: "viktor@example.com" }] });
    expect((await port.money(String(viktor!["id"])))!.unused).toBe(9.81);
  });
  it("a long list comes page by page, with how many there are, narrowed by a word or an empty cell", async () => {
    const port = sampleTeam({ world: new World() });
    const all = await port.rows("people", { order: "posts_made.desc,id.asc" });
    const [first, second] = [await port.page("people", { order: "posts_made.desc,id.asc", limit: 10 }), await port.page("people", { order: "posts_made.desc,id.asc", limit: 10, offset: 10 })];
    expect([...first.rows, ...second.rows]).toEqual(all.slice(0, 20));
    expect(first.total).toBe(all.length);
    const posts = all.map((p) => Number(p["posts_made"]));
    expect(posts).toEqual([...posts].sort((a, b) => b - a));
    const jonas = { any: [{ column: "name", op: "ilike" as const, value: "%JONAS%" }, { column: "email", op: "ilike" as const, value: "jonas@%" }] };
    expect((await port.page("people", jonas)).rows.map((p) => p["email"])).toEqual(["jonas@example.com"]);
    expect((await port.page("people", { where: [{ column: "email", op: "ilike", value: "jonas" }] })).total).toBe(0);
    const [seen, not] = [await port.page("memberships", { where: [{ column: "ends_at", op: "is_null" }] }), await port.page("memberships", { where: [{ column: "ends_at", op: "not_null" }] })];
    expect(seen.total + not.total).toBe((await port.rows("memberships")).length);
    expect(not.total).toBeGreaterThan(0);
  });
  it("a decision moves what it is about, an admission moves by nothing else, and it says who decided", async () => {
    const w = new World();
    const [mara, ben] = [sampleTeam({ world: w }), sampleTeam({ world: w, as: "ben" })];
    const jonas = w.idOf("admission:jonas");
    const state = async () => (await mara.rows("admissions", { where: [{ column: "id", op: "eq", value: jonas }] }))[0]!["state"];
    for (const to of ["paused", "banned", "refused"]) {
      await expect(mara.update("admissions", jonas, { state: to })).rejects.toMatchObject({ status: 409 });
      // The first two are no words of his at all.
      await expect(ben.update("admissions", jonas, { state: to })).rejects.toMatchObject({ status: to === "refused" ? 409 : 403 });
    }
    const draft = await ben.create("decisions", { person_id: w.idOf("person:jonas"), admission_id: jonas, days: 3 });
    await expect(ben.update("decisions", String(draft["id"]), { state: "paused" })).rejects.toMatchObject({ status: 409 });
    expect(await ben.update("decisions", String(draft["id"]), { state: "paused", reason: "Rude twice" })).toMatchObject({ state: "paused", by_user: "ben" });
    expect(await state()).toBe("paused");
    await expect(mara.update("decisions", String(draft["id"]), { reason: "Something else" })).rejects.toMatchObject({ status: 409 });
    await expect(mara.update("admissions", jonas, { state: "active" })).rejects.toMatchObject({ status: 409 });
    const back = await mara.create("decisions", { person_id: w.idOf("person:jonas"), admission_id: jonas, reason: "Said sorry" });
    expect(await mara.update("decisions", String(back["id"]), { state: "lifted" })).toMatchObject({ by_user: "mara" });
    expect(await state()).toBe("active");
    const [post] = await mara.rows("posts", { where: [{ column: "state", op: "eq", value: "shown" }, { column: "by_team", op: "eq", value: false }], most: 1 });
    expect(await ben.create("hides", { space_id: post!["space_id"], target: "post", post_id: post!["id"], reason: "Advertising" })).toMatchObject({ by_user: "ben" });
    expect((await mara.rows("posts", { where: [{ column: "id", op: "eq", value: post!["id"] }] }))[0]!["state"]).toBe("hidden");
  });
  it("a report has its day, or its hours, and a state somebody saw no longer is refused", async () => {
    const w = new World();
    const mara = sampleTeam({ world: w });
    const made = async (values: Record<string, unknown>) => mara.create("reports", values);
    const after = (r: Record<string, unknown>, column: string) => (Date.parse(String(r[column])) - w.now) / 3_600_000;
    const usual = await made({ source: "outside", reason: "copyright", link: "https://example.com/1" });
    expect(after(usual, "due_other")).toBeGreaterThan(7 * 24);
    expect(after(usual, "due_other")).toBeLessThan(8 * 24);
    expect(usual).toMatchObject({ due_other: expect.stringMatching(/T22:59:00/) as string });
    expect(after(await made({ source: "outside", reason: "intimate", link: "https://example.com/2" }), "due_intimate")).toBe(48);
    expect(after(await made({ source: "police", reason: "illegal" }), "due_police")).toBe(1);
    await mara.update("reports", String(usual["id"]), { state: "decided" }, "open");
    await expect(mara.update("reports", String(usual["id"]), { state: "decided" }, "open")).rejects.toMatchObject({ status: 409 });
  });
  it("a no is taken back only by whoever saw it, and leaves nothing behind", async () => {
    const w = new World();
    const ben = sampleTeam({ world: w, as: "ben" });
    const [asked] = await ben.rows("admissions", { where: [{ column: "state", op: "eq", value: "applied" }] });
    const id = String(asked!["id"]);
    await ben.update("admissions", id, { state: "refused", refusal_note: "We are full" });
    await expect(ben.update("admissions", id, { state: "applied" })).rejects.toMatchObject({ status: 409 });
    expect(await ben.update("admissions", id, { state: "applied" }, "refused")).toMatchObject({ state: "applied", refused_at: null, refusal_note: null });
    expect(await ben.update("admissions", id, { state: "active" })).toMatchObject({ state: "active" });
  });
  it("four people wrote to the team: two wait, two have their answer", async () => {
    const threads = await sampleTeam({ world }).rows("threads", { order: "created_at.desc" });
    expect(threads.map((t) => t["state"])).toEqual(["open", "open", "answered", "answered"]);
  });
  it("the desk pauses, changes and marks as paid what Adminium would let it", async () => {
    const w = new World();
    const ben = sampleTeam({ world: w, as: "ben" });
    const [held] = await ben.rows("memberships", { where: [{ column: "status", op: "eq", value: "active" }] });
    const id = String(held!["id"]);
    const money = async () => (await ben.money(id))!;
    expect((await money()).actions).toEqual(["cancel", "pause", "change"]);
    expect((await money()).plans.map((p) => p.id)).not.toContain(held!["level_id"]);
    await ben.act(id, { action: "pause" });
    expect((await money()).actions).toEqual(["cancel", "resume", "change"]);
    await ben.act(id, { action: "resume" });
    const [plan] = (await money()).plans;
    await ben.act(id, { action: "change", plan: plan!.id });
    expect((await ben.rows("memberships", { where: [{ column: "id", op: "eq", value: id }] }))[0]!["next_level_id"]).toBe(plan!.id);
    await expect(ben.act(id, { action: "change", plan: "none" })).rejects.toThrow();
    await expect(ben.act(id, { action: "desk-payment", periodId: "1" })).rejects.toThrow();
    w.patch("memberships", w.find("memberships", id)!, { way: "link", status: "past_due" });
    const due = w.insert("membership_periods", { membership_id: id, level_id: held!["level_id"], kind: "period", starts_on: "2027-01-10", ends_on: "2027-02-10", amount: 19, due: 19, state: "due" });
    expect((await money()).due).toEqual({ periodId: w.idOf(due["@label"]!), amount: 19 });
    await ben.act(id, { action: "desk-payment", periodId: w.idOf(due["@label"]!), way: "bank-transfer", reference: null, key: "a-key-of-mine" });
    expect(await money()).toMatchObject({ due: null, status: "active" });
  });
});
