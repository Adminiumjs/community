/** A page of one column, with the community's picture beside it where there is room. */
import type { ReactNode } from "react";

import type { Community } from "../../../../data/core/community.ts";
import "../../pay/parts/join.css";

export const OneColumn = ({ community, children }: { community: Community; children: ReactNode }) => (
  <div className="jn">
    <div>{children}</div>
    {community.cover === null ? null : <div className="jn-side"><img src={community.cover} alt="" /></div>}
  </div>
);
/** The one yellow thing, with the page's own title in it. */
export const YellowTitle = ({ title, large = false, children, action }: { title: ReactNode; large?: boolean; children?: ReactNode; action?: ReactNode }) => (
  <div className="yellow col" style={{ gap: 8 }} role="status">
    <h1 style={{ fontSize: large ? 40 : 32, letterSpacing: "-.03em" }}>{title}</h1>
    {children}
    {action === undefined ? null : <div className="row wrap" style={{ marginTop: 8 }}>{action}</div>}
  </div>
);
