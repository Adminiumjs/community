/** Home for somebody who has an account and is not in: what is missing, and what is still theirs to do. */
import type { MemberScreenProps } from "../../../app/screens.ts";
import { JoinForm } from "./parts/JoinForm.tsx";
import { OneColumn } from "./parts/Side.tsx";
import { Stands } from "./parts/Stands.tsx";

export default function Standing({ port, community, me }: MemberScreenProps) {
  if (me === null) return null;
  return <OneColumn community={community}>{me.standing === "new" ? <JoinForm port={port} community={community} me={me} /> : <Stands port={port} community={community} me={me} />}</OneColumn>;
}
