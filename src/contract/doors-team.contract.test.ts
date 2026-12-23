/**
 * WHAT SOMEBODY OF THE TEAM MAY, tried with their own sign-in and never the owner's: against prices, money and the police's
 * reports, against a member's words, and against a colleague's card, words and name.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { ENGINES, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, HOUR, MINUTE, why, type Person, type Row, type Staff } from "../testing/community.ts";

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
        // What the team remembers about somebody may be written about anybody.
        await at.set("admissions", admission, { staff_note: "Paid in cash at the fair" }, ben!.caller);
        await at.set("settings", settings!["id"], { joining: "open" });
      });
      it("takes a no back, saying what it saw, and lets them in after all", async () => {
        const late = await at.account("late");
        await at.set("settings", (await at.rows("settings"))[0]!["id"], { joining: "approval" });
        await at.asks(late);
        const id = String((await at.admissionOf(late))["id"]);
        await ben!.port.update("admissions", id, { state: "refused", refusal_note: "We are full" });
        expect((await at.row("admissions", id))["refused_at"]).toBeTruthy();
        await refused(ben!, "PATCH", "admissions", id, { state: "applied" });
        await ben!.port.update("admissions", id, { state: "applied" }, "refused");
        // Nothing of the no is left: what is kept for ninety days after one is not this row.
        expect(await at.row("admissions", id)).toMatchObject({ state: "applied", refused_at: null, refusal_note: null });
        await ben!.port.update("admissions", id, { state: "active" });
        expect((await at.list(late, "feed")).length).toBeGreaterThan(0);
        // Whoever is in is not put back in the line.
        for (const from of [undefined, "active", "refused"]) await expect(ben!.port.update("admissions", id, { state: "applied" }, from)).rejects.toBeTruthy();
        await at.set("settings", (await at.rows("settings"))[0]!["id"], { joining: "open" });
      });
      it("deletes an invited address somebody was mailed at", async () => {
        const invitation = await at.make("invitations", { label: "Old friends" }, ben!.caller);
        const invited = await ben!.port.create("invite_list", { email: `old.${engine}@community-members.dev`, name: "Old friend", basis: "asked", invitation_id: invitation["id"] });
        await ben!.port.update("invite_list", String(invited["id"]), { state: "sent" });
        const mail = async () => (await at.rows("outbox")).filter((m) => m["kind"] === "invited");
        await until(async () => ((await mail()).length > 0 ? true : undefined), "the invitation", 30_000, 500);
        await ben!.port.remove("invite_list", String(invited["id"]));
        expect((await at.rows("invite_list")).map((r) => r["id"])).not.toContain(invited["id"]);
        expect((await mail()).map((m) => m["invite_id"])).toEqual([null]);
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
      it("takes back what it wrote itself, and nothing else", async () => {
        const [bens, cleos] = [{ by_team: true, space_id: open, team_id: row.bensCard["id"] }, { by_team: true, space_id: open, team_id: row.cleosCard["id"] }];
        const post = await at.make("posts", { ...bens, title: "Too early", body: "Wrong day" }, ben!.caller);
        const answer = await at.make("comments", { ...bens, post_id: row.membersPost["id"], body: "Wrong ink" }, ben!.caller);
        const other = await at.make("posts", { ...cleos, title: "By Cleo", body: "Stays" }, cleo!.caller);
        for (const state of ["hidden", "removed"]) await refused(ben!, "PATCH", "posts", post["id"], { state });
        for (const [table, id] of [["posts", post["id"]], ["comments", answer["id"]]] as const) {
          await at.set(table, id, { state: "taken_back" }, ben!.caller);
          expect((await at.row(table, id))["state"]).toBe("taken_back");
          await refused(ben!, "PATCH", table, id, { state: "shown" });
        }
        for (const [table, id] of [["posts", other["id"]], ["posts", row.membersPost["id"]], ["comments", row.membersAnswer["id"]]] as const) await refused(ben!, "PATCH", table, id, { state: "taken_back" });
      });
      it("gives a place to whoever waits for one, and answers for nobody else", async () => {
        const starts = at.now() + 5 * DAY;
        const event = await at.make("events", { space_id: open, title: "Small table", places: 1, starts_at: at.iso(starts), ends_at: at.iso(starts + HOUR) }, ben!.caller);
        await at.set("events", event["id"], { state: "published" }, ben!.caller);
        const [first, waits] = [await at.member("first"), await at.member("waits")];
        const says = async (who: Person, state?: string) => at.write(who, "event_replies", { space_id: open, event_id: event["id"], ...(state === undefined ? {} : { state }) });
        const yes = (await says(first)).body.data;
        expect((await says(waits)).status).toBeGreaterThanOrEqual(400);
        const waiting = (await says(waits, "waiting")).body.data;
        expect(waiting["state"]).toBe("waiting");
        expect(await at.row("events", event["id"])).toMatchObject({ coming: 1, waiting: 1 });
        // No room yet, whoever asks for it.
        await refused(ben!, "PATCH", "event_replies", waiting["id"], { state: "coming" });
        await refused(ben!, "PATCH", "event_replies", waiting["id"], { person_id: member.id });
        await refused(ben!, "PATCH", "event_replies", waiting["id"], { said_by: "team" });
        await refused(ben!, "POST", "event_replies", null, { space_id: open, event_id: event["id"], person_id: member.id });
        await at.set("events", event["id"], { places: 2 }, ben!.caller);
        await at.set("event_replies", waiting["id"], { state: "coming" }, ben!.caller);
        expect(await at.row("events", event["id"])).toMatchObject({ coming: 2, waiting: 0 });
        await at.later(at.now() + 3 * MINUTE);
        await until(async () => ((await at.told(waits, "event_place")) === 1 ? true : undefined), "the e-mail about the place", 45_000, 1000);
        expect(await at.told(first, "event_place")).toBe(0);
        // Whoever says yes themself knows it.
        for (const state of ["not_coming", "coming"]) expect((await at.edit(waits, "change_reply", waiting["id"], { state })).status).toBeLessThan(300);
        await at.later(at.now() + 3 * MINUTE);
        await new Promise((r) => setTimeout(r, 2500));
        expect(await at.told(waits, "event_place")).toBe(1);
        // The place of somebody banned is free again; a yes in somebody's name there is not.
        await at.set("event_replies", yes["id"], { state: "not_coming" }, ben!.caller);
        await refused(ben!, "PATCH", "event_replies", yes["id"], { state: "coming" });
      });
      it("reads a long list a page at a time, narrowed by the server", async () => {
        const [a, b] = [await ben!.port.page("people", { order: "id.asc", limit: 2 }), await ben!.port.page("people", { order: "id.asc", limit: 2, offset: 2 })];
        const all = await ben!.port.rows("people");
        expect([...a.rows, ...b.rows]).toEqual(all.slice(0, 4));
        expect([a.total, b.total]).toEqual([all.length, all.length]);
        const named = await ben!.port.page("people", { any: [{ column: "email", op: "ilike", value: `${member.email.toUpperCase().slice(0, -4)}%` }, { column: "name", op: "ilike", value: "%nobody at all%" }] });
        expect(named.rows.map((p) => String(p["id"]))).toEqual([member.id]);
        expect(Number(named.rows[0]!["answers_made"])).toBe(1);
        const [has, none] = [await ben!.port.page("admissions", { where: [{ column: "staff_note", op: "not_null" }] }), await ben!.port.page("admissions", { where: [{ column: "staff_note", op: "is_null" }] })];
        expect(has.rows.map((r) => r["staff_note"])).toEqual(["Paid in cash at the fair"]);
        expect(has.total + none.total).toBe((await ben!.port.rows("admissions")).length);
      });
      it("an order by the police is the owner's: not in a list, not by its number, not by what a post says of it", async () => {
        expect((await ben!.port.rows("reports")).map((r) => r["source"])).toEqual(["member"]);
        await refused(ben!, "GET", "reports", row.police["id"]);
        await refused(ben!, "PATCH", "reports", row.police["id"], { state: "decided" });
        await refused(ben!, "POST", "reports", null, { source: "police", reason: "illegal", space_id: open });
        const [post] = (await ben!.port.rows("posts")).filter((p) => p["id"] === String(row.membersPost["id"]));
        expect(Object.keys(post!)).not.toContain("open_reports");
      });
      it("says what a report from outside is about, until it is decided", async () => {
        const visitor = await at.visitor("outside");
        await visitor.port.make("report_outside", { link: "https://example.com/p/1", reason: "copyright", note: "My drawing", reporter_email: "eva@example.com", reporter_name: "Eva", language: "en-US", good_faith: true });
        const [outside] = (await ben!.port.rows("reports")).filter((r) => r["source"] === "outside");
        expect(outside).toMatchObject({ target: null, post_id: null });
        const id = String(outside!["id"]);
        // Both have their time: a day by the setting, and an hour for the police.
        const hours = (r: Row, column: string) => (Date.parse(String(r[column])) - Date.parse(String(r["received_at"]))) / HOUR;
        expect(hours(outside!, "due_other")).toBeGreaterThan(7 * 24);
        expect(hours(outside!, "due_other")).toBeLessThan(8 * 24);
        expect(hours(await at.row("reports", row.police["id"]), "due_police")).toBeCloseTo(1, 1);
        await refused(ben!, "PATCH", "reports", id, { target: "post" });
        await ben!.port.update("reports", id, { target: "post", space_id: open, post_id: row.membersPost["id"] });
        // The words as they are now are kept with it, and so is who wrote them.
        expect(await at.row("reports", id)).toMatchObject({ target: "post", quote_post: "A member's words", post_by: Number(member.id), note: "My drawing" });
        for (const values of [{ note: "Mine" }, { reporter_email: "ben@example.com" }, { source: "police" }]) await refused(ben!, "PATCH", "reports", id, values);
        await refused(ben!, "PATCH", "reports", row.police["id"], { target: "comment", comment_id: row.membersAnswer["id"] });
        await ben!.port.update("reports", id, { state: "decided" });
        await refused(ben!, "PATCH", "reports", id, { target: "comment", post_id: null, comment_id: row.membersAnswer["id"] });
      });
      it("puts back what was removed, by a decision alone", async () => {
        const post = (await at.write(member, "write_post", { space_id: open, kind: "post", title: "Wrongly", body: "Removed by mistake" })).body.data as Row;
        const about = { person_id: member.id, post_id: post["id"], reason: "Looked at" };
        const decided = async (state: string) => at.set("decisions", (await at.make("decisions", about, ben!.caller))["id"], { state }, ben!.caller);
        const now = async () => at.row("posts", post["id"]);
        expect((await now())["words_from"]).toBeNull();
        await decided("removed");
        expect(await now()).toMatchObject({ state: "removed" });
        expect(String((await now())["words_from"]).slice(0, 10)).toBe(at.iso(at.now()).slice(0, 10));
        await refused(ben!, "PATCH", "posts", post["id"], { state: "shown" });
        await refused({ caller: at.owner.caller } as Staff, "PATCH", "posts", post["id"], { words_from: null, title: "x" });
        await decided("put_back");
        expect(await now()).toMatchObject({ state: "shown", body: "Removed by mistake" });
        // Its words are no removed post's any more: they are not emptied a year from now.
        expect(Number(String((await now())["words_from"]).slice(0, 4))).toBeGreaterThan(2035);
        expect((await at.edit(member, "change_post", post["id"], { body: "Mine again" })).status).toBeLessThan(300);
      });
      it("pauses and bans nobody of the team, whoever decides; that somebody is no more is the owner's to say", async () => {
        const cleoToo = await at.member("cleo-too");
        for (const card of [row.bensCard, row.cleosCard]) await refused(ben!, "PATCH", "team", card["id"], { person_id: cleoToo.id });
        await at.set("team", row.cleosCard["id"], { person_id: cleoToo.id });
        await refused(cleo!, "PATCH", "team", row.cleosCard["id"], { person_id: null });
        const admission_id = (await at.admissionOf(cleoToo))["id"];
        for (const who of [ben!, { caller: at.owner.caller } as Staff]) {
          const draft = await at.make("decisions", { person_id: cleoToo.id, admission_id, reason: "Cross with her", days: 3 }, who.caller);
          expect(String(draft["team_id"])).toBe(String(row.cleosCard["id"]));
          await refused(who, "PATCH", "decisions", draft["id"], { team_id: null, state: "banned" });
          for (const state of ["paused", "banned"]) await refused(who, "PATCH", "decisions", draft["id"], { state });
          await at.set("decisions", draft["id"], { state: "warned" }, who.caller);
        }
        expect((await at.row("admissions", admission_id))["state"]).toBe("active");
        // Which member somebody of the team is, no door tells.
        expect(JSON.stringify(await at.list(member, "team"))).not.toContain("person_id");
        await at.set("team", row.cleosCard["id"], { person_id: null });
        expect((await at.decide(cleoToo, "banned", {}, ben!.caller))["state"]).toBe("banned");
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
        // Back in is a decision too, not a word on the admission.
        await refused(ben!, "PATCH", "admissions", admission, { state: "active" });
        expect(await at.row("admissions", admission)).toMatchObject({ state: "paused" });
        expect(paused["until"]).toBeTruthy();
        const standing = async (is: string) => (await ben!.port.page("people", { where: [{ column: "standing", op: "eq", value: is }] })).rows.map((p) => String(p["id"]));
        expect(await standing("paused")).toEqual([member.id]);
        // The end of the pause comes by the clock.
        await at.later(at.now() + 4 * DAY);
        await until(async () => ((await at.row("admissions", admission))["state"] === "active" ? true : undefined), "the end of the pause", 30_000, 500);
        expect(await standing("active")).toContain(member.id);
        expect(await standing("paused")).toEqual([]);
        const after = await at.make("decisions", { person_id: member.id, admission_id: admission, reason: "Looked again" }, ben!.caller);
        expect(after["state"]).toBe("draft");
      });
      it("gives nobody a role, and nobody theirs", async () => {
        for (const [method, path, body] of [["GET", "/api/v1/users", undefined], ["GET", "/api/v1/roles", undefined], ["POST", "/api/v1/users", { email: "x@example.com", name: "x", roleIds: [] }]] as const) expect((await ben!.caller.send(method, path, body)).status, path).toBeGreaterThanOrEqual(400);
      });
    });
});
