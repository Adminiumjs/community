/**
 * WHAT SOMEBODY MIGHT TRY at the doors about themselves and at those they write through, asked by hand: another's rows by their
 * number, a word the page never sends, a post of a space beside the one they name, a second time what may be done once.
 */
import { beforeAll, describe, expect, it } from "vitest";

import type { Door } from "../data/core/port.ts";
import { everything } from "../data/join/archive.ts";
import { pictureWords, pictureWordsOf } from "../data/core/rows.ts";
import { startVisit } from "../data/core/visit.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { textOfZip } from "../testing/unzip.ts";
import { communityOn, HOUR, MINUTE, why, type Person, type Row } from "../testing/community.ts";

describe.skipIf(why !== null)(`what somebody might try${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "own");
      let [ana, bo, stranger]: Person[] = [];
      let [open, listed]: string[] = [];
      let [teamPost, hiddenPost, anasPost, bosPost, anasAnswer]: Row[] = [];
      const refused = async (work: Promise<{ status: number; body: unknown }>, what: string) => {
        const { status, body } = await work;
        expect(status, `${what}: ${JSON.stringify(body).slice(0, 300)}`).toBeGreaterThanOrEqual(400);
        expect(status, `${what}: ${JSON.stringify(body).slice(0, 300)}`).toBeLessThan(500);
      };
      const taken = async (work: Promise<{ status: number; body: { data: Row } }>, what: string): Promise<Row> => {
        const { status, body } = await work;
        expect(status, `${what}: ${JSON.stringify(body).slice(0, 500)}`).toBeLessThan(300);
        return body.data;
      };

      beforeAll(async () => {
        await at.memberList();
        open = await at.space("Open");
        listed = await at.space("Crew", { access: "invited" });
        const team_id = (await at.make("team", { name: "Mara" }))["id"];
        teamPost = await at.make("posts", { space_id: open, by_team: true, team_id, title: "Hello", body: "From the team" });
        hiddenPost = await at.make("posts", { space_id: listed, by_team: true, team_id, title: "Crew only", body: "Not for everybody" });
        stranger = await at.visitor();
        ana = await at.member("ana");
        bo = await at.member("bo");
        anasPost = await taken(at.write(ana, "write_post", { space_id: open, kind: "question", title: "Ink?", body: "Which one" }), "a post");
        bosPost = await taken(at.write(bo, "write_post", { space_id: open, kind: "post", title: "Paper", body: "Thick" }), "a post");
        anasAnswer = await taken(at.write(ana, "write_answer", { space_id: open, post_id: bosPost["id"], body: "Which paper" }), "an answer");
      }, 900_000);

      it("the page's own calls: a link for the calendar, a visit counted once, words for a picture, what waits", async () => {
        const { port } = ana!;
        const link = await port.calendar.link();
        expect(link).toMatch(/^https?:/);
        // The link is written anew at each look, and every one of them opens the same calendar until it is renewed.
        const opens = async (it: string | null) => (await fetch(it!.replace(/^https?:\/\/[^/]+/, at.base))).status;
        expect([await opens(link), await opens(await port.calendar.link())]).toEqual([200, 200]);
        const next = await port.calendar.renew();
        expect(next).toMatch(/^https?:/);
        expect(await opens(next)).toBe(200);
        expect(await opens(link)).toBeGreaterThanOrEqual(400);
        await port.calendar.stop();
        expect(await opens(next)).toBeGreaterThanOrEqual(400);
        await expect(stranger!.port.calendar.link()).rejects.toThrow();
        // Signing up was the first visit, and this is still the same one.
        expect((await port.page("people")).rows[0]!["seen_at"]).not.toBeNull();
        expect(await startVisit(port)).toBe(false);
        const words = pictureWordsOf([null, "A heron"]);
        const post = await port.make("write_post", { space_id: open, kind: "post", body: "Two of them", picture_words: words });
        expect(pictureWords((await port.one("one_post", String(post["id"])))!["picture_words"])).toEqual({ 1: "A heron" });
        await port.change("take_back_post", String(post["id"]), { state: "taken_back", title: null, body: null, picture_words: null });
        expect((await port.all("feed")).length).toBeGreaterThanOrEqual(3);
        expect((await port.page("comments", { where: { post_id: String(bosPost!["id"]) } })).rows.map((c) => c["body"])).toEqual(["Which paper"]);
        await expect(port.film("1", "film")).rejects.toThrow();
      });
      it("a stranger reads and writes nothing that asks for a sign-in", async () => {
        for (const door of ["people", "my_admission", "feed", "memberships", "decisions", "threads", "cards", "my_posts"] as Door[]) await refused(at.ask(stranger!, "GET", at.door(door)), door);
        for (const [door, values] of [["ask", { rules_version: 1 }], ["write_post", { space_id: open, body: "x" }], ["write_to_team", { subject: "x" }], ["hide", { space_id: open, target: "post", post_id: teamPost!["id"], reason: "x" }]] as [Door, Row][]) await refused(at.write(stranger!, door, values), door);
      });
      it("another's rows are not there by their number, and not theirs to change", async () => {
        const [person] = await at.list(bo!, "people");
        const [admission] = await at.list(bo!, "my_admission");
        const [card] = await at.list(bo!, "my_card");
        for (const [door, id] of [["people", person!["id"]], ["my_admission", admission!["id"]], ["my_card", card!["id"]], ["my_posts", bosPost!["id"]], ["my_answers", anasAnswer!["id"]]] as [Door, unknown][]) await refused(at.ask(door === "my_answers" ? bo! : ana!, "GET", at.door(door, id)), door);
        for (const [door, id, values] of [["me", person!["id"], { name: "Not mine" }], ["change_card", card!["id"], { name: "Not mine" }], ["change_post", bosPost!["id"], { body: "Not mine" }], ["take_back_post", bosPost!["id"], { state: "taken_back" }], ["mark_helpful", bosPost!["id"], { helpful_id: anasAnswer!["id"] }]] as [Door, unknown, Row][]) await refused(at.edit(ana!, door, id, values), door);
        expect((await at.row("posts", bosPost!["id"]))["body"]).toBe("Thick");
      });
      it("what the team notes about somebody is on no door, and in the copy of their own data alone", async () => {
        const note = "Asked twice about the refund";
        await at.set("admissions", (await at.admissionOf(ana!))["id"], { staff_note: note });
        const [mine] = await at.list(ana!, "my_admission");
        expect(mine).toMatchObject({ state: "active" });
        expect(mine).not.toHaveProperty("staff_note");
        for (const how of ["filter[staff_note]=x", "sort=staff_note", "order=staff_note.asc", "search=refund"]) expect(JSON.stringify((await at.ask(ana!, "GET", `${at.door("my_admission")}?${how}`)).body)).not.toContain(note);
        const copy = async (who: Person) => textOfZip(await who.port.download());
        expect(await copy(ana!)).toContain(note);
        expect(await copy(bo!)).not.toContain(note);
        // What they reported is in it, and who was reported learns nothing of it.
        const about = await at.make("reports", { source: "member", target: "post", space_id: open!, post_id: bosPost!["id"], reason: "rude", note: "Read it out loud", reporter_id: ana!.id, good_faith: true });
        expect(about["id"]).toBeTruthy();
        expect(await copy(ana!)).toContain("Read it out loud");
        const everythingOfBo = await textOfZip((await everything(bo!.port)).file);
        expect(everythingOfBo).toContain("Thick");
        expect(everythingOfBo).not.toContain("Read it out loud");
      });
      it("nobody lets themselves in, takes back being 18, or asks twice", async () => {
        const eve = await at.account("eve");
        for (const more of [{ state: "active" }, { let_in_at: at.iso(at.now()) }, { door: "in" }, { person_id: ana!.id }, { asked_way: "open" }, { opens: "all" }, { invitation_id: 1 }, { staff_note: "x" }]) await refused(at.write(eve, "ask", { rules_version: 1, ...more }), JSON.stringify(more));
        await refused(at.edit(eve, "me", eve.id, { adult: false }), "adult: false");
        await refused(at.edit(eve, "me", eve.id, { email: ana!.email }), "another's address");
        await refused(at.edit(eve, "me", eve.id, { forgotten_at: at.iso(at.now()) }), "forgotten_at");
        await taken(at.write(eve, "ask", { rules_version: 1 }), "the first time");
        await refused(at.write(eve, "ask", { rules_version: 1 }), "a second time");
        const young = await at.account("young");
        // Somebody whose tick is not there: the page never sends such a request.
        await at.set("people", young.id, { adult: false });
        await refused(at.write(young, "ask", { rules_version: 1 }), "without saying 18");
      });
      it("a card carries nobody else's admission", async () => {
        const kim = await at.account("kim");
        await refused(at.write(kim, "make_card", { admission_id: (await at.admissionOf(ana!))["id"], name: "Mara, Team" }), "ana's admission");
        expect(await at.list(kim, "cards")).toEqual([]);
      });
      it("somebody is hidden from one's own view by their card, once, and nobody else learns of it", async () => {
        const [card] = await at.list(bo!, "my_card");
        await refused(at.write(ana!, "hidden_people", { hidden_id: bo!.id }), "by the person");
        await refused(at.write(ana!, "hidden_people", { profile_id: card!["id"], person_id: bo!.id }), "in another's name");
        await taken(at.write(ana!, "hidden_people", { profile_id: card!["id"] }), "by the card");
        await refused(at.write(ana!, "hidden_people", { profile_id: card!["id"] }), "a second time");
        const [row] = await at.list(ana!, "hidden_people");
        expect(String(row!["hidden_id"])).toBe(bo!.id);
        expect(await at.list(bo!, "hidden_people")).toEqual([]);
        await taken(at.edit(ana!, "show_again", row!["id"], { on: false }), "shown again");
      });
      it("nothing is written in the team's name, or in another's, or past what the page sends", async () => {
        for (const more of [{ by_team: true }, { person_id: bo!.id }, { team_id: 1 }, { state: "hidden" }, { tell_all: true }, { pinned_at: at.iso(at.now()) }, { nth: 0 }, { likes: 99 }]) await refused(at.write(ana!, "write_post", { space_id: open, body: "x", ...more }), JSON.stringify(more));
        for (const more of [{ by_team: true }, { post_author_id: ana!.id }, { state: "removed" }]) await refused(at.write(ana!, "write_answer", { space_id: open, post_id: bosPost!["id"], body: "x", ...more }), JSON.stringify(more));
      });
      it("a space they have is no way to a post of one they have not", async () => {
        const beside = { space_id: open, post_id: hiddenPost!["id"] };
        await refused(at.write(ana!, "write_answer", { ...beside, body: "x" }), "an answer");
        await refused(at.write(ana!, "likes", { ...beside, target: "post" }), "a like");
        await refused(at.write(ana!, "follows", beside), "a follow");
        await refused(at.write(ana!, "report", { ...beside, target: "post", reason: "spam" }), "a report");
        await refused(at.write(ana!, "write_answer", { space_id: open, post_id: teamPost!["id"], answers_id: anasAnswer!["id"], body: "x" }), "an answer to an answer of another post");
        const [card] = await at.list(bo!, "my_card");
        await refused(at.write(ana!, "write_post", { space_id: open, body: "x" }, { mentions: [{ space_id: listed, profile_id: card!["id"] }] }), "a mention in another space");
      });
      it("the most helpful answer is one of that post", async () => {
        const mine = await taken(at.write(bo!, "write_answer", { space_id: open, post_id: anasPost!["id"], body: "Black" }), "bo's answer");
        await refused(at.edit(ana!, "mark_helpful", anasPost!["id"], { helpful_id: anasAnswer!["id"] }), "another post's");
        await taken(at.edit(ana!, "mark_helpful", anasPost!["id"], { helpful_id: mine["id"] }), "its own");
      });
      it("once is once: a like, a yes, an objection", async () => {
        const like = { space_id: open, target: "post", post_id: teamPost!["id"] };
        const first = await taken(at.write(ana!, "likes", like), "a like");
        await refused(at.write(ana!, "likes", like), "a second");
        await taken(at.edit(ana!, "change_like", first["id"], { on: false }), "taken back");
        await refused(at.edit(bo!, "change_like", first["id"], { on: true }), "another's");
      });
      it("an event takes no more people than it has places, and nobody once it began", async () => {
        const starts = at.now() + 40 * MINUTE;
        const event = await at.make("events", { space_id: open, title: "Small table", starts_at: at.iso(starts), ends_at: at.iso(starts + HOUR), places: 1 });
        await refused(at.write(ana!, "event_replies", { space_id: open, event_id: event["id"] }), "a draft");
        await at.set("events", event["id"], { state: "published" });
        await taken(at.write(ana!, "event_replies", { space_id: open, event_id: event["id"] }), "the one place");
        await refused(at.write(bo!, "event_replies", { space_id: open, event_id: event["id"] }), "one too many");
      });
      it("what waits for a decision, or was hidden, is not changed or taken back", async () => {
        const post = await taken(at.write(bo!, "write_post", { space_id: open, kind: "post", title: "Rude", body: "You all" }), "a post");
        const report = await at.write(ana!, "report", { space_id: open, target: "post", post_id: post["id"], reason: "rude" });
        // Nothing comes back but its number.
        expect(Object.keys((await taken(Promise.resolve(report), "a report")) as Row)).toEqual(["ref"]);
        for (const [door, values] of [["change_post", { body: "Nice" }], ["take_back_post", { state: "taken_back", body: null, title: null }]] as [Door, Row][]) await refused(at.edit(bo!, door, post["id"], values), `reported: ${door}`);
        await at.make("hides", { space_id: open, target: "post", post_id: post["id"], reason: "Rude" });
        expect((await at.list(ana!, "feed")).map((p) => p["id"])).not.toContain(post["id"]);
        await refused(at.ask(ana!, "GET", at.door("one_post", post["id"])), "the hidden post by its number");
        await refused(at.write(ana!, "write_answer", { space_id: open, post_id: post["id"], body: "x" }), "an answer under it");
        for (const [door, values] of [["change_post", { body: "Nice" }], ["take_back_post", { state: "taken_back", body: null, title: null }]] as [Door, Row][]) await refused(at.edit(bo!, door, post["id"], values), `hidden: ${door}`);
        // Its author reads it, and why; never who reported it, nor who hid it.
        expect((await at.list(bo!, "my_posts")).find((p) => p["id"] === post["id"])).toMatchObject({ state: "hidden", body: "You all" });
        const [hide] = await at.list(bo!, "my_hidden_posts");
        expect(hide).toMatchObject({ reason: "Rude" });
        for (const secret of ["helper_id", "by_user", "report_id"]) expect(Object.keys(hide!)).not.toContain(secret);
        expect(await at.list(ana!, "my_hidden_posts")).toEqual([]);
        // They object once, and nobody objects for them.
        await refused(at.write(ana!, "object", { target: "hide", post_hide_id: hide!["id"], text: "Not mine" }), "another's hiding");
        await taken(at.write(bo!, "object", { target: "hide", post_hide_id: hide!["id"], text: "It was a joke" }), "an objection");
        await refused(at.write(bo!, "object", { target: "hide", post_hide_id: hide!["id"], text: "Again" }), "a second");
      });
      it("messages to the team: one's own, never as the team, five open at most", async () => {
        const [first] = [await taken(at.write(ana!, "write_to_team", { subject: "Hello" }), "a conversation")];
        await taken(at.write(ana!, "answer_team", { thread_id: first!["id"], body: "A question" }), "a message");
        await refused(at.write(bo!, "answer_team", { thread_id: first!["id"], body: "Me too" }), "into another's");
        await refused(at.write(ana!, "answer_team", { thread_id: first!["id"], body: "x", from_team: true }), "as the team");
        await refused(at.ask(bo!, "GET", at.door("threads", first!["id"])), "another's by its number");
        expect(await at.list(bo!, "thread_messages")).toEqual([]);
        // Answered, and open again with the next message.
        await at.set("threads", first!["id"], { state: "answered" });
        await taken(at.write(ana!, "answer_team", { thread_id: first!["id"], body: "Thanks" }), "another message");
        expect((await at.row("threads", first!["id"]))["state"]).toBe("open");
        for (let n = 0; n < 4; n += 1) await taken(at.write(ana!, "write_to_team", { subject: `More ${String(n)}` }), "up to five");
        await refused(at.write(ana!, "write_to_team", { subject: "A sixth" }), "a sixth");
      });
      it("an invitation that is over, used up or made up lets nobody in", async () => {
        const [settings] = await at.rows("settings");
        await at.set("settings", settings!["id"], { joining: "invitation" });
        const once = await at.make("invitations", { label: "One", uses_most: 1 });
        const over = await at.make("invitations", { label: "Over" });
        await at.set("invitations", over["id"], { state: "over" });
        // The answer comes a moment later. The right code shows how long this machine takes; a wrong one gets twice that.
        let wait = 20_000;
        const stateOf = async (key: string, invitation_code: unknown) => {
          const person = await at.account(key);
          await at.write(person, "ask", { rules_version: 1, invitation_code });
          const asked = Date.now();
          for (;;) {
            const letIn = (await at.rows("admissions")).find((a) => String(a["person_id"]) === person.id)?.["let_in_at"] ?? null;
            const took = Date.now() - asked;
            if (letIn !== null) wait = Math.max(1500, took * 2);
            if (letIn !== null || took > wait) return letIn;
            await new Promise((r) => setTimeout(r, 250));
          }
        };
        try {
          expect(await stateOf("inv1", once["code"])).not.toBeNull();
          expect(await stateOf("inv2", once["code"])).toBeNull();
          expect(await stateOf("inv3", over["code"])).toBeNull();
          expect(await stateOf("inv4", "AAAAAAAAAA")).toBeNull();
        } finally {
          await at.set("settings", settings!["id"], { joining: "open" });
        }
      });
      it("a helper keeps order in their own space, and nowhere else", async () => {
        const row = await at.make("space_people", { space_id: listed, person_id: bo!.id, role: "helper" });
        await at.make("space_people", { space_id: listed, person_id: ana!.id, role: "member" });
        const inCrew = await taken(at.write(ana!, "write_post", { space_id: listed, kind: "post", title: "In the crew", body: "x" }), "in the crew");
        await taken(at.write(bo!, "report", { space_id: listed, target: "post", post_id: inCrew["id"], reason: "rude", note: "Secret note" }), "reported");
        await taken(at.write(bo!, "report", { space_id: open, target: "post", post_id: anasPost!["id"], reason: "spam" }), "reported elsewhere");
        const seen = await at.list(bo!, "reported_posts");
        expect(seen.map((p) => p["id"])).toEqual([inCrew["id"]]);
        // That it was reported; never by whom, why or how often.
        for (const secret of ["reported", "open_reports", "reason", "note"]) expect(Object.keys(seen[0]!)).not.toContain(secret);
        expect(await at.list(ana!, "reported_posts")).toEqual([]);
        await refused(at.write(bo!, "hide", { space_id: open, target: "post", post_id: anasPost!["id"], reason: "x" }), "in another space");
        await refused(at.write(bo!, "hide", { space_id: listed, target: "post", post_id: anasPost!["id"], reason: "x" }), "another space's post");
        await refused(at.write(bo!, "hide", { space_id: listed, target: "post", post_id: hiddenPost!["id"], reason: "x" }), "the team's post");
        await refused(at.write(ana!, "hide", { space_id: listed, target: "post", post_id: inCrew["id"], reason: "x" }), "by a member who is no helper");
        await taken(at.write(bo!, "hide", { space_id: listed, target: "post", post_id: inCrew["id"], reason: "Rude" }), "by the helper");
        await at.set("space_people", row["id"], { left_at: at.iso(at.now()) });
        expect(await at.list(bo!, "reported_posts")).toEqual([]);
      });
      it("signing in, cancelling and withdrawing without a sign-in answer alike for an address that is known and one that is not", async () => {
        const said = async (email: string) => {
          const visitor = await at.visitor();
          const same = (value: unknown) => JSON.stringify(value).replaceAll(email, "ADDRESS").replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "TIME").replace(/"(id|number|ref)":("[^"]*"|\d+)/g, '"$1":0').replace(/"[^"]*•[^"]*"/g, '"MASKED"');
          return {
            signUp: same(await visitor.port.make("sign_ups", { email, language: "en-US" })),
            withdraw: same(await visitor.port.make("withdrawal_notices", { name: "Somebody", email, order_ref: "Harbour", scope: "all" })),
            cancel: same(await visitor.port.memberships.cancelForm({ kind: "ordinary", name: "Somebody", email, plan: "Harbour", locale: "en-US" })),
          };
        };
        const payer = await at.member("payer", await at.level("Harbour"));
        const [known, pays, unknown] = [await said(ana!.email), await said(payer.email), await said(`nobody.${engine}@community-members.dev`)];
        expect(known).toEqual(unknown);
        expect(pays).toEqual(unknown);
        // Nor does it name a day, a sum or a contract.
        expect(`${known.withdraw}${known.cancel}`).not.toMatch(/paid|refund|membership_id|ends?_?at|amount/i);
      });
      it("half an hour away signs somebody out, unless they asked to stay signed in on this device: they never notice", async () => {
        await at.again(ana!);
        await at.again(bo!, true);
        await at.later(at.now() + 31 * MINUTE);
        await expect(ana!.port.page("feed")).rejects.toMatchObject({ status: 401 });
        expect(ana!.port.signedIn()).toBe(false);
        const before = bo!.client.session()!.token;
        expect((await bo!.port.page("feed")).rows.length).toBeGreaterThan(0);
        expect(bo!.client.session()!.token).not.toBe(before);
        // This browser is the one device they are kept signed in on.
        expect(await bo!.port.devices()).toMatchObject([{ current: true }]);
        // Back after half an hour is a new visit, counted once, and the one before is kept.
        const seen = async () => (await bo!.port.page("people")).rows[0]!;
        const last = Date.parse(String((await seen())["seen_at"]));
        // The test moves Adminium's clock, not this browser's.
        const page = { ...bo!.port, now: at.now };
        expect(await startVisit(page)).toBe(true);
        expect(Date.parse(String((await seen())["seen_before"]))).toBe(last);
        expect(Date.parse(String((await seen())["seen_at"]))).toBeGreaterThan(last);
        expect(await startVisit(page)).toBe(false);
        // Whoever only writes is still here.
        await at.later(at.now() + 20 * MINUTE);
        await bo!.port.stay();
        const kept = bo!.client.session()!.token;
        await at.later(at.now() + 20 * MINUTE);
        expect(await bo!.port.one("one_post", String(teamPost!["id"]))).not.toBeNull();
        expect(bo!.client.session()!.token).toBe(kept);
        // Ended, it signs nobody in again.
        await bo!.port.endDevice((await bo!.port.devices())[0]!.id);
        await expect(bo!.port.page("feed")).rejects.toMatchObject({ status: 401 });
        expect(bo!.port.signedIn()).toBe(false);
      });
    });
});
