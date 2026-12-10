import { describe, expect, it } from "vitest";
import {
  DEMO_RETURNED_SHOWCASE,
  LOST_DESCRIPTION_MAX,
  LOST_DESCRIPTION_MIN,
  REPORTS_PER_HOUR,
  canMarkReturned,
  canSubmitReport,
  clampScore,
  contactProblem,
  decideVerdict,
  displayCampusStats,
  generateHandoverPin,
  isSurfacedMatch,
  itemAgeStatus,
  locationProblem,
  lostDescriptionProblem,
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

describe("report inline validation", () => {
  it("requires a campus location", () => {
    expect(locationProblem("")).not.toBeNull();
    expect(locationProblem(" ")).not.toBeNull();
    expect(locationProblem("Library")).toBeNull();
  });

  it("requires a short description unless a photo is attached", () => {
    expect(lostDescriptionProblem("", false)).not.toBeNull();
    expect(lostDescriptionProblem("abc", false)).not.toBeNull();
    expect(lostDescriptionProblem(" ".repeat(10), false)).not.toBeNull();
    expect(lostDescriptionProblem("a".repeat(LOST_DESCRIPTION_MIN), false)).toBeNull();
    expect(lostDescriptionProblem("", true)).toBeNull();
    expect(lostDescriptionProblem("a".repeat(LOST_DESCRIPTION_MAX + 1), true)).not.toBeNull();
  });
});

describe("handover pin and auto-expiry nudges", () => {
  it("generates a 4-digit handover PIN", () => {
    for (let i = 0; i < 10; i++) {
      expect(generateHandoverPin()).toMatch(/^\d{4}$/);
    }
  });

  it("surfaces auto-escalation nudges only for older available items", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");
    expect(itemAgeStatus("2026-12-10T00:00:00Z", "available", now)).toBeNull();
    expect(itemAgeStatus("2026-12-08T12:00:00Z", "available", now)).toEqual({
      label: "Auto-escalating to Campus Security Desk in 24h",
      urgent: false,
    });
    expect(itemAgeStatus("2026-12-07T00:00:00Z", "available", now)).toEqual({
      label: "Auto-escalated to Campus Security Desk",
      urgent: true,
    });
    expect(itemAgeStatus("2026-12-07T00:00:00Z", "returned", now)).toBeNull();
  });
});

describe("pre-seeded campus proof metrics and showcase returns", () => {
  it("merges pre-seeded proof counters with live database stats and simulated runs", () => {
    expect(displayCampusStats({ waiting: 0, returned: 0, matches: 0, blocked: 0 })).toEqual({
      waiting: 0,
      returned: 3,
      matches: 4,
      blocked: 2,
    });
    expect(
      displayCampusStats(
        { waiting: 5, returned: 2, matches: 1, blocked: 1 },
        { matches: 1, returned: 1 },
      ),
    ).toEqual({
      waiting: 5,
      returned: 6,
      matches: 6,
      blocked: 3,
    });
  });

  it("includes realistic returned showcase items", () => {
    expect(DEMO_RETURNED_SHOWCASE.length).toBeGreaterThanOrEqual(2);
    expect(DEMO_RETURNED_SHOWCASE.every((item) => item.status === "returned")).toBe(true);
  });
});
