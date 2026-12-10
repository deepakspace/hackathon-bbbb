export type EmailSetupState = "not_configured" | "pending" | "active" | "needs_attention";

// Updated only after Lovable's email-domain status check; this is not a live API.
export const EMAIL_SETUP = {
  state: "pending",
  domain: "notify.srptech.com",
  checkedAt: "2026-12-10T06:38:04Z",
} satisfies { state: EmailSetupState; domain: string | null; checkedAt: string };

export function emailSetupState(state: EmailSetupState, domain: string | null): EmailSetupState {
  // Never show an active or pending sender without a configured domain.
  return domain?.trim() ? state : "not_configured";
}
