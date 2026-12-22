/** What the pages offer now, and what waits for a later Adminium (`src/manifest/waits.ts` says why, and what is missing). */
import { waits } from "../manifest/waits.ts";

export const SEARCH = !waits("memberLists");
/** Reading other people's answers, and answering. */
export const ANSWERS = !waits("answers");
export const YEARLY = !waits("yearly");
export const APPROVE_AND_SELL = !waits("approvalFirst");
export const OWN_FILMS = !waits("films");
export const LEAVING_CHOICE = !waits("leavingChoice");
export const WEEKLY_MAIL = !waits("readerMails");
