// Runs the whole recovery process (report, match, verify, collect) against an in-memory
// database with the four agents' model answers scripted, so every rule in between is real.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_VERIFY_ATTEMPTS, QUESTION_COUNT, REPORTS_PER_HOUR } from "@/lib/campus";
import { resetThrottleStateForTests } from "@/lib/agents/rate-limit.server";
import { resetDb, rowsOf } from "./fake-db";

vi.mock("@/integrations/supabase/client.server", async () => ({
  supabaseAdmin: (await import("./fake-db")).fakeAdmin,
}));
const sendHandoverEmailMock = vi.hoisted(() => vi.fn(async () => "pending"));
vi.mock("@/lib/report-confirmation.server", () => ({
  sendReportConfirmation: vi.fn(async () => "pending"),
  sendHandoverEmail: sendHandoverEmailMock,
}));

type Call = { name: string; parts: { type: string; text?: string }[] };
const model = vi.hoisted(() => ({
  confidence: 88,
  calls: [] as string[],
  fail: null as Error | null,
  piiDetected: false,
}));

vi.mock("@/lib/agents/llm.server", async (original) => {
  const real = await original<typeof import("@/lib/agents/llm.server")>();
  const llmJson = async (call: Call) => {
    model.calls.push(call.name);
    if (model.fail) throw model.fail;
    const text = call.parts.map((p) => p.text ?? "").join("\n");
    switch (call.name) {
      case "item_attributes":
        return model.piiDetected
          ? {
              title: "Student ID Card 20234721",
              category: "ID Card",
              brand: "",
              primary_color: "Blue",
              distinctive_marks: ["lanyard", "20234721"],
              public_description: "Student ID handed in; contact riya@campus.edu or 9876543210.",
              private_details: "Student ID card.",
              authenticity: "authentic",
              authenticity_note: "Camera photo",
              pii_detected: true,
              pii_types: ["ID number"],
            }
          : {
              title: "Black boAt earbuds case",
              category: "Earbuds",
              brand: "boAt",
              primary_color: "Black",
              distinctive_marks: ["red heart sticker", "initials RK"],
              public_description: "A black earbuds case handed in on campus.",
              private_details: "Red heart sticker on the lid and the initials RK inside.",
            };
      case "secret_questions":
        return {
          questions: [
            { question: "What sticker is on the lid?", expected_answer: "red heart" },
            { question: "Which initials are inside?", expected_answer: "RK" },
          ],
        };
      case "match_scores":
        return {
          matches: [...text.matchAll(/candidate_id: (\S+)/g)].map((m) => ({
            candidate_id: m[1] ?? "",
            confidence: model.confidence,
            semantic: 90,
            visual: 80,
            location: 60,
            time: 70,
            reasoning: "The item type and colour you described line up.",
          })),
        };
      case "grading":
        return {
          results: [...text.matchAll(/Expected: (.*)\nClaimant answer: """(.*)"""/g)].map((m) => ({
            correct: (m[1] ?? "").toLowerCase() === (m[2] ?? "").trim().toLowerCase(),
          })),
        };
      case "ownership_proof":
        return { assessment: "supportive" };
      case "handover":
        return {
          spot: "Library help desk",
          time_text: "Today at 4:00 PM",
          instructions: "Bring your student ID.",
          email_subject: "Your item is ready",
          email_body: "Hi Riya, your item is ready to collect.",
          sms_body: "FindLink: collect your item today at 4 PM.",
        };
      default:
        throw new Error(`unexpected model call ${call.name}`);
    }
  };
  return { ...real, llmJson };
});

const {
  AgentFailure,
  campusStats,
  gradeVerification,
  markReturned,
  myCases,
  reportFound,
  reportLost,
  resetVisitor,
  startVerification,
} = await import("@/lib/agents.server");

const owner = "3f2b8c1e-7a4d-4e9b-9c1a-2d5e6f7a8b9c";
const finder = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const stranger = "11111111-2222-4333-8444-555555555555";

const found = () =>
  reportFound({
    clientId: finder,
    image: "data:image/jpeg;base64,AAAA",
    note: "Found on a canteen table",
    location: "Canteen",
    foundAt: "2026-12-10T09:00:00.000Z",
    finderName: "Arjun",
    finderContact: "",
  });
const lost = () =>
  reportLost({
    clientId: owner,
    image: null,
    description: "Black boAt earbuds case",
    location: "Canteen",
    lostAt: "2026-12-10T08:00:00.000Z",
    ownerName: "Riya",
    ownerContact: "",
  });
const answer = (matchId: string, answers: string[], clientId = owner, proof: string[] = []) =>
  gradeVerification({ matchId, clientId, answers, proof, localTime: "10 Dec, 2:00 pm" });

async function matchedCase() {
  const { item } = await found();
  const report = await lost();
  const match = report.matches[0];
  if (!match) throw new Error("expected a match");
  return { item, match };
}

beforeEach(() => {
  resetDb();
  resetThrottleStateForTests();
  sendHandoverEmailMock.mockClear();
  model.confidence = 88;
  model.calls = [];
  model.fail = null;
  model.piiDetected = false;
});

describe("recovery flow, start to finish", () => {
  it("returns an item to its owner: report, match, verify, collect", async () => {
    const { item, match } = await matchedCase();
    expect(item.status).toBe("available");
    expect(match).toMatchObject({ confidence: 88, status: "pending" });
    // Sealed until ownership is proven.
    expect(match).toMatchObject({ photoUrl: null, finderName: null, handover: null });

    const check = await startVerification(match.matchId, owner);
    expect(check.questions).toEqual(["What sticker is on the lid?", "Which initials are inside?"]);
    expect(JSON.stringify(check)).not.toMatch(/red heart|RK/);

    const wrong = await answer(match.matchId, ["blue star", "RK"]);
    expect(wrong).toMatchObject({
      verdict: "rejected",
      attemptsLeft: MAX_VERIFY_ATTEMPTS - 1,
      handover: null,
      photoUrl: null,
      finderName: null,
    });

    const right = await answer(match.matchId, ["Red Heart", "rk"]);
    expect(right.verdict).toBe("verified");
    expect(right.confidence).toBe(100);
    expect(sendHandoverEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId: match.matchId,
        pin: right.handover?.pin,
      }),
    );
    expect(
      rowsOf("agent_logs").some((l) => String(l["message"]).includes("Semantic match: 100%")),
    ).toBe(true);
    expect(right.handover).toMatchObject({
      spot: "Library Help Desk",
      timeText: "Today at 4:00 PM",
      instructions: "Bring your student ID.",
    });
    expect(right.handover?.pin).toMatch(/^\d{4}$/);
    expect(right.photoUrl).toContain("https://signed.test/");
    expect(right.finderName).toBe("Arjun");
    expect(rowsOf("found_items")[0]).toMatchObject({ status: "claimed" });
    expect(rowsOf("lost_reports")[0]).toMatchObject({ status: "resolved" });

    const ownerCases = await myCases(owner);
    expect(ownerCases.matches[0]).toMatchObject({ status: "verified", finderName: "Arjun" });
    expect(ownerCases.notifications.map((n) => n.channel).sort()).toEqual([
      "email",
      "in_app",
      "sms",
    ]);
    expect((await myCases(finder)).notifications).toHaveLength(1);

    expect((await campusStats()).returned).toBe(0);
    await expect(markReturned(match.matchId, owner, "0000")).rejects.toThrow(
      "4-digit handover PIN",
    );
    await expect(markReturned(match.matchId, owner, right.handover?.pin)).resolves.toEqual({
      returned: true,
    });
    expect(rowsOf("found_items")[0]).toMatchObject({ status: "returned" });
    expect((await campusStats()).returned).toBe(1);
    await expect(markReturned(match.matchId, owner)).rejects.toBeInstanceOf(AgentFailure);
  });

  it("shows each agent in the public feed without leaking hidden details", async () => {
    const { match } = await matchedCase();
    await startVerification(match.matchId, owner);
    await answer(match.matchId, ["red heart", "RK"]);
    const feed = rowsOf("agent_logs");
    expect(new Set(feed.map((l) => l["agent"]))).toEqual(
      new Set(["Vision Agent", "Verifier Agent", "Matcher Agent", "Coordinator Agent"]),
    );
    expect(feed.map((l) => l["message"]).join(" ")).not.toMatch(/red heart|RK|Arjun|Riya/);
  });

  it("alerts the owner when the item is handed in after the lost report", async () => {
    await lost();
    const result = await found();
    expect(result.alerts).toBe(1);
    const cases = await myCases(owner);
    expect(cases.matches).toHaveLength(1);
    expect(cases.notifications[0]?.title).toContain("Possible match: 88%");
  });

  it("keeps weak matches hidden", async () => {
    model.confidence = 39;
    await found();
    expect((await lost()).matches).toEqual([]);
    expect(rowsOf("matches")).toHaveLength(0);
  });

  it("treats proof as supplemental: wrong answers are rejected even with supportive proof", async () => {
    const { match } = await matchedCase();
    const result = await answer(match.matchId, ["no idea", "no idea"], owner, [
      "data:image/jpeg;base64,AAAA",
    ]);
    expect(result.verdict).toBe("rejected");
    expect(result.proofReview).toContain("Both secret answers are still required");
  });
});

describe("fraud and failure cases", () => {
  it("refuses someone else's visitor id on every step of a match", async () => {
    const { match } = await matchedCase();
    for (const attempt of [
      () => startVerification(match.matchId, stranger),
      () => answer(match.matchId, ["red heart", "RK"], stranger),
      () => markReturned(match.matchId, stranger),
    ])
      await expect(attempt()).rejects.toThrow("This match belongs to a different report.");
    expect(rowsOf("matches")[0]).toMatchObject({ status: "pending", attempts: 0 });
    expect((await myCases(stranger)).matches).toEqual([]);
  });

  it("cannot mark an item returned before ownership is verified", async () => {
    const { match } = await matchedCase();
    await expect(markReturned(match.matchId, owner)).rejects.toBeInstanceOf(AgentFailure);
    expect(rowsOf("found_items")[0]).toMatchObject({ status: "available" });
  });

  it(`locks the match after ${MAX_VERIFY_ATTEMPTS} wrong tries, even for the right answers`, async () => {
    const { match } = await matchedCase();
    for (let i = 0; i < MAX_VERIFY_ATTEMPTS; i++)
      await answer(
        match.matchId,
        Array.from({ length: QUESTION_COUNT }, () => "guess"),
      );
    expect(rowsOf("matches")[0]).toMatchObject({ attempts: MAX_VERIFY_ATTEMPTS });
    await expect(answer(match.matchId, ["red heart", "RK"])).rejects.toThrow("locked");
    expect(rowsOf("found_items")[0]).toMatchObject({ status: "available" });
  });

  it("blocks a second claim once the item is claimed", async () => {
    const { match } = await matchedCase();
    await answer(match.matchId, ["red heart", "RK"]);
    await expect(answer(match.matchId, ["red heart", "RK"])).rejects.toThrow("already verified");
  });

  it(`refuses report ${REPORTS_PER_HOUR + 1} in an hour before any agent runs`, async () => {
    for (let i = 0; i < REPORTS_PER_HOUR; i++) await lost();
    model.calls = [];
    await expect(lost()).rejects.toThrow(`limit of ${REPORTS_PER_HOUR} reports per hour`);
    expect(model.calls).toEqual([]);
    await expect(found()).resolves.toBeDefined(); // a different visitor is not affected
    expect(rowsOf("lost_reports")).toHaveLength(REPORTS_PER_HOUR);
  });

  it("saves nothing when the AI step fails, and passes the friendly message on", async () => {
    model.fail = new AgentFailure(
      "The AI agents are busy right now. Please try again in a moment.",
    );
    await expect(lost()).rejects.toThrow("busy right now");
    await expect(found()).rejects.toThrow("busy right now");
    expect(rowsOf("lost_reports")).toHaveLength(0);
    expect(rowsOf("found_items")).toHaveLength(0);
  });

  it("blocks AI-generated found photos before sealing any item", async () => {
    await expect(
      reportFound({
        clientId: finder,
        image: "data:image/jpeg;base64,AAAA",
        note: "Found in hall",
        location: "Canteen",
        foundAt: "2026-12-10T09:00:00.000Z",
        finderName: "Arjun",
        finderContact: "",
        imageSignals: {
          hasExifCamera: false,
          softwareTag: "Midjourney",
          likelyScreenshot: false,
        },
      }),
    ).rejects.toThrow("AI-generation metadata");
    expect(rowsOf("found_items")).toHaveLength(0);
  });

  it("enforces DB-backed item cooldown across different visitor sessions", async () => {
    const { match } = await matchedCase();
    for (let i = 0; i < MAX_VERIFY_ATTEMPTS; i++) {
      await answer(match.matchId, ["wrong", "wrong"], owner);
    }

    // Attacker creates a fresh visitor id and files another lost report for the same found item.
    const secondReport = await reportLost({
      clientId: stranger,
      image: null,
      description: "Black boAt earbuds case",
      location: "Canteen",
      lostAt: "2026-12-10T08:00:00.000Z",
      ownerName: "Spoofed",
      ownerContact: "",
    });
    const secondMatch = secondReport.matches[0];
    if (!secondMatch) throw new Error("expected second match");
    for (let i = 0; i < MAX_VERIFY_ATTEMPTS; i++) {
      await answer(secondMatch.matchId, ["wrong", "wrong"], stranger);
    }

    // A third session is blocked immediately by the DB-backed 6-attempt item cooldown even after clearing in-memory cache.
    resetThrottleStateForTests();
    const thirdVisitor = "22222222-3333-4444-8555-666666666666";
    const thirdReport = await reportLost({
      clientId: thirdVisitor,
      image: null,
      description: "Black boAt earbuds case",
      location: "Canteen",
      lostAt: "2026-12-10T08:00:00.000Z",
      ownerName: "Attacker3",
      ownerContact: "",
    });
    const thirdMatch = thirdReport.matches[0];
    if (!thirdMatch) throw new Error("expected third match");
    expect(thirdMatch).toBeDefined();
    await expect(startVerification(thirdMatch!.matchId, thirdVisitor)).rejects.toThrow("cooldown");
  });

  it("blocks spoofed AI image bytes server-side and withholds unredacted PII photos + text leaks", async () => {
    const midjourneyBytes = new TextEncoder().encode("Midjourney AI render v6");
    const spoofedB64 = btoa(String.fromCharCode(...midjourneyBytes));
    await expect(
      reportFound({
        clientId: finder,
        image: `data:image/jpeg;base64,${spoofedB64}`,
        note: "Found item",
        location: "Canteen",
        foundAt: "2026-12-10T09:00:00.000Z",
        finderName: "Arjun",
        finderContact: "",
        imageSignals: { hasExifCamera: true, softwareTag: null, likelyScreenshot: false },
      }),
    ).rejects.toThrow("AI-generation metadata");

    model.piiDetected = true;
    const res = await reportFound({
      clientId: finder,
      image: "data:image/jpeg;base64,AAAA",
      note: "Found near Block A",
      location: "Block A",
      foundAt: "2026-12-10T09:00:00.000Z",
      finderName: "Arjun",
      finderContact: "",
      imageSignals: {
        hasExifCamera: false,
        softwareTag: null,
        likelyScreenshot: false,
        piiRedacted: false,
      },
    });
    expect(res.piiRedacted).toBe(true);
    expect(res.item.title).not.toContain("20234721");
    expect(res.item.publicDescription).not.toContain("riya@campus.edu");
    expect(res.item.publicDescription).not.toContain("9876543210");
    // Unredacted raw PII photo bytes are withheld from storage while questions remain sealed.
    expect(rowsOf("found_item_secrets")[0]).toMatchObject({ photo_ref: null });
  });

  it("enforces atomic single-winner verification on concurrent claims and preserves returned status across demo reset", async () => {
    const { item } = await found();
    const r1 = await lost();
    const r2 = await reportLost({
      clientId: stranger,
      image: null,
      description: "Black boAt earbuds case",
      location: "Canteen",
      lostAt: "2026-12-10T08:00:00.000Z",
      ownerName: "Other",
      ownerContact: "",
    });
    const m1 = r1.matches[0];
    const m2 = r2.matches[0];
    if (!m1 || !m2) throw new Error("expected two matches");

    const settled = await Promise.allSettled([
      answer(m1.matchId, ["red heart", "RK"], owner),
      answer(m2.matchId, ["red heart", "RK"], stranger),
    ]);
    const wins = settled.filter((s) => s.status === "fulfilled");
    const losses = settled.filter((s) => s.status === "rejected");
    expect(wins).toHaveLength(1);
    expect(losses).toHaveLength(1);

    const winnerId = settled[0].status === "fulfilled" ? m1.matchId : m2.matchId;
    const winnerClient = settled[0].status === "fulfilled" ? owner : stranger;
    await markReturned(winnerId, winnerClient);
    expect(rowsOf("found_items").find((row) => row["id"] === item.id)?.["status"]).toBe("returned");

    // Resetting the winning visitor's demo must never reopen an already-returned physical item.
    await resetVisitor(winnerClient);
    expect(rowsOf("found_items").find((row) => row["id"] === item.id)?.["status"]).toBe("returned");
  });
});
