import { EmailAPIError } from "@lovable.dev/email-js";
import { sendTemplateEmail } from "./email-templates/send-email";
import { reportEmail, type ConfirmationStatus } from "./report-confirmation";

export async function sendReportConfirmation(event: {
  kind: "lost" | "found";
  reportId: string;
  contact: string;
  name: string;
  location: string;
  allowed: boolean;
}): Promise<ConfirmationStatus> {
  const email = reportEmail(event.contact);
  if (!email) return "no_email";
  if (!event.allowed) return "limited";
  const template = event.kind === "lost" ? "lost-report-confirmation" : "found-report-confirmation";
  try {
    const result = await sendTemplateEmail(template, email, {
      templateData: { name: event.name, reportId: event.reportId, location: event.location },
      idempotencyKey: `${template}-${event.reportId}`,
    });
    return result.sent ? "sent" : "suppressed";
  } catch (error) {
    if (error instanceof EmailAPIError) {
      if (error.code === "domain_not_verified") return "pending";
      if (error.code === "emails_disabled") return "disabled";
      if (error.status === 429) return "limited"; // Do not retry automatically or resubmit the report.
      console.error("Report confirmation refused", error.code, error.status);
    } else console.error("Report confirmation could not be sent");
    return "failed"; // Registration remains successful even if email fails.
  }
}
