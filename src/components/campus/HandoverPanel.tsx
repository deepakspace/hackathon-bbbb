import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BadgeCheck,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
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

/** Mobile-ready security desk & QR handover pass shown once ownership is verified. */
export function VerifiedHandoverPass({
  passId,
  itemTitle,
  spot,
  timeText,
  instructions,
  pin,
  finderName,
}: {
  passId: string;
  itemTitle?: string | undefined;
  spot: string;
  timeText: string;
  instructions: string;
  pin?: string | undefined;
  finderName?: string | null | undefined;
}) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const shortPass = `FL-${
    passId
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 6)
      .toUpperCase() || "DEMO"
  }`;

  useEffect(() => {
    let cancelled = false;
    const qrTarget =
      typeof window !== "undefined"
        ? `${window.location.origin}/?pass=${encodeURIComponent(shortPass)}&pin=${encodeURIComponent(pin ?? "")}`
        : JSON.stringify({
            app: "FindLink",
            pass: shortPass,
            matchId: passId,
            spot,
            pin: pin ?? null,
          });
    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(qrTarget, {
          width: 176,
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
  }, [passId, shortPass, spot, pin]);

  async function copyPin() {
    if (!pin) return;
    try {
      await navigator.clipboard.writeText(pin);
      toast.success(`Desk PIN ${pin} copied.`);
    } catch {
      toast.info(`Desk PIN: ${pin}`);
    }
  }

  return (
    <div
      aria-label="Verified Handover Pass"
      className="overflow-hidden rounded-2xl border border-success/40 bg-gradient-to-br from-success/15 via-card to-card shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-success/25 bg-success/10 px-4 py-2.5">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-success">
          <ShieldCheck className="size-4" aria-hidden /> Verified Handover Pass
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-background/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground">
            {shortPass}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
            <BadgeCheck className="size-3" aria-hidden /> Trusted Finder · Verified
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          {itemTitle && <p className="truncate font-display text-base font-bold">{itemTitle}</p>}
          <div className="grid gap-1.5 text-xs sm:grid-cols-2">
            <p className="flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/70 px-2.5 py-1.5">
              <MapPin className="size-3.5 shrink-0 text-success" aria-hidden />
              <span className="min-w-0 truncate font-medium text-foreground">{spot}</span>
            </p>
            <p className="flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/70 px-2.5 py-1.5">
              <Clock className="size-3.5 shrink-0 text-success" aria-hidden />
              <span className="min-w-0 truncate text-foreground">{timeText}</span>
            </p>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {instructions}
            {finderName ? ` Handed in by ${finderName}.` : ""}
          </p>
          {pin && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div className="inline-flex items-center gap-2 rounded-xl border border-success/40 bg-background px-3 py-1.5">
                <KeyRound className="size-3.5 text-success" aria-hidden />
                <span className="text-[11px] font-medium text-muted-foreground">Desk PIN</span>
                <span className="font-mono text-lg font-bold tracking-[0.2em] text-foreground">
                  {pin}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={copyPin}
                className="h-9 text-xs"
              >
                <Copy className="size-3.5" aria-hidden /> Copy PIN
              </Button>
              <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/15 px-2.5 py-1 text-[11px] font-medium text-success">
                <ScanLine className="size-3" aria-hidden /> Campus SSO · Desk Ready
              </span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-center self-center rounded-xl border border-border bg-[#FEFCE8] p-2.5 text-center shadow-sm">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt="Scannable Campus Desk QR pass"
              width={96}
              height={96}
              decoding="async"
              className="size-24"
            />
          ) : (
            <div className="flex size-24 items-center justify-center font-mono text-[10px] text-[#111110]">
              Loading QR…
            </div>
          )}
          <p className="mt-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#111110]">
            Campus Desk QR
          </p>
        </div>
      </div>
    </div>
  );
}

/** Displays verified safe-handover instructions, 4-digit PIN, and a lazy-generated Desk Pass QR. */
export function HandoverPanel({ match }: { match: MatchView }) {
  const handover = match.handover;
  if (!handover) return null;
  return (
    <VerifiedHandoverPass
      passId={match.matchId}
      itemTitle={match.item.title}
      spot={handover.spot}
      timeText={handover.timeText}
      instructions={handover.instructions}
      pin={handover.pin}
      finderName={match.finderName}
    />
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
