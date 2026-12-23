/** What waits for a decision, by its day; who objects; what helpers hid; and what was decided last. */
import { useState, type ReactNode } from "react";

import { teamHref } from "../../../app/address.ts";
import type { TeamScreenProps } from "../../../app/screens.ts";
import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Go, Icon, TextBox, TextField } from "../../../components/ui.tsx";
import { addressOf, readDesk, type DoneCase, type OpenCase } from "../../../data/order/cases.ts";
import { typeInOrder } from "../../../data/order/decide.ts";
import { LINK_MOST, NOTE_MOST } from "../../../data/order/reporting.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { Page } from "../../../staff/Frame.tsx";
import { goTeam } from "../../../staff/state.ts";
import { Read, useSave } from "../settings/parts/shared.tsx";
import { FindSheet, first, useReason, useStateWord, useTitleOf, useWho } from "./parts.tsx";
import "../../visitor/report/order.css";

const Row = ({ rest, title, sub, aside, children }: { rest: string | null; title: ReactNode; sub?: ReactNode; aside?: ReactNode; children?: ReactNode }) => {
  const inside = (
    <>
      <span className="grow">
        <span className="or-name">{title}</span>
        {sub === undefined ? null : <span className="mu" style={{ display: "block" }}>{sub}</span>}
        {children}
      </span>
      {aside === undefined ? null : <span className="mu">{aside}</span>}
    </>
  );
  return <li className="or-line">{rest === null ? <div className="row wrap">{inside}</div> : <Go className="plain row wrap" href={teamHref("report", rest)} onGo={() => goTeam("report", rest)}>{inside}</Go>}</li>;
};

export default function Reports({ port }: TeamScreenProps) {
  const { t, colon, list } = useI18n();
  const f = useFormat();
  const titleOf = useTitleOf();
  const reasonOf = useReason();
  const word = useStateWord();
  const who = useWho();
  const [finding, setFinding] = useState(false);
  const [order, setOrder] = useState(false);
  const owner = port.me().role === "owner";
  const placed = (x: Pick<OpenCase | DoneCase, "about" | "name" | "space">) => (x.space === null ? titleOf(x.about, x.name) : t("or.l.in", { what: titleOf(x.about, x.name), space: x.space }));
  return (
    <Page title={t("team.reports")} actions={<><Btn icon="search" onClick={() => setFinding(true)}>{t("or.l.find")}</Btn>{owner ? <Btn icon="scale" onClick={() => setOrder(true)}>{t("or.l.order")}</Btn> : null}</>}>
      <Read read={() => readDesk(port)}>
        {(desk) => (
          <div className="col" style={{ gap: 40 }}>
            {desk.open.length === 0 ? <p className="or-quote">{t("or.l.none")}</p> : (
              <ul>
                {desk.open.map((o) => {
                  const late = o.due !== null && Date.parse(o.due) < port.now();
                  return (
                    <Row key={o.rest} rest={o.rest} title={o.police ? t("or.p.title") : placed(o)} sub={o.police ? t("or.l.policeSub") : `${o.n > 1 ? `${t("rn.people", { n: o.n })}${colon}` : ""}${list(o.reasons.map(reasonOf))}`} aside={o.due === null ? undefined : <span className={late ? "b danger" : undefined}>{t(late ? "or.l.was" : "or.l.by", { when: f.when(o.due) })}</span>}>
                      {o.words === null || o.reasons.includes("intimate") ? null : <span className="clamp" dir="auto" style={{ WebkitLineClamp: 1 }}>{o.words}</span>}
                    </Row>
                  );
                })}
              </ul>
            )}
            {desk.objections.length === 0 ? null : (
              <section className="col">
                <h2 className="h3">{t("or.l.objections")}</h2>
                <ul>{desk.objections.map((o) => <Row key={o.id} rest={o.rest} title={t("or.o.title", { name: who(o.name) })} sub={o.mine ? t("or.o.youDid") : undefined} aside={f.when(o.at)}><span className="clamp" dir="auto" style={{ WebkitLineClamp: 2 }}>{t("common.quote", { words: o.text })}</span></Row>)}</ul>
              </section>
            )}
            {desk.hidings.length === 0 ? null : (
              <section className="col">
                <div className="col" style={{ gap: 4 }}><h2 className="h3">{t("or.l.hidings")}</h2><p className="mu">{t("or.l.hidingsSub")}</p></div>
                <ul>{desk.hidings.map((h) => <Row key={h.id} rest={h.rest} title={placed({ about: h.ref, name: h.name, space: h.space })} sub={h.by === null ? h.reason : `${t("or.l.hidBy", { name: first(h.by) })}${colon}${h.reason}`} aside={f.when(h.at)} />)}</ul>
              </section>
            )}
            {desk.done.length === 0 ? null : (
              <section className="col">
                <h2 className="h3">{t("or.l.decided")}</h2>
                <ul>{desk.done.map((d, i) => <Row key={i} rest={d.rest} title={d.about === null && d.name !== null ? <bdi>{d.name}</bdi> : placed(d)} sub={d.by === null ? word(d) : t("or.l.doneBy", { what: word(d), by: first(d.by) })} aside={f.when(d.at)} />)}</ul>
                {desk.doneMore ? <p className="s mu">{t("or.l.older")}</p> : null}
              </section>
            )}
            <p className="mu row" style={{ gap: 10, alignItems: "flex-start" }}><Icon name="info" />{t("or.l.how")}</p>
          </div>
        )}
      </Read>
      {finding ? <FindSheet port={port} title={t("or.l.find")} onPick={(x) => goTeam("report", addressOf({ kind: "thing", ref: { target: x.target, id: x.id } }))} onClose={() => setFinding(false)} /> : null}
      {order ? <Order port={port} onClose={() => setOrder(false)} /> : null}
    </Page>
  );
}
/** An order came by mail, by letter or by phone: from here its hour runs. */
function Order({ port, onClose }: { port: TeamPort; onClose: () => void }) {
  const { t } = useI18n();
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const save = useSave();
  return (
    <Sheet title={t("or.l.order")} onClose={onClose} foot={<><Btn kind="primary" large busy={save.busy} disabled={link.trim() === "" && note.trim() === ""} onClick={() => void save.run(() => typeInOrder(port, { note, link }), (id) => goTeam("report", id))}>{t("or.p.start")}</Btn><Btn large onClick={onClose}>{t("rn.leaveIt")}</Btn></>}>
      <p className="or-big">{t("or.p.startSub")}</p>
      <TextField label={t("or.p.where")} value={link} maxLength={LINK_MOST} dir="auto" onChange={(e) => setLink(e.target.value)} />
      <TextBox className="or-box" label={t("or.p.what")} rows={3} maxLength={NOTE_MOST} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="s mu">{t("or.p.real")}</p>
      {save.failed}
    </Sheet>
  );
}
