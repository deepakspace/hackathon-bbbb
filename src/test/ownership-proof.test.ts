import { describe, expect, it } from "vitest";
import { proofFramesSchema, validateProofFile, MAX_PROOF_FILE_BYTES } from "@/lib/ownership-proof";

describe("ownership proof validation", () => {
  it("accepts optional evidence without requiring an attachment", () => {
    expect(proofFramesSchema.safeParse([]).success).toBe(true);
  });
  it("rejects external image URLs and more than six frames", () => {
    expect(proofFramesSchema.safeParse(["https://example.com/proof.jpg"]).success).toBe(false);
    expect(proofFramesSchema.safeParse(Array(7).fill("data:image/jpeg;base64,YQ==")).success).toBe(
      false,
    );
  });
  it("accepts photos and supported videos but rejects other files", () => {
    expect(validateProofFile({ type: "image/jpeg", size: 100 })).toBe(null);
    expect(validateProofFile({ type: "video/mp4", size: 100 })).toBe(null);
    expect(validateProofFile({ type: "application/pdf", size: 100 })).not.toBe(null);
  });
  it("rejects empty and oversized proof files", () => {
    expect(validateProofFile({ type: "video/mp4", size: 0 })).not.toBe(null);
    expect(validateProofFile({ type: "video/mp4", size: MAX_PROOF_FILE_BYTES + 1 })).not.toBe(null);
  });
});
