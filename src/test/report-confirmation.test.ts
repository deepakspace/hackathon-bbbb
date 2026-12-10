import { beforeEach, describe, expect, it, vi } from "vitest";
import { EmailAPIError } from "@lovable.dev/email-js";
import { reportEmail, confirmationAllowed } from "@/lib/report-confirmation";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/lib/email-templates/send-email", () => ({ sendTemplateEmail: send }));
import { sendReportConfirmation } from "@/lib/report-confirmation.server";

const event = {
  kind: "lost" as const,
  reportId: "report-123",
  contact: "Owner@example.com",
  name: "Riya",
  location: "Library",
  allowed: true,
};
beforeEach(() => {
  send.mockReset();
});

describe("report confirmation rules", () => {
  it("validates email contacts without treating phones as email", () => {
    expect(reportEmail(" Owner@example.com ")).toBe("owner@example.com");
    expect(reportEmail("+91 9876543210")).toBe(null);
    expect(reportEmail("owner@example.com\r\nBcc: other@example.com")).toBe(null);
  });
  it("caps recipient confirmations at three and visitor reports at five per hour", () => {
    expect(confirmationAllowed(3, 5)).toBe(true);
    expect(confirmationAllowed(4, 5)).toBe(false);
    expect(confirmationAllowed(3, 6)).toBe(false);
  });
  it("sends a fixed lost-report template with an event-based deduplication key", async () => {
    send.mockResolvedValue({ sent: true });
    expect(await sendReportConfirmation(event)).toBe("sent");
    expect(send).toHaveBeenCalledExactlyOnceWith("lost-report-confirmation", "owner@example.com", {
      templateData: { name: "Riya", reportId: "report-123", location: "Library" },
      idempotencyKey: "lost-report-confirmation-report-123",
    });
  });
  it("sends a fixed found-report template for a found submission", async () => {
    send.mockResolvedValue({ sent: true });
    expect(await sendReportConfirmation({ ...event, kind: "found" })).toBe("sent");
    expect(send.mock.calls[0]?.[0]).toBe("found-report-confirmation");
    expect(send.mock.calls[0]?.[2]).toMatchObject({
      idempotencyKey: "found-report-confirmation-report-123",
    });
  });
  it("never sends to a phone-only contact or after the quota is reached", async () => {
    expect(await sendReportConfirmation({ ...event, contact: "9876543210" })).toBe("no_email");
    expect(await sendReportConfirmation({ ...event, allowed: false })).toBe("limited");
    expect(send).not.toHaveBeenCalled();
  });
  it("does not retry suppressed recipients", async () => {
    send.mockResolvedValue({ sent: false, reason: "recipient_suppressed" });
    expect(await sendReportConfirmation(event)).toBe("suppressed");
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("returns pending rather than failing registration before verification", async () => {
    send.mockRejectedValue(new EmailAPIError(409, "Not verified", null, "domain_not_verified"));
    expect(await sendReportConfirmation(event)).toBe("pending");
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("does not immediately retry rate-limited sends", async () => {
    send.mockRejectedValue(new EmailAPIError(429, "Limited", 60, "rate_limited"));
    expect(await sendReportConfirmation(event)).toBe("limited");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
import { confirmationBadge, reportShareText, whatsappShareUrl } from "@/lib/report-confirmation";

describe("report delivery badge and WhatsApp share", () => {
  it("labels a sent email, a pending domain and a missing address differently", () => {
    expect(confirmationBadge("sent")).toEqual({ label: "Email sent", tone: "sent" });
    expect(confirmationBadge("pending")).toEqual({
      label: "Email pending domain verification",
      tone: "waiting",
    });
    expect(confirmationBadge("no_email").tone).toBe("none");
  });
  it("builds a WhatsApp link with the report summary and no recipient", () => {
    const text = reportShareText({
      kind: "lost",
      title: "Black earbuds case",
      location: "Canteen",
      link: "https://example.com",
    });
    expect(text).toContain("Item: Black earbuds case");
    expect(text).toContain("Place: Canteen");
    const url = whatsappShareUrl(text);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1] ?? "")).toBe(text);
  });
});
