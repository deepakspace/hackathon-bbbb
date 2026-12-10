import { beforeEach, describe, expect, it, vi } from "vitest";

import { FEEDBACK_HOURLY_LIMIT } from "@/lib/feedback";
import { resetDb, rowsOf } from "./fake-db";

vi.mock("@/integrations/supabase/client.server", async () => ({
  supabaseAdmin: (await import("./fake-db")).fakeAdmin,
}));

const { saveFeedback } = await import("@/lib/feedback.server");

const visitor = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const otherVisitor = "ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee";

beforeEach(() => {
  resetDb();
});

describe("feedback server handler", () => {
  it("saves valid feedback and stores null when contact is blank", async () => {
    const res = await saveFeedback(visitor, {
      topic: "Suggestion",
      message: "Add campus zone quick chips for faster reporting.",
      contact: "",
    });
    expect(res).toEqual({ ok: true });
    expect(rowsOf("feedback_submissions")).toHaveLength(1);
    expect(rowsOf("feedback_submissions")[0]?.["contact"]).toBeNull();
  });

  it("caps feedback submissions per visitor per hour without blocking other visitors", async () => {
    for (let i = 0; i < FEEDBACK_HOURLY_LIMIT; i++) {
      await expect(
        saveFeedback(visitor, {
          topic: "Verification help",
          message: `Checking attempt number ${i + 1} for feedback cap.`,
          contact: "riya@college.edu",
        }),
      ).resolves.toEqual({ ok: true });
    }

    const capped = await saveFeedback(visitor, {
      topic: "Something else",
      message: "One extra message past the hourly limit.",
      contact: "",
    });
    expect(capped).toEqual({
      ok: false,
      error: "You have sent several messages in the last hour. Please try again later.",
    });

    await expect(
      saveFeedback(otherVisitor, {
        topic: "Suggestion",
        message: "Different visitor should still be allowed.",
        contact: "",
      }),
    ).resolves.toEqual({ ok: true });
  });
});
