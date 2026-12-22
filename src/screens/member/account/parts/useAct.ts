/** One wish to Adminium about a membership: once at a time, and in words when it said no. */
import { useState } from "react";

import type { MemberPort } from "../../../../data/core/port.ts";
import { browser, reasonOf, refusedOf } from "../../../../data/join/paying.ts";
import { troubleOf } from "../../../../data/talk/trouble.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { refreshMe } from "../../../../state/app.ts";
import { useTrouble } from "../../post/parts/trouble-words.ts";

export function useAct(port: MemberPort) {
  const { t } = useI18n();
  const words = useTrouble();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** True once it was done here; false: refused, or the browser goes on to the payment service. */
  const act = async (work: () => Promise<{ url: string | null }>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      const { url } = await work();
      if (url !== null && port.source === "live") {
        browser.leave(url);
        return false;
      }
      // What a level opens may have changed with it.
      await refreshMe();
      setBusy(false);
      return true;
    } catch (cause) {
      const why = reasonOf(cause);
      setError(why === "service-away" ? t("jn.serviceAway") : why === "not-now" ? t("jn.notNowAny") : why === "pauses-used" ? t("jn.breaksUsed") : why === "not-supported" ? t("jn.notUndone") : words(troubleOf(refusedOf(cause), port.now())));
      setBusy(false);
      return false;
    }
  };
  return { act, busy, error, clear: () => setError(null) };
}
/** The payment service by the name people know it by, or null. */
export function serviceName(service: string | null): string | null {
  const known: Record<string, string> = { stripe: "Stripe", paypal: "PayPal", mollie: "Mollie", paddle: "Paddle", gocardless: "GoCardless", square: "Square", klarna: "Klarna" };
  return service === null ? null : (known[service.replace(/^.*[/:]/, "").replace(/^payments?-/, "")] ?? null);
}
