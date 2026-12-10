import { ImagePlus, Loader2, Video, X } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { MAX_PROOF_FILES, proofFramesSchema } from "@/lib/ownership-proof";
import { proofFrames } from "@/lib/proof-media";

type Proof = { id: string; name: string; video: boolean; frames: string[] };
export function OwnershipProof({
  disabled,
  onChange,
  onBusy,
}: {
  disabled: boolean;
  onChange: (frames: string[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Proof[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!selected.length) return;
    setError("");
    if (files.length + selected.length > MAX_PROOF_FILES)
      return setError("Attach up to 2 photos or videos.");
    setBusy(true);
    onBusy(true);
    try {
      const next = [...files];
      for (const file of selected)
        next.push({
          id: crypto.randomUUID(),
          name: file.name,
          video: file.type.startsWith("video/"),
          frames: await proofFrames(file),
        });
      const frames = next.flatMap((file) => file.frames);
      if (!proofFramesSchema.safeParse(frames).success)
        throw new Error("Proof is too large. Choose smaller photos or videos.");
      setFiles(next);
      onChange(frames);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not read the file. Try another photo or video.",
      );
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  function remove(id: string) {
    const next = files.filter((file) => file.id !== id);
    setFiles(next);
    onChange(next.flatMap((file) => file.frames));
  }
  return (
    <section aria-label="Optional ownership proof" className="mb-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium">
          Photo or video proof <span className="text-muted-foreground">(optional)</span>
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || busy || files.length >= MAX_PROOF_FILES}
          onClick={() => input.current?.click()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} Add proof
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime"
        multiple
        className="sr-only"
        aria-label="Choose proof photos or videos"
        disabled={disabled || busy}
        onChange={pick}
      />
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Up to 2 files · 20 MB each · videos up to 30 seconds. Videos are reviewed as 3 still frames.
        Both secret answers are still required.
      </p>
      {files.map((file) => (
        <div key={file.id} className="flex items-center gap-2 rounded-lg border border-border p-2">
          <img
            src={file.frames[0]}
            alt="Your proof preview"
            className="size-10 shrink-0 rounded object-cover"
          />
          <span className="min-w-0 flex-1 truncate text-xs">
            {file.video && <Video className="mr-1 inline size-3" aria-hidden />}
            {file.name}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            disabled={disabled || busy}
            onClick={() => remove(file.id)}
            aria-label={`Remove ${file.name}`}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ))}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
