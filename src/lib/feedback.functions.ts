import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { feedbackSchema } from "./feedback";
import { saveFeedback, type FeedbackResult } from "./feedback.server";

export const sendFeedback = createServerFn({ method: "POST" })
  .inputValidator((d) => feedbackSchema.extend({ clientId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<FeedbackResult> => {
    try {
      const { clientId, ...input } = data;
      return await saveFeedback(clientId, input);
    } catch (err) {
      console.error(err);
      return { ok: false, error: "We could not save your message. Please try again." };
    }
  });
