import { Copy, Download, MessageCircle, QrCode, ShieldCheck } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { reportShareText, whatsappShareUrl } from "@/lib/report-confirmation";

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

export function LostPosterDialog({
  open,
  onClose,
  title,
  location,
  whenText,
  link,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  location: string;
  whenText?: string;
  link: string;
}) {
  const [posterUrl, setPosterUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function renderPoster() {
      const qrDataUrl = await QRCode.toDataURL(link, {
        width: 240,
        margin: 1,
        color: { dark: "#111110", light: "#FEFCE8" },
      });
      const qrImg = new Image();
      qrImg.src = qrDataUrl;
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error("QR load failed"));
      });

      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 900;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Background
      ctx.fillStyle = "#111110";
      ctx.fillRect(0, 0, 720, 900);

      // Accent top bar
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(0, 0, 720, 18);

      // Card border
      ctx.strokeStyle = "#3F3F38";
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 48, 648, 804);

      // Header pill
      ctx.fillStyle = "#26251F";
      ctx.fillRect(68, 86, 260, 44);
      ctx.fillStyle = "#FDE047";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText("FINDLINK · LOST ITEM", 88, 114);

      // Main headline
      ctx.fillStyle = "#FAFAF7";
      ctx.font = "bold 54px sans-serif";
      const titleLines = wrapLines(ctx, title || "Lost Campus Item", 580, 3);
      let y = 210;
      for (const l of titleLines) {
        ctx.fillText(l, 68, y);
        y += 66;
      }

      // Details box
      const boxY = Math.max(360, y + 24);
      ctx.fillStyle = "#1C1C19";
      ctx.fillRect(68, boxY, 584, 176);
      ctx.strokeStyle = "#3F3F38";
      ctx.strokeRect(68, boxY, 584, 176);

      ctx.fillStyle = "#A8A79D";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText("LAST SEEN NEAR", 94, boxY + 46);
      ctx.fillStyle = "#FDE047";
      ctx.font = "bold 32px sans-serif";
      ctx.fillText(location || "Campus", 94, boxY + 90);

      ctx.fillStyle = "#D4D3CA";
      ctx.font = "22px sans-serif";
      ctx.fillText(
        whenText ? `Reported: ${whenText}` : "Verify ownership safely on FindLink",
        94,
        boxY + 138,
      );

      // Privacy badge
      ctx.fillStyle = "#A8A79D";
      ctx.font = "19px sans-serif";
      ctx.fillText("Hidden marks & secret checks stay sealed on FindLink.", 68, 626);

      // QR section
      ctx.fillStyle = "#FEFCE8";
      ctx.fillRect(68, 662, 168, 168);
      ctx.drawImage(qrImg, 76, 670, 152, 152);

      ctx.fillStyle = "#FAFAF7";
      ctx.font = "bold 26px sans-serif";
      ctx.fillText("Scan to report or match", 264, 718);
      ctx.fillStyle = "#A8A79D";
      ctx.font = "20px sans-serif";
      ctx.fillText("Open FindLink in your camera", 264, 756);
      ctx.fillStyle = "#FDE047";
      ctx.font = "18px monospace";
      ctx.fillText(link.replace(/^https?:\/\//, "").slice(0, 38), 264, 796);

      if (!cancelled) setPosterUrl(canvas.toDataURL("image/png"));
    }
    void renderPoster();
    return () => {
      cancelled = true;
    };
  }, [open, title, location, whenText, link]);

  const shareText = reportShareText({ kind: "lost", title, location, link });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="size-5 text-primary" aria-hidden /> Shareable Lost Poster
          </DialogTitle>
          <DialogDescription>
            Privacy-safe card for WhatsApp status, Instagram Stories, or campus groups. Only public
            details are included.
          </DialogDescription>
        </DialogHeader>

        {posterUrl ? (
          <img
            src={posterUrl}
            alt={`Lost poster for ${title}`}
            className="mx-auto max-h-96 w-auto rounded-xl border border-border shadow-card"
          />
        ) : (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
            Rendering poster…
          </div>
        )}

        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0 text-success" aria-hidden /> Secret marks and
          personal contacts are never printed on the poster.
        </p>

        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild disabled={!posterUrl}>
            <a href={posterUrl ?? "#"} download="findlink-lost-poster.png">
              <Download /> Download PNG
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href={whatsappShareUrl(shareText)} target="_blank" rel="noopener noreferrer">
              <MessageCircle /> Share on WhatsApp
            </a>
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="sm:col-span-2"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(shareText);
                toast.success("Share caption copied.");
              } catch {
                toast.error("Could not copy automatically.");
              }
            }}
          >
            <Copy /> Copy caption
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
