import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquareText,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  canMarkReturned,
  explainMatch,
  MATCH_THRESHOLD,
  MAX_VERIFY_ATTEMPTS,
  type MatchView,
  type NotificationView,
  type SignalLevel,
} from "@/lib/campus";
import { confirmReturned } from "@/lib/campus.functions";
import { cn } from "@/lib/utils";

import { CategoryIcon, TimeAgo } from "./bits";

const LEVEL_TONE: Record<SignalLevel, string> = {
  Strong: "bg-success/15 text-success",
  Partial: "bg-primary/15 text-primary-glow",
  Weak: "bg-muted text-muted-foreground",
};

export function HandoverPanel({ match }: { match: MatchView }) {
  if (!match.handover) return null;
  return (
    <div className="rounded-xl border border-success/30 bg-success/10 p-4">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-success">
        <ShieldCheck className="size-4" aria-hidden /> Ownership verified · Safe handover
      </p>
      <p className="mt-2 font-display text-lg font-semibold">
        Meet at {match.handover.spot}, {match.handover.timeText}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{match.handover.instructions}</p>
      {match.finderName && (
        <p className="mt-1 text-sm text-muted-foreground">Handed in by {match.finderName}.</p>
      )}
    </div>
  );
}

export function SimulatedMessages({ notes }: { notes: NotificationView[] }) {
  const email = notes.find((n) => n.channel === "email");
  const sms = notes.find((n) => n.channel === "sms");
  if (!email && !sms) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {email && (
        <div className="rounded-xl border border-border bg-card p-3 text-sm">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Mail className="size-3.5" aria-hidden /> Simulated email · to {email.recipient}
          </p>
          <p className="mt-2 font-semibold">{email.title}</p>
          <p className="mt-1 whitespace-pre-line text-muted-foreground">{email.body}</p>
        </div>
      )}
      {sms && (
        <div className="rounded-xl border border-border bg-card p-3 text-sm">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <MessageSquareText className="size-3.5" aria-hidden /> Simulated SMS · to{" "}
            {sms.recipient}
          </p>
          <p className="mt-2 rounded-2xl rounded-bl-sm bg-secondary px-3 py-2">{sms.body}</p>
        </div>
      )}
    </div>
  );
}

export const SEALED_NOTE =
  "Sealed until ownership is proven: the finder's photo, serial and ID numbers, stickers, engravings and other marks, and the handover spot. The 2 secret questions are written from those hidden details, so only the real owner can answer them.";

function ReturnedControl({ match, clientId }: { match: MatchView; clientId: string | null }) {
  const qc = useQueryClient();
  const send = useServerFn(confirmReturned);
  const mark = useMutation({
    mutationFn: send,
    onSuccess: (res) => {
      if (!res.ok) return void toast.error(res.error);
      toast.success("Marked as returned. Glad you got it back!");
      for (const key of ["my-cases", "found-items", "stats", "agent-logs"])
        void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: () => toast.error("Could not update this item. Please try again."),
  });
  if (match.item.status === "returned") {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 p-3 text-sm font-medium">
        <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden /> Returned — you
        confirmed you collected this item.
      </p>
    );
  }
  if (!canMarkReturned(match.status, match.item.status)) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted p-3">
      <p className="min-w-0 text-sm text-muted-foreground">
        Next step: collect it at the handover spot with your ID, then confirm here.
      </p>
      <Button
        disabled={!clientId || mark.isPending}
        onClick={() => clientId && mark.mutate({ data: { clientId, matchId: match.matchId } })}
      >
        {mark.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Mark as returned
      </Button>
    </div>
  );
}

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
  const verified = match.status === "verified";
  const locked = match.status === "locked";
  const claimedByOther = !verified && match.item.status !== "available";
  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-card">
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
          <h3 className="mt-0.5 flex items-center gap-2 text-lg font-semibold">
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
                className="max-h-72 w-full rounded-xl border border-border object-cover"
              />
            )}
            <HandoverPanel match={match} />
            <ReturnedControl match={match} clientId={clientId} />
            <SimulatedMessages notes={notes} />
          </>
        ) : locked ? (
          <p className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">
            <ShieldX className="size-4 shrink-0 text-destructive" aria-hidden />
            <span>
              Locked after {MAX_VERIFY_ATTEMPTS} wrong attempts. Your report is still saved — bring
              your student ID to the Security Office (Main Gate) help desk and staff can review your
              claim in person.
            </span>
          </p>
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
              <Button onClick={onVerify}>
                <ShieldCheck /> Verify ownership
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{SEALED_NOTE}</p>
          </div>
        )}
      </div>
    </article>
  );
}
