/** JOINING, PAYING, CANCELLING AND LEAVING, as the people themselves on a real Adminium. */
import { describe, expect, it } from "vitest";

import { ENGINES } from "../testing/contract-harness.ts";
import { communityOn, why } from "../testing/community.ts";

describe.skipIf(why !== null)(`join${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "join");
      it("finds the community open", async () => {
        const visitor = await at.visitor();
        expect((await visitor.port.page("settings")).rows).toHaveLength(1);
      });
    });
});
