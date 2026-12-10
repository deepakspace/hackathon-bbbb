// Server-only: ownership verification, handover and collection for one match.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  ITEM_COOLDOWN_ATTEMPTS,
  ITEM_COOLDOWN_MINUTES,
  MAX_VERIFY_ATTEMPTS,
  QUESTION_COUNT,
  canMarkReturned,
  decideVerdict,
  generateHandoverPin,
  nextMatchStatus,
  type Handover,
} from "../campus";
import { sendHandoverEmail } from "../report-confirmation.server";
import { planHandover } from "./coordinator.server";
import { AgentFailure, log } from "./llm.server";
import {
  assertActorAllowed,
  assertItemCooldownClear,
  maybeTriggerItemCooldown,
  recordActorFailure,
  verificationActorKey,
} from "./rate-limit.server";
import { mustSave, ownedMatch, signedPhoto, toJson } from "./records.server";
import { gradeAnswersWithConfidence, reviewProof, storedQuestions } from "./verifier.server";

/** Enforces a DB-backed item cooldown across serverless isolates when recent claims fail repeatedly. */
async function assertDbItemCooldown(foundItemId: string) {
  assertItemCooldownClear(foundItemId);
  const since = new Date(Date.now() - ITEM_COOLDOWN_MINUTES * 60_000).toISOString();
  const { data } = await supabaseAdmin
    .from("matches")
    .select("attempts, status")
    .eq("found_item_id", foundItemId)
    .gte("created_at", since);
  const recentFailed = (data ?? [])
    .filter((m) => m.status !== "verified")
    .reduce((sum, m) => sum + m.attempts, 0);
  if (recentFailed >= ITEM_COOLDOWN_ATTEMPTS) {
    throw new AgentFailure(
      `This item is in a ${ITEM_COOLDOWN_MINUTES}-minute anti-fraud cooldown after repeated failed claims. Visit the Security Office help desk with your ID if you are the owner.`,
    );
  }
}

export async function startVerification(matchId: string, clientId: string, deviceHash?: string) {
  const { match } = await ownedMatch(matchId, clientId);
  await assertDbItemCooldown(match.found_item_id);
  assertActorAllowed(verificationActorKey(deviceHash));
  const { data: secret } = await supabaseAdmin
    .from("found_item_secrets")
    .select("questions")
    .eq("found_item_id", match.found_item_id)
    .maybeSingle();
  const qs = storedQuestions.safeParse(secret?.questions);
  if (!qs.success || qs.data.length < QUESTION_COUNT)
    throw new AgentFailure("This item has no security check yet.");
  if (match.status === "pending")
    await log(
      "Verifier Agent",
      "Claimant opened the ownership check. Asking 2 secret questions…",
      "running",
    );
  return {
    status: match.status,
    attemptsLeft: Math.max(0, MAX_VERIFY_ATTEMPTS - match.attempts),
    // Only the question text leaves the server; expected answers never do.
    questions: qs.data.slice(0, QUESTION_COUNT).map((q) => q.question),
  };
}

export async function gradeVerification(input: {
  matchId: string;
  clientId: string;
  answers: string[];
  localTime: string;
  proof: string[];
  deviceHash?: string | undefined;
}) {
  const { match, report } = await ownedMatch(input.matchId, input.clientId);
  const actorKey = verificationActorKey(input.deviceHash);
  await assertDbItemCooldown(match.found_item_id);
  assertActorAllowed(actorKey);
  if (match.status === "verified") throw new AgentFailure("This item is already verified.");
  if (match.status !== "pending" || match.attempts >= MAX_VERIFY_ATTEMPTS)
    throw new AgentFailure(
      "This match is locked after too many wrong answers. Please visit the campus security office.",
    );
  const { data: item } = await supabaseAdmin
    .from("found_items")
    .select("*")
    .eq("id", match.found_item_id)
    .maybeSingle();
  const { data: secret } = await supabaseAdmin
    .from("found_item_secrets")
    .select("*")
    .eq("found_item_id", match.found_item_id)
    .maybeSingle();
  const qs = storedQuestions.safeParse(secret?.questions);
  if (!item || !secret || !qs.success) throw new AgentFailure("This item is no longer available.");
  if (item.status !== "available")
    throw new AgentFailure("This item has already been claimed by its owner.");

  let proofReview: string | null = null;
  if (input.proof.length > 0) {
    await log("Verifier Agent", "Reviewing optional claimant proof privately…", "running");
    proofReview = await reviewProof(
      `${item.title}; ${secret.distinctive_marks.join("; ")}; ${secret.private_details}`,
      input.proof,
    );
  }

  await log(
    "Verifier Agent",
    "Grading the claimant's answers against the sealed details (semantic check)…",
    "running",
  );
  const graded = await gradeAnswersWithConfidence(qs.data, input.answers);
  const verdict = decideVerdict(graded.correct);
  const attempts = match.attempts + 1;
  const status = nextMatchStatus(verdict, attempts);
  const attemptsLeft = Math.max(0, MAX_VERIFY_ATTEMPTS - attempts);

  if (verdict === "rejected") {
    mustSave(await supabaseAdmin.from("matches").update({ attempts, status }).eq("id", match.id));
    recordActorFailure(actorKey);
    const { data: itemMatches } = await supabaseAdmin
      .from("matches")
      .select("attempts, status")
      .eq("found_item_id", match.found_item_id);
    const totalFailed = (itemMatches ?? [])
      .filter((m) => m.status !== "verified")
      .reduce((sum, m) => sum + m.attempts, 0);
    const cooldownSet = maybeTriggerItemCooldown(match.found_item_id, totalFailed);
    await log(
      "Verifier Agent",
      `Semantic match: ${graded.confidence}% — REJECTED. ${
        cooldownSet
          ? "Repeated failed claims triggered a temporary item cooldown."
          : attemptsLeft > 0
            ? `${attemptsLeft} attempt(s) left.`
            : "Match locked to block fraud."
      }`,
      "error",
    );
    return {
      verdict,
      confidence: graded.confidence,
      attemptsLeft,
      handover: null,
      photoUrl: null,
      finderName: null,
      proofReview,
    };
  }

  const claim = await supabaseAdmin
    .from("found_items")
    .update({ status: "claimed" })
    .eq("id", item.id)
    .eq("status", "available")
    .select("id")
    .maybeSingle();
  if (claim.error) throw new Error(claim.error.message);
  if (!claim.data) {
    throw new AgentFailure("This item has already been claimed by its owner.");
  }

  let handover: Handover;
  let plan: Awaited<ReturnType<typeof planHandover>>;
  let pin: string;
  try {
    await log(
      "Verifier Agent",
      `Semantic match: ${graded.confidence}% — VERIFIED. Both answers match the sealed details. Unlocking item for the owner.`,
    );
    await log("Coordinator Agent", "Planning a safe handover spot, time, and desk PIN…", "running");
    plan = await planHandover({
      itemTitle: item.title,
      foundAt: item.location,
      ownerName: report.owner_name,
      finderName: secret.finder_name,
      localTime: input.localTime,
    });
    pin = generateHandoverPin();
    handover = {
      spot: plan.spot,
      timeText: plan.time_text,
      instructions: plan.instructions,
      pin,
    };

    mustSave(
      await supabaseAdmin
        .from("matches")
        .update({ attempts, status, handover: toJson(handover) })
        .eq("id", match.id),
    );
    mustSave(
      await supabaseAdmin.from("lost_reports").update({ status: "resolved" }).eq("id", report.id),
    );
  } catch (err) {
    await supabaseAdmin
      .from("found_items")
      .update({ status: "available" })
      .eq("id", item.id)
      .eq("status", "claimed");
    throw err;
  }

  const meet = `Meet at ${handover.spot}, ${handover.timeText}`;
  const rows: Database["public"]["Tables"]["notifications"]["Insert"][] = [
    {
      client_id: report.client_id,
      match_id: match.id,
      channel: "in_app",
      recipient: report.owner_name,
      title: `Verified! ${item.title} is yours`,
      body: `${meet}. ${handover.instructions}`,
    },
    {
      client_id: report.client_id,
      match_id: match.id,
      channel: "email",
      recipient: report.owner_contact || report.owner_name,
      title: plan.email_subject,
      body: plan.email_body,
    },
    {
      client_id: report.client_id,
      match_id: match.id,
      channel: "sms",
      recipient: report.owner_contact || report.owner_name,
      title: "FindLink",
      body: plan.sms_body,
    },
  ];
  if (secret.finder_client_id) {
    rows.push({
      client_id: secret.finder_client_id,
      match_id: match.id,
      channel: "in_app",
      recipient: secret.finder_name,
      title: `Owner verified for the ${item.title} you found`,
      body: `${meet} to hand it over. Thank you for returning it!`,
    });
  }
  await supabaseAdmin.from("notifications").insert(rows);
  const emailStatus = await sendHandoverEmail({
    matchId: match.id,
    contact: report.owner_contact,
    name: report.owner_name,
    itemTitle: item.title,
    spot: handover.spot,
    timeText: handover.timeText,
    instructions: handover.instructions,
    pin,
  });
  const emailNote =
    emailStatus === "sent"
      ? "handover email sent"
      : emailStatus === "pending"
        ? "email pending domain verification"
        : "in-app alert sent";
  await log(
    "Coordinator Agent",
    `Match alert ready (${emailNote}, PIN ${pin}). Handover: ${meet}.`,
  );

  return {
    verdict,
    confidence: graded.confidence,
    attemptsLeft,
    handover,
    photoUrl: await signedPhoto(secret.photo_ref),
    finderName: secret.finder_name,
    proofReview,
  };
}

/** The verified owner confirms they collected the item; verifies the 4-digit desk PIN when supplied. */
export async function markReturned(matchId: string, clientId: string, pin?: string) {
  const { match } = await ownedMatch(matchId, clientId);
  const storedPin =
    match.handover && typeof match.handover === "object" && "pin" in match.handover
      ? (match.handover as { pin?: unknown }).pin
      : undefined;
  if (pin !== undefined && typeof storedPin === "string" && pin !== storedPin) {
    throw new AgentFailure("That 4-digit handover PIN does not match this handover pass.");
  }
  const { data: item } = await supabaseAdmin
    .from("found_items")
    .select("id, title, status")
    .eq("id", match.found_item_id)
    .maybeSingle();
  if (!item || !canMarkReturned(match.status, item.status))
    throw new AgentFailure("This item can't be marked as returned right now.");
  mustSave(
    await supabaseAdmin.from("found_items").update({ status: "returned" }).eq("id", item.id),
  );
  const { data: secret } = await supabaseAdmin
    .from("found_item_secrets")
    .select("finder_client_id, finder_name")
    .eq("found_item_id", item.id)
    .maybeSingle();
  if (secret?.finder_client_id) {
    await supabaseAdmin.from("notifications").insert({
      client_id: secret.finder_client_id,
      match_id: match.id,
      channel: "in_app",
      recipient: secret.finder_name,
      title: `Returned: the ${item.title} you found`,
      body: "The owner confirmed they collected it. Thank you!",
    });
  }
  await log(
    "Coordinator Agent",
    "Owner confirmed collection. Item marked as returned and case closed.",
  );
  return { returned: true };
}
