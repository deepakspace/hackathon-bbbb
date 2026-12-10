import { beforeEach, describe, expect, it } from "vitest";

import { ITEM_COOLDOWN_ATTEMPTS } from "@/lib/campus";
import {
  assertActorAllowed,
  assertItemCooldownClear,
  maybeTriggerItemCooldown,
  recordActorFailure,
  resetThrottleStateForTests,
} from "@/lib/agents/rate-limit.server";
import { inspectImageBytes } from "@/lib/image";

beforeEach(() => {
  resetThrottleStateForTests();
});

describe("image fraud metadata signals", () => {
  it("detects camera EXIF headers and flags AI generator software tags", () => {
    const encoder = new TextEncoder();
    const cameraBytes = encoder.encode("JFIF Exif Apple iPhone 15");
    expect(inspectImageBytes(cameraBytes, "IMG_1234.jpg")).toEqual({
      hasExifCamera: true,
      softwareTag: null,
      likelyScreenshot: false,
    });

    const aiBytes = encoder.encode("PNG tEXtSoftware Midjourney v6");
    expect(inspectImageBytes(aiBytes, "render.png")).toEqual({
      hasExifCamera: false,
      softwareTag: "Midjourney",
      likelyScreenshot: false,
    });

    expect(inspectImageBytes(encoder.encode("PNG"), "Screenshot_2026.png").likelyScreenshot).toBe(
      true,
    );
  });
});

describe("anti-brute-force throttling and item cooldowns", () => {
  it("throttles an actor after 5 failed attempts regardless of clientId", () => {
    const actor = "203.0.113.5:fp_abc123";
    for (let i = 0; i < 5; i++) {
      assertActorAllowed(actor, 1000 + i);
      recordActorFailure(actor, 1000 + i);
    }
    expect(() => assertActorAllowed(actor, 2000)).toThrow(/Too many failed verification attempts/);
    // Clears after 15-minute window elapses.
    expect(() => assertActorAllowed(actor, 2000 + 16 * 60_000)).not.toThrow();
  });

  it("triggers a temporary item cooldown after repeated failed claims", () => {
    expect(maybeTriggerItemCooldown("item-1", ITEM_COOLDOWN_ATTEMPTS - 1, 1000)).toBe(false);
    assertItemCooldownClear("item-1", 1000);

    expect(maybeTriggerItemCooldown("item-1", ITEM_COOLDOWN_ATTEMPTS, 1000)).toBe(true);
    expect(() => assertItemCooldownClear("item-1", 2000)).toThrow(/cooldown/);
    expect(() => assertItemCooldownClear("item-1", 1000 + 16 * 60_000)).not.toThrow();
  });
});
