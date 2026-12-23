/**
 * The three pieces two groups of pages share. One group owns the file, the other opens it by the name here; what goes in and
 * what comes back is fixed here, so neither waits for the other.
 * What only the team opens is in `staff/pieces.tsx`: a build makes a file of every piece named here.
 */
import { Suspense, type ComponentType, type ReactNode } from "react";

import { Loading } from "../components/States.tsx";
import type { Community, Me } from "../data/core/community.ts";
import type { MemberPort, Row } from "../data/core/port.ts";
import { piece } from "../lib/pieces.tsx";
import { CaughtHere } from "./Caught.tsx";

/** Report a post, an answer or a card. Opened from a post, an answer, and a member's page. */
export interface ReportSheetProps {
  port: MemberPort;
  about: { target: "post" | "comment" | "card"; id: string; spaceId: string };
  /** `ref`: the report's number, once it was sent. */
  onClose: (ref: string | null) => void;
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

export function held<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): (props: P) => ReactNode {
  const Piece = piece(load);
  return (props: P) => (
    <CaughtHere>
      <Suspense fallback={<Loading />}>
        <Piece {...props} />
      </Suspense>
    </CaughtHere>
  );
}
export const ReportSheet = held<ReportSheetProps>(() => import("../screens/helper/ReportSheet.tsx"));
export const StartNow = held<StartNowProps>(() => import("../screens/visitor/pay/StartNow.tsx"));
export const EventView = held<EventViewProps>(() => import("../screens/member/events/EventView.tsx"));
