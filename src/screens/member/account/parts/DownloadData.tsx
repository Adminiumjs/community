/** Everything of theirs in one file, made when they ask. */
import { useState } from "react";

import { Btn } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { everything } from "../../../../data/join/archive.ts";
import { troubleOf } from "../../../../data/talk/trouble.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { app, say } from "../../../../state/app.ts";
import { useTrouble } from "../../post/parts/trouble-words.ts";
import { ProofSheet, wantsProof } from "./Proof.tsx";

export function DownloadData({ port, label }: { port: MemberPort; label?: string }) {
  const { t } = useI18n();
  const words = useTrouble();
  const [busy, setBusy] = useState(false);
  const [asks, setAsks] = useState(false);
  const load = async () => {
    const { file, missing } = await everything(port);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "my-data.zip";
    a.click();
    const { href } = a;
    setTimeout(() => URL.revokeObjectURL(href), 60_000);
    setAsks(false);
    say(missing === 0 ? t("jn.loaded") : t("jn.loadedMissing", { n: missing }));
  };
  const press = async () => {
    setBusy(true);
    await load().catch((cause: unknown) => (wantsProof(cause) ? setAsks(true) : say(words(troubleOf(cause, port.now())))));
    setBusy(false);
  };
  const email = app.get().me?.email ?? "";
  return (
    <>
      <Btn icon="download" busy={busy} onClick={() => void press()}>{label ?? t("jn.loadData")}</Btn>
      {asks ? <ProofSheet port={port} email={email} title={t("jn.codeFirst")} act={t("jn.loadData")} onProved={load} onClose={() => setAsks(false)} /> : null}
    </>
  );
}
