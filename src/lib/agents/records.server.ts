// Server-only: database helpers, read models and the demo reset shared by the pipelines.
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  MAX_VERIFY_ATTEMPTS,
  REPORT_WINDOW_MINUTES,
  canSubmitReport,
  reportLimitMessage,
  type AgentLog,
  type CampusStats,
  type MatchView,
  type NotificationView,
  type PublicFoundItem,
} from "../campus";
import { confirmationAllowed, reportEmail } from "../report-confirmation";
import { sendReportConfirmation } from "../report-confirmation.server";
import { AgentFailure, log } from "./llm.server";
import { readAttributes } from "./vision.server";

export const BUCKET = "item-photos";
type FoundRow = Database["public"]["Tables"]["found_items"]["Row"];
const head = { count: "exact", head: true } as const;

/** Throws when a write the flow depends on was refused, so it is never reported as done. */
export function mustSave(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

/** Plain score and handover objects are stored in JSON columns. */
export function toJson(value: object): NonNullable<Json> {
  return value as NonNullable<Json>;
}

function windowStart(): string {
  return new Date(Date.now() - REPORT_WINDOW_MINUTES * 60 * 1000).toISOString();
}

/** Lost and found reports this visitor filed inside the window; null when it can't be read. */
async function visitorReportCount(clientId: string, since: string): Promise<number | null> {
  const [lost, found] = await Promise.all([
    supabaseAdmin
      .from("lost_reports")
      .select("id", head)
      .eq("client_id", clientId)
      .gte("created_at", since),
    supabaseAdmin
      .from("found_item_secrets")
      .select("found_item_id, found_items!inner(created_at)", head)
      .eq("finder_client_id", clientId)
      .gte("found_items.created_at", since),
  ]);
  if (lost.error || found.error) return null;
  return (lost.count ?? 0) + (found.count ?? 0);
}

/** Refuses a new report before any agent runs once the visitor is over the hourly cap. */
export async function assertCanReport(clientId: string) {
  const count = await visitorReportCount(clientId, windowStart());
  if (count !== null && !canSubmitReport(count)) throw new AgentFailure(reportLimitMessage());
}

export async function reportConfirmation(event: {
  kind: "lost" | "found";
  reportId: string;
  clientId: string;
  contact: string;
  name: string;
  location: string;
}) {
  const email = reportEmail(event.contact);
  if (!email) return "no_email" as const;
  const since = windowStart();
  const [lost, found, visitorCount] = await Promise.all([
    supabaseAdmin
      .from("lost_reports")
      .select("id", head)
      .eq("owner_contact", email)
      .gte("created_at", since),
    supabaseAdmin
      .from("found_item_secrets")
      .select("found_item_id, found_items!inner(created_at)", head)
      .eq("finder_contact", email)
      .gte("found_items.created_at", since),
    visitorReportCount(event.clientId, since),
  ]);
  if (lost.error || found.error || visitorCount === null) return "limited" as const;
  return sendReportConfirmation({
    ...event,
    allowed: confirmationAllowed((lost.count ?? 0) + (found.count ?? 0), visitorCount),
  });
}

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

// ---------- mapping ----------

export function toPublicItem(r: FoundRow): PublicFoundItem {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    brand: r.brand,
    primaryColor: r.primary_color,
    publicDescription: r.public_description,
    location: r.location,
    foundAt: r.found_at,
    status: r.status,
  };
}

const storedHandover = z.object({
  spot: z.string(),
  timeText: z.string(),
  instructions: z.string(),
  pin: z.string().optional(),
});
const storedBreakdown = z.object({
  semantic: z.number(),
  visual: z.number(),
  location: z.number(),
  time: z.number(),
});

export async function signedPhoto(ref: string | null): Promise<string | null> {
  if (!ref) return null;
  const { data } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(ref, 3600);
  return data?.signedUrl ?? null;
}

export function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; contentType: string } {
  const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(dataUrl);
  if (!m || !m[1] || !m[2])
    throw new AgentFailure("That photo could not be read. Please try another image.");
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, contentType: m[1] };
}

// ---------- public reads ----------

export async function listFoundItems(): Promise<PublicFoundItem[]> {
  try {
    const { data, error } = await publicClient().rpc("read_public_found_items");
    if (error) throw new Error(error.message);
    return (data ?? []).map(toPublicItem);
  } catch (err) {
    console.error("listFoundItems failed:", err);
    return [];
  }
}

export async function listAgentLogs(): Promise<AgentLog[]> {
  try {
    const { data, error } = await publicClient().rpc("read_public_agent_logs");
    if (error) throw new Error(error.message);
    return (data ?? [])
      .map((r) => ({
        id: r.id,
        agent: r.agent,
        message: r.message,
        status: r.status,
        createdAt: r.created_at,
      }))
      .reverse();
  } catch (err) {
    console.error("listAgentLogs failed:", err);
    return [];
  }
}

// ---------- per-visitor reads ----------

export async function matchViewsFor(clientId: string, reportId?: string): Promise<MatchView[]> {
  let q = supabaseAdmin
    .from("lost_reports")
    .select("id, description, attributes")
    .eq("client_id", clientId);
  if (reportId) q = q.eq("id", reportId);
  const { data: reports } = await q.order("created_at", { ascending: false }).limit(20);
  if (!reports || reports.length === 0) return [];
  const { data: matches } = await supabaseAdmin
    .from("matches")
    .select("*")
    .in(
      "lost_report_id",
      reports.map((r) => r.id),
    )
    .order("confidence", { ascending: false });
  if (!matches || matches.length === 0) return [];
  const itemIds = [...new Set(matches.map((m) => m.found_item_id))];
  const [{ data: items }, { data: secrets }] = await Promise.all([
    supabaseAdmin.from("found_items").select("*").in("id", itemIds),
    supabaseAdmin
      .from("found_item_secrets")
      .select("found_item_id, photo_ref, finder_name")
      .in("found_item_id", itemIds),
  ]);
  const views: MatchView[] = [];
  for (const m of matches) {
    const item = items?.find((i) => i.id === m.found_item_id);
    const report = reports.find((r) => r.id === m.lost_report_id);
    if (!item || !report) continue;
    const verified = m.status === "verified";
    const secret = secrets?.find((s) => s.found_item_id === m.found_item_id);
    const bd = storedBreakdown.safeParse(m.breakdown);
    const ho = storedHandover.safeParse(m.handover);
    views.push({
      matchId: m.id,
      confidence: m.confidence,
      reasoning: m.reasoning,
      breakdown: bd.success ? bd.data : { semantic: 0, visual: 0, location: 0, time: 0 },
      status: m.status,
      attemptsLeft: Math.max(0, MAX_VERIFY_ATTEMPTS - m.attempts),
      lostTitle: readAttributes(report.attributes, report.description.slice(0, 40)).title,
      item: toPublicItem(item),
      // Private fields are only released once ownership is verified.
      handover: verified && ho.success ? ho.data : null,
      photoUrl: verified ? await signedPhoto(secret?.photo_ref ?? null) : null,
      finderName: verified ? (secret?.finder_name ?? null) : null,
    });
  }
  return views;
}

export async function ownedMatch(matchId: string, clientId: string) {
  const { data: m } = await supabaseAdmin
    .from("matches")
    .select("*")
    .eq("id", matchId)
    .maybeSingle();
  if (!m) throw new AgentFailure("This match no longer exists.");
  const { data: lr } = await supabaseAdmin
    .from("lost_reports")
    .select("*")
    .eq("id", m.lost_report_id)
    .maybeSingle();
  if (!lr || lr.client_id !== clientId)
    throw new AgentFailure("This match belongs to a different report.");
  return { match: m, report: lr };
}

function isMissingAdminKey(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.message.includes("SUPABASE_SERVICE_ROLE_KEY") || err.message.includes("SUPABASE_URL"))
  );
}

export async function myCases(
  clientId: string,
): Promise<{ matches: MatchView[]; notifications: NotificationView[] }> {
  try {
    const [matches, { data: notes }] = await Promise.all([
      matchViewsFor(clientId),
      supabaseAdmin
        .from("notifications")
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
    return {
      matches,
      notifications: (notes ?? []).map((n) => ({
        id: n.id,
        matchId: n.match_id,
        channel: n.channel,
        recipient: n.recipient,
        title: n.title,
        body: n.body,
        createdAt: n.created_at,
      })),
    };
  } catch (err) {
    if (isMissingAdminKey(err)) return { matches: [], notifications: [] };
    throw err;
  }
}

// ---------- stats and demo reset ----------

export async function campusStats(): Promise<CampusStats> {
  try {
    const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
    const [waiting, returned, matches, blocked] = await Promise.all([
      count(supabaseAdmin.from("found_items").select("id", head).eq("status", "available")),
      count(supabaseAdmin.from("found_items").select("id", head).eq("status", "returned")),
      count(supabaseAdmin.from("matches").select("id", head)),
      count(
        supabaseAdmin
          .from("matches")
          .select("id", head)
          .gt("attempts", 0)
          .neq("status", "verified"),
      ),
    ]);
    return { waiting, returned, matches, blocked };
  } catch (err) {
    if (!isMissingAdminKey(err)) console.error("campusStats fallback:", err);
    const items = await listFoundItems();
    return {
      waiting: items.filter((i) => i.status === "available").length,
      returned: items.filter((i) => i.status === "returned").length,
      matches: 0,
      blocked: 0,
    };
  }
}

/** Undo only this visitor's activity so the demo can be replayed; other visitors are untouched. */
export async function resetVisitor(clientId: string) {
  const { data: reports } = await supabaseAdmin
    .from("lost_reports")
    .select("id")
    .eq("client_id", clientId);
  const reportIds = (reports ?? []).map((r) => r.id);
  if (reportIds.length > 0) {
    const { data: won } = await supabaseAdmin
      .from("matches")
      .select("found_item_id")
      .in("lost_report_id", reportIds)
      .eq("status", "verified");
    const itemIds = (won ?? []).map((m) => m.found_item_id);
    if (itemIds.length > 0)
      await supabaseAdmin.from("found_items").update({ status: "available" }).in("id", itemIds);
    await supabaseAdmin.from("lost_reports").delete().in("id", reportIds);
  }
  const { data: mine } = await supabaseAdmin
    .from("found_item_secrets")
    .select("found_item_id, photo_ref")
    .eq("finder_client_id", clientId);
  if (mine && mine.length > 0) {
    const refs = mine.map((m) => m.photo_ref).filter((r): r is string => !!r);
    if (refs.length > 0) await supabaseAdmin.storage.from(BUCKET).remove(refs);
    await supabaseAdmin
      .from("found_items")
      .delete()
      .in(
        "id",
        mine.map((m) => m.found_item_id),
      );
  }
  await supabaseAdmin.from("notifications").delete().eq("client_id", clientId);
  await log(
    "Coordinator Agent",
    "Demo reset for one visitor: their reports, submissions and alerts were cleared.",
    "warn",
  );
  return { cleared: reportIds.length + (mine?.length ?? 0) };
}
