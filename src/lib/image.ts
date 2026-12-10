export interface ImageSignals {
  hasExifCamera: boolean;
  softwareTag: string | null;
  likelyScreenshot: boolean;
  piiRedacted?: boolean | undefined;
}

export interface PreparedPhoto {
  dataUrl: string;
  originalDataUrl?: string | undefined;
  signals: ImageSignals;
  piiLabels: string[];
}

const SUSPICIOUS_SOFTWARE = [
  "Midjourney",
  "DALL-E",
  "Stable Diffusion",
  "Adobe Photoshop",
  "Photoshop",
  "Canva",
  "Figma",
  "GIMP",
] as const;

const SCREENSHOT_NAME_RE = /screenshot|screen[\s_-]?shot|capture|snip|lockscreen/i;
const ID_CARD_NAME_RE = /id[\s_-]?card|student[\s_-]?id|badge|license|passport|aadhaar|pan/i;

/** Scans raw image header bytes for EXIF camera markers and editing/AI software signatures. */
export function inspectImageBytes(bytes: Uint8Array, filename = ""): ImageSignals {
  const sampleLen = Math.min(bytes.length, 65_536);
  let text = "";
  for (let i = 0; i < sampleLen; i++) {
    const c = bytes[i] ?? 0;
    text += c >= 32 && c <= 126 ? String.fromCharCode(c) : " ";
  }
  const hasExifCamera =
    text.includes("Exif") ||
    /\b(iPhone|Apple|Samsung|SM-|Pixel|OnePlus|Xiaomi|Redmi|Canon|Nikon|Sony)\b/i.test(text);
  const softwareTag = SUSPICIOUS_SOFTWARE.find((tag) => text.includes(tag)) ?? null;
  const likelyScreenshot =
    SCREENSHOT_NAME_RE.test(filename) || /\b(Screenshot|Screen Shot|Snipping)\b/i.test(text);

  return {
    hasExifCamera,
    softwareTag,
    likelyScreenshot,
  };
}

type Box = { x: number; y: number; w: number; h: number; label: string };

function blurRegion(ctx: CanvasRenderingContext2D, box: Box) {
  const x = Math.max(0, Math.round(box.x));
  const y = Math.max(0, Math.round(box.y));
  const w = Math.max(8, Math.round(box.w));
  const h = Math.max(8, Math.round(box.h));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.filter = "blur(14px)";
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.filter = "none";
  ctx.fillStyle = "rgba(17, 17, 16, 0.35)";
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

async function detectBrowserPiiBoxes(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  filename: string,
  signals: ImageSignals,
): Promise<Box[]> {
  const boxes: Box[] = [];
  const win = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : null;

  if (win && typeof win["FaceDetector"] === "function") {
    try {
      const Detector = win["FaceDetector"] as new (opts: {
        fastMode?: boolean;
        maxDetectedFaces?: number;
      }) => { detect: (img: ImageBitmap) => Promise<Array<{ boundingBox: DOMRectReadOnly }>> };
      const faces = await new Detector({ fastMode: true, maxDetectedFaces: 3 }).detect(bitmap);
      for (const f of faces) {
        boxes.push({
          x: f.boundingBox.x,
          y: f.boundingBox.y,
          w: f.boundingBox.width,
          h: f.boundingBox.height,
          label: "Face",
        });
      }
    } catch {
      /* FaceDetector unsupported on this platform */
    }
  }

  if (win && typeof win["BarcodeDetector"] === "function") {
    try {
      const Detector = win["BarcodeDetector"] as new () => {
        detect: (img: ImageBitmap) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
      };
      const codes = await new Detector().detect(bitmap);
      for (const c of codes) {
        boxes.push({
          x: c.boundingBox.x,
          y: c.boundingBox.y,
          w: c.boundingBox.width,
          h: c.boundingBox.height,
          label: "ID barcode/QR",
        });
      }
    } catch {
      /* BarcodeDetector unsupported */
    }
  }

  // Fallback privacy bands for ID cards or lockscreen screenshots when hardware detectors are absent.
  if (boxes.length === 0 && ID_CARD_NAME_RE.test(filename)) {
    boxes.push({
      x: width * 0.08,
      y: height * 0.25,
      w: width * 0.28,
      h: height * 0.42,
      label: "ID portrait",
    });
    boxes.push({
      x: width * 0.38,
      y: height * 0.56,
      w: width * 0.52,
      h: height * 0.22,
      label: "Roll / ID number",
    });
  } else if (boxes.length === 0 && signals.likelyScreenshot) {
    boxes.push({
      x: width * 0.08,
      y: height * 0.72,
      w: width * 0.84,
      h: height * 0.16,
      label: "Notification / phone number",
    });
  }

  return boxes;
}

/** Browser only: shrink a photo, extract lightweight fraud signals, and optionally redact PII. */
export async function prepareReportPhoto(
  file: File,
  options: { autoRedactPii?: boolean; maxSide?: number } = {},
): Promise<PreparedPhoto> {
  const { autoRedactPii = true, maxSide = 1024 } = options;
  const buf = new Uint8Array(await file.slice(0, 65_536).arrayBuffer());
  const signals = inspectImageBytes(buf, file.name);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas is not available");
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  let piiLabels: string[] = [];
  let originalDataUrl: string | undefined;
  if (autoRedactPii) {
    const rawBoxes = await detectBrowserPiiBoxes(
      bitmap,
      bitmap.width,
      bitmap.height,
      file.name,
      signals,
    );
    const scaled = rawBoxes.map((b) => ({
      ...b,
      x: b.x * scale,
      y: b.y * scale,
      w: b.w * scale,
      h: b.h * scale,
    }));
    if (scaled.length > 0) originalDataUrl = canvas.toDataURL("image/jpeg", 0.72);
    for (const box of scaled) blurRegion(ctx, box);
    piiLabels = [...new Set(scaled.map((b) => b.label))];
  }
  bitmap.close();

  const piiRedacted = piiLabels.length > 0;
  return {
    dataUrl: canvas.toDataURL("image/jpeg", 0.82),
    ...(originalDataUrl ? { originalDataUrl } : {}),
    signals: { ...signals, piiRedacted },
    piiLabels,
  };
}

/** Applies a privacy blur preset ("id-card" or "lockscreen") onto an already-resized JPEG data URL. */
export async function applyPrivacyPresetBlur(
  dataUrl: string,
  preset: "id-card" | "lockscreen",
): Promise<{ dataUrl: string; piiLabels: string[] }> {
  const img = new Image();
  img.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Could not load photo for redaction"));
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.drawImage(img, 0, 0);

  const boxes: Box[] =
    preset === "id-card"
      ? [
          {
            x: canvas.width * 0.08,
            y: canvas.height * 0.25,
            w: canvas.width * 0.28,
            h: canvas.height * 0.42,
            label: "ID portrait",
          },
          {
            x: canvas.width * 0.38,
            y: canvas.height * 0.56,
            w: canvas.width * 0.52,
            h: canvas.height * 0.22,
            label: "Roll / ID number",
          },
        ]
      : [
          {
            x: canvas.width * 0.08,
            y: canvas.height * 0.68,
            w: canvas.width * 0.84,
            h: canvas.height * 0.2,
            label: "Notification / phone number",
          },
        ];

  for (const box of boxes) blurRegion(ctx, box);
  return {
    dataUrl: canvas.toDataURL("image/jpeg", 0.82),
    piiLabels: boxes.map((b) => b.label),
  };
}

/** Browser only: shrink a chosen photo to a small JPEG data URL before upload. */
export async function fileToJpegDataUrl(file: File, maxSide = 1024): Promise<string> {
  const prepared = await prepareReportPhoto(file, { autoRedactPii: false, maxSide });
  return prepared.dataUrl;
}
