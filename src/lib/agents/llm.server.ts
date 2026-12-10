// Server-only: the shared model call, the public activity log and the friendly error type.
import { streamChatCompletion, GatewayError } from "@lovable.dev/ai-gateway";
import type { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { AgentName, LogStatus } from "../campus";
import { redactTextPii } from "./image-sanitization.server";

const MODEL = "google/gemini-3.8-flash";

/** Friendly error the UI can show; provider details stay in the server log. */
export class AgentFailure extends Error {}

/** Public feed entry: never pass hidden details or answers. */
export async function log(agent: AgentName, message: string, status: LogStatus = "success") {
  const safeMessage = redactTextPii(message);
  const { error } = await supabaseAdmin
    .from("agent_logs")
    .insert({ agent, message: safeMessage, status });
  if (error) console.error("agent log failed", error.message);
}

export type Part =
  { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export async function llmJson<T>(opts: {
  name: string;
  system: string;
  parts: Part[];
  schema: Record<string, unknown>;
  parse: z.ZodType<T>;
}): Promise<T> {
  let text = "";
  try {
    const stream = await streamChatCompletion({
      model: MODEL,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.parts },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: opts.name, strict: true, schema: opts.schema },
      },
    });
    for await (const ev of stream) {
      const delta = ev.choices[0]?.delta.content;
      if (typeof delta === "string") text += delta;
    }
  } catch (err) {
    if (err instanceof GatewayError) {
      console.error("AI gateway error", err.code, err.httpStatus, err.message, err.ids);
      if (err.httpStatus === 402)
        throw new AgentFailure("The AI agents are out of credits. Add credits and try again.");
      if (err.httpStatus === 429)
        throw new AgentFailure("The AI agents are busy right now. Please try again in a moment.");
      throw new AgentFailure("The AI agents could not complete this step. Please try again.");
    }
    throw err;
  }
  try {
    const cleaned = text
      .trim()
      .replace(/^```(?:json)?/, "")
      .replace(/```$/, "");
    return opts.parse.parse(JSON.parse(cleaned));
  } catch (err) {
    console.error("AI returned unreadable JSON", err, text.slice(0, 500));
    throw new AgentFailure("The AI agents returned an unreadable answer. Please try again.");
  }
}

export const str = { type: "string" } as const;
export function obj(properties: Record<string, unknown>) {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}
