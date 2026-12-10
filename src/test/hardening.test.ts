import { beforeEach, describe, expect, it } from "vitest";

import { ITEM_COOLDOWN_ATTEMPTS } from "@/lib/campus";
import {
  mergeServerImageSignals,
  redactTextPii,
  stripImageMetadata,
} from "@/lib/agents/image-sanitization.server";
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

  it("strips JPEG APP1 EXIF and PNG metadata chunks server-side", () => {
    // Minimal JPEG: SOI (FF D8) + APP1 EXIF "GPS" (FF E1 00 07 EXIF\0) + SOS (FF DA 00 02) + EOI (FF D9)
    const jpegWithExif = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe1, 0x00, 0x07, 0x45, 0x58, 0x49, 0x46, 0x00, 0xff, 0xda, 0x00, 0x02,
      0xaa, 0xff, 0xd9,
    ]);
    const cleanJpeg = stripImageMetadata(jpegWithExif);
    expect(cleanJpeg.stripped).toBe(true);
    expect(cleanJpeg.bytes).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xaa, 0xff, 0xd9]),
    );

    // Minimal PNG: sig + 0-byte tEXt chunk + 0-byte IEND chunk
    const pngWithText = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x74, 0x45, 0x58,
      0x74, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0x00, 0x00,
      0x00, 0x00,
    ]);
    const cleanPng = stripImageMetadata(pngWithText);
    expect(cleanPng.stripped).toBe(true);
    expect(cleanPng.bytes.length).toBe(20);
  });

  it("re-detects spoofed AI tags from bytes and scrubs PII from public text server-side", () => {
    const encoder = new TextEncoder();
    const raw = encoder.encode("Midjourney render 2026");
    const signals = mergeServerImageSignals(raw, {
      hasExifCamera: false,
      softwareTag: null,
      likelyScreenshot: false,
    });
    expect(signals.softwareTag).toBe("Midjourney");

    const cleaned = redactTextPii("Student ID 20234721 call +91 98765 43210 or riya@campus.edu");
    expect(cleaned).not.toContain("20234721");
    expect(cleaned).not.toContain("98765");
    expect(cleaned).not.toContain("riya@campus.edu");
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
