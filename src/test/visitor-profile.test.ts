import { describe, expect, it } from "vitest";
import { EMPTY_PROFILE, parseProfile, profileSchema } from "@/lib/visitor-profile";

describe("visitor profile", () => {
  it("reads saved contact details", () => {
    expect(
      parseProfile('{"name":"Deepak","email":"deepak@example.com","phone":"1234567890"}'),
    ).toEqual({ name: "Deepak", email: "deepak@example.com", phone: "1234567890" });
  });
  it("recovers from damaged browser storage", () => {
    expect(parseProfile("invalid json")).toEqual(EMPTY_PROFILE);
  });
  it("rejects invalid email addresses", () => {
    expect(
      profileSchema.safeParse({ name: "Deepak", email: "not-an-email", phone: "" }).success,
    ).toBe(false);
  });
});
