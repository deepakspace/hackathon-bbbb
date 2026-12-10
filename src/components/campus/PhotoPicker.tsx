import { Camera, ShieldCheck, X } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { applyPrivacyPresetBlur, prepareReportPhoto, type ImageSignals } from "@/lib/image";
import { cn } from "@/lib/utils";

/** Single accessible photo dropzone and picker with optional local PII privacy blur. */
export function PhotoPicker({
  value,
  onChange,
  required,
  touched = false,
  onMetadata,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  required: boolean;
  touched?: boolean;
  onMetadata?: (meta: { signals?: ImageSignals; piiLabels: string[] }) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const redactId = useId();
  const errorId = useId();
  const [autoRedact, setAutoRedact] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ signals?: ImageSignals; piiLabels: string[] }>({
    piiLabels: [],
  });
  const missing = required && touched && !value;

  async function processFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file (JPEG, PNG, or WebP).");
      return;
    }
    try {
      const prepared = await prepareReportPhoto(file, { autoRedactPii: autoRedact });
      const nextMeta = { signals: prepared.signals, piiLabels: prepared.piiLabels };
      setOriginalUrl(prepared.originalDataUrl ?? prepared.dataUrl);
      setMeta(nextMeta);
      onMetadata?.(nextMeta);
      onChange(prepared.dataUrl);
    } catch {
      toast.error("That photo could not be read. Please try another image.");
    }
  }

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    void processFile(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void processFile(e.dataTransfer.files?.[0]);
  }

  async function applyBlur(preset: "id-card" | "lockscreen") {
    if (!value) return;
    try {
      if (!originalUrl) setOriginalUrl(value);
      const out = await applyPrivacyPresetBlur(value, preset);
      const nextSignals: ImageSignals = {
        hasExifCamera: meta.signals?.hasExifCamera ?? false,
        softwareTag: meta.signals?.softwareTag ?? null,
        likelyScreenshot: meta.signals?.likelyScreenshot ?? false,
        piiRedacted: true,
      };
      const nextMeta = { signals: nextSignals, piiLabels: out.piiLabels };
      setMeta(nextMeta);
      onMetadata?.(nextMeta);
      onChange(out.dataUrl);
    } catch {
      toast.error("Could not apply privacy blur to this image.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>
          Photo{" "}
          {required ? (
            <span className="text-primary-glow" aria-hidden="true">
              *
            </span>
          ) : (
            <span className="text-xs font-normal text-muted-foreground">(optional)</span>
          )}
        </Label>
        <label
          htmlFor={redactId}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground"
        >
          <input
            id={redactId}
            type="checkbox"
            checked={autoRedact}
            onChange={(e) => setAutoRedact(e.target.checked)}
            className="size-4 accent-primary"
          />
          Auto-redact PII (IDs, faces, numbers)
        </label>
      </div>
      <input
        id={id}
        ref={fileInput}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={pick}
      />
      {value ? (
        <div className="mt-1.5 space-y-2">
          <div className="relative overflow-hidden rounded-xl border border-border">
            <img src={value} alt="Selected item" className="h-44 w-full object-cover" />
            {meta.piiLabels.length > 0 && (
              <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-success/40 bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-success backdrop-blur">
                <ShieldCheck className="size-3.5" aria-hidden /> PII auto-redacted by Vision Agent
              </span>
            )}
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="absolute right-2 top-2 size-9"
              onClick={() => {
                setOriginalUrl(null);
                setMeta({ piiLabels: [] });
                onMetadata?.({ piiLabels: [] });
                onChange(null);
              }}
              aria-label="Remove photo"
            >
              <X className="size-4" />
            </Button>
          </div>
          {meta.piiLabels.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-success/30 bg-success/5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-success">
                  Privacy shield blurred: {meta.piiLabels.join(", ")}
                </p>
                {originalUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextMeta = {
                        signals: {
                          hasExifCamera: meta.signals?.hasExifCamera ?? false,
                          softwareTag: meta.signals?.softwareTag ?? null,
                          likelyScreenshot: meta.signals?.likelyScreenshot ?? false,
                          piiRedacted: false,
                        },
                        piiLabels: [],
                      };
                      setMeta(nextMeta);
                      onMetadata?.(nextMeta);
                      onChange(originalUrl);
                    }}
                    className="min-h-8 px-1 text-xs font-medium text-muted-foreground underline hover:text-foreground"
                  >
                    Undo blur
                  </button>
                )}
              </div>
              {originalUrl && originalUrl !== value && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      Before (local only)
                    </p>
                    <img
                      src={originalUrl}
                      alt="Original photo kept locally"
                      className="h-20 w-full rounded-lg border border-border object-cover opacity-75"
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-success">
                      After (sent to agents)
                    </p>
                    <img
                      src={value}
                      alt="Redacted photo sent to agents"
                      className="h-20 w-full rounded-lg border border-success/40 object-cover"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">ID card or phone screen?</span>
              {(
                [
                  { preset: "id-card", label: "Blur ID details" },
                  { preset: "lockscreen", label: "Blur lockscreen" },
                ] as const
              ).map(({ preset, label }) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => void applyBlur(preset)}
                  className="min-h-8 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium hover:border-primary"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {meta.signals?.softwareTag && (
            <p className="text-xs text-agent-matcher">
              Note: editing metadata detected ({meta.signals.softwareTag}). Vision Agent will verify
              authenticity.
            </p>
          )}
          {meta.signals?.likelyScreenshot && meta.piiLabels.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Screenshot detected — Vision Agent will check authenticity and hide sensitive text.
            </p>
          )}
        </div>
      ) : (
        <div
          aria-describedby={missing ? errorId : undefined}
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragging) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "mt-1.5 flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-input bg-muted/50 px-4 py-6 text-center transition-colors",
            dragging && "border-primary bg-primary/10",
            missing && "border-destructive/70",
          )}
        >
          <p className="text-sm text-muted-foreground">
            Drag &amp; drop a photo here, or upload from camera / gallery
          </p>
          <Button type="button" onClick={() => fileInput.current?.click()}>
            <Camera aria-hidden /> Upload or take photo
          </Button>
        </div>
      )}
      {missing && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-destructive">
          Please add a photo of the item you found.
        </p>
      )}
    </div>
  );
}
