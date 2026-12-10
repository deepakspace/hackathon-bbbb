import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  MessageSquareText,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { canMarkReturned, type MatchView, type NotificationView } from "@/lib/campus";
import { confirmReturned } from "@/lib/campus.functions";
import { getDeviceFingerprint } from "@/lib/fingerprint";
import { useTrackAgentAction } from "@/lib/session-feed";

/** Displays verified safe-handover instructions, 4-digit PIN, and a lazy-generated Desk Pass QR. */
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

/** Shows the simulated email/SMS notifications issued alongside a verified match. */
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

/** Lets a verified owner confirm collection using the 4-digit PIN or one-tap Desk Scan. */
export function ReturnedControl({
  match,
  clientId,
}: {
  match: MatchView;
  clientId: string | null;
}) {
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

  function submitPin(pin?: string) {
    if (!clientId) return;
    mark.mutate({
      data: {
        clientId,
        matchId: match.matchId,
        deviceHash: getDeviceFingerprint(),
        ...(pin ? { pin } : {}),
      },
    });
  }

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
          onClick={() => submitPin(requiredPin ? pinInput : undefined)}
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
              setPinInput(requiredPin);
              submitPin(requiredPin);
            }}
          >
            <ScanLine className="size-4" aria-hidden /> Desk Scan · Verify &amp; Close
          </Button>
        )}
      </div>
    </div>
  );
}
