/**
 * WHO SEES WHAT, tried by the people themselves: every kind of person (`testing/matrix.ts`) with their own key and sign-in, at
 * every door behind the gate, against every kind of space: in the list, by its number, its files, and what they may write.
 *
 * Asked by hand and not through the page's port, as somebody would who reads the page's code.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { reasonOf } from "../data/join/paying.ts";
import DOORS from "../data/core/doors.json" with { type: "json" };
import { ENGINES } from "../testing/contract-harness.ts";
import { communityOn, DAY, HOUR, MINUTE, why, type Person, type Row } from "../testing/community.ts";
import { FILES, may, PEOPLE, READS, SPACES, writes, WRITES, type PersonKey, type SpaceKey, type Things } from "../testing/matrix.ts";

const KEYS = Object.keys(SPACES) as SpaceKey[];
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

describe.skipIf(why !== null)(`who sees what${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "spaces");
      const who = {} as Record<PersonKey, Person>;
      const things = {} as Record<SpaceKey, Things>;
      const levels = {} as Record<"level" | "dearer" | "trial", Row>;

      beforeAll(async () => {
        for (const [key, more] of Object.entries({ level: {}, dearer: { price: "49.00" }, trial: { trial_days: 14 } })) levels[key as keyof typeof levels] = await at.make("levels", { name: `The ${key} one`, price: "19.00", period: "month", active: true, on_shop: true, ...more });
        for (const key of KEYS) {
          const picture = await at.upload("spaces", "picture");
          const space = await at.make("spaces", { name: `The ${key} space`, kind: "talk", picture, ...SPACES[key] });
          things[key] = { space: String(space["id"]) } as Things;
        }
        for (const [level, spaces] of [["level", ["level", "closed"]], ["trial", ["level", "closed"]], ["dearer", ["dearer"]]] as const)
          for (const space of spaces) await at.make("level_spaces", { level_id: levels[level]["id"], space_id: things[space].space });

        // ── the people ──
        who.visitor = await at.visitor();
        who.account = await at.account("account");
        for (const key of ["free", "invited", "helper", "struck"] as const) who[key] = await at.member(key);
        for (const key of ["paying", "ended", "paused", "banned"] as const) who[key] = await at.member(key, levels.level);
        who.trial = await at.member("trial", levels.trial);
        who.scheduled = await at.member("scheduled", levels.level, false);
        for (const key of ["invited", "helper", "struck"] as const) {
          const row = await at.make("space_people", { space_id: things.invited.space, person_id: who[key].id, role: key === "helper" ? "helper" : "member" });
          if (key === "struck") await at.set("space_people", row["id"], { left_at: at.iso(at.now()) });
        }
        // Keeps order in every space, and is on every list for it.
        const keeper = await at.member("keeper");
        // The two who wait, and one who pays without having been let in: while the team lets people in by hand.
        const [settings] = await at.rows("settings");
        await at.set("settings", settings!["id"], { joining: "approval" });
        for (const key of ["waiting", "refused"] as const) {
          who[key] = await at.account(key);
          await at.asks(who[key]);
        }
        await at.set("admissions", (await at.admissionOf(who.refused))["id"], { state: "refused" });
        who.notin = await at.account("notin", true);
        await at.asks(who.notin);
        // Adminium starts no contract for somebody the team has not let in, whatever a page asks for.
        expect((await who.notin.port.memberships.available()).admitted).toBe(false);
        expect(reasonOf(await at.buys(who.notin, levels.level).catch((error: unknown) => error))).toBe("not-admitted");
        // ── what stands in each space ──
        const now = at.now();
        const team_id = (await at.make("team", { name: "Mara" }))["id"];
        for (const key of KEYS) {
          const space_id = things[key].space;
          const helper = await at.make("space_people", { space_id, person_id: keeper.id, role: "helper" });
          const post = await at.make("posts", { space_id, by_team: true, team_id, title: `Secret of ${key}`, body: `Body of ${key}`, pinned_at: at.iso(now - MINUTE), pictures: [await at.upload("posts", "pictures")], files: [await at.upload("posts", "files", PDF, "a.pdf")] });
          const comment = await at.make("comments", { space_id, post_id: post["id"], by_team: true, team_id, body: `Answer in ${key}` });
          const event = await at.make("events", { space_id, title: `Evening of ${key}`, starts_at: at.iso(now + 55 * MINUTE), ends_at: at.iso(now + 4 * HOUR), call_link: `https://call.example.com/${key}` });
          await at.set("events", event["id"], { state: "published" });
          const collection = await at.make("collections", { space_id, title: `Shelf of ${key}` });
          const item = await at.make("library_items", { space_id, collection_id: collection["id"], title: `Sheet of ${key}`, kind: "file", file: await at.upload("library_items", "file", PDF, "b.pdf"), picture: await at.upload("library_items", "picture"), published_at: at.iso(now - DAY) });
          Object.assign(things[key], { post: String(post["id"]), comment: String(comment["id"]), event: String(event["id"]), collection: String(collection["id"]), item: String(item["id"]), helper: String(helper["id"]) });
        }
        await at.decide(who.paused, "paused", { days: 7 });
        await at.decide(who.banned, "banned", { money: "keep" });
        const money = await at.owner.port.money(String((await at.rows("memberships")).find((m) => String(m["person_id"]) === who.ended.id)!["id"]));
        await at.owner.port.act(money!.id, { action: "cancel-now", refund: null });
      }, 900_000);

      it("whoever is paused may keep what they pay for, and whoever is banned may not begin it again", async () => {
        const admitted = async (who: Person) => (await who.port.memberships.available()).admitted;
        expect([await admitted(who.paused), await admitted(who.banned)]).toEqual([true, false]);
        const id = (await who.paused.port.memberships.mine()).memberships[0]!.id;
        await who.paused.port.memberships.cancel(id, { locale: "en-US" });
        await who.paused.port.memberships.undoCancel(id);
        expect((await who.paused.port.memberships.mine()).memberships[0]).toMatchObject({ status: "active", endsAt: null });
      });
      it("the ones who pay, pay: also whoever is banned or paused, and nobody who was never let in", async () => {
        const status = async (key: PersonKey) => (await at.rows("memberships")).find((m) => String(m["person_id"]) === who[key].id)?.["status"];
        expect({ paying: await status("paying"), trial: await status("trial"), scheduled: await status("scheduled"), notin: await status("notin"), paused: await status("paused"), ended: await status("ended") }).toEqual({ paying: "active", trial: "trial", scheduled: "scheduled", notin: undefined, paused: "active", ended: "ended" });
        // Nothing is charged before the first day.
        const [paid, waiting] = [who.paying, who.scheduled].map((p) => p.id);
        const periods = await at.rows("membership_periods");
        const of = new Map((await at.rows("memberships")).map((m) => [String(m["id"]), String(m["person_id"])]));
        expect(periods.filter((p) => p["state"] === "paid").map((p) => of.get(String(p["membership_id"])))).toContain(paid);
        expect(periods.map((p) => of.get(String(p["membership_id"])))).not.toContain(waiting);
        // A ban stops the renewal, or leaves it to the owner; it does not end what is paid.
        expect(["active", "ending"]).toContain(await status("banned"));
      });

      for (const person of PEOPLE)
        describe(person, () => {
          it("is who they say: signed in, or a stranger", async () => expect((await at.ask(who[person], "GET", at.door("people"))).status === 200).toBe(person !== "visitor"));
          for (const { door, column, of } of READS)
            it(`${door}: in the list and by its number, only what is theirs`, async () => {
              const seen = new Set((await at.list(who[person], door)).map((r) => String(r[column])));
              const got: Record<string, string> = {};
              for (const space of KEYS) {
                const one = await at.ask(who[person], "GET", at.door(door, things[space][of]));
                const listed = seen.has(things[space][of]);
                got[space] = listed && one.status === 200 ? "r" : !listed && one.status >= 400 ? "" : `listed ${String(listed)}, by number ${String(one.status)}`;
              }
              expect(got).toEqual(Object.fromEntries(KEYS.map((space) => [space, may(person, space) === "" ? "" : "r"])));
            });
          it("files: only of what they may read", async () => {
            for (const { door, of, column } of FILES) {
              const got: Record<string, boolean> = {};
              for (const space of KEYS) {
                const row = (await at.rows({ space: "spaces", post: "posts", item: "library_items" }[of as "space" | "post" | "item"])).find((r) => String(r["id"]) === things[space][of])!;
                const held = row[column];
                const list = typeof held === "string" && held.startsWith("[") ? (JSON.parse(held) as unknown[]) : held;
                const first = Array.isArray(list) ? (list[0] as string | { id: string }) : null;
                const file = first === null ? "" : `?file=${typeof first === "string" ? first : first.id}`;
                const shown = await at.shot(who[person], door, things[space][of], column);
                if (shown !== null) {
                  got[space] = shown;
                  continue;
                }
                const reply = await at.ask(who[person], "GET", `files/${DOORS[door]}/${things[space][of]}/${column}${file}`);
                got[space] = reply.status === 200 && reply.bytes.length > 0;
              }
              expect(got, `${door}.${column}`).toEqual(Object.fromEntries(KEYS.map((space) => [space, may(person, space) !== ""])));
            }
          });
          it("writes: only where they may", async () => {
            for (const { door, values } of WRITES) {
              const got: Record<string, boolean | string> = {};
              for (const space of KEYS) {
                const reply = await at.ask(who[person], "POST", at.door(door), { values: values(things[space]) });
                got[space] = reply.status < 300 ? true : writes(person, space, door) ? `refused: ${String(reply.status)} ${String(reply.code)} ${JSON.stringify(reply.body).slice(0, 300)}` : false;
              }
              expect(got, door).toEqual(Object.fromEntries(KEYS.map((space) => [space, writes(person, space, door)])));
            }
          });
          it("asks for words, a count or another order, and learns nothing by it", async () => {
            const hidden = KEYS.filter((space) => may(person, space) === "");
            for (const more of ["search=Secret", "q=Secret", `space_id=${things[hidden[0]!].space}`, `where=${encodeURIComponent(JSON.stringify({ and: [{ column: "space_id", op: "eq", value: things[hidden[0]!].space }] }))}`, "count=exact", "order=title.asc", "select=id,body,space_id,tell_all"]) {
              const reply = await at.ask(who[person], "GET", `${at.door("feed")}?${more}`);
              const text = reply.bytes.toString("utf8");
              for (const space of hidden) expect(text, `${more}: ${space}`).not.toMatch(new RegExp(`(Secret|Body) of ${space}\\b`));
              expect(text, more).not.toContain("tell_all");
            }
          });
        });

      it("who keeps order is told by the card, never by the person or the rest of the list", async () => {
        const rows = await at.list(who.invited, "helpers");
        const cards = new Map((await at.rows("profiles")).map((c) => [String(c["id"]), String(c["name"])]));
        expect(rows.map((r) => Object.keys(r).sort())).toEqual(rows.map(() => ["id", "profile_id", "role", "space_id"]));
        // Two in the invited space; the member on its list and the one struck off it are not among them.
        expect(rows.filter((r) => String(r["space_id"]) === things.invited.space).map((r) => cards.get(String(r["profile_id"]))).sort()).toEqual(["helper Card", "keeper Card"]);
      });
      it("nobody's door shows the call link among the events, nor any of them the comments of others", async () => {
        const [event] = await at.list(who.paying, "events");
        expect(Object.keys(event!)).not.toContain("call_link");
        const answers = await at.list(who.paying, "my_answers");
        expect(answers.every((a) => String(a["person_id"]) === who.paying.id)).toBe(true);
      });
    });
});
