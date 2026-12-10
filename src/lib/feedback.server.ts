import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { canSendFeedback, type FeedbackInput } from "./feedback";

export type FeedbackResult = { ok: true } | { ok: false; error: string };

export async function saveFeedback(
  clientId: string,
  input: FeedbackInput,
): Promise<FeedbackResult> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await supabaseAdmin
    .from("feedback_submissions")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .gte("created_at", since);
  if (recent.error) throw recent.error;
  if (!canSendFeedback(recent.count ?? 0)) {
    return {
      ok: false,
      error: "You have sent several messages in the last hour. Please try again later.",
    };
  }
  const { error } = await supabaseAdmin.from("feedback_submissions").insert({
    client_id: clientId,
    topic: input.topic,
    message: input.message,
    contact: input.contact || null,
  });
  if (error) throw error;
  return { ok: true };
}
