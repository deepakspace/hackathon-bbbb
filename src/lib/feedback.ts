import { z } from "zod";

import { contactProblem } from "./campus";

export const FEEDBACK_TOPICS = [
  "Problem with a report",
  "Verification help",
  "Suggestion",
  "Something else",
] as const;
export const FEEDBACK_MIN = 10;
export const FEEDBACK_MAX = 1000;
/** A visitor can send this many feedback messages per hour. */
export const FEEDBACK_HOURLY_LIMIT = 5;

export const feedbackSchema = z.object({
  topic: z.enum(FEEDBACK_TOPICS),
  message: z.string().trim().min(FEEDBACK_MIN).max(FEEDBACK_MAX),
  contact: z
    .string()
    .trim()
    .max(120)
    .refine((v) => contactProblem(v) === null),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

/** Inline problem for the message box, or null when it can be sent. */
export function feedbackMessageProblem(message: string): string | null {
  const length = message.trim().length;
  if (length < FEEDBACK_MIN) return `Please write at least ${FEEDBACK_MIN} characters.`;
  if (length > FEEDBACK_MAX) return `Please keep it under ${FEEDBACK_MAX} characters.`;
  return null;
}

export function canSendFeedback(sentInLastHour: number): boolean {
  return sentInLastHour < FEEDBACK_HOURLY_LIMIT;
}
