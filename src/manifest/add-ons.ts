/**
 * The add-ons the community works with. None is required: without a payment service it runs with free members only.
 *
 *   Stripe, PayPal   memberships paid online, into the creator's own account.
 */
import { l } from "./labels.ts";

/** The add-ons released beside this version. */
export const RANGE = "^1.0.57";

export const ADD_ONS = {
  suggests: [
    { key: "payments-stripe", range: RANGE, checked: true, reason: l("Memberships paid by card") },
    { key: "payments-paypal", range: RANGE, checked: false, reason: l("Memberships paid through PayPal") },
  ],
};
