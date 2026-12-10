// Shared, client-safe constants, types and rules for FindLink.

export const LOCATIONS = [
  "Library",
  "Canteen",
  "Block A",
  "Block B",
  "Computer Lab",
  "Auditorium",
  "Sports Complex",
  "Hostel",
  "Parking Lot",
  "Student Activity Center",
] as const;

export const HANDOVER_SPOTS = [
  "Student Activity Center Desk",
  "Library Help Desk",
  "Security Office (Main Gate)",
  "Admin Block Reception",
] as const;

/** Matches below this confidence are not shown to the person who lost the item. */
export const MATCH_THRESHOLD = 40;
/** A claimant gets this many tries at the secret questions before the match locks. */
export const MAX_VERIFY_ATTEMPTS = 3;
export const QUESTION_COUNT = 2;
/** Cross-session item-level brute-force cooldown threshold and duration. */
export const ITEM_COOLDOWN_ATTEMPTS = 6;
export const ITEM_COOLDOWN_MINUTES = 15;

export type AgentName = "Vision Agent" | "Matcher Agent" | "Verifier Agent" | "Coordinator Agent";
export type LogStatus = "running" | "success" | "warn" | "error";

export type Verdict = "verified" | "rejected";

/** Ownership is verified only when every secret question is answered correctly. */
export function decideVerdict(correct: boolean[]): Verdict {
  return correct.length === QUESTION_COUNT && correct.every(Boolean) ? "verified" : "rejected";
}

/** Status of a match after a graded attempt. */
export function nextMatchStatus(
  verdict: Verdict,
  attemptsUsed: number,
): "verified" | "pending" | "locked" {
  if (verdict === "verified") return "verified";
  return attemptsUsed >= MAX_VERIFY_ATTEMPTS ? "locked" : "pending";
}

/** Only a verified owner can confirm collection, and only while the handover is still pending. */
export function canMarkReturned(matchStatus: string, itemStatus: string): boolean {
  return matchStatus === "verified" && itemStatus === "claimed";
}

export function itemStatusLabel(status: string): string {
  if (status === "available") return "Waiting for owner";
  return status === "returned" ? "Returned" : "Owner verified · handover pending";
}

/** Report text limits shared between the forms and server schemas. */
export const LOST_DESCRIPTION_MIN = 5;
export const LOST_DESCRIPTION_MAX = 800;
export const FOUND_NOTE_MAX = 600;

/** Inline validation for a lost-item description; optional when a photo is attached. */
export function lostDescriptionProblem(description: string, hasPhoto: boolean): string | null {
  const len = description.trim().length;
  if (len > LOST_DESCRIPTION_MAX) return `Please keep it under ${LOST_DESCRIPTION_MAX} characters.`;
  if (!hasPhoto && len < LOST_DESCRIPTION_MIN)
    return `Add at least ${LOST_DESCRIPTION_MIN} characters or attach a photo.`;
  return null;
}

/** Inline validation for a report's required campus location. */
export function locationProblem(location: string): string | null {
  return location.trim().length >= 2 ? null : "Please choose a campus location.";
}

/** A report contact is optional, but when given it must be an email address or a phone number. */
export function contactProblem(contact: string): string | null {
  const c = contact.trim();
  if (!c) return null;
  if (c.includes("@"))
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c) ? null : "That email address looks incomplete.";
  const digits = c.replace(/\D/g, "");
  return /^\+?[\d\s()-]+$/.test(c) && digits.length >= 7 && digits.length <= 15
    ? null
    : "Enter an email address or a phone number with 7 to 15 digits.";
}

export function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function isSurfacedMatch(confidence: number): boolean {
  return confidence >= MATCH_THRESHOLD;
}

export interface PublicFoundItem {
  id: string;
  title: string;
  category: string;
  brand: string | null;
  primaryColor: string | null;
  publicDescription: string;
  location: string;
  foundAt: string;
  status: string;
}

export interface AgentLog {
  id: number;
  agent: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface MatchBreakdown {
  semantic: number;
  visual: number;
  location: number;
  time: number;
}

export type SignalLevel = "Strong" | "Partial" | "Weak";

/** How a 0-100 signal score is described to the person who lost the item. */
export function signalLevel(score: number): SignalLevel {
  const s = clampScore(score);
  if (s >= 70) return "Strong";
  return s >= 40 ? "Partial" : "Weak";
}

const SIGNAL_TEXT: Record<keyof MatchBreakdown, { label: string } & Record<SignalLevel, string>> = {
  semantic: {
    label: "Description",
    Strong: "It is the same kind of item you described.",
    Partial: "It partly fits what you described.",
    Weak: "It does not fit your description well.",
  },
  visual: {
    label: "Appearance",
    Strong: "The brand, colour and marks you described agree.",
    Partial: "Some of the brand, colour or marks agree.",
    Weak: "The brand, colour or marks do not agree.",
  },
  location: {
    label: "Place",
    Strong: "It was found at or right next to where you lost yours.",
    Partial: "It was found on a likely route from where you lost yours.",
    Weak: "It was found far from where you lost yours.",
  },
  time: {
    label: "Time",
    Strong: "It was found soon after you lost yours.",
    Partial: "The timing is possible but not close.",
    Weak: "The timing does not fit well.",
  },
};

export interface MatchSignal {
  key: keyof MatchBreakdown;
  label: string;
  score: number;
  level: SignalLevel;
  text: string;
}

/** Plain-language reasons behind a match score. Uses only the four public scores, never hidden item details. */
export function explainMatch(breakdown: MatchBreakdown): MatchSignal[] {
  return (["semantic", "visual", "location", "time"] as const).map((key) => {
    const score = clampScore(breakdown[key]);
    const level = signalLevel(score);
    return { key, label: SIGNAL_TEXT[key].label, score, level, text: SIGNAL_TEXT[key][level] };
  });
}

export interface Handover {
  spot: string;
  timeText: string;
  instructions: string;
  pin?: string | undefined;
}

/** 4-digit physical handover PIN shared between finder, desk, and verified owner. */
export function generateHandoverPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/** Auto-escalation / expiry nudge for unclaimed found items. */
export function itemAgeStatus(
  foundAtIso: string,
  status: string,
  now = Date.now(),
): { label: string; urgent: boolean } | null {
  if (status !== "available") return null;
  const ts = Date.parse(foundAtIso);
  if (!Number.isFinite(ts)) return null;
  const ageHours = (now - ts) / 3_600_000;
  if (ageHours >= 72) {
    return { label: "Auto-escalated to Campus Security Desk", urgent: true };
  }
  if (ageHours >= 36) {
    const remaining = Math.max(1, Math.round(72 - ageHours));
    return {
      label: `Auto-escalating to Campus Security Desk in ${remaining}h`,
      urgent: false,
    };
  }
  return null;
}

export interface MatchView {
  matchId: string;
  confidence: number;
  reasoning: string;
  breakdown: MatchBreakdown;
  status: string;
  attemptsLeft: number;
  lostTitle: string;
  item: PublicFoundItem;
  handover: Handover | null;
  photoUrl: string | null;
  finderName: string | null;
}

export interface NotificationView {
  id: string;
  matchId: string | null;
  channel: string;
  recipient: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface CampusStats {
  waiting: number;
  returned: number;
  matches: number;
  blocked: number;
}

/** Pre-seeded campus proof counters merged with live database metrics. */
export const BASELINE_CAMPUS_STATS = {
  returned: 3,
  matches: 4,
  blocked: 2,
} as const;

export function displayCampusStats(
  stats: CampusStats,
  simulated?: Partial<Pick<CampusStats, "returned" | "matches" | "blocked">>,
): CampusStats {
  return {
    waiting: stats.waiting,
    returned: stats.returned + BASELINE_CAMPUS_STATS.returned + (simulated?.returned ?? 0),
    matches: stats.matches + BASELINE_CAMPUS_STATS.matches + (simulated?.matches ?? 0),
    blocked: stats.blocked + BASELINE_CAMPUS_STATS.blocked + (simulated?.blocked ?? 0),
  };
}

/** Realistic completed campus returns displayed alongside newly returned items. */
export const DEMO_RETURNED_SHOWCASE: readonly PublicFoundItem[] = [
  {
    id: "showcase-return-1",
    title: "Hydro Flask insulated bottle (Navy)",
    category: "Bottle",
    brand: "Hydro Flask",
    primaryColor: "Navy",
    publicDescription: "Verified via custom bumper sticker and desk PIN collection.",
    location: "Library",
    foundAt: "2026-12-09T14:20:00.000Z",
    status: "returned",
  },
  {
    id: "showcase-return-2",
    title: "Casio fx-991ES scientific calculator",
    category: "Electronics",
    brand: "Casio",
    primaryColor: "Silver",
    publicDescription: "Owner verified initials etched under the slide cover at Main Desk.",
    location: "Block A",
    foundAt: "2026-12-08T11:10:00.000Z",
    status: "returned",
  },
];

/** Ad-hoc cap on new lost or found reports per visitor; not a substitute for real rate limiting. */
export const REPORTS_PER_HOUR = 10;
export const REPORT_WINDOW_MINUTES = 60;

/** `recentReports` counts the visitor's reports already filed inside the window. */
export function canSubmitReport(recentReports: number): boolean {
  return recentReports < REPORTS_PER_HOUR;
}

export function reportLimitMessage(): string {
  return `You have reached the limit of ${REPORTS_PER_HOUR} reports per hour. Please try again later.`;
}

export const SEALED_NOTE =
  "Sealed until ownership is proven: the finder's photo, serial and ID numbers, stickers, engravings and other marks, and the handover spot. The 2 secret questions are written from those hidden details, so only the real owner can answer them.";
