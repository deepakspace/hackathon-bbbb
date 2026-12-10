import { describe, expect, it } from "vitest";
import {
  REPORTS_PER_HOUR,
  canMarkReturned,
  canSubmitReport,
  clampScore,
  contactProblem,
  decideVerdict,
  isSurfacedMatch,
  nextMatchStatus,
} from "@/lib/campus";

describe("ownership verification rules", () => {
  it("verifies only when both secret answers are correct", () => {
    expect(decideVerdict([true, true])).toBe("verified");
    expect(decideVerdict([true, false])).toBe("rejected");
    expect(decideVerdict([false, false])).toBe("rejected");
    expect(decideVerdict([true])).toBe("rejected");
  });

  it("locks the match after the third rejected attempt", () => {
    expect(nextMatchStatus("rejected", 1)).toBe("pending");
    expect(nextMatchStatus("rejected", 2)).toBe("pending");
    expect(nextMatchStatus("rejected", 3)).toBe("locked");
    expect(nextMatchStatus("verified", 3)).toBe("verified");
  });
});

describe("match confidence", () => {
  it("keeps scores within 0-100", () => {
    expect(clampScore(140)).toBe(100);
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(93.6)).toBe(94);
  });

  it("hides weak matches", () => {
    expect(isSurfacedMatch(39)).toBe(false);
    expect(isSurfacedMatch(40)).toBe(true);
  });
});

describe("handover completion", () => {
  it("lets only a verified owner mark a pending handover as returned", () => {
    expect(canMarkReturned("verified", "claimed")).toBe(true);
    expect(canMarkReturned("pending", "claimed")).toBe(false);
    expect(canMarkReturned("locked", "claimed")).toBe(false);
    expect(canMarkReturned("verified", "available")).toBe(false);
    expect(canMarkReturned("verified", "returned")).toBe(false);
  });
});

describe("report contact", () => {
  it("accepts an empty contact, an email address or a phone number", () => {
    expect(contactProblem("")).toBeNull();
    expect(contactProblem("riya@college.edu")).toBeNull();
    expect(contactProblem("+91 98765 43210")).toBeNull();
  });
  it("rejects incomplete emails and non-phone text", () => {
    expect(contactProblem("riya@college")).not.toBeNull();
    expect(contactProblem("call me")).not.toBeNull();
    expect(contactProblem("12345")).not.toBeNull();
  });
});

describe("report limit", () => {
  it("allows 10 reports an hour per visitor and refuses the next one", () => {
    expect(REPORTS_PER_HOUR).toBe(10);
    expect(canSubmitReport(0)).toBe(true);
    expect(canSubmitReport(9)).toBe(true);
    expect(canSubmitReport(10)).toBe(false);
  });
});
