/**
 * The four pieces two groups of pages share. One group owns the file, the other opens it by the name here; what goes in and
 * what comes back is fixed here, so neither waits for the other.
 */
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";

import { Loading } from "../components/States.tsx";
import type { Community, Me } from "../data/core/community.ts";
import type { MemberPort, Row } from "../data/core/port.ts";
import type { TeamPort } from "../staff/port.ts";

/** Report a post, an answer or a card. Opened from a post, an answer, and a member's page. */
export interface ReportSheetProps {
  port: MemberPort;
  about: { target: "post" | "comment" | "card"; id: string; spaceId: string };
  /** `ref`: the report's number, once it was sent. */
  onClose: (ref: string | null) => void;
}
/** Pause or ban a member, with the money when a membership runs. Opened from a report and from a member's page. */
export interface BanSheetProps {
  port: TeamPort;
  person: { id: string; name: string; admissionId: string };
  /** The report it decides, if one. */
  reportId: string | null;
  start: "pause" | "ban";
  onClose: (decisionId: string | null) => void;
}
/** Start a level now and pay. Opened from the levels, and from a space that is "part of" one. */
export interface StartNowProps {
  port: MemberPort;
  community: Community;
  me: Me | null;
  levelId: string;
  /** Where the page came from, to go back there once it is open. */
  backTo: { view: "space"; id: string } | null;
  onClose: () => void;
}
/** An event as a member sees it. The team's form shows it beside the fields. */
export interface EventViewProps {
  event: Row;
  spaceName: string;
  now: number;
  /** "I'm coming" and back, or onto the waiting list; absent: only looked at. */
  onReply?: (answer: "coming" | "not_coming" | "waiting") => void;
  coming: boolean;
  /** On its waiting list. */
  waiting?: boolean;
  /** The link to the call, once it may be shown. */
  callLink: string | null;
}

const held = <P extends object>(Piece: LazyExoticComponent<ComponentType<P>>) => (props: P) => (
  <Suspense fallback={<Loading />}>
    <Piece {...props} />
  </Suspense>
);
export const ReportSheet = held<ReportSheetProps>(lazy(() => import("../screens/helper/ReportSheet.tsx")));
export const BanSheet = held<BanSheetProps>(lazy(() => import("../screens/staff/order/BanSheet.tsx")));
export const StartNow = held<StartNowProps>(lazy(() => import("../screens/visitor/pay/StartNow.tsx")));
export const EventView = held<EventViewProps>(lazy(() => import("../screens/member/events/EventView.tsx")));
