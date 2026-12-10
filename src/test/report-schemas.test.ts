import { describe, expect, it } from "vitest";

import { QUESTION_COUNT } from "@/lib/campus";
import {
  foundReportSchema,
  lostReportSchema,
  matchActionSchema,
  verificationAnswerSchema,
  visitorSchema,
} from "@/lib/report-schemas";

const clientId = "3f2b8c1e-7a4d-4e9b-9c1a-2d5e6f7a8b9c";
const matchId = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const photo = "data:image/jpeg;base64,AAAA";
const lost = {
  clientId,
  image: null,
  description: "Black boAt earbuds case",
  location: "Canteen",
  lostAt: "2026-12-10T08:00:00.000Z",
  ownerName: "Riya",
  ownerContact: "riya@example.com",
};
const found = {
  clientId,
  image: photo,
  note: "",
  location: "Library",
  foundAt: "2026-12-10T08:00:00.000Z",
  finderName: "",
  finderContact: "",
};

describe("visitor and match ids", () => {
  it("rejects a visitor id that is not a uuid", () => {
    expect(visitorSchema.safeParse({ clientId: "someone-else" }).success).toBe(false);
    expect(visitorSchema.safeParse({}).success).toBe(false);
  });
  it("needs both the visitor and the match to act on a match", () => {
    expect(matchActionSchema.safeParse({ clientId, matchId }).success).toBe(true);
    expect(matchActionSchema.safeParse({ clientId, matchId: "1 OR 1=1" }).success).toBe(false);
    expect(matchActionSchema.safeParse({ matchId }).success).toBe(false);
  });
});

describe("lost report input", () => {
  it("accepts a description without a photo", () => {
    expect(lostReportSchema.safeParse(lost).success).toBe(true);
  });
  it("needs a photo or a description of at least 5 characters", () => {
    expect(lostReportSchema.safeParse({ ...lost, description: "bag" }).success).toBe(false);
    expect(lostReportSchema.safeParse({ ...lost, description: "", image: photo }).success).toBe(
      true,
    );
  });
  it("rejects a contact that is neither an email nor a phone number", () => {
    expect(lostReportSchema.safeParse({ ...lost, ownerContact: "call me" }).success).toBe(false);
    expect(lostReportSchema.safeParse({ ...lost, ownerContact: "" }).success).toBe(true);
  });
  it("rejects a missing place, a bad date and an oversized description", () => {
    expect(lostReportSchema.safeParse({ ...lost, location: " " }).success).toBe(false);
    expect(lostReportSchema.safeParse({ ...lost, lostAt: "yesterday" }).success).toBe(false);
    expect(lostReportSchema.safeParse({ ...lost, description: "x".repeat(801) }).success).toBe(
      false,
    );
  });
});

describe("found report input", () => {
  it("accepts a jpeg, png or webp photo", () => {
    expect(foundReportSchema.safeParse(found).success).toBe(true);
    expect(
      foundReportSchema.safeParse({ ...found, image: "data:image/webp;base64,AAAA" }).success,
    ).toBe(true);
  });
  it("always needs a photo, and only an image", () => {
    expect(foundReportSchema.safeParse({ ...found, image: null }).success).toBe(false);
    expect(
      foundReportSchema.safeParse({ ...found, image: "data:text/html;base64,AAAA" }).success,
    ).toBe(false);
    expect(
      foundReportSchema.safeParse({ ...found, image: "data:image/svg+xml;base64,AAAA" }).success,
    ).toBe(false);
    expect(
      foundReportSchema.safeParse({ ...found, image: "https://example.com/a.jpg" }).success,
    ).toBe(false);
  });
  it("rejects a photo above the size limit", () => {
    const huge = photo + "A".repeat(4_000_000);
    expect(foundReportSchema.safeParse({ ...found, image: huge }).success).toBe(false);
  });
});

describe("ownership answers input", () => {
  const answers = Array.from({ length: QUESTION_COUNT }, () => "red heart");
  const base = { clientId, matchId, answers, localTime: "10 Dec, 2:00 pm" };
  it("accepts exactly one answer per secret question and defaults proof to none", () => {
    const parsed = verificationAnswerSchema.parse(base);
    expect(parsed.proof).toEqual([]);
  });
  it("rejects too few, too many or blank answers", () => {
    expect(verificationAnswerSchema.safeParse({ ...base, answers: answers.slice(1) }).success).toBe(
      false,
    );
    expect(
      verificationAnswerSchema.safeParse({ ...base, answers: [...answers, "x"] }).success,
    ).toBe(false);
    expect(
      verificationAnswerSchema.safeParse({ ...base, answers: answers.map(() => "  ") }).success,
    ).toBe(false);
  });
});
