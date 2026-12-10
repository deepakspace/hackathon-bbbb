import { z } from "zod";

export const MAX_PROOF_FILES = 2;
export const MAX_PROOF_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_PROOF_VIDEO_SECONDS = 30;
export const proofFramesSchema = z
  .array(
    z
      .string()
      .max(700_000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/),
  )
  .max(6)
  .refine(
    (frames) => frames.reduce((total, frame) => total + frame.length, 0) <= 3_000_000,
    "Proof is too large",
  );

export function validateProofFile(file: { type: string; size: number }): string | null {
  if (
    !file.type.startsWith("image/") &&
    !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)
  )
    return "Choose a photo or an MP4, WebM or MOV video.";
  if (file.size <= 0 || file.size > MAX_PROOF_FILE_BYTES)
    return "Choose a non-empty file under 20 MB.";
  return null;
}
