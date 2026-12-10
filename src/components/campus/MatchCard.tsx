import { Link } from "@tanstack/react-router";
import { ChevronDown, Clock, Copy, Lock, MapPin, QrCode, ShieldCheck, ShieldX } from "lucide-react";
import { Suspense, lazy, useId, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  explainMatch,
  itemAgeStatus,
  MATCH_THRESHOLD,
  MAX_VERIFY_ATTEMPTS,
  SEALED_NOTE,
  type MatchView,
  type NotificationView,
  type SignalLevel,
} from "@/lib/campus";
import { cn } from "@/lib/utils";

import { HandoverPanel, ReturnedControl, SimulatedMessages } from "./HandoverPanel";
import { CategoryIcon, TimeAgo } from "./bits";

const LostPosterDialog = lazy(() =>
  import("./LostPosterDialog").then((m) => ({ default: m.LostPosterDialog })),
);

const LEVEL_TONE: Record<SignalLevel, string> = {
  Strong: "bg-success/15 text-success",
  Partial: "bg-primary/15 text-primary-glow",
  Weak: "bg-muted text-muted-foreground",
};

function SecurityEscalationPanel({ matchId }: { matchId: string }) {
  const caseRef = matchId.slice(0, 8).toUpperCase();
  async function copyRef() {
    try {
      await navigator.clipboard.writeText(caseRef);
      toast.success(`Case Ref ${caseRef} copied.`);
    } catch {
      toast.info(`Case Ref: ${caseRef}`);
    }
  }
  return (
    <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm">
      <div className="flex items-start gap-2">
        <ShieldX className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 space-y-1">
          <p className="font-semibold text-foreground">Routed to Campus Security Desk Review</p>
          <p className="text-muted-foreground">
            After {MAX_VERIFY_ATTEMPTS} failed attempts, automated unlock is paused to protect the
            item. Your report stays saved — visit the{" "}
            <span className="font-medium text-foreground">Security Office (Main Gate)</span> with
            your Student ID and Case Reference below.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/80 px-3 py-2">
        <span className="font-mono text-xs">
          Case Ref: <strong className="tracking-wider">{caseRef}</strong>
        </span>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={copyRef}>
            <Copy className="size-3.5" aria-hidden /> Copy Ref
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link to="/help">Help Desk Info</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Card showing a candidate found-item match, transparent score breakdown, and verification state. */
export function MatchCard({
  match,
  notes,
  clientId,
  onVerify,
}: {
  match: MatchView;
  notes: NotificationView[];
  clientId: string | null;
  onVerify: () => void;
}) {
  const [posterOpen, setPosterOpen] = useState(false);
  const headingId = useId();
  const verified = match.status === "verified";
  const locked = match.status === "locked";
  const claimedByOther = !verified && match.item.status !== "available";
  const ageNudge = itemAgeStatus(match.item.foundAt, match.item.status);

  return (
    <article
      aria-labelledby={headingId}
      className="rounded-2xl border border-border bg-card p-5 shadow-card"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
        <div
          className={cn(
            "flex size-20 shrink-0 flex-col items-center justify-center rounded-2xl text-primary-foreground",
            verified ? "bg-success" : "bg-brand-gradient",
          )}
          aria-label={`Match confidence ${match.confidence} percent`}
        >
          <span className="font-display text-2xl font-bold leading-none">{match.confidence}%</span>
          <span className="mt-1 text-[10px] uppercase tracking-wider opacity-90">match</span>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">For your report: {match.lostTitle}</p>
          <h3 id={headingId} className="mt-0.5 flex items-center gap-2 text-lg font-semibold">
            <CategoryIcon category={match.item.category} className="size-4 shrink-0 text-primary" />
            <span className="truncate">{match.item.title}</span>
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden /> {match.item.location}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden /> found <TimeAgo iso={match.item.foundAt} />
            </span>
          </p>
          {ageNudge && (
            <p
              className={cn(
                "mt-2 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                ageNudge.urgent
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : "border-agent-matcher/40 bg-agent-matcher/10 text-agent-matcher",
              )}
            >
              {ageNudge.label}
            </p>
          )}
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed">
        <span className="font-semibold">Matcher Agent: </span>
        {match.reasoning}
      </p>

      <details className="group mt-4 rounded-xl border border-border bg-muted/40">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 text-sm font-semibold focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          Why this match?
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <ul className="space-y-3 px-3 pb-3">
          {explainMatch(match.breakdown).map((s) => (
            <li key={s.key}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-medium">{s.label}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    LEVEL_TONE[s.level],
                  )}
                >
                  {s.level}
                </span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">
                  {s.score}/100
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${s.score}%` }} />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ul>
        <p className="border-t border-border px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          The {match.confidence}% is the Matcher Agent's overall judgement, with description and
          appearance counting most. Only matches of {MATCH_THRESHOLD}% or more are shown. Hidden
          details of the found item are never revealed here.
        </p>
      </details>

      <div className="mt-4 space-y-3">
        {verified ? (
          <>
            {match.photoUrl && (
              <img
                src={match.photoUrl}
                alt={`Finder's photo of ${match.item.title}`}
                loading="lazy"
                decoding="async"
                className="max-h-72 w-full rounded-xl border border-border object-cover"
              />
            )}
            <HandoverPanel match={match} />
            <ReturnedControl match={match} clientId={clientId} />
            <SimulatedMessages notes={notes} />
          </>
        ) : locked ? (
          <SecurityEscalationPanel matchId={match.matchId} />
        ) : claimedByOther ? (
          <Badge variant="secondary">Already claimed by its verified owner</Badge>
        ) : (
          <div className="space-y-3 rounded-xl bg-muted p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                <Lock className="size-4 shrink-0" aria-hidden />
                <span>
                  Photo and details are sealed until you prove it's yours.{" "}
                  <span className="font-medium text-foreground">
                    {match.attemptsLeft} of {MAX_VERIFY_ATTEMPTS} attempts left.
                  </span>
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={onVerify}>
                  <ShieldCheck /> Verify ownership
                </Button>
                <Button type="button" variant="outline" onClick={() => setPosterOpen(true)}>
                  <QrCode /> Lost Poster
                </Button>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{SEALED_NOTE}</p>
          </div>
        )}
      </div>
      {typeof window !== "undefined" && posterOpen && (
        <Suspense fallback={null}>
          <LostPosterDialog
            open={posterOpen}
            onClose={() => setPosterOpen(false)}
            title={match.lostTitle}
            location={match.item.location}
            link={`${window.location.origin}/?q=${encodeURIComponent(match.lostTitle)}`}
          />
        </Suspense>
      )}
    </article>
  );
}
