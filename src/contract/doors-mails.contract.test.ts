/**
 * E-MAIL IS A DOOR TOO. Somebody hears of a thing only while they may open it, and no e-mail carries a word, a title, a time or a
 * link from inside a space: it can be read by whoever holds the inbox, long after the level is gone.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { ENGINES, until } from "../testing/contract-harness.ts";
import { communityOn, HOUR, MINUTE, why, type Person, type Row } from "../testing/community.ts";

const SECRETS = /Quiet harbour|Hidden words|Evening of ink|call\.example|18:40|Answer of gold/;

describe.skipIf(why !== null)(`what e-mail says${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "mails");
      const who = {} as Record<"free" | "paying" | "listed" | "struck" | "silent" | "scheduled", Person>;
      let [paid, invited]: string[] = [];
      let team_id: unknown;
      let event: Row;
      const got = async (key: keyof typeof who, subject: RegExp) => (await at.mails(who[key].email)).filter((m) => subject.test(m.subject)).length;
      const told = async (subject: RegExp) => Object.fromEntries(await Promise.all((Object.keys(who) as (keyof typeof who)[]).map(async (key) => [key, await got(key, subject)])));
      /** Moves the clock until this many e-mails are there, and a little on, so that one too many would show. */
      const wait = async (key: keyof typeof who, subject: RegExp, n: number) => {
        await at.later(at.now() + 3 * MINUTE);
        await until(async () => ((await got(key, subject)) >= n ? true : undefined), `${String(n)} of ${String(subject)} to ${key}`, 45_000, 1000).catch(async (error: unknown) => {
          const queued = (await at.rows("outbox")).map((m) => [m["kind"], m["to_address"], m["status"], m["due_at"], m["skip_reason"], m["error"]].join(" "));
          throw new Error(`${String(error)}\nthe clock says ${at.iso(at.now())}, the outbox:\n${queued.slice(-30).join("\n")}`);
        });
        await at.later(at.now() + 3 * MINUTE);
        await new Promise((r) => setTimeout(r, 2500));
      };

      beforeAll(async () => {
        const level = await at.level("Harbour");
        paid = await at.space("Paid", {}, level);
        invited = await at.space("Crew", { access: "invited" });
        team_id = (await at.make("team", { name: "Mara" }))["id"];
        for (const key of ["free", "listed", "struck", "silent"] as const) who[key] = await at.member(key);
        who.paying = await at.member("paying", level);
        who.scheduled = await at.member("scheduled", level, false);
        for (const key of ["listed", "struck"] as const) await at.make("space_people", { space_id: invited, person_id: who[key].id, role: "member" });
        await at.edit(who.silent, "me", who.silent.id, { announce_mails: false });
        const starts = at.now() + 5 * HOUR;
        event = await at.make("events", { space_id: invited, title: "Evening of ink", starts_at: at.iso(starts), ends_at: at.iso(starts + HOUR), call_link: "https://call.example.com/x" });
        await at.set("events", event["id"], { state: "published" });
        for (const key of ["listed", "struck"] as const) expect((await at.write(who[key], "event_replies", { space_id: invited, event_id: event["id"] })).status).toBeLessThan(300);
      }, 900_000);

      it("news of an open space go to everybody who is in and wants them", async () => {
        const hello = await at.space("Hello");
        await at.make("posts", { space_id: hello, by_team: true, team_id, title: "Quiet harbour", body: "Hidden words", tell_all: true });
        await wait("free", /^News from/, 1);
        expect(await told(/^News from/)).toEqual({ free: 1, paying: 1, listed: 1, struck: 1, silent: 0, scheduled: 1 });
      });
      it("news of a paid space go to those whose level is open, and to nobody else", async () => {
        await at.make("posts", { space_id: paid, by_team: true, team_id, title: "Quiet harbour", body: "Hidden words", tell_all: true });
        await wait("paying", /^News from/, 2);
        expect(await told(/^News from/)).toEqual({ free: 1, paying: 2, listed: 1, struck: 1, silent: 0, scheduled: 1 });
      });
      it("news of an invited space go to those on its list today", async () => {
        const [row] = (await at.rows("space_people")).filter((r) => String(r["person_id"]) === who.struck.id);
        await at.set("space_people", row!["id"], { left_at: at.iso(at.now()) });
        await at.make("posts", { space_id: invited, by_team: true, team_id, title: "Quiet harbour", body: "Hidden words", tell_all: true });
        await wait("listed", /^News from/, 2);
        expect(await told(/^News from/)).toEqual({ free: 1, paying: 2, listed: 2, struck: 1, silent: 0, scheduled: 1 });
      });
      it("an answer is told to the post's author, and never to whoever wrote it", async () => {
        const post = (await at.write(who.paying, "write_post", { space_id: paid, kind: "question", title: "Quiet harbour", body: "Hidden words" })).body.data;
        await at.write(who.paying, "write_answer", { space_id: paid, post_id: post["id"], body: "Answer of gold, by myself" });
        await at.make("comments", { space_id: paid, post_id: post["id"], by_team: true, team_id, body: "Answer of gold" });
        await wait("paying", /answered your post/, 1);
        expect(await told(/answered your post/)).toEqual({ free: 0, paying: 1, listed: 0, struck: 0, silent: 0, scheduled: 0 });
      });
      it("an event that is off is told without its name: also somebody who lost the space since may hear", async () => {
        await at.set("events", event["id"], { state: "cancelled", cancel_note: "Hidden words" });
        await wait("listed", /does not take place/, 1);
        expect((await told(/does not take place/)).free).toBe(0);
      });
      it("no e-mail to anybody carries a word from inside, and every link leads to this community", async () => {
        for (const key of Object.keys(who) as (keyof typeof who)[])
          for (const mail of await at.mails(who[key].email)) {
            expect(`${mail.subject}\n${mail.text}`, `${key}: ${mail.subject}`).not.toMatch(SECRETS);
            for (const [address] of mail.text.matchAll(/https?:\/\/[^\s)>\]]+/g)) expect(address.startsWith(at.base) || /adminium\.dev|harbour\.example/.test(address), `${key}: ${address}`).toBe(true);
          }
      });
      it("the signed-in link in a mail opens nothing by itself: a stranger who has it reads nothing", async () => {
        const [mail] = (await at.mails(who.paying.email)).filter((m) => /answered your post/.test(m.subject));
        const link = /https?:\/\/[^\s)>\]]*posts\/(\d+)/.exec(mail!.text);
        expect(link, mail!.text).not.toBeNull();
        const stranger = await at.visitor();
        expect((await at.ask(stranger, "GET", at.door("one_post", link![1]))).status).toBeGreaterThanOrEqual(400);
      });
    });
});
