const FP_KEY = "findlink-device-fp";

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Stable, non-PII browser fingerprint hash used alongside clientId for anti-brute-force limits. */
export function getDeviceFingerprint(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const cached = window.localStorage.getItem(FP_KEY);
    if (cached) return cached;
  } catch {
    /* storage unavailable */
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const raw = [
    navigator.userAgent,
    navigator.language,
    `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}x${window.screen?.colorDepth ?? 0}`,
    tz,
    String(navigator.hardwareConcurrency ?? 0),
  ].join("|");
  const fp = `fp_${fnv1aHex(raw)}_${fnv1aHex(raw.split("").reverse().join(""))}`;
  try {
    window.localStorage.setItem(FP_KEY, fp);
  } catch {
    /* storage unavailable */
  }
  return fp;
}
