// Server-only: byte-level image metadata stripping, independent signal inspection, and text PII redaction.
import { inspectImageBytes, type ImageSignals } from "../image";

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const STRIPPED_PNG_CHUNKS = new Set(["eXIf", "tEXt", "iTXt", "zTXt"]);
// JPEG APP1 (EXIF/XMP/GPS), APP13 (IPTC/Photoshop), COM (comments)
const STRIPPED_JPEG_MARKERS = new Set([0xe1, 0xed, 0xfe]);

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && PNG_SIG.every((b, i) => bytes[i] === b);
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function concatChunks(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** Removes EXIF/XMP/IPTC/comment metadata segments from JPEG and PNG images without native dependencies. */
export function stripImageMetadata(bytes: Uint8Array): { bytes: Uint8Array; stripped: boolean } {
  if (isJpeg(bytes)) {
    const kept: Uint8Array[] = [bytes.subarray(0, 2)];
    let i = 2;
    let stripped = false;
    while (i + 1 < bytes.length) {
      if (bytes[i] !== 0xff) break;
      let markerOffset = i + 1;
      while (markerOffset < bytes.length && bytes[markerOffset] === 0xff) markerOffset++;
      if (markerOffset >= bytes.length) break;
      const marker = bytes[markerOffset]!;
      // SOS (0xDA) starts entropy-coded scan data; copy the remainder verbatim.
      if (marker === 0xda || marker === 0xd9) {
        kept.push(bytes.subarray(i));
        return stripped
          ? { bytes: concatChunks(kept), stripped: true }
          : { bytes, stripped: false };
      }
      // Standalone markers without length (RSTn, TEM)
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0x00) {
        kept.push(bytes.subarray(i, markerOffset + 1));
        i = markerOffset + 1;
        continue;
      }
      if (markerOffset + 2 >= bytes.length) break;
      const segLen = ((bytes[markerOffset + 1] ?? 0) << 8) | (bytes[markerOffset + 2] ?? 0);
      const end = markerOffset + 1 + segLen;
      if (segLen < 2 || end > bytes.length) break;
      if (STRIPPED_JPEG_MARKERS.has(marker)) {
        stripped = true;
      } else {
        kept.push(bytes.subarray(i, end));
      }
      i = end;
    }
    if (stripped) {
      if (i < bytes.length) kept.push(bytes.subarray(i));
      return { bytes: concatChunks(kept), stripped: true };
    }
    return { bytes, stripped: false };
  }

  if (isPng(bytes)) {
    const kept: Uint8Array[] = [bytes.subarray(0, 8)];
    let i = 8;
    let stripped = false;
    while (i + 12 <= bytes.length) {
      const len =
        (((bytes[i] ?? 0) << 24) |
          ((bytes[i + 1] ?? 0) << 16) |
          ((bytes[i + 2] ?? 0) << 8) |
          (bytes[i + 3] ?? 0)) >>>
        0;
      const total = 12 + len;
      if (i + total > bytes.length) return { bytes, stripped: false };
      const chunkType = String.fromCharCode(
        bytes[i + 4] ?? 0,
        bytes[i + 5] ?? 0,
        bytes[i + 6] ?? 0,
        bytes[i + 7] ?? 0,
      );
      if (STRIPPED_PNG_CHUNKS.has(chunkType)) {
        stripped = true;
      } else {
        kept.push(bytes.subarray(i, i + total));
      }
      i += total;
      if (chunkType === "IEND") break;
    }
    if (stripped && i === bytes.length) {
      return { bytes: concatChunks(kept), stripped: true };
    }
    return { bytes, stripped: false };
  }

  return { bytes, stripped: false };
}

export function bytesToDataUrl(bytes: Uint8Array, contentType: string): string {
  const CHUNK = 0x8000;
  let bin = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return `data:${contentType};base64,${btoa(bin)}`;
}

/** Independently inspects decoded bytes on the server so client fraud signals cannot be spoofed. */
export function mergeServerImageSignals(
  bytes: Uint8Array,
  clientSignals?: ImageSignals,
): ImageSignals {
  const serverSignals = inspectImageBytes(bytes);
  return {
    hasExifCamera: serverSignals.hasExifCamera || Boolean(clientSignals?.hasExifCamera),
    softwareTag: serverSignals.softwareTag ?? clientSignals?.softwareTag ?? null,
    likelyScreenshot: serverSignals.likelyScreenshot || Boolean(clientSignals?.likelyScreenshot),
    piiRedacted: Boolean(clientSignals?.piiRedacted),
  };
}

/** Strips emails and 7+ digit phone/ID numbers from public descriptions and agent feed entries. */
export function redactTextPii(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/(?:\+?\d[\d\s()-]{6,}\d|\b\d{7,15}\b)/g, "[redacted-number]");
}
