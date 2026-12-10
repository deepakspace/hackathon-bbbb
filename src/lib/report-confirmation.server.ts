import { EmailAPIError } from "@lovable.dev/email-js";
import { sendTemplateEmail } from "./email-templates/send-email";
import { reportEmail, type ConfirmationStatus } from "./report-confirmation";

async function dispatchTemplate(
  template: string,
  contact: string,
  idempotencyKey: string,
  templateData: Record<string, unknown>,
  allowed = true,
): Promise<ConfirmationStatus> {
  const email = reportEmail(contact);
  if (!email) return "no_email";
  if (!allowed) return "limited";
  try {
    const result = await sendTemplateEmail(template, email, {
      templateData,
      idempotencyKey,
    });
    return result.sent ? "sent" : "suppressed";
  } catch (error) {
    if (error instanceof EmailAPIError) {
      if (error.code === "domain_not_verified") return "pending";
      if (error.code === "emails_disabled") return "disabled";
      if (error.status === 429) return "limited"; // Do not retry automatically or resubmit the report.
      console.error("Report confirmation refused", error.code, error.status);
    } else if (error instanceof Error && error.message.includes("LOVABLE_API_KEY")) {
      return "disabled";
    } else console.error("Report confirmation could not be sent");
    return "failed"; // Registration remains successful even if email fails.
  }
}

export async function sendReportConfirmation(event: {
  kind: "lost" | "found";
  reportId: string;
  contact: string;
  name: string;
  location: string;
  allowed: boolean;
}): Promise<ConfirmationStatus> {
  const template = event.kind === "lost" ? "lost-report-confirmation" : "found-report-confirmation";
  return dispatchTemplate(
    template,
    event.contact,
    `${template}-${event.reportId}`,
    { name: event.name, reportId: event.reportId, location: event.location },
    event.allowed,
  );
}

export async function sendHandoverEmail(event: {
  matchId: string;
  contact: string;
  name: string;
  itemTitle: string;
  spot: string;
  timeText: string;
  instructions: string;
  pin: string;
}): Promise<ConfirmationStatus> {
  return dispatchTemplate("handover-ready", event.contact, `handover-${event.matchId}`, {
    name: event.name,
    itemTitle: event.itemTitle,
    spot: event.spot,
    timeText: event.timeText,
    instructions: event.instructions,
    pin: event.pin,
  });
}
