/** The English words, and the type of every key: what a page falls back to when a language has no word. */
import join from "../../translations/join/en-US.json" with { type: "json" };
import order from "../../translations/order/en-US.json" with { type: "json" };
import people from "../../translations/people/en-US.json" with { type: "json" };
import run from "../../translations/run/en-US.json" with { type: "json" };
import shared from "../../translations/shared/en-US.json" with { type: "json" };
import talk from "../../translations/talk/en-US.json" with { type: "json" };

export const EN = { ...shared, ...join, ...talk, ...run, ...people, ...order } as const;
export type MessageKey = keyof typeof EN;
