/**
 * WHAT SOMEBODY OF THE TEAM MAY, tried with their own sign-in and never the owner's: against prices, money and the police's
 * reports, against a member's words, and against a colleague's card, words and name.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { ENGINES } from "../testing/contract-harness.ts";
import { communityOn, DAY, HOUR, why, type Person, type Row, type Staff } from "../testing/community.ts";

describe.skipIf(why !== null)(`what the team may${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "team");
      let [ben, cleo]: Staff[] = [];
      let member: Person;
      const row: Record<"level" | "bensCard" | "cleosCard" | "membersPost" | "membersAnswer" | "police" | "report", Row> = {} as never;
      let open = "";
      const tried = async (who: Staff, method: "GET" | "POST" | "PATCH" | "DELETE", table: string, id: unknown, values?: Row) => (await who.caller.send(method, `${at.url(table)}${id === null ? "" : `/${String(id)}`}`, values === undefined ? undefined : { values })).status;
      const refused = async (who: Staff, method: "GET" | "POST" | "PATCH" | "DELETE", table: string, id: unknown, values?: Row) => expect(await tried(who, method, table, id, values), `${method} ${table} ${JSON.stringify(values ?? null)}`).toBeGreaterThanOrEqual(400);

      beforeAll(async () => {
        open = await at.space("Open");
        row.level = await at.level("Harbour");
        [ben, cleo] = [await at.hire("ben"), await at.hire("cleo")];
        row.bensCard = await at.make("team", { name: "Ben", user_id: ben.id });
        row.cleosCard = await at.make("team", { name: "Cleo", user_id: cleo.id });
        member = await at.member("member", row.level);
        row.membersPost = (await at.write(member, "write_post", { space_id: open, kind: "question", title: "Ink?", body: "A member's words" })).body.data;
        row.membersAnswer = (await at.write(member, "write_answer", { space_id: open, post_id: row.membersPost["id"], body: "A member's answer" })).body.data;
        row.report = (await at.write(member, "report", { space_id: open, target: "comment", comment_id: row.membersAnswer["id"], reason: "rude" })).body.data;
        row.police = await at.make("reports", { source: "police", reason: "illegal", note: "Case 12", space_id: open, target: "post", post_id: row.membersPost["id"] });
      }, 900_000);

      it("runs the spaces, the events, the library and the people at the door", async () => {
        const mine = { space_id: open, by_team: true, team_id: row.bensCard["id"] };
        const post = await at.make("posts", { ...mine, title: "Hello", body: "By Ben" }, ben!.caller);
        await at.set("posts", post["id"], { body: "By Ben, better", pinned_at: at.iso(at.now()) }, ben!.caller);
        await at.make("comments", { ...mine, post_id: row.membersPost["id"], body: "Try black" }, ben!.caller);
        const space = await at.make("spaces", { name: "New", kind: "talk" }, ben!.caller);
        await at.set("spaces", space["id"], { door: "in", access: "invited" }, ben!.caller);
        await at.make("space_people", { space_id: space["id"], person_id: member.id, role: "helper" }, ben!.caller);
        const event = await at.make("events", { space_id: open, title: "Evening", starts_at: at.iso(at.now() + DAY), ends_at: at.iso(at.now() + DAY + HOUR) }, ben!.caller);
        await at.set("events", event["id"], { state: "published" }, ben!.caller);
        const shelf = await at.make("collections", { space_id: open, title: "Shelf" }, ben!.caller);
        await at.make("library_items", { space_id: open, collection_id: shelf["id"], title: "A link", kind: "link", link: "https://example.com" }, ben!.caller);
      });
      it("lets somebody in by hand, or not, and moves nobody any other way", async () => {
        const [settings] = await at.rows("settings");
        // With nothing on sale: nobody pays before the yes.
        await at.set("settings", settings!["id"], { joining: "approval" });
        const [yes, no] = [await at.account("yes"), await at.account("no")];
        for (const p of [yes, no]) await at.asks(p);
        await at.set("admissions", (await at.admissionOf(yes))["id"], { state: "active" }, ben!.caller);
        await at.set("admissions", (await at.admissionOf(no))["id"], { state: "refused", refusal_note: "Not this time" }, ben!.caller);
        expect((await at.list(yes, "feed")).length).toBeGreaterThan(0);
        expect(await at.list(no, "feed")).toEqual([]);
        const admission = (await at.admissionOf(member))["id"];
        for (const state of ["banned", "paused", "left"]) await refused(ben!, "PATCH", "admissions", admission, { state });
        await refused(ben!, "PATCH", "admissions", (await at.admissionOf(no))["id"], { state: "active" });
        await refused(ben!, "PATCH", "admissions", admission, { let_in_at: null });
        await at.set("settings", settings!["id"], { joining: "open" });
      });
      it("changes no price, no setting, no copy of an offer, and sells nothing", async () => {
        await refused(ben!, "PATCH", "levels", row.level["id"], { price: "1.00" });
        await refused(ben!, "POST", "levels", null, { name: "Mine", price: "1.00", period: "month" });
        const [settings] = await at.rows("settings");
        await refused(ben!, "PATCH", "settings", settings!["id"], { joining: "open", email: "ben@example.com" });
        await refused(ben!, "POST", "level_spaces", null, { level_id: row.level["id"], space_id: open });
        await refused(ben!, "POST", "house_rules", null, { version: 9, body: "Mine" });
        for (const table of ["payments", "money_events", "withdrawal_notices", "hidden_people", "sign_ups"]) await refused(ben!, "GET", table, null);
      });
      it("sees a membership and may stop it from renewing; ending it or giving money back is the owner's", async () => {
        const [held] = await ben!.port.rows("memberships");
        await refused(ben!, "PATCH", "memberships", held!["id"], { status: "ended" });
        const money = (await ben!.port.money(String(held!["id"])))!;
        expect(money.priceOffer).toBeNull();
        expect(money.actions).not.toContain("move-price");
        await expect(ben!.port.act(money.id, { action: "move-price" })).rejects.toThrow();
        for (const input of [{ action: "cancel-now", refund: null }, { action: "cancel-now", refund: "19.00" }]) await expect(ben!.port.act(money.id, input)).rejects.toThrow();
        await ben!.port.act(money.id, { action: "cancel" });
        expect((await ben!.port.money(String(held!["id"])))!.status).toBe("cancelling");
      });
      it("does not hear who else has an account; the owner does, to make each their card", async () => {
        expect(await ben!.port.staff()).toEqual([]);
        const all = await at.owner.port.staff();
        expect(all.map((s) => s.id)).toEqual(expect.arrayContaining([ben!.id, cleo!.id]));
        expect(Object.keys(all[0]!).sort()).toEqual(["email", "id", "name"]);
      });
      it("does not hear how far the owner is with the legal texts and with selling; the owner does", async () => {
        expect(await ben!.port.readiness()).toBeNull();
        const ready = (await at.owner.port.readiness())!;
        expect(ready.selling).toBe(true);
        expect(ready.legal.find((k) => k.kind === "terms")).toEqual({ kind: "terms", published: false });
      });
      it("never changes a member's words, nor takes them for its own", async () => {
        await refused(ben!, "PATCH", "posts", row.membersPost["id"], { body: "Put in their mouth" });
        await refused(ben!, "PATCH", "comments", row.membersAnswer["id"], { body: "Put in their mouth" });
        await refused(ben!, "POST", "posts", null, { space_id: open, by_team: false, person_id: member.id, body: "As the member" });
        await refused(ben!, "POST", "posts", null, { space_id: open, by_team: true, team_id: row.bensCard["id"], person_id: member.id, body: "As both" });
        await refused(ben!, "DELETE", "posts", row.membersPost["id"]);
        // Hidden and removed is said by a row of its own, with a reason, never by writing the state.
        await refused(ben!, "PATCH", "posts", row.membersPost["id"], { state: "removed" });
        expect((await at.row("posts", row.membersPost["id"]))["body"]).toBe("A member's words");
      });
      it("nobody of the team changes a colleague's card or words, or writes in their name", async () => {
        const cleos = await at.make("posts", { space_id: open, by_team: true, team_id: row.cleosCard["id"], title: "By Cleo", body: "Cleo's words" }, cleo!.caller);
        await refused(ben!, "PATCH", "team", row.cleosCard["id"], { name: "Not Cleo" });
        await refused(ben!, "PATCH", "team", row.bensCard["id"], { user_id: cleo!.id });
        await refused(ben!, "PATCH", "posts", cleos["id"], { body: "Not Cleo's" });
        await refused(ben!, "POST", "posts", null, { space_id: open, by_team: true, team_id: row.cleosCard["id"], body: "As Cleo" });
        await refused(ben!, "POST", "comments", null, { space_id: open, post_id: cleos["id"], by_team: true, team_id: row.cleosCard["id"], body: "As Cleo" });
        await at.set("team", row.bensCard["id"], { about: "I look after the events." }, ben!.caller);
      });
      it("an order by the police is the owner's: not in a list, not by its number, not by what a post says of it", async () => {
        expect((await ben!.port.rows("reports")).map((r) => r["source"])).toEqual(["member"]);
        await refused(ben!, "GET", "reports", row.police["id"]);
        await refused(ben!, "PATCH", "reports", row.police["id"], { state: "decided" });
        await refused(ben!, "POST", "reports", null, { source: "police", reason: "illegal", space_id: open });
        const [post] = (await ben!.port.rows("posts")).filter((p) => p["id"] === String(row.membersPost["id"]));
        expect(Object.keys(post!)).not.toContain("open_reports");
      });
      it("decides about a report, once, and always with a reason", async () => {
        const [report] = await ben!.port.rows("reports");
        const admission = (await at.admissionOf(member))["id"];
        const about = { report_id: Number(report!["id"]), person_id: member.id, admission_id: admission, comment_id: row.membersAnswer["id"] };
        const bare = await at.make("decisions", about, ben!.caller);
        await refused(ben!, "PATCH", "decisions", bare["id"], { state: "removed" });
        await refused(ben!, "PATCH", "decisions", bare["id"], { reason: "Rude", state: "paused" });
        await at.set("decisions", bare["id"], { reason: "Rude", state: "removed" }, ben!.caller);
        expect((await at.row("comments", row.membersAnswer["id"]))["state"]).toBe("removed");
        await refused(ben!, "PATCH", "decisions", bare["id"], { reason: "Something else" });
        await refused(ben!, "PATCH", "decisions", bare["id"], { state: "put_back" });
        await refused(ben!, "DELETE", "decisions", bare["id"]);
        await at.set("reports", report!["id"], { state: "decided", acted: true }, ben!.caller);
        const paused = await at.decide(member, "paused", { days: 3 }, ben!.caller);
        expect(await at.row("admissions", admission)).toMatchObject({ state: "paused" });
        expect(paused["until"]).toBeTruthy();
        // The end of the pause comes by the clock.
        await at.later(at.now() + 4 * DAY);
        await new Promise((r) => setTimeout(r, 3000));
        const after = await at.make("decisions", { person_id: member.id, admission_id: admission, reason: "Looked again" }, ben!.caller);
        expect(after["state"]).toBe("draft");
      });
      it("gives nobody a role, and nobody theirs", async () => {
        for (const [method, path, body] of [["GET", "/api/v1/users", undefined], ["GET", "/api/v1/roles", undefined], ["POST", "/api/v1/users", { email: "x@example.com", name: "x", roleIds: [] }]] as const) expect((await ben!.caller.send(method, path, body)).status, path).toBeGreaterThanOrEqual(400);
      });
    });
});
