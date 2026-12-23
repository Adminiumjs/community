// @vitest-environment happy-dom
/** The members' pages as they are today, on the sample: nobody sees past the gate, no word is lost, and nothing is offered that waits. */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Refused } from "../../../data/core/port.ts";
import { World } from "../../../data/sample/memory.ts";
import { forgetMemory } from "../../../data/talk/drafts.ts";
import { app, refreshMe } from "../../../state/app.ts";
import type { MemberView } from "../../../surface-nav.ts";
import { clean, control, dialog, field, has, openMember, press, settle, textOf, type } from "../../../testing/render.tsx";

const world = () => new World();
const id = (label: string, w = world()) => w.idOf(label);
/** The page looks again, as it does once a minute. */
const aMinuteOn = async (w: World) => {
  w.now += 61_000;
  const at = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
  await act(async () => window.dispatchEvent(new Event("focus")));
  await settle();
  at.mockRestore();
};
const main = () => document.querySelector("main")!;
beforeEach(() => {
  forgetMemory();
  localStorage.clear();
});
afterEach(async () => {
  await clean();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const PAGES: [MemberView, string | null][] = [["home", null], ["spaces", null], ["space", "space:hello"], ["space", "space:feedback"], ["space", "space:announcements"], ["space", "space:recordings"], ["post", "post:P4"], ["write", null], ["replies", null], ["events", null], ["event", "event:water"], ["event", "event:paper"], ["event", "event:hands"], ["event", "event:altona"], ["library", null], ["item", "item:1"], ["item", "item:4"], ["members", null], ["card", "card:samuel"], ["card", "card:jonas"], ["search", null]];
describe("every page", () => {
  for (const [view, label] of PAGES)
    it(`${view} ${label ?? ""}: one heading, in three languages, and nothing that waits`, async () => {
      for (const locale of ["en-US", "de-DE", "ar-EG"]) {
        const { page } = await openMember(view, { as: "jonas", rest: label === null ? null : id(label), locale });
        expect(page.querySelectorAll("h1"), `${locale}: ${textOf(page)}`).toHaveLength(1);
        expect(textOf(page), locale).not.toMatch(/\b(?:tk|wr|pt|sp|home|fm|ev|li|mb|se)\.[a-zA-Z]+\b/);
        expect([...page.querySelectorAll("button, a")].filter((el) => textOf(el) === "" && el.getAttribute("aria-label") === null)).toEqual([]);
        if (locale === "en-US") for (const waits of [/^Answer( |$)/, /^Follow/, /^Search$/, /^Ask$/]) expect(has(main(), waits), `${String(waits)} on ${view}`).toBe(false);
      }
    });
});

describe("the gate", () => {
  it("a space of another level says which holds it, and nothing of what is in it", async () => {
    const w = world();
    const { page } = await openMember("space", { as: "lucia", rest: id("space:feedback"), world: w });
    expect(textOf(page)).toContain("Harbour");
    for (const p of w.list("posts").filter((r) => r["space_id"] !== null)) if (p["title"] === "Why does this hand look like a glove?") expect(textOf(page)).not.toContain(String(p["title"]));
    expect(page.querySelectorAll("main img").length).toBe(0);
  });
  for (const [view, label, secret] of [["post", "post:P4", "glove"], ["event", "event:round4", "Studio round"], ["item", "item:1", "Hands"]] as const)
    it(`${view}: another level's is simply not there`, async () => {
      const { page } = await openMember(view, { as: "lucia", rest: id(label) });
      expect(textOf(main())).not.toContain(secret);
      expect(textOf(main())).toContain("space you aren't in");
      expect(page.querySelectorAll("main img, main iframe").length).toBe(0);
    });
  it("the library is one sentence for somebody whose level has none", async () => {
    await openMember("library", { as: "lucia" });
    expect(textOf(main())).toContain("The library is part of Harbour.");
    expect(textOf(main())).not.toContain("Hands, live");
  });
  for (const [view, label, said] of [["space", "space:pier", "Drew my boots"], ["post", "post:P3", "ferries"], ["home", null, "ferries"]] as const)
    it(`${view}: what stands on the page goes with a ban, at the next look`, async () => {
      const w = world();
      await openMember(view, { as: "jonas", world: w, rest: label === null ? null : id(label) });
      expect(textOf(main())).toContain(said);
      w.list("admissions").find((a) => a["@label"] === "admission:jonas")!["state"] = "banned";
      await aMinuteOn(w);
      expect(textOf(document.body)).not.toContain(said);
    });
  it("somebody paused reads, and writes nowhere", async () => {
    await openMember("space", { as: "oskar", rest: id("space:pier") });
    expect(textOf(main())).toContain("Writing is paused");
    expect(has(main(), /^Write/)).toBe(false);
    await openMember("write", { as: "oskar" });
    expect(main().querySelector("textarea") === null).toBe(true);
    await openMember("event", { as: "oskar", rest: id("event:open") });
    expect(has(main(), "I'm coming")).toBe(false);
  });
});

describe("writing", () => {
  const written = (w: World, body: string) => w.list("posts").filter((p) => p["body"] === body).length;
  it("a draft is there again after a reload, and goes once it is in, as one post after a double press", async () => {
    const w = world();
    await openMember("write", { as: "jonas", rest: id("space:pier"), world: w });
    await type(main().querySelector("textarea"), "Fog on the pier.");
    await clean();
    await openMember("write", { as: "jonas", world: w });
    const box = main().querySelector("textarea")!;
    expect(box.value).toBe("Fog on the pier.");
    const post = control(main(), "Post");
    await act(async () => { post.click(); post.click(); });
    await settle();
    expect(written(w, "Fog on the pier.")).toBe(1);
    expect(app.get().view).toBe("post");
    await openMember("write", { as: "jonas", world: w });
    expect(main().querySelector("textarea")!.value).toBe("");
  });
  it("keeps the words when the connection is gone, and when the sign-in is", async () => {
    const w = world();
    const { port } = await openMember("write", { as: "jonas", rest: id("space:pier"), world: w });
    const make = port.make;
    await type(main().querySelector("textarea"), "In the tunnel.");
    port.make = async () => { throw new TypeError("Failed to fetch"); };
    await press(control(main(), "Post"));
    expect(textOf(main())).toContain("You're offline");
    expect(main().querySelector("textarea")!.value).toBe("In the tunnel.");
    port.make = async () => { throw new Refused(401, "PUBLIC_CLAIM_REQUIRED", ""); };
    await press(control(main(), "Post"));
    expect(app.get().view).toBe("signin");
    port.make = make;
    await openMember("write", { as: "jonas", rest: id("space:pier"), world: w });
    expect(main().querySelector("textarea")!.value).toBe("In the tunnel.");
    await press(control(main(), "Post"));
    expect(written(w, "In the tunnel.")).toBe(1);
  });
  it("what is said about a picture is written with it, moves with it, and is still there after a reload", async () => {
    // Nothing scrolls here, so every picture counts as near.
    vi.stubGlobal("IntersectionObserver", undefined);
    const w = world();
    const picture = (name: string) => new File(["x"], name, { type: "image/png" });
    const choose = async (files: File[]) => {
      const input = main().querySelector<HTMLInputElement>('input[type="file"][accept*="image"]')!;
      Object.defineProperty(input, "files", { value: files, configurable: true });
      await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
      await settle();
    };
    const boxes = () => [...main().querySelectorAll<HTMLTextAreaElement>(".tk-shot textarea")];
    await openMember("write", { as: "jonas", rest: id("space:pier"), world: w });
    await type(main().querySelector("textarea"), "Two birds.");
    await choose([picture("a.png"), picture("b.png")]);
    expect(boxes().length).toBe(2);
    await type(boxes()[1]!, "A heron");
    await clean();
    await openMember("write", { as: "jonas", rest: id("space:pier"), world: w });
    expect(textOf(main())).toContain("Choose them again: 2.");
    await choose([picture("a.png"), picture("b.png")]);
    expect(boxes().map((b) => b.value)).toEqual(["", "A heron"]);
    await press(control(main(), "Move picture 2 up"));
    expect(boxes().map((b) => b.value)).toEqual(["A heron", ""]);
    await press(control(main(), "Post"));
    expect(w.list("posts").find((p) => p["body"] === "Two birds.")!["picture_words"]).toBe("1. A heron");
    expect(main().querySelector('img[alt="A heron"]') === null).toBe(false);
  });
  it("a photo counts as on its way while it is made smaller, doesn't go once taken out, and is told when it stays too large", async () => {
    const { port } = await openMember("write", { as: "jonas", rest: id("space:pier"), world: world() });
    const upload = vi.spyOn(port, "upload");
    const held: ((e: unknown) => void)[] = [];
    vi.stubGlobal("createImageBitmap", () => new Promise((_, no) => held.push(no)));
    const choose = async (size: number) => {
      const file = new File(["x"], "image.jpg", { type: "image/jpeg" });
      Object.defineProperty(file, "size", { value: size });
      const input = main().querySelector<HTMLInputElement>('input[type="file"][accept*="image"]')!;
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
      await settle();
    };
    const giveUp = async () => { await act(async () => held.shift()!(new Error("no"))); await settle(); };
    await type(main().querySelector("textarea"), "Fog.");
    await choose(10);
    expect(textOf(main())).toContain("Picture or file 1 of 1 is on its way");
    expect((control(main(), "Post") as HTMLButtonElement).disabled).toBe(true);
    await press(control(main(), "Remove 1"));
    await giveUp();
    expect(upload).not.toHaveBeenCalled();
    await choose(9 * 1024 * 1024);
    await type(main().querySelector(".tk-shot textarea"), "A lamp");
    await giveUp();
    expect(upload).not.toHaveBeenCalled();
    expect(textOf(main())).toContain("This one is 9 MB.");
    await choose(10);
    expect(main().querySelector<HTMLTextAreaElement>(".tk-shot textarea")!.value).toBe("A lamp");
    await giveUp();
    expect(upload).toHaveBeenCalledTimes(1);
    expect((control(main(), "Post") as HTMLButtonElement).disabled).toBe(false);
  });
  it("a question needs its question, and a film a film's address", async () => {
    await openMember("write", { as: "jonas", rest: id("space:feedback") });
    const post = control(main(), "Post") as HTMLButtonElement;
    await type(main().querySelector("textarea"), "Only the text.");
    expect(post.disabled).toBe(true);
    await type(field(main(), "Your question"), "Is this a boat?");
    expect(post.disabled).toBe(false);
    await press(control(main(), "Film link"));
    await type(field(main(), /Film link/), "https://example.com/film");
    expect(post.disabled).toBe(true);
    expect(textOf(main())).toContain("isn't the address of a film");
    await type(field(main(), /Film link/), "https://youtu.be/dQw4w9WgXcQ");
    expect(post.disabled).toBe(false);
  });
  it("a name goes to the end of a text nobody has been in yet", async () => {
    const w = world();
    await openMember("write", { as: "jonas", rest: id("space:pier"), world: w });
    await type(main().querySelector("textarea"), "Fog again.");
    await clean();
    await openMember("write", { as: "jonas", rest: id("space:pier"), world: w });
    main().querySelector("textarea")!.setSelectionRange(0, 0);
    await press(control(main(), "Name somebody"));
    expect(main().querySelector("textarea")!.value).toBe("Fog again. @");
  });
  it("a post is changed and taken back by who wrote it, and by nobody else", async () => {
    const w = world();
    const mine = w.list("posts").filter((p) => p["person_id"] !== null && w.open("posts", p)["person_id"] === w.idOf("person:jonas") && p["state"] === "shown");
    const one = String(w.open("posts", mine.at(-1)!)["id"]);
    await openMember("post", { as: "jonas", rest: one, world: w });
    await press(control(main(), /^Your post|^More about/));
    await press(control(dialog(), /^Take back/));
    await press(control(dialog(), /^Take/));
    expect(w.find("posts", one)).toMatchObject({ state: "taken_back", body: null });
    await openMember("post", { as: "samuel", rest: one, world: w });
    expect(textOf(main())).toContain("This post isn't here any more.");
    await openMember("post", { as: "jonas", rest: id("post:P3"), world: w });
    await press(control(main(), /^More about/));
    expect(has(dialog(), /^Take back|^Edit/)).toBe(false);
  });
});

describe("what strangers write", () => {
  it("is text: no HTML, no address that runs, and nothing is fetched for it", async () => {
    const w = world();
    const row = w.find("posts", id("post:P3"))!;
    row["body"] = '<img src=x onerror="alert(1)"> <b>bold</b> javascript:alert(1) data:text/html,x https://example.org/a?b=1. www.example.net http://example.com';
    row["title"] = "<script>alert(1)</script>";
    await openMember("post", { as: "jonas", rest: id("post:P3"), world: w });
    expect(main().querySelectorAll("script, b[onerror], img[src='x'], iframe").length).toBe(0);
    expect(textOf(main())).toContain('<img src=x onerror="alert(1)"> <b>bold</b>');
    const links = [...main().querySelectorAll<HTMLAnchorElement>(".tk-words a")];
    expect(links.map((a) => a.getAttribute("href"))).toContain("https://example.org/a?b=1");
    for (const a of links) {
      expect(a.getAttribute("href")).toMatch(/^https?:/);
      expect(a.rel).toContain("noopener");
      expect(a.rel).toContain("noreferrer");
    }
  });
  it("a film calls nobody before the press", async () => {
    const w = world();
    w.find("posts", id("post:P3"))!["film_link"] = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    await openMember("post", { as: "jonas", rest: id("post:P3"), world: w });
    expect(main().innerHTML).not.toMatch(/src="https:\/\/(?!localhost)/);
    await press(control(main(), /^Play/));
    expect(main().querySelector("iframe")!.src).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  });
});

describe("events", () => {
  it("gives a link for one's calendar, a new one, and none any more", async () => {
    await openMember("events", { as: "jonas" });
    await press(control(main(), "Put them in my calendar"));
    const link = () => (field(main(), "Your link") as HTMLInputElement).value;
    const first = link();
    expect(first).toMatch(/^https:/);
    await press(control(main(), "Make a new one"));
    await press(control(dialog(), "Make a new one"));
    expect(link()).not.toBe(first);
    await press(control(main(), "Stop this link"));
    await press(control(dialog(), "Stop this link"));
    expect(has(main(), "Copy the link")).toBe(false);
  });
  it("the way to the call is there for its hours only", async () => {
    const at = async (now: string) => {
      const w = world();
      w.now = Date.parse(now);
      await openMember("event", { as: "jonas", rest: id("event:water"), world: w });
      return main().querySelectorAll('a.btn[href^="https"]').length;
    };
    expect([await at("2027-01-14T12:00:00+01:00"), await at("2027-01-14T17:20:00+01:00"), await at("2027-01-14T18:20:00+01:00"), await at("2027-01-16T12:00:00+01:00")]).toEqual([0, 1, 1, 0]);
  });
  it("a yes and a no are counted once each", async () => {
    const w = world();
    await openMember("event", { as: "henrik", rest: id("event:water"), world: w });
    const n = () => Number(w.find("events", id("event:water"))!["coming"]);
    const before = n();
    await press(control(main(), "I'm coming"));
    expect(n()).toBe(before + 1);
    expect(textOf(main())).toContain("You're coming.");
    await press(control(main(), "No longer coming"));
    expect(n()).toBe(before);
  });
  it("a full one takes nobody", async () => {
    const w = world();
    w.find("events", id("event:water"))!["places"] = 21;
    await openMember("event", { as: "henrik", rest: id("event:water"), world: w });
    expect(textOf(main())).toContain("All 21 places are taken.");
    expect(has(main(), "I'm coming")).toBe(false);
  });
  it("thanks only those who came", async () => {
    for (const [as, said] of [["jonas", "Thank you for coming."], ["henrik", "This one is over."]] as const) {
      const w = world();
      w.now = Date.parse("2027-01-15T10:00:00+01:00");
      await openMember("event", { as, rest: id("event:water"), world: w });
      expect(textOf(main())).toContain(said);
    }
  });
  it("says a cancelled one is off, and why", async () => {
    await openMember("event", { as: "jonas", rest: id("event:paper") });
    expect(textOf(main())).toContain("Ben has lost his voice.");
    expect(has(main(), "I'm coming")).toBe(false);
  });
});

describe("the other members", () => {
  it("only who chose it is in the list, and the search finds by name", async () => {
    const w = world();
    await openMember("members", { as: "jonas", world: w });
    const listed = w.list("profiles").filter((p) => p["listed"] === true).map((p) => String(p["name"]));
    const not = w.list("profiles").filter((p) => p["listed"] !== true && p["name"] !== null).map((p) => String(p["name"]));
    expect(not.length).toBeGreaterThan(0);
    for (const name of not) expect(textOf(main())).not.toContain(name);
    await type(main().querySelector("input"), "sam");
    expect(textOf(main())).toContain("Samuel Brandt");
    expect(textOf(main())).not.toContain("Aiko");
    expect(listed).toContain("Samuel Brandt");
  });
  it("names who keeps order: in the space, and in the list", async () => {
    await openMember("space", { as: "jonas", rest: id("space:feedback") });
    expect(textOf(main())).toContain("Helper in Feedback");
    await openMember("members", { as: "jonas" });
    await press(control(main(), "Helpers"));
    expect(textOf(main())).toContain("Ines Carvalho");
    expect(textOf(main())).not.toContain("Samuel Brandt");
  });
  it("asks once whether somebody wants to be in it, and does as they say", async () => {
    const w = world();
    const card = w.list("profiles").find((p) => p["@label"] === "card:jonas")!;
    card["listed"] = false;
    await openMember("members", { as: "jonas", world: w });
    await press(control(main(), "No"));
    expect(card["listed"]).toBe(false);
    await openMember("members", { as: "jonas", world: w });
    expect(has(main(), "Yes, show me")).toBe(false);
  });
  it("hides somebody from one's own view, and shows them again", async () => {
    const w = world();
    await openMember("card", { as: "jonas", rest: id("card:samuel"), world: w });
    await press(control(main(), "Hide from my view"));
    await press(control(dialog(), /^Hide/));
    await openMember("space", { as: "jonas", rest: id("space:pier"), world: w });
    expect(textOf(main())).not.toContain("Drew my boots");
    await openMember("space", { as: "aiko", rest: id("space:pier"), world: w });
    expect(textOf(main())).toContain("Drew my boots");
    await openMember("card", { as: "jonas", rest: id("card:samuel"), world: w });
    await press(control(main(), "Show again"));
    await openMember("space", { as: "jonas", rest: id("space:pier"), world: w });
    expect(textOf(main())).toContain("Drew my boots");
  });
  it("one's own card is changed there", async () => {
    const w = world();
    await openMember("card", { as: "jonas", rest: id("card:jonas"), world: w });
    await press(control(main(), "Edit"));
    await type(field(dialog(), "Place"), "Wedel");
    await press(control(dialog(), "Save"));
    await refreshMe();
    await settle();
    expect(textOf(main())).toContain("Wedel");
  });
});

describe("an event with no place left", () => {
  it("offers the waiting list, says what comes next, and lets go again", async () => {
    const w = world();
    const event = w.list("events").find((e) => e["title"] === "Open table")!;
    for (const r of w.list("event_replies").filter((x) => w.open("event_replies", x)["person_id"] === w.idOf("person:jonas"))) w.drop("event_replies", r);
    const coming = Number(w.open("events", event)["coming"]);
    w.patch("events", event, { places: coming, move_note: "Ben has another evening then." });
    const { page } = await openMember("event", { as: "jonas", world: w, rest: w.idOf(event["@label"]!) });
    expect(textOf(page)).toContain(`All ${String(coming)} places are taken.`);
    expect(textOf(page)).toContain("Ben has another evening then.");
    expect(has(page, /^I'm coming$/)).toBe(false);
    await press(control(page, "Put me on the waiting list"));
    expect(textOf(page)).toContain("You are on the waiting list.");
    expect(w.open("events", event)).toMatchObject({ coming, waiting: 1 });
    await press(control(page, "Take me off the list"));
    expect(w.open("events", event)["waiting"]).toBe(0);
    expect(has(page, /^Put me on the waiting list$/)).toBe(true);
  });
});
