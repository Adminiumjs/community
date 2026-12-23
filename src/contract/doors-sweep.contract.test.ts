/**
 * WHAT IS KEPT GOES WHEN IT SAID IT WOULD: every night Adminium goes through the record classes. Tried with rows that others
 * name (an e-mail, an answer, a card), as they are in a community that is used.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { ENGINES, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, HOUR, why, type Row } from "../testing/community.ts";

describe.skipIf(why !== null)(`what is kept, and for how long${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "sweep");
      const row: Record<string, Row> = {};
      const swept = async () => (await at.owner.caller.get<{ data: { at: number | string | null } }>("/api/v1/privacy/records/sweep")).body.data;
      /** The night so many days on: three o'clock, a little before, and then the sweep has run. */
      const nightAfter = async (days: number): Promise<void> => {
        const day = new Date(at.now() + days * DAY).toISOString().slice(0, 10);
        const before = (await swept()).at;
        await at.later(Date.parse(`${day}T00:00:00Z`));
        for (let hour = 0; hour < 5; hour += 1) {
          await at.later(Date.parse(`${day}T00:59:50Z`) + hour * HOUR);
          const ran = await until(async () => ((await swept()).at !== before ? true : undefined), "the sweep", 75_000, 2000).catch(() => false);
          if (ran) return;
        }
        throw new Error("no sweep ran that night");
      };
      /**
       * So many days on, with nobody there in between. Day by day a row goes the night its time is over; after such a leap Adminium
       * first says what will go, and lets it go a week later.
       */
      const daysOn = async (days: number): Promise<void> => {
        await nightAfter(days);
        await nightAfter(8);
      };

      beforeAll(async () => {
        const open = await at.space("Open");
        const writer = await at.member("writer");
        for (const key of ["gone", "back"] as const) {
          row[key] = (await at.write(writer, "write_post", { space_id: open, kind: "post", title: key, body: `Words ${key}` })).body.data as Row;
          const decided = async (state: string) => at.set("decisions", (await at.make("decisions", { person_id: writer.id, post_id: row[key]!["id"], reason: "Looked at" }))["id"], { state });
          await decided("removed");
          if (key === "back") await decided("put_back");
        }
        const question = await at.make("join_questions", { question: "Why?", active: true });
        const [settings] = await at.rows("settings");
        await at.set("settings", settings!["id"], { joining: "approval" });
        for (const key of ["no", "after", "short", "long"] as const) {
          const person = await at.account(key);
          await at.asks(person);
          row[key] = await at.admissionOf(person);
          await at.make("join_answers", { admission_id: row[key]["id"], question_id: question["id"], answer: "To draw" });
          await at.write(person, "make_card", { admission_id: row[key]["id"], name: `${key} Card` });
          // How long is asked at the yes: a number put in later counts for whoever comes later.
          await at.set("settings", settings!["id"], { answers_days: key === "long" ? 200 : 30 });
          await at.set("admissions", row[key]["id"], key === "short" || key === "long" ? { state: "active" } : { state: "refused", refusal_note: "We are full" });
        }
        await at.set("settings", settings!["id"], { answers_days: 30 });
        await at.owner.port.update("admissions", String(row["after"]!["id"]), { state: "applied" }, "refused");
        await at.owner.port.update("admissions", String(row["after"]!["id"]), { state: "active" });
        const invitation = await at.make("invitations", { label: "Old friends" });
        row["invited"] = await at.make("invite_list", { email: `old.sweep.${engine}@community-members.dev`, name: "Old friend", basis: "asked", invitation_id: invitation["id"] });
        await at.set("invite_list", row["invited"]["id"], { state: "sent" });
        await until(async () => ((await at.rows("outbox")).filter((m) => ["invited", "refused"].includes(String(m["kind"])) && m["status"] === "sent").length >= 3 ? true : undefined), "the e-mails", 60_000, 1000);
      }, 900_000);

      it("the yes or the no says the day the answers go", async () => {
        const days = async (key: string) => {
          const a = await at.row("admissions", row[key]!["id"]);
          const from = String(a["refused_at"] ?? a["let_in_at"]);
          return Math.round((Date.parse(String(a["answers_until"])) - Date.parse(from)) / DAY);
        };
        for (const [key, about] of [["no", 90], ["after", 30], ["short", 30], ["long", 200]] as const) expect(Math.abs((await days(key)) - about), key).toBeLessThanOrEqual(1);
      });
      it("ninety days on, the words and the card of whoever was not let in are gone; whoever was let in keeps the card, and the answers as long as the settings said at the yes", async () => {
        await daysOn(93);
        const of = async (table: string) => (await at.rows(table)).map((r) => String(r["admission_id"]));
        const id = (key: string) => String(row[key]!["id"]);
        expect(await of("join_answers")).toEqual([id("long")]);
        const cards = await of("profiles");
        expect(["no", "after", "short", "long"].map((key) => cards.includes(id(key)))).toEqual([false, true, true, true]);
        expect(await at.row("admissions", row["after"]!["id"])).toMatchObject({ state: "active" });
      });
      it("ninety days on, the request itself is gone, and so is the address of whoever never came", async () => {
        // It waits for its answers and its card, and after such a leap is said once those are gone.
        await nightAfter(8);
        const gone = [(await at.rows("admissions")).some((a) => a["id"] === row["no"]!["id"]), (await at.rows("invite_list")).length];
        expect(gone).toEqual([false, 0]);
      });
      it("a pause and its end are no second yes: the day the answers go stands", async () => {
        const id = row["long"]!["id"];
        const before = await at.row("admissions", id);
        const settings = (await at.rows("settings"))[0]!;
        await at.set("settings", settings["id"], { answers_days: 300 });
        const pause = await at.make("decisions", { person_id: before["person_id"], admission_id: id, reason: "Three warnings", days: 7 });
        await at.set("decisions", pause["id"], { state: "paused" });
        expect(await at.row("admissions", id)).toMatchObject({ state: "paused", answers_until: before["answers_until"] });
        // The end of a pause is a decision of its own.
        const end = await at.make("decisions", { person_id: before["person_id"], admission_id: id, reason: "It was a mistake" });
        await at.set("decisions", end["id"], { state: "lifted" });
        expect(await at.row("admissions", id)).toMatchObject({ state: "active", answers_until: before["answers_until"] });
      });
      it("the longest of those answers go when their own time is over", async () => {
        await daysOn(120);
        expect(await at.rows("join_answers")).toEqual([]);
      });
      it("a year on, a removed post is empty, and one that was put back is not", async () => {
        await daysOn(180);
        expect(await at.row("posts", row["gone"]!["id"])).toMatchObject({ state: "removed", title: null, body: null });
        expect(await at.row("posts", row["back"]!["id"])).toMatchObject({ state: "shown", title: "back", body: "Words back" });
      });
      it("a year on, the decisions are gone too", async () => {
        // The pause above is younger, and stays.
        expect((await at.rows("decisions")).filter((d) => d["reason"] === "Looked at")).toEqual([]);
      });
    });
});
