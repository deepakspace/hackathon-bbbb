import { beforeEach, describe, expect, it, vi } from "vitest";

import { toLocalInputValue } from "@/lib/datetime";
import { breakdownOf, hoursBetween } from "@/lib/agents/matcher.server";

const { llmJsonMock } = vi.hoisted(() => ({ llmJsonMock: vi.fn() }));

vi.mock("@/lib/agents/llm.server", async (orig) => {
  const actual = await orig<typeof import("@/lib/agents/llm.server")>();
  return { ...actual, llmJson: llmJsonMock };
});

vi.mock("@/integrations/supabase/client.server", async () => ({
  supabaseAdmin: (await import("./fake-db")).fakeAdmin,
}));

const { matcherAgent } = await import("@/lib/agents/matcher.server");
const { planHandover } = await import("@/lib/agents/coordinator.server");
const { gradeAnswersWithConfidence, questionAgent, reviewProof } =
  await import("@/lib/agents/verifier.server");
const { dataUrlToBytes, matchViewsFor, toPublicItem } = await import("@/lib/agents/records.server");
const { resetDb, rowsOf } = await import("./fake-db");

beforeEach(() => {
  resetDb();
  llmJsonMock.mockReset();
});

describe("datetime helper", () => {
  it("formats a date into zero-padded datetime-local format", () => {
    const d = new Date(2026, 11, 5, 9, 4);
    expect(toLocalInputValue(d)).toBe("2026-12-05T09:04");
  });
});

describe("matcher unit helpers", () => {
  it("computes rounded hours between ISO timestamps and clamps breakdowns", () => {
    expect(hoursBetween("2026-12-10T08:00:00Z", "2026-12-10T09:30:00Z")).toBe(1.5);
    expect(
      breakdownOf({
        candidate_id: "F1",
        confidence: 88,
        semantic: 130,
        visual: -10,
        location: 74.6,
        time: Number.NaN,
        reasoning: "Matches closely.",
      }),
    ).toEqual({ semantic: 100, visual: 0, location: 75, time: 0 });
  });

  it("returns empty array immediately when there are no found candidates", async () => {
    await expect(
      matcherAgent(
        {
          description: "Black earbuds",
          attributes: {
            title: "Black earbuds",
            category: "Earbuds",
            brand: "",
            primary_color: "Black",
            distinctive_marks: [],
            public_description: "Black earbuds.",
            private_details: "",
          },
          location: "Canteen",
          lostAt: "2026-12-10T08:00:00Z",
        },
        [],
        (f) => f.id,
      ),
    ).resolves.toEqual([]);
    expect(llmJsonMock).not.toHaveBeenCalled();
  });
});

describe("verifier adaptive questions, grading confidence, and proof review", () => {
  it("switches to contextual prompt guidance when distinctive_marks is empty", async () => {
    llmJsonMock.mockResolvedValue({
      questions: [
        { question: "What is the paired Bluetooth name?", expected_answer: "Riya's Airdopes" },
        { question: "Roughly how much battery was left?", expected_answer: "50%" },
      ],
    });
    await questionAgent(
      null,
      {
        title: "Black boAt earbuds case",
        category: "Earbuds",
        brand: "boAt",
        primary_color: "Black",
        distinctive_marks: [],
        public_description: "A black earbuds case found on campus.",
        private_details: "No external stickers.",
      },
      "Found near window",
    );
    const call = llmJsonMock.mock.calls[0]?.[0] as { system: string };
    expect(call.system).toContain("0 distinctive marks");
    expect(call.system).toContain("contextual");
  });

  it("computes semantic confidence and falls back cleanly when omitted", async () => {
    llmJsonMock.mockResolvedValueOnce({
      results: [
        { correct: true, confidence: 94 },
        { correct: true, confidence: 88 },
      ],
    });
    const graded = await gradeAnswersWithConfidence(
      [
        { question: "Q1", expected_answer: "A1" },
        { question: "Q2", expected_answer: "A2" },
      ],
      ["a1", "a2"],
    );
    expect(graded).toEqual({ correct: [true, true], confidence: 91 });

    llmJsonMock.mockResolvedValueOnce({
      results: [{ correct: true }, { correct: false }],
    });
    const fallback = await gradeAnswersWithConfidence(
      [
        { question: "Q1", expected_answer: "A1" },
        { question: "Q2", expected_answer: "A2" },
      ],
      ["a1", "wrong"],
    );
    expect(fallback).toEqual({ correct: [true, false], confidence: 50 });
  });

  it("maps proof assessment verdicts to non-decisive supplement messages", async () => {
    llmJsonMock.mockResolvedValueOnce({ assessment: "conflicting" });
    expect(await reviewProof("Black earbuds", ["data:image/jpeg;base64,AA"])).toContain(
      "does not appear consistent",
    );
    llmJsonMock.mockResolvedValueOnce({ assessment: "inconclusive" });
    expect(await reviewProof("Black earbuds", ["data:image/jpeg;base64,AA"])).toContain(
      "inconclusive",
    );
  });
});

describe("records image decoding and parallel match projection", () => {
  it("rejects malformed or invalid base64 data URLs cleanly", () => {
    expect(() => dataUrlToBytes("not-a-data-url")).toThrow("photo could not be read");
    expect(() => dataUrlToBytes("data:image/jpeg;base64,!!!invalid!!!")).toThrow(
      "photo could not be read",
    );
    const ok = dataUrlToBytes("data:image/png;base64,SGk=");
    expect(ok.contentType).toBe("image/png");
    expect(Array.from(ok.bytes)).toEqual([72, 105]);
  });

  it("maps public found items without leaking internal fields and resolves verified match photos", async () => {
    const pub = toPublicItem({
      id: "i1",
      title: "Keys",
      category: "Keys",
      brand: null,
      primary_color: "Silver",
      public_description: "A bunch of keys.",
      location: "Parking Lot",
      found_at: "2026-12-10T09:00:00Z",
      status: "available",
      created_at: "2026-12-10T09:00:00Z",
    });
    expect(pub).not.toHaveProperty("created_at");

    rowsOf("lost_reports").push({
      id: "lr1",
      client_id: "c1",
      description: "Keys",
      attributes: { title: "Keys" },
    });
    rowsOf("found_items").push({
      id: "i1",
      title: "Keys",
      category: "Keys",
      brand: null,
      primary_color: "Silver",
      public_description: "A bunch of keys.",
      location: "Parking Lot",
      found_at: "2026-12-10T09:00:00Z",
      status: "claimed",
    });
    rowsOf("found_item_secrets").push({
      found_item_id: "i1",
      photo_ref: "i1.jpg",
      finder_name: "Arjun",
    });
    rowsOf("matches").push({
      id: "m1",
      lost_report_id: "lr1",
      found_item_id: "i1",
      confidence: 92,
      reasoning: "Close match",
      breakdown: { semantic: 90, visual: 90, location: 100, time: 90 },
      status: "verified",
      attempts: 1,
      handover: {
        spot: "Library Help Desk",
        timeText: "4 PM",
        instructions: "Bring ID",
        pin: "4829",
      },
    });
    const views = await matchViewsFor("c1");
    expect(views).toHaveLength(1);
    expect(views[0]?.photoUrl).toBe("https://signed.test/i1.jpg");
    expect(views[0]?.handover?.pin).toBe("4829");
  });

  it("enforces official HANDOVER_SPOTS allowlist in planHandover", async () => {
    llmJsonMock.mockResolvedValueOnce({
      spot: "Abandoned Alley Behind Shed",
      time_text: "Today at 5 PM",
      instructions: "Meet alone.",
      email_subject: "Pickup",
      email_body: "Ready",
      sms_body: "Ready",
    });
    const plan = await planHandover({
      itemTitle: "Keys",
      foundAt: "Library",
      ownerName: "Riya",
      finderName: "Arjun",
      localTime: "4 PM",
    });
    expect(plan.spot).toBe("Student Activity Center Desk");
  });
});
