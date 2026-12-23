/** The piece two groups of the team's pages share, kept out of the members' build (`app/pieces.tsx` holds the ones for both). */
import { lazy } from "react";

import { held } from "../app/pieces.tsx";
import type { TeamPort } from "./port.ts";

/** Pause or ban a member, with the money when a membership runs. Opened from a report and from a member's page. */
export interface BanSheetProps {
  port: TeamPort;
  person: { id: string; name: string; admissionId: string };
  /** The report it decides, if one. */
  reportId: string | null;
  start: "pause" | "ban";
  onClose: (decisionId: string | null) => void;
}
export const BanSheet = held<BanSheetProps>(lazy(() => import("../screens/staff/order/BanSheet.tsx")));
