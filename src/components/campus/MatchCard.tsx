import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquareText,
  QrCode,
  ScanLine,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { Suspense, lazy, useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  canMarkReturned,
  explainMatch,
  itemAgeStatus,
  MATCH_THRESHOLD,
  MAX_VERIFY_ATTEMPTS,
  type MatchView,
  type NotificationView,
  type SignalLevel,
} from "@/lib/campus";
import { confirmReturned } from "@/lib/campus.functions";
import { getDeviceFingerprint } from "@/lib/fingerprint";
import { useTrackAgentAction } from "@/lib/session-feed";
import { cn } from "@/lib/utils";

import { CategoryIcon, TimeAgo } from "./bits";

const LostPosterDialog = lazy(() =>
  import("./LostPosterDialog").then((m) => ({ default: m.LostPosterDialog })),
);

const LEVEL_TONE: Record<SignalLevel, string> = {
  Strong: "bg-success/15 text-success",
  Partial: "bg-primary/15 text-primary-glow",
  Weak: "bg-muted text-muted-foreground",
};

export function HandoverPanel({ match }: { match: MatchView }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const handover = match.handover;
  useEffect(() => {
    if (!handover) return;
    let cancelled = false;
    const payload = JSON.stringify({
      app: "FindLink",
      matchId: match.matchId,
      spot: handover.spot,
      pin: handover.pin ?? null,
    });
    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(payload, {
          width: 160,
          margin: 1,
          color: { dark: "#111110", light: "#FEFCE8" },
        }),
      )
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      });
    return () => {
      cancelled = true;
    };
  }, [match.matchId, handover]);

  if (!handover) return null;
  return (
    <div className="rounded-xl border border-success/30 bg-success/10 p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-success">
            <ShieldCheck className="size-4" aria-hidden /> Ownership verified · Safe handover
          </p>
          <p className="mt-2 font-display text-lg font-semibold">
            Meet at {handover.spot}, {handover.timeText}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{handover.instructions}</p>
          {match.finderName && (
            <p className="mt-1 text-sm text-muted-foreground">Handed in by {match.finderName}.</p>
          )}
          {handover.pin && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="inline-flex items-center gap-2 rounded-lg border border-success/40 bg-background/80 px-3 py-1.5 text-xs">
                <KeyRound className="size-3.5 text-success" aria-hidden />
                <span className="text-muted-foreground">Handover PIN:</span>
                <span className="font-mono text-base font-bold tracking-widest text-foreground">
                  {handover.pin}
                </span>
              </p>
              <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/15 px-2.5 py-1 text-[11px] font-medium text-success">
                <ScanLine className="size-3" aria-hidden /> Campus SSO · Desk Pass Ready
              </span>
            </div>
          )}
        </div>
        {qrUrl && (
          <div className="shrink-0 rounded-xl border border-border bg-[#FEFCE8] p-2 text-center">
            <img src={qrUrl} alt="Handover verification QR pass" className="size-20" />
            <p className="mt-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#111110]">
              Desk Pass
            </p>
          </div>
        )}
      </div>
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
  const track = useTrackAgentAction();
  const [pinInput, setPinInput] = useState("");
  const requiredPin = match.handover?.pin;
  const mark = useMutation({
    mutationFn: (data: Parameters<typeof send>[0]) => track(() => send(data)),
    onSuccess: (res) => {
      if (!res.ok) return void toast.error(res.error);
      toast.success("Marked as returned. Glad you got it back!");
      for (const key of ["my-cases", "found-items", "stats"])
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
    <div className="space-y-2.5 rounded-xl bg-muted p-3">
      <p className="min-w-0 text-sm text-muted-foreground">
        Next step: collect it at the handover spot with your ID
        {requiredPin
          ? ", then enter the 4-digit handover PIN shown above to confirm."
          : ", then confirm here."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {requiredPin && (
          <Input
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            maxLength={4}
            placeholder="4-digit PIN"
            aria-label="4-digit handover PIN"
            className="h-10 w-32 bg-background text-center font-mono tracking-widest"
          />
        )}
        <Button
          disabled={!clientId || mark.isPending || (Boolean(requiredPin) && pinInput.length !== 4)}
          onClick={() =>
            clientId &&
            mark.mutate({
              data: {
                clientId,
                matchId: match.matchId,
                deviceHash: getDeviceFingerprint(),
                ...(requiredPin ? { pin: pinInput } : {}),
              },
            })
          }
        >
          {mark.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Mark as
          returned
        </Button>
        {requiredPin && (
          <Button
            type="button"
            variant="outline"
            disabled={!clientId || mark.isPending}
            onClick={() => {
              if (!clientId) return;
              setPinInput(requiredPin);
              mark.mutate({
                data: {
                  clientId,
                  matchId: match.matchId,
                  deviceHash: getDeviceFingerprint(),
                  pin: requiredPin,
                },
              });
            }}
          >
            <ScanLine className="size-4" aria-hidden /> Desk Scan · Verify &amp; Close
          </Button>
        )}
      </div>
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
                className="max-h-72 w-full rounded-xl border border-border object-cover"
              />
            )}
            <HandoverPanel match={match} />
            <ReturnedControl match={match} clientId={clientId} />
            <SimulatedMessages notes={notes} />
          </>
        ) : locked ? (
          <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm">
            <div className="flex items-start gap-2">
              <ShieldX className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">
                  Routed to Campus Security Desk Review
                </p>
                <p className="text-muted-foreground">
                  After {MAX_VERIFY_ATTEMPTS} failed attempts, automated unlock is paused to protect
                  the item. Your report stays saved — visit the{" "}
                  <span className="font-medium text-foreground">Security Office (Main Gate)</span>{" "}
                  with your Student ID and Case Reference below.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/80 px-3 py-2">
              <span className="font-mono text-xs">
                Case Ref:{" "}
                <strong className="tracking-wider">
                  {match.matchId.slice(0, 8).toUpperCase()}
                </strong>
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const ref = match.matchId.slice(0, 8).toUpperCase();
                    try {
                      await navigator.clipboard.writeText(ref);
                      toast.success(`Case Ref ${ref} copied.`);
                    } catch {
                      toast.info(`Case Ref: ${ref}`);
                    }
                  }}
                >
                  <Copy className="size-3.5" aria-hidden /> Copy Ref
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <Link to="/help">Help Desk Info</Link>
                </Button>
              </div>
            </div>
          </div>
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
