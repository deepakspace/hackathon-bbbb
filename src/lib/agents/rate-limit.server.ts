// Server-only: sliding-window anti-brute-force rate limiting by fingerprint/IP and item cooldowns.
import { getRequestHeader } from "@tanstack/react-start/server";

import { ITEM_COOLDOWN_ATTEMPTS, ITEM_COOLDOWN_MINUTES } from "../campus";
import { AgentFailure } from "./llm.server";

const WINDOW_MS = ITEM_COOLDOWN_MINUTES * 60_000;
const MAX_ATTEMPTS_PER_ACTOR = 5;

const actorFailures = new Map<string, number[]>();
const itemCooldownUntil = new Map<string, number>();

function prune(timestamps: number[], now: number): number[] {
  return timestamps.filter((t) => now - t < WINDOW_MS);
}

/** Derives a best-effort actor key from request IP + client device fingerprint; safe outside HTTP requests. */
export function verificationActorKey(deviceHash?: string): string {
  let ip = "unknown";
  try {
    const fwd = getRequestHeader("x-forwarded-for");
    const real = getRequestHeader("x-real-ip");
    ip = (fwd?.split(",")[0] ?? real ?? "unknown").trim();
  } catch {
    /* Called outside an HTTP request context (e.g., unit tests). */
  }
  const fp = deviceHash?.trim() || "no-fp";
  return `${ip}:${fp}`;
}

export function assertActorAllowed(actorKey: string, now = Date.now()) {
  if (actorKey === "unknown:no-fp") return;
  const recent = prune(actorFailures.get(actorKey) ?? [], now);
  if (recent.length === 0) actorFailures.delete(actorKey);
  else actorFailures.set(actorKey, recent);
  if (recent.length >= MAX_ATTEMPTS_PER_ACTOR) {
    throw new AgentFailure(
      `Too many failed verification attempts from this device/network. Please wait ${ITEM_COOLDOWN_MINUTES} minutes or visit the Security Office help desk.`,
    );
  }
}

export function recordActorFailure(actorKey: string, now = Date.now()) {
  if (actorKey === "unknown:no-fp") return;
  const recent = prune(actorFailures.get(actorKey) ?? [], now);
  recent.push(now);
  actorFailures.set(actorKey, recent);
}

export function assertItemCooldownClear(foundItemId: string, now = Date.now()) {
  const until = itemCooldownUntil.get(foundItemId);
  if (!until) return;
  if (now >= until) {
    itemCooldownUntil.delete(foundItemId);
    return;
  }
  const minsLeft = Math.max(1, Math.ceil((until - now) / 60_000));
  throw new AgentFailure(
    `This item is in a ${minsLeft}-minute anti-fraud cooldown after repeated failed claims. Visit the Security Office help desk with your ID if you are the owner.`,
  );
}

export function maybeTriggerItemCooldown(
  foundItemId: string,
  totalFailedAttempts: number,
  now = Date.now(),
): boolean {
  if (totalFailedAttempts < ITEM_COOLDOWN_ATTEMPTS) return false;
  itemCooldownUntil.set(foundItemId, now + WINDOW_MS);
  return true;
}

export function resetThrottleStateForTests() {
  actorFailures.clear();
  itemCooldownUntil.clear();
}
