import { describe, expect, it } from "vitest";
import { emailSetupState } from "@/lib/email-setup";

describe("sender setup status", () => {
  it("never reports an active sender without a domain", () => {
    expect(emailSetupState("active", null)).toBe("not_configured");
    expect(emailSetupState("active", "  ")).toBe("not_configured");
  });
  it("keeps a configured sender pending until verified", () => {
    expect(emailSetupState("pending", "notify.example.com")).toBe("pending");
  });
  it("shows a verified configured sender as active", () => {
    expect(emailSetupState("active", "notify.example.com")).toBe("active");
  });
});
