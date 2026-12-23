/** What came of a form sent without signing in: the moment it arrived, and a copy to keep. */
import { Btn } from "../../../../components/ui.tsx";
import type { Sent } from "../../../../data/join/forms.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";

export function FormDone({ title, sent, email, sub, copy }: { title: string; sent: Sent; email: string; sub: string; /** What they declared, line by line. */ copy: string[] }) {
  const { t, rich, comma } = useI18n();
  const f = useFormat();
  const at = `${f.dayYear(sent.at)}${comma}${f.time(sent.at)}`;
  const save = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([[title, `${at} (${f.zone})`, "", ...copy].join("\n")], { type: "text/plain;charset=utf-8" }));
    a.download = `${title}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <h1 className="h1 jn-mid" tabIndex={-1} ref={(el) => el?.focus()} style={{ outline: "none" }}>{title}</h1>
      <section className="yellow col" style={{ gap: 6 }} role="status">
        <p className="jn-big num">{at}</p>
        <p>{t("jn.reached")}</p>
      </section>
      <p className="jn-lead">{rich("jn.weWrote", { email: <bdi>{sent.to ?? email}</bdi> })} {sub}</p>
      <div className="row wrap"><Btn icon="download" onClick={save}>{t("jn.saveCopy")}</Btn></div>
    </>
  );
}
