import { fileToJpegDataUrl } from "./image";
import { MAX_PROOF_VIDEO_SECONDS, validateProofFile } from "./ownership-proof";

/** Videos are sampled locally; only three small still frames leave the browser. */
export async function proofFrames(file: File): Promise<string[]> {
  const error = validateProofFile(file);
  if (error) throw new Error(error);
  if (file.type.startsWith("image/")) return [await fileToJpegDataUrl(file, 768)];
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  video.muted = true;
  video.preload = "auto";
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("This video could not be read. Try an MP4 video."));
    });
    if (
      !Number.isFinite(video.duration) ||
      video.duration <= 0 ||
      video.duration > MAX_PROOF_VIDEO_SECONDS
    )
      throw new Error("Choose a video up to 30 seconds long.");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 768 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Video preview is not available.");
    const frames: string[] = [];
    for (const fraction of [0.1, 0.5, 0.9]) {
      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(new Error("This video could not be read."));
        video.currentTime = video.duration * fraction;
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL("image/jpeg", 0.75));
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
