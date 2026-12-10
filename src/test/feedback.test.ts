import { describe, expect, it } from "vitest";

import { canSendFeedback, feedbackMessageProblem, feedbackSchema } from "@/lib/feedback";

describe("feedback rules", () => {
  it("needs a message of 10 to 1000 characters", () => {
    expect(feedbackMessageProblem("too short")).not.toBeNull();
    expect(feedbackMessageProblem("The match list did not load.")).toBeNull();
    expect(feedbackMessageProblem("x".repeat(1001))).not.toBeNull();
  });

  it("allows five messages per visitor per hour", () => {
    expect(canSendFeedback(4)).toBe(true);
    expect(canSendFeedback(5)).toBe(false);
  });

  it("accepts an empty contact but rejects one that is neither email nor phone", () => {
    const base = { topic: "Suggestion", message: "Please add a map of the campus." };
    expect(feedbackSchema.safeParse({ ...base, contact: "" }).success).toBe(true);
    expect(feedbackSchema.safeParse({ ...base, contact: "asha@example.com" }).success).toBe(true);
    expect(feedbackSchema.safeParse({ ...base, contact: "call me" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...base, topic: "Other", contact: "" }).success).toBe(false);
  });
});
