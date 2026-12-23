/**
 * E-MAIL IS A DOOR TOO. Somebody hears of a thing only while they may open it, and is told what their own page would show them at
 * that moment, no more: never the link to a call, and never a word from a space they have not.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { ENGINES, ok, until } from "../testing/contract-harness.ts";
import { communityOn, HOUR, MINUTE, why, type Person, type Row } from "../testing/community.ts";

/** What no e-mail carries, whoever gets it. */
const SECRETS = /call\.example|Words to myself/;

describe.skipIf(why !== null)(`what e-mail says${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "mails");
      const who = {} as Record<"free" | "paying" | "listed" | "struck" | "silent" | "scheduled" | "trying", Person>;
      let [paid, invited]: string[] = [];
      let team_id: unknown;
      let [event, level]: Row[] = [];
      const told = async (kind: string) => Object.fromEntries(await Promise.all((Object.keys(who) as (keyof typeof who)[]).map(async (key) => [key, await at.told(who[key], kind)])));
      /** Until this many e-mails are gone, and a little on, so that one too many would show. */
      const wait = async (key: keyof typeof who, kind: string, n: number, minutes = 3) => {
        await at.later(at.now() + minutes * MINUTE);
        await until(async () => ((await at.told(who[key], kind)) >= n ? true : undefined), `${String(n)} of ${kind} to ${key}`, 45_000, 1000).catch(async (error: unknown) => {
          const queued = (await at.rows("outbox")).map((m) => [m["kind"], m["to_address"], m["status"], m["due_at"], m["skip_reason"], m["error"]].join(" "));
          throw new Error(`${String(error)}\nthe clock says ${at.iso(at.now())}, the outbox:\n${queued.slice(-30).join("\n")}`);
        });
        await at.later(at.now() + 3 * MINUTE);
        await new Promise((r) => setTimeout(r, 2500));
      };

      /** The last of these as it went out: the bench's mail server may let one wait for its second try. */
      const letter = (subject: RegExp) => until(async () => (await at.letters(subject)).at(-1), String(subject), 60_000, 1000);

      beforeAll(async () => {
        await at.memberList();
        level = await at.level("Harbour");
        paid = await at.space("Paid", {}, level);
        invited = await at.space("Crew", { access: "invited" });
        team_id = (await at.make("team", { name: "Mara" }))["id"];
        for (const key of ["free", "listed", "struck", "silent"] as const) who[key] = await at.member(key);
        who.paying = await at.member("paying", level);
        who.scheduled = await at.member("scheduled", level, false);
        // Free days without a card: a contract nobody rehearses. Outside its own e-mails, a rehearsed one opens nothing.
        const { settings } = ok(await at.owner.caller.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === "community")!;
        ok(await at.owner.caller.patch("/api/v1/payments/memberships/settings", { id: settings.id, version: settings.version, change: { trialsNeedCard: false } }));
        const free = await at.level("Free days", { trial_days: 30 });
        await at.make("level_spaces", { level_id: free["id"], space_id: paid });
        who.trying = await at.member("trying");
        await who.trying.port.memberships.start({ plan: String(free["id"]), way: "trial", locale: "en-US", legal: { version: "1", earlyStart: true } } as never);
        for (const key of ["listed", "struck"] as const) await at.make("space_people", { space_id: invited, person_id: who[key].id, role: "member" });
        await at.edit(who.silent, "me", who.silent.id, { announce_mails: false });
        const starts = at.now() + 5 * HOUR;
        event = await at.make("events", { space_id: invited, title: "Evening of ink", starts_at: at.iso(starts), ends_at: at.iso(starts + HOUR), call_link: "https://call.example.com/x" });
        await at.set("events", event!["id"], { state: "published" });
        for (const key of ["listed", "struck"] as const) expect((await at.write(who[key], "event_replies", { space_id: invited, event_id: event!["id"] })).status).toBeLessThan(300);
      }, 900_000);

      it("news of an open space go to everybody who is in and wants them", async () => {
        const hello = await at.space("Hello");
        await at.make("posts", { space_id: hello, by_team: true, team_id, title: "Quiet harbour", body: "Hidden words", tell_all: true });
        await wait("free", "news", 1);
        expect(await told("news")).toEqual({ free: 1, paying: 1, listed: 1, struck: 1, silent: 0, scheduled: 1, trying: 1 });
      });
      it("news of a paid space go to those whose level is open, and to nobody else", async () => {
        await at.make("posts", { space_id: paid, by_team: true, team_id, title: "Quiet harbour", body: "Hidden words", tell_all: true });
        await wait("trying", "news", 2);
        expect(await told("news")).toEqual({ free: 1, paying: 1, listed: 1, struck: 1, silent: 0, scheduled: 1, trying: 2 });
      });
      it("news of an invited space go to those on its list today", async () => {
        const [row] = (await at.rows("space_people")).filter((r) => String(r["person_id"]) === who.struck.id);
        await at.set("space_people", row!["id"], { left_at: at.iso(at.now()) });
        await at.make("posts", { space_id: invited, by_team: true, team_id, title: "Quiet harbour", body: "Hidden words", tell_all: true });
        await wait("listed", "news", 2);
        expect(await told("news")).toEqual({ free: 1, paying: 1, listed: 2, struck: 1, silent: 0, scheduled: 1, trying: 2 });
      });
      it("an answer is told to the post's author, and never to whoever wrote it", async () => {
        const post = (await at.write(who.paying, "write_post", { space_id: paid, kind: "question", title: "Quiet harbour", body: "Hidden words" })).body.data;
        await at.write(who.paying, "write_answer", { space_id: paid, post_id: post["id"], body: "Words to myself" });
        await at.make("comments", { space_id: paid, post_id: post["id"], by_team: true, team_id, body: "Answer of gold" });
        await wait("paying", "reply", 1, 20);
        expect(await told("reply")).toEqual({ free: 0, paying: 1, listed: 0, struck: 0, silent: 0, scheduled: 0, trying: 0 });
        expect((await letter(/answered your post/)).text).toContain("Answer of gold");
      });
      it("whoever follows a post hears of an answer once, with its words; its writer does not, nor who hid the writer", async () => {
        const space = String((await at.rows("spaces")).find((r) => r["name"] === "Hello")!["id"]);
        for (const key of ["free", "listed", "struck", "silent"] as const) await at.again(who[key]);
        const post = (await at.write(who.free, "write_post", { space_id: space, kind: "question", title: "Which pen?", body: "I have none." })).body.data;
        for (const key of ["listed", "struck", "silent"] as const) expect((await at.write(who[key], "follows", { space_id: space, post_id: post["id"] })).status).toBeLessThan(300);
        const card = (await at.rows("profiles")).find((c) => String(c["person_id"]) === who.listed.id)!["id"];
        // One hid whoever answers, and one answers.
        const hid = await at.write(who.struck, "hidden_people", { profile_id: card });
        expect(hid.status, JSON.stringify(hid.body)).toBeLessThan(300);
        expect((await at.write(who.listed, "write_answer", { space_id: space, post_id: post["id"], body: "The green one" })).status).toBeLessThan(300);
        await wait("silent", "follow", 1, 20);
        await wait("free", "reply", 1, 1);
        expect(await told("follow")).toEqual({ free: 0, paying: 0, listed: 0, struck: 0, silent: 1, scheduled: 0, trying: 0 });
        expect((await letter(/post you follow/)).text).toContain("The green one");
      });
      it("an event that is off is told to whoever said yes and still has the space, with its name and the team's words", async () => {
        await at.set("events", event!["id"], { state: "cancelled", cancel_note: "The ink is dry" });
        await wait("listed", "event_cancelled", 1);
        const heard = await told("event_cancelled");
        expect([heard.free, heard.struck]).toEqual([0, 0]);
        expect((await letter(/does not take place/)).text).toMatch(/Evening of ink[\s\S]*The ink is dry/);
      });
      it("the weekly e-mail goes to whoever asked for it, and to nobody else", async () => {
        const [settings] = await at.rows("settings");
        for (const key of ["free", "trying"] as const) await at.again(who[key]);
        for (const key of ["free", "trying"] as const) expect((await at.edit(who[key], "me", who[key].id, { weekly_ok: true })).status).toBeLessThan(300);
        await at.set("settings", settings!["id"], { weekly_on: true, weekly_day: "wednesday", weekly_at: "18:00" });
        // The postal address is Adminium's own setting, and the page says when it is not there.
        expect((await at.owner.port.weekly())!.lacks).toContain("postal");
        await at.owner.port.setPostal("Quay 1, 24103 Kiel");
        const mail = (await at.owner.port.weekly())!;
        expect([mail.postal, mail.lacks.includes("postal")]).toEqual(["Quay 1, 24103 Kiel", false]);
        const names = new Map([[who.free.id, "free"], [who.trying.id, "trying"]]);
        const queued = async () => (await at.rows("outbox")).filter((m) => m["kind"] === "weekly").map((m) => names.get(String(m["person_id"])) ?? "somebody").sort();
        // It is Tuesday evening: the next day a little after six. Adminium looks once a minute.
        await at.later(Date.parse("2027-01-13T17:02:00Z"));
        await until(async () => ((await queued()).length >= 2 ? true : undefined), "the weekly e-mail", 150_000, 3000);
        console.info(engine, "weekly:", JSON.stringify((await at.rows("outbox")).filter((m) => m["kind"] === "weekly").map((m) => [m["status"], m["skip_reason"], m["error"]])));
        expect(await queued()).toEqual(["free", "trying"]);
      });
      it("nobody is charged more unannounced: a price that moves without a yes is told, and one that waits for a yes is not told as moved", async () => {
        const about = async (key: "paying" | "scheduled") => {
          const row = (await at.rows("memberships")).find((m) => String(m["person_id"]) === who[key].id)!;
          return { row, money: (await at.owner.port.money(String(row["id"])))!, mails: (await at.rows("outbox")).filter((m) => m["kind"] === "price" && String(m["membership_id"]) === String(row["id"])) };
        };
        const asksFirst = async (priceConsent: "on" | "off") => {
          const { settings } = ok(await at.owner.caller.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === "community")!;
          ok(await at.owner.caller.patch("/api/v1/payments/memberships/settings", { id: settings.id, version: settings.version, change: { priceConsent } }));
        };
        await asksFirst("on");
        await at.set("levels", level!["id"], { price: "21.00" });
        let is = await about("paying");
        expect(is.money).toMatchObject({ priceConsent: true, priceOffer: null });
        expect(await at.owner.port.act(is.money.id, { action: "move-price" })).toEqual({ offered: true, refunded: null });
        is = await about("paying");
        expect(is.money.priceOffer).toEqual({ amount: 21, accepted: false });
        expect(is.row["price_moves_at"]).toBeNull();
        await asksFirst("off");
        await at.set("levels", level!["id"], { price: "23.00" });
        expect(is.mails).toEqual([]);
        expect(await at.owner.port.act(is.money.id, { action: "move-price" })).toEqual({ offered: false, refunded: null });
        const mail = await until(async () => { await at.later(at.now() + MINUTE); return (await about("paying")).mails.find((m) => m["status"] === "sent"); }, "the e-mail about the new price", 60_000, 1000);
        expect(mail).toBeDefined();
        is = await about("paying");
        expect(is.money.priceConsent).toBe(false);
        expect(Date.parse(String(is.row["price_moves_at"])) - at.now()).toBeGreaterThan(29 * 24 * HOUR);
        expect(is.mails).toHaveLength(1);
        // What does not go out the first time goes half a minute later, on the server's clock.
        const letter = await until(async () => { await at.later(at.now() + MINUTE); return (await at.mails()).find((m) => /Until then you pay what you pay now/.test(m.text)); }, "the letter", 60_000, 1000).catch(async (error: unknown) => {
          throw new Error(`${String(error)}\n${(await at.mails()).slice(-6).map((m) => `${m.subject}\n${m.text.slice(0, 400)}`).join("\n---\n")}\n${await at.lateMail()}`);
        });
        expect(letter.text).toMatch(/From [^{]*\d{4}, Harbour costs €23\.00\./);
        expect(letter.subject).toMatch(/Harbour costs €23\.00 from [^{]*\d{4}$/);
        expect(letter.text).toMatch(/cancel before that day/);
      });
      it("no e-mail carries the link of a call, and every link leads to this community", async () => {
        const all = await at.mails();
        expect(all.length).toBeGreaterThan(15);
        for (const mail of all) {
          expect(`${mail.subject}\n${mail.text}\n${mail.html ?? ""}`, mail.subject).not.toMatch(SECRETS);
          for (const [address] of mail.text.matchAll(/https?:\/\/[^\s)>\]]+/g)) expect(address.startsWith(at.base) || /adminium\.dev|harbour\.example/.test(address), `${mail.subject}: ${address}`).toBe(true);
        }
      });
      it("the signed-in link in a mail opens nothing by itself: a stranger who has it reads nothing", async () => {
        const [mail] = await at.letters(/answered your post/);
        const link = /https?:\/\/[^\s)>\]]*posts\/(\d+)/.exec(mail!.text);
        expect(link, mail!.text).not.toBeNull();
        const stranger = await at.visitor();
        expect((await at.ask(stranger, "GET", at.door("one_post", link![1]))).status).toBeGreaterThanOrEqual(400);
      });
    });
});
