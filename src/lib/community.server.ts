import { createClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

import {
  canPostChat,
  canReportChat,
  CHAT_ACTIVE_HOURS,
  chatDisplayName,
  MOD_PASSCODE_MIN,
  passcodeMatches,
  type BlockedSender,
  type ChatFeed,
  type ChatInput,
} from "./community";

export type ChatResult = { ok: true } | { ok: false; error: string };

function publicClient() {
  const url = import.meta.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"] || "";
  const key =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    "";
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/** Latest messages, oldest first, plus how many people posted recently. Never returns who sent a message, only whether the caller did. */
export async function listChatMessages(clientId: string): Promise<ChatFeed> {
  const since = new Date(Date.now() - CHAT_ACTIVE_HOURS * 3_600_000).toISOString();
  const [feed, recent] = await Promise.all([
    publicClient().rpc("read_community_messages", { p_client: clientId }),
    supabaseAdmin
      .from("community_messages")
      .select("client_id")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  if (feed.error) throw new Error(feed.error.message);
  if (recent.error) throw new Error(recent.error.message);
  return {
    messages: feed.data
      .map((r) => ({
        id: r.id,
        name: r.author_name,
        body: r.body,
        createdAt: r.created_at,
        mine: r.mine,
      }))
      .reverse(),
    chatting: new Set(recent.data.map((r) => r.client_id)).size,
  };
}

/** Flags a message for the moderator. One report per visitor per message; reporting twice changes nothing. */
export async function reportChatMessage(clientId: string, messageId: string): Promise<ChatResult> {
  const found = await supabaseAdmin
    .from("community_messages")
    .select("client_id")
    .eq("id", messageId)
    .maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return { ok: false, error: "That message is already gone." };
  if (found.data.client_id === clientId)
    return { ok: false, error: "You cannot report your own message." };
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await supabaseAdmin
    .from("community_reports")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .gte("created_at", since);
  if (recent.error) throw recent.error;
  if (!canReportChat(recent.count ?? 0))
    return { ok: false, error: "You have reported a lot of messages. Please try again later." };
  const { error } = await supabaseAdmin
    .from("community_reports")
    .upsert(
      { message_id: messageId, client_id: clientId },
      { onConflict: "message_id,client_id", ignoreDuplicates: true },
    );
  if (error) throw error;
  return { ok: true };
}

export async function postChatMessage(clientId: string, input: ChatInput): Promise<ChatResult> {
  const blocked = await supabaseAdmin
    .from("community_blocks")
    .select("id")
    .eq("client_id", clientId)
    .maybeSingle();
  if (blocked.error) throw blocked.error;
  if (blocked.data)
    return { ok: false, error: "A moderator has blocked you from posting in this chat." };
  const since = new Date(Date.now() - 60_000).toISOString();
  const recent = await supabaseAdmin
    .from("community_messages")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .gte("created_at", since);
  if (recent.error) throw recent.error;
  if (!canPostChat(recent.count ?? 0)) {
    return { ok: false, error: "You are sending messages very quickly. Please wait a moment." };
  }
  const { error } = await supabaseAdmin
    .from("community_messages")
    .insert({ client_id: clientId, author_name: chatDisplayName(input.name), body: input.body });
  if (error) throw error;
  return { ok: true };
}

// ---------- moderation (passcode checked on every call) ----------

const NOT_MODERATOR = "That moderator passcode is not correct.";
const NOT_SET_UP = "Moderation is not set up yet. A moderator passcode has to be added first.";

function moderatorProblem(passcode: string): string | null {
  const expected = process.env["MODERATOR_PASSCODE"];
  if (!expected || expected.length < MOD_PASSCODE_MIN) return NOT_SET_UP;
  return passcodeMatches(passcode, expected) ? null : NOT_MODERATOR;
}

export async function checkModerator(passcode: string): Promise<ChatResult> {
  const problem = moderatorProblem(passcode);
  return problem ? { ok: false, error: problem } : { ok: true };
}

export async function removeChatMessage(passcode: string, messageId: string): Promise<ChatResult> {
  const problem = moderatorProblem(passcode);
  if (problem) return { ok: false, error: problem };
  const { error } = await supabaseAdmin.from("community_messages").delete().eq("id", messageId);
  if (error) throw error;
  return { ok: true };
}

/** Blocks whoever sent the message and removes everything they posted. */
export async function blockChatSender(passcode: string, messageId: string): Promise<ChatResult> {
  const problem = moderatorProblem(passcode);
  if (problem) return { ok: false, error: problem };
  const found = await supabaseAdmin
    .from("community_messages")
    .select("client_id, author_name")
    .eq("id", messageId)
    .maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return { ok: false, error: "That message is already gone." };
  const block = await supabaseAdmin
    .from("community_blocks")
    .upsert(
      { client_id: found.data.client_id, author_name: found.data.author_name },
      { onConflict: "client_id" },
    );
  if (block.error) throw block.error;
  const removed = await supabaseAdmin
    .from("community_messages")
    .delete()
    .eq("client_id", found.data.client_id);
  if (removed.error) throw removed.error;
  return { ok: true };
}

export async function listBlockedSenders(passcode: string): Promise<BlockedSender[]> {
  if (moderatorProblem(passcode)) return [];
  const { data, error } = await supabaseAdmin
    .from("community_blocks")
    .select("id, author_name, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data.map((r) => ({ id: r.id, name: r.author_name, createdAt: r.created_at }));
}

export async function unblockChatSender(passcode: string, blockId: string): Promise<ChatResult> {
  const problem = moderatorProblem(passcode);
  if (problem) return { ok: false, error: problem };
  const { error } = await supabaseAdmin.from("community_blocks").delete().eq("id", blockId);
  if (error) throw error;
  return { ok: true };
}

/** How many people reported each message, for moderators only. */
export async function listReportCounts(passcode: string): Promise<Record<string, number>> {
  if (moderatorProblem(passcode)) return {};
  const { data, error } = await supabaseAdmin
    .from("community_reports")
    .select("message_id")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const r of data) counts[r.message_id] = (counts[r.message_id] ?? 0) + 1;
  return counts;
}
