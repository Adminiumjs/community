/** "…" at a post, an answer: what a reader may do, and what its author may. */
import { useState } from "react";

import { hrefOf } from "../../../../app/address.ts";
import { ReportSheet } from "../../../../app/pieces.tsx";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, Icon, IconBtn, type IconName } from "../../../../components/ui.tsx";
import { useI18n } from "../../../../i18n/index.tsx";
import { say } from "../../../../state/app.ts";

export const Choice = ({ icon, title, sub, onClick }: { icon: IconName; title: string; sub?: string; onClick: () => void }) => (
  <button type="button" className="tk-choice" onClick={onClick}>
    <Icon name={icon} />
    <span className="grow">
      <span className="b">{title}</span>
      {sub !== undefined ? <span className="s mu" style={{ display: "block" }}>{sub}</span> : null}
    </span>
  </button>
);
/** A yes before something that does not come back. */
export function SureSheet({ title, body, yes, no, danger = false, onYes, onClose }: { title: string; body: string; yes: string; no: string; danger?: boolean; onYes: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={title} onClose={onClose} foot={<><Btn kind={danger ? "danger" : "primary"} busy={busy} onClick={() => { setBusy(true); void onYes().finally(() => setBusy(false)); }}>{yes}</Btn><Btn onClick={onClose}>{no}</Btn></>}>
      <p>{body}</p>
    </Sheet>
  );
}

export interface PostMenuProps {
  port: Parameters<typeof ReportSheet>[0]["port"];
  about: { target: "post" | "comment"; id: string; spaceId: string };
  /** The post's own address: an answer has none. */
  postId: string;
  /** Whose it is; null: somebody who is gone. */
  name: string | null;
  own: boolean;
  team: boolean;
  editHours: number;
  onEdit?: () => void;
  onTakeBack?: () => Promise<void>;
  onHide?: () => Promise<void>;
  follow?: { on: boolean; set: (on: boolean) => void };
}
export function PostMenu({ port, about, postId, name, own, team, editHours, onEdit, onTakeBack, onHide, follow }: PostMenuProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState<"menu" | "report" | "back" | "hide" | null>(null);
  const who = name ?? t("person.former");
  const close = () => setOpen(null);
  const copy = async () => {
    const link = `${location.origin}${hrefOf("post", postId)}`;
    try {
      await navigator.clipboard.writeText(link);
      say(t("pt.copied"));
    } catch {
      say(link);
    }
    close();
  };
  return (
    <>
      <IconBtn icon="ellipsis" label={own ? t("pt.menuOwn") : t("pt.menuOf", { name: who })} aria-haspopup="dialog" onClick={() => setOpen("menu")} />
      {open === "menu" ? (
        <Sheet title={own ? t("pt.menuOwn") : t("pt.menuOf", { name: who })} onClose={close}>
          <div>
            {onEdit !== undefined ? <Choice icon="pencil" title={t("pt.edit")} sub={t("pt.editSub", { n: editHours })} onClick={() => { close(); onEdit(); }} /> : null}
            {follow !== undefined ? <Choice icon="bell" title={t(follow.on ? "pt.following" : "pt.follow")} sub={t(follow.on ? "pt.followingSub" : "pt.followSub")} onClick={() => { follow.set(!follow.on); close(); }} /> : null}
            {about.target === "post" ? <Choice icon="link" title={t("pt.copy")} sub={t("pt.copySub")} onClick={() => void copy()} /> : null}
            {onTakeBack !== undefined ? <Choice icon="undo-2" title={t("pt.back")} sub={t(about.target === "post" ? "pt.backSub" : "pt.backAnswer")} onClick={() => setOpen("back")} /> : null}
            {onHide !== undefined ? <Choice icon="eye-off" title={t("pt.hide", { name: who })} sub={t("pt.hideSub")} onClick={() => setOpen("hide")} /> : null}
            {!own ? <Choice icon="flag" title={t("pt.report")} sub={team ? t("pt.reportTeam", { link: t("legal.report") }) : t("pt.reportSub", { name: who })} onClick={() => setOpen("report")} /> : null}
          </div>
        </Sheet>
      ) : null}
      {open === "back" ? <SureSheet danger title={t("pt.backSure")} body={t(about.target === "post" ? "pt.backSub" : "pt.backAnswer")} yes={t("pt.back")} no={t("pt.keep")} onClose={close} onYes={async () => { await onTakeBack?.(); close(); }} /> : null}
      {open === "hide" ? <SureSheet title={t("pt.hideSure", { name: who })} body={t("pt.hideSub")} yes={t("pt.hideYes", { name: who })} no={t("pt.hideNo")} onClose={close} onYes={async () => { await onHide?.(); close(); }} /> : null}
      {open === "report" ? <ReportSheet port={port} about={about} onClose={(ref) => { close(); if (ref !== null) say(t("pt.reported")); }} /> : null}
    </>
  );
}
