/**
 * What a level costs is asked in the currency the members' page shows, and that is Adminium's own. A new community takes that
 * one; where the two differ nothing is sold until the owner has said which is right. A membership that runs stays in the
 * currency it was sold in. The community with running ones is the last release, installed as published and updated in place.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { firstRun } from "../data/core/first-run.ts";
import { readShop } from "../data/join/offer.ts";
import { readSoldIn, saveSettings } from "../data/run/settings.ts";
import { KEY, VERSION } from "../manifest/build.ts";
import { chooseCurrency } from "../staff/TwoCurrencies.tsx";
import { communityOn, DAY, refusal, why, type Community, type Person, type Row } from "../testing/community.ts";
import { appBundle, ENGINES, lastRelease, ok, until } from "../testing/contract-harness.ts";

const LAST = why === null ? lastRelease() : null;
if (LAST === null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error("CONTRACT_LAST_TARBALL names no package of the last release");
const WORDS = { hello: "Hello", helloAbout: "", talk: "Talk", talkAbout: "", news: "News", newsAbout: "", members: "Members" };

/** What the payment service was asked for, the newest first. */
const asked = async (at: Community) => ok(await at.owner.caller.get<{ data: { rows: { asked: { amount: string; currency: string } }[] } }>("/api/v1/payments/activity")).data.rows.map((r) => r.asked);
const settings = async (at: Community): Promise<Row> => (await at.rows("settings"))[0]!;
const publish = async (at: Community) => {
  for (const [kind, body] of Object.entries({ privacy: "What we keep.", terms: "What you buy.", withdrawal_info: "Fourteen days." })) ok(await at.owner.caller.put(`/api/v1/legal/apps/${KEY}/drafts/${kind}`, { body }));
  ok(await at.owner.caller.post(`/api/v1/legal/apps/${KEY}/publish`, {}));
};
/** The currency of the members' page, and whether it sells. */
const page = async (at: Community, p: Person) => [String((await p.port.page("settings")).rows[0]!["currency"]), (await readShop(p.port)).way !== null, (await settings(at))["currency"]];

describe.skipIf(why !== null)(`the currency${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES) {
    describe.skipIf(!available)(`of a new community on ${engine}`, () => {
      const at = communityOn(engine, "currency", {}, true, { currency: "GBP" });
      it("is Adminium's own from its first row", async () => {
        expect((await firstRun(at.owner.port, WORDS))!["currency"]).toBe("GBP");
      });
    });
    describe.skipIf(!available)(`of a community with two on ${engine}`, () => {
      const at = communityOn(engine, "currency", { currency: "EUR" }, false, { currency: "GBP" });
      it("sells nothing until the owner chose, and asks for what the page shows then", async () => {
        await publish(at);
        const level = await at.level("Harbour");
        const buyer = await at.member("buyer", undefined, true, true);
        expect(await page(at, buyer)).toEqual(["EUR", false, "EUR"]);
        expect(await refusal(at.buys(buyer, level))).toBe("PUBLIC_MEMBERSHIP_REFUSED");
        expect(await asked(at)).toEqual([]);
        await chooseCurrency(at.owner.port, await settings(at), "GBP");
        expect(await page(at, buyer)).toEqual(["GBP", true, "GBP"]);
        await at.buys(buyer, level);
        expect(await asked(at)).toEqual([{ amount: "19.00", currency: "GBP" }]);
      });
    });
    describe.skipIf(!available || LAST === null)(`of memberships that run on ${engine}`, () => {
      const at = communityOn(engine, "currency", { currency: "EUR" }, false, { currency: "GBP", ...(LAST === null ? {} : { packed: LAST }) });
      let level: Row;
      let early: Person;
      let refused: unknown[] = [];
      const contract = async (p: Person) => (await at.rows("memberships")).find((m) => String(m["person_id"]) === p.id)!;
      const paid = async () => (await at.rows("payments")).map((p) => [Number(p["amount"]), p["currency"]]);
      beforeAll(async () => {
        await publish(at);
        level = await at.level("Harbour");
        early = await at.member("early", undefined, true, true);
        // The page of the last release asked Adminium at once.
        const started = await early.client.memberships.start({ plan: String(level["id"]), way: "provider", locale: "en-US", legal: { version: "1", earlyStart: true } } as never);
        // Their pay page is open: another currency now, and nothing they pay would ever be written down.
        const row = await settings(at);
        refused = [await contract(early).then((m) => m["status"]), await refusal(chooseCurrency(at.owner.port, row, "GBP")), await refusal(saveSettings(at.owner.port, row, { currency: "GBP" })), (await settings(at))["currency"], at.owner.port.currency()];
        ok(await at.owner.caller.post(`/pay/api/demo/membership/${new URL((started as { url: string }).url, at.base).pathname.split("/").filter((x) => x !== "").at(-1)!}`, { action: "succeeds" }));
        await until(async () => (await early.port.memberships.mine()).memberships.find((m) => m.status === "active"), "the membership", 60_000, 300);
        await until(async () => ((await at.rows("memberships")).every((m) => Number(m["paid_time"]) === 19) ? true : undefined), "the first payment to be written down", 60_000, 300);
      }, 600_000);

      it("is what the last release sold in, though Adminium says pounds", async () => {
        expect([await asked(at), await paid(), at.owner.port.currency()]).toEqual([[{ amount: "19.00", currency: "EUR" }], [[19, "EUR"]], "GBP"]);
      });
      it("cannot be changed while somebody signs up, nor by the settings", async () => {
        expect(refused).toEqual(["pending", "Error: memberships are paid in EUR", "Error: memberships are paid in EUR", "EUR", "GBP"]);
      });
      it("moves no row in the update", async () => {
        const all = async () => Object.fromEntries(await Promise.all(["settings", "levels", "memberships", "membership_periods", "payments"].map(async (t) => [t, await at.rows(t)] as const)));
        const before = await all();
        const app = appBundle(VERSION === LAST!.version ? { version: VERSION.replace(/\d+$/, (x) => String(Number(x) + 1)) } : {});
        expect([200, 201]).toContain((await at.owner.caller.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer)).status);
        expect(ok(await at.owner.caller.post<{ from: string; to: string }>(`/api/v1/apps/${KEY}/update`, {}))).toMatchObject({ from: LAST!.version, to: app.version });
        // Three columns are new, worked out by Adminium: empty on a membership that nobody cancelled and no term holds.
        const fresh = ["goes_on_mark", "own_minimum", "ends_there_mark"];
        const old = (rows: Row[]) => rows.map((m) => Object.fromEntries(Object.entries(m).filter(([column]) => !fresh.includes(column))));
        const after = await all();
        expect(after["memberships"]!.map((m) => fresh.map((column) => m[column]))).toEqual(before["memberships"]!.map(() => [null, null, null]));
        expect({ ...after, memberships: old(after["memberships"]!) }).toEqual({ ...before, memberships: old(before["memberships"]!) });
      });
      it("goes on for them while nothing new is sold", async () => {
        expect(await page(at, early)).toEqual(["EUR", false, "EUR"]);
        await at.later(at.now() + 32 * DAY);
        await until(async () => ((await paid()).length === 2 ? true : undefined), "the second month to be written down", 120_000, 500);
        expect([await paid(), (await contract(early))["status"]]).toEqual([[[19, "EUR"], [19, "EUR"]], "active"]);
      });
      it("stays theirs where the settings were changed by hand, and the owner can choose it again", async () => {
        const row = await settings(at);
        await at.set("settings", row["id"], { currency: "GBP" });
        await at.later(at.now() + 31 * DAY);
        await until(async () => ((await paid()).length === 3 ? true : undefined), "the third month to be written down", 120_000, 500);
        expect([(await paid())[2], (await contract(early))["status"]]).toEqual([[19, "EUR"], "active"]);
        expect(await readSoldIn(at.owner.port, await settings(at))).toEqual(["EUR"]);
        expect(await refusal(chooseCurrency(at.owner.port, await settings(at), "USD"))).toBe("Error: memberships are paid in EUR");
      });
      it("is Adminium's too once the owner says so, and somebody new is asked for what the page shows", async () => {
        await chooseCurrency(at.owner.port, await settings(at), "EUR");
        expect(at.owner.port.currency()).toBe("EUR");
        const late = await at.member("late", undefined, true, true);
        expect(await page(at, late)).toEqual(["EUR", true, "EUR"]);
        await at.buys(late, level);
        expect((await asked(at))[0]).toEqual({ amount: "19.00", currency: "EUR" });
      });
    });
  }
});
