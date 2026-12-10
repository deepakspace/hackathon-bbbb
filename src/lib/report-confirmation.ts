import { z } from "zod";

export type ConfirmationStatus =
  "sent" | "pending" | "suppressed" | "limited" | "no_email" | "failed" | "disabled";

export function reportEmail(contact: string): string | null {
  const result = z.string().trim().max(120).email().safeParse(contact);
  return result.success ? result.data.toLowerCase() : null;
}

// Counts include the report just saved; bound both recipient and visitor volume.
export function confirmationAllowed(recipientReports: number, visitorReports: number): boolean {
  return recipientReports <= 3 && visitorReports <= 5;
}

export function confirmationMessage(status: ConfirmationStatus): string {
  const messages: Record<ConfirmationStatus, string> = {
    sent: "Your report is registered. A confirmation email was submitted for delivery.",
    pending:
      "Your report is registered. Confirmation email could not send yet because the sender domain is awaiting verification.",
    suppressed:
      "Your report is registered. Confirmation email was not sent because this address is opted out or unavailable.",
    limited:
      "Your report is registered. Email confirmation is temporarily limited; please do not resubmit the report.",
    no_email:
      "Your report is registered. No confirmation email was sent because no valid email address was provided.",
    failed:
      "Your report is registered, but the confirmation email could not be sent. Please do not resubmit the report.",
    disabled: "Your report is registered. Confirmation email is currently disabled.",
  };
  return messages[status];
}

export type ConfirmationTone = "sent" | "waiting" | "none";

/** Short delivery badge shown on a report confirmation. */
export function confirmationBadge(status: ConfirmationStatus): {
  label: string;
  tone: ConfirmationTone;
} {
  const badges: Record<ConfirmationStatus, { label: string; tone: ConfirmationTone }> = {
    sent: { label: "Email sent", tone: "sent" },
    pending: { label: "Email pending domain verification", tone: "waiting" },
    limited: { label: "Email temporarily limited", tone: "waiting" },
    suppressed: { label: "Email not sent", tone: "none" },
    no_email: { label: "No email address given", tone: "none" },
    failed: { label: "Email not sent", tone: "none" },
    disabled: { label: "Email turned off", tone: "none" },
  };
  return badges[status];
}

/** Summary a reporter can send themselves or a friend. Only public details go in it. */
export function reportShareText(report: {
  kind: "lost" | "found";
  title: string;
  location: string;
  link: string;
}): string {
  const lines = [
    report.kind === "lost"
      ? "FindLink: my lost-item report is registered."
      : "FindLink: I handed in a found item.",
    `Item: ${report.title.trim() || "Not named"}`,
    `Place: ${report.location.trim() || "Not given"}`,
    report.kind === "lost"
      ? `Check matches in the same browser: ${report.link}`
      : `The owner can claim it here: ${report.link}`,
  ];
  return lines.join("\n");
}

/** Opens WhatsApp with the text ready; the person picks who to send it to. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
