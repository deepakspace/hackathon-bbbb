import { MessageCircle, QrCode, ShieldCheck } from "lucide-react";
import { Suspense, lazy, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  confirmationBadge,
  confirmationMessage,
  reportShareText,
  whatsappShareUrl,
  type ConfirmationStatus,
} from "@/lib/report-confirmation";

const LostPosterDialog = lazy(() =>
  import("./LostPosterDialog").then((m) => ({ default: m.LostPosterDialog })),
);

const BADGE_TONE = {
  sent: "border-success/40 bg-success/10 text-success",
  waiting: "border-primary/40 bg-primary/10 text-primary-glow",
  none: "border-border bg-muted text-muted-foreground",
} as const;

/** Shown after a report is saved, so it only ever renders in the browser. */
export function ConfirmationNotice(props: {
  kind: "lost" | "found";
  status: ConfirmationStatus;
  title: string;
  location: string;
  piiRedacted?: boolean | undefined;
}) {
  const [posterOpen, setPosterOpen] = useState(false);
  const badge = confirmationBadge(props.status);
  const share = whatsappShareUrl(
    reportShareText({
      kind: props.kind,
      title: props.title,
      location: props.location,
      link: window.location.origin,
    }),
  );
  return (
    <div
      role="status"
      className="space-y-3 rounded-xl border border-border bg-muted/40 p-4 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${BADGE_TONE[badge.tone]}`}
        >
          {badge.label}
        </span>
        {props.piiRedacted && (
          <span className="inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
            <ShieldCheck className="size-3.5" aria-hidden /> PII auto-redacted by Vision Agent
          </span>
        )}
      </div>
      <p className="text-muted-foreground">{confirmationMessage(props.status)}</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" className="h-11 w-full sm:w-auto">
          <a href={share} target="_blank" rel="noopener noreferrer">
            <MessageCircle /> Share on WhatsApp
          </a>
        </Button>
        {props.kind === "lost" && (
          <Button
            type="button"
            variant="secondary"
            className="h-11 w-full sm:w-auto"
            onClick={() => setPosterOpen(true)}
          >
            <QrCode /> Create Lost Poster
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Opens WhatsApp with a summary ready, or generates a privacy-safe QR poster for campus
        groups.
      </p>
      {props.kind === "lost" && posterOpen && (
        <Suspense fallback={null}>
          <LostPosterDialog
            open={posterOpen}
            onClose={() => setPosterOpen(false)}
            title={props.title}
            location={props.location}
            link={`${window.location.origin}/?q=${encodeURIComponent(props.title)}`}
          />
        </Suspense>
      )}
    </div>
  );
}
