// Server-only: the two report pipelines that chain the Vision, Verifier and Matcher agents.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { QUESTION_COUNT, isSurfacedMatch } from "../campus";
import type { ImageSignals } from "../image";
import { reportEmail } from "../report-confirmation";
import { AgentFailure, log } from "./llm.server";
import { breakdownOf, matcherAgent, type FoundSide } from "./matcher.server";
import {
  BUCKET,
  assertCanReport,
  dataUrlToBytes,
  matchViewsFor,
  mustSave,
  reportConfirmation,
  toJson,
  toPublicItem,
} from "./records.server";
import {
  bytesToDataUrl,
  mergeServerImageSignals,
  redactTextPii,
  stripImageMetadata,
} from "./image-sanitization.server";
import { questionAgent } from "./verifier.server";
import { attributeCount, readAttributes, visionAgent } from "./vision.server";

// ---------- pipeline: found item ----------

const AI_TOOL_TAGS = ["Midjourney", "DALL-E", "Stable Diffusion"] as const;
const MAX_MATCH_CANDIDATES = 15;
const REVERSE_MATCH_CONCURRENCY = 4;

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2),
  );
}

/** Lightweight deterministic candidate ranking so LLM matching evaluates only top plausible records. */
function selectTopCandidates<T>(
  queryText: string,
  queryLocation: string,
  candidates: T[],
  textOf: (c: T) => string,
  locationOf: (c: T) => string,
  limit = MAX_MATCH_CANDIDATES,
): T[] {
  if (candidates.length <= limit) return candidates;
  const qTokens = tokenSet(queryText);
  return [...candidates]
    .map((c, idx) => {
      let score = locationOf(c) === queryLocation ? 3 : 0;
      for (const tok of tokenSet(textOf(c))) {
        if (qTokens.has(tok)) score += 2;
      }
      return { c, idx, score };
    })
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
    .slice(0, limit)
    .map((x) => x.c);
}

export async function reportFound(input: {
  clientId: string;
  image: string;
  note: string;
  location: string;
  foundAt: string;
  finderName: string;
  finderContact: string;
  imageSignals?: ImageSignals | undefined;
}) {
  const decoded = dataUrlToBytes(input.image);
  const effectiveSignals = mergeServerImageSignals(decoded.bytes, input.imageSignals);
  const sanitized = stripImageMetadata(decoded.bytes);
  const safeImageUrl = sanitized.stripped
    ? bytesToDataUrl(sanitized.bytes, decoded.contentType)
    : input.image;

  await assertCanReport(input.clientId);
  await log(
    "Vision Agent",
    `New FOUND submission from ${input.location}. Inspecting photo & authenticity…`,
    "running",
  );
  if (
    effectiveSignals.softwareTag &&
    AI_TOOL_TAGS.some((t) => effectiveSignals.softwareTag?.includes(t))
  ) {
    await log(
      "Vision Agent",
      `Blocked upload — detected AI generator metadata (${effectiveSignals.softwareTag}).`,
      "error",
    );
    throw new AgentFailure(
      "This image carries AI-generation metadata. Please upload a real photo of the found item.",
    );
  }
  const attrs = await visionAgent({
    kind: "found",
    image: safeImageUrl,
    note: input.note,
    location: input.location,
    when: input.foundAt,
    imageSignals: effectiveSignals,
  });
  if (attrs.authenticity === "ai_generated" || attrs.authenticity === "stock_or_web") {
    await log(
      "Vision Agent",
      `Blocked suspicious found photo (${attrs.authenticity.replaceAll("_", " ")}) before sealing.`,
      "error",
    );
    throw new AgentFailure(
      "This looks like a stock photo or AI-generated image rather than a real photo of a found item. Please take a real photo of the item.",
    );
  }
  const clientRedacted = Boolean(effectiveSignals.piiRedacted);
  const unredactedPii = Boolean(attrs.pii_detected && !clientRedacted);
  const piiRedacted = Boolean(attrs.pii_detected || clientRedacted);
  const piiTypes = attrs.pii_types ?? [];
  if (unredactedPii) {
    await log(
      "Vision Agent",
      `Sensitive PII (${piiTypes.join(", ") || "ID/face details"}) detected server-side — raw unredacted photo withheld from storage; EXIF stripped & attributes sealed.`,
    );
  } else if (piiRedacted) {
    await log(
      "Vision Agent",
      `PII redacted & EXIF stripped server-side (${piiTypes.join(", ") || "sensitive details"}) before sealing.`,
    );
  } else if (attrs.authenticity === "screenshot" || effectiveSignals.likelyScreenshot) {
    await log(
      "Vision Agent",
      "Authenticity check: screenshot detected — noted for Verifier Agent.",
      "warn",
    );
  }
  const safeTitle = redactTextPii(attrs.title);
  const safePublicDescription = redactTextPii(attrs.public_description);
  await log(
    "Vision Agent",
    `Extracted ${attributeCount(attrs)} attributes → ${attrs.category}${attrs.brand ? ` · ${attrs.brand}` : ""}${attrs.primary_color ? ` · ${attrs.primary_color}` : ""} · ${attrs.distinctive_marks.length} distinctive marks (kept private).`,
  );

  await log(
    "Verifier Agent",
    attrs.distinctive_marks.length === 0
      ? "0 visible marks found — pivoting to contextual ownership questions (battery, accessories, pairing, or exact spot/time)…"
      : "Generating security check from hidden details…",
    "running",
  );
  const questions = await questionAgent(safeImageUrl, attrs, input.note);
  const itemId = crypto.randomUUID();
  let path: string | null = null;
  if (!unredactedPii) {
    path = `${itemId}.${decoded.contentType.includes("png") ? "png" : "jpg"}`;
    const up = await supabaseAdmin.storage
      .from(BUCKET)
      .upload(path, sanitized.bytes, { contentType: decoded.contentType });
    if (up.error) {
      console.error("photo upload failed", up.error.message);
      throw new AgentFailure("The photo could not be saved. Please try again.");
    }
  }

  const { data: row, error } = await supabaseAdmin
    .from("found_items")
    .insert({
      id: itemId,
      title: safeTitle,
      category: attrs.category,
      brand: attrs.brand || null,
      primary_color: attrs.primary_color || null,
      public_description: safePublicDescription,
      location: input.location,
      found_at: input.foundAt,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  const sec = await supabaseAdmin.from("found_item_secrets").insert({
    found_item_id: itemId,
    photo_ref: path,
    distinctive_marks: attrs.distinctive_marks,
    private_details: attrs.private_details,
    questions,
    finder_name: input.finderName || "Anonymous finder",
    finder_contact: reportEmail(input.finderContact) ?? input.finderContact,
    finder_client_id: input.clientId,
  });
  if (sec.error) {
    await supabaseAdmin.from("found_items").delete().eq("id", itemId);
    if (path) await supabaseAdmin.storage.from(BUCKET).remove([path]);
    throw new Error(sec.error.message);
  }
  await log(
    "Verifier Agent",
    `${QUESTION_COUNT} secret questions sealed for "${safeTitle}". Photo hidden from public view.`,
  );

  // Reverse matching: does this found item answer an open lost report?
  const { data: open } = await supabaseAdmin
    .from("lost_reports")
    .select("*")
    .eq("status", "open")
    .limit(40);
  let alerts = 0;
  if (open && open.length > 0) {
    const candidates = selectTopCandidates(
      `${safeTitle} ${attrs.category} ${attrs.brand} ${attrs.primary_color} ${attrs.private_details}`,
      input.location,
      open,
      (lr) => `${lr.description} ${JSON.stringify(lr.attributes ?? {})}`,
      (lr) => lr.location,
    );
    await log(
      "Matcher Agent",
      `Checking "${safeTitle}" against ${candidates.length} open lost report(s)…`,
      "running",
    );
    const foundSide: FoundSide = {
      id: itemId,
      title: safeTitle,
      category: attrs.category,
      brand: attrs.brand || null,
      primaryColor: attrs.primary_color || null,
      location: input.location,
      foundAt: input.foundAt,
      privateDetails: attrs.private_details,
      marks: attrs.distinctive_marks,
    };
    for (let i = 0; i < candidates.length; i += REVERSE_MATCH_CONCURRENCY) {
      const slice = candidates.slice(i, i + REVERSE_MATCH_CONCURRENCY);
      const batchResults = await Promise.all(
        slice.map(async (lr) => {
          const raw = await matcherAgent(
            {
              description: lr.description,
              attributes: readAttributes(lr.attributes, lr.description.slice(0, 40)),
              location: lr.location,
              lostAt: lr.lost_at,
            },
            [foundSide],
            () => itemId,
          );
          return { lr, top: raw[0] };
        }),
      );
      for (const { lr, top } of batchResults) {
        if (!top || !isSurfacedMatch(top.confidence)) continue;
        const { data: m } = await supabaseAdmin
          .from("matches")
          .insert({
            lost_report_id: lr.id,
            found_item_id: itemId,
            confidence: top.confidence,
            reasoning: top.reasoning,
            breakdown: toJson(breakdownOf(top)),
          })
          .select("id")
          .single();
        if (!m) continue;
        alerts++;
        await supabaseAdmin.from("notifications").insert({
          client_id: lr.client_id,
          match_id: m.id,
          channel: "in_app",
          recipient: lr.owner_name,
          title: `Possible match: ${top.confidence}% for your lost item`,
          body: `Something handed in at ${input.location} looks like what you reported. Answer the security questions to claim it.`,
        });
        await log(
          "Matcher Agent",
          `${top.confidence}% match found with an open lost report → owner alerted.`,
        );
      }
    }
    if (alerts === 0)
      await log(
        "Matcher Agent",
        "No open lost report matches yet. Item is listed and waiting.",
        "warn",
      );
  }

  const confirmation = await reportConfirmation({
    kind: "found",
    reportId: row.id,
    clientId: input.clientId,
    contact: input.finderContact,
    name: input.finderName,
    location: input.location,
  });
  return {
    item: toPublicItem(row),
    attributeCount: attributeCount(attrs),
    alerts,
    confirmation,
    piiRedacted,
    piiTypes,
  };
}

// ---------- pipeline: lost item ----------

export async function reportLost(input: {
  clientId: string;
  image: string | null;
  description: string;
  location: string;
  lostAt: string;
  ownerName: string;
  ownerContact: string;
  imageSignals?: ImageSignals | undefined;
}) {
  let safeLostImage: string | null = null;
  let lostSignals = input.imageSignals;
  if (input.image) {
    const decoded = dataUrlToBytes(input.image);
    lostSignals = mergeServerImageSignals(decoded.bytes, input.imageSignals);
    const sanitized = stripImageMetadata(decoded.bytes);
    safeLostImage = sanitized.stripped
      ? bytesToDataUrl(sanitized.bytes, decoded.contentType)
      : input.image;
  }
  await assertCanReport(input.clientId);
  await log(
    "Vision Agent",
    `New LOST report near ${input.location}. Reading ${safeLostImage ? "photo and description" : "description"}…`,
    "running",
  );
  const attrs = await visionAgent({
    kind: "lost",
    image: safeLostImage,
    note: input.description,
    location: input.location,
    when: input.lostAt,
    imageSignals: lostSignals,
  });
  const piiRedacted = Boolean(attrs.pii_detected || lostSignals?.piiRedacted);
  const piiTypes = attrs.pii_types ?? [];
  if (piiRedacted) {
    await log(
      "Vision Agent",
      `PII auto-redacted by Vision Agent (${piiTypes.join(", ") || "sensitive details"}).`,
    );
  }
  await log(
    "Vision Agent",
    `Extracted ${attributeCount(attrs)} attributes → ${attrs.category}${attrs.brand ? ` · ${attrs.brand}` : ""}${attrs.primary_color ? ` · ${attrs.primary_color}` : ""}.`,
  );

  const { data: report, error } = await supabaseAdmin
    .from("lost_reports")
    .insert({
      client_id: input.clientId,
      owner_name: input.ownerName || "Anonymous",
      owner_contact: reportEmail(input.ownerContact) ?? input.ownerContact,
      description: input.description,
      attributes: attrs,
      location: input.location,
      lost_at: input.lostAt,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  const { data: items } = await supabaseAdmin
    .from("found_items")
    .select("*")
    .eq("status", "available")
    .limit(60);
  const available = selectTopCandidates(
    `${input.description} ${attrs.title} ${attrs.category} ${attrs.brand} ${attrs.primary_color}`,
    input.location,
    items ?? [],
    (i) =>
      `${i.title} ${i.category} ${i.brand ?? ""} ${i.primary_color ?? ""} ${i.public_description}`,
    (i) => i.location,
  );
  await log(
    "Matcher Agent",
    `Comparing against ${available.length} found item(s): semantics, visual attributes, location, time window…`,
    "running",
  );
  const { data: secrets } = await supabaseAdmin
    .from("found_item_secrets")
    .select("found_item_id, private_details, distinctive_marks")
    .in(
      "found_item_id",
      available.map((i) => i.id),
    );
  // Short candidate ids keep the model from mangling UUIDs.
  const sides: FoundSide[] = available.map((i) => {
    const s = secrets?.find((x) => x.found_item_id === i.id);
    return {
      id: i.id,
      title: i.title,
      category: i.category,
      brand: i.brand,
      primaryColor: i.primary_color,
      location: i.location,
      foundAt: i.found_at,
      privateDetails: s?.private_details ?? "",
      marks: s?.distinctive_marks ?? [],
    };
  });
  const idOf = new Map(sides.map((s, idx) => [s.id, `F${idx + 1}`]));
  const raw = await matcherAgent(
    {
      description: input.description,
      attributes: attrs,
      location: input.location,
      lostAt: input.lostAt,
    },
    sides,
    (f) => idOf.get(f.id) ?? f.id,
  );
  const strong = raw.filter((m) => isSurfacedMatch(m.confidence)).slice(0, 3);
  for (const m of strong) {
    const side = sides.find((s) => idOf.get(s.id) === m.candidate_id);
    if (!side) continue;
    mustSave(
      await supabaseAdmin.from("matches").insert({
        lost_report_id: report.id,
        found_item_id: side.id,
        confidence: m.confidence,
        reasoning: m.reasoning,
        breakdown: toJson(breakdownOf(m)),
      }),
    );
  }
  const best = strong[0];
  if (best) {
    await log(
      "Matcher Agent",
      `${best.confidence}% match found${strong.length > 1 ? ` (+${strong.length - 1} weaker candidate${strong.length > 2 ? "s" : ""})` : ""}. Handing over to Verifier.`,
    );
    await log(
      "Verifier Agent",
      "Security check armed. Found-item photo and details stay sealed until ownership is proven.",
    );
  } else {
    await log(
      "Matcher Agent",
      `No confident match yet (best ${raw[0]?.confidence ?? 0}%). Report stays open and will be re-checked on every new found item.`,
      "warn",
    );
  }
  const confirmation = await reportConfirmation({
    kind: "lost",
    reportId: report.id,
    clientId: input.clientId,
    contact: input.ownerContact,
    name: input.ownerName,
    location: input.location,
  });
  return {
    reportId: report.id,
    lostTitle: attrs.title,
    matches: await matchViewsFor(input.clientId, report.id),
    confirmation,
    piiRedacted,
    piiTypes,
  };
}
