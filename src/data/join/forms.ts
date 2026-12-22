/** The two forms anybody may send without signing in: a cancellation, and a withdrawal. Neither says whether a contract was found. */
import type { MemberPort } from "../core/port.ts";
import { str } from "../core/rows.ts";
import { refusedOf } from "./paying.ts";

export interface Sent { at: string; /** Where the confirmation went, as Adminium masks it. */ to: string | null }
export interface CancelForm { kind: "ordinary" | "extraordinary"; reason: string; name: string; email: string; plan: string | null; /** A day, or null: as soon as it can. */ endsOn: string | null }
export async function sendCancel(port: MemberPort, form: CancelForm, locale: string): Promise<Sent> {
  try {
    const got = await port.memberships.cancelForm({ kind: form.kind, name: form.name.trim(), email: form.email.trim(), locale: locale.replace("-", "_"), ...(form.kind === "extraordinary" ? { reason: form.reason.trim() } : {}), ...(form.plan === null ? {} : { plan: form.plan }), ...(form.endsOn === null ? {} : { endsOn: form.endsOn }) });
    return { at: got.receivedAt, to: got.sentTo };
  } catch (error) {
    throw refusedOf(error);
  }
}
/** `key` names this one press: sent twice, it is one declaration. */
export async function sendWithdrawal(port: MemberPort, form: { name: string; email: string; contract: string }, locale: string, key: string): Promise<Sent> {
  const row = await port.make("withdrawal_notices", { name: form.name.trim(), order_ref: form.contract.trim().slice(0, 40), scope: "all", email: form.email.trim(), language: locale.replace("-", "_"), client_key: key });
  return { at: str(row["received_at"]) ?? new Date(port.now()).toISOString(), to: null };
}
