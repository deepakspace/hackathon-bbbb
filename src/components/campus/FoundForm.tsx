import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Lock, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useNowInput } from "@/hooks/use-now-input";
import { FOUND_NOTE_MAX, contactProblem, locationProblem } from "@/lib/campus";
import { submitFound } from "@/lib/campus.functions";
import type { ImageSignals } from "@/lib/image";
import type { ConfirmationStatus } from "@/lib/report-confirmation";
import { useTrackAgentAction } from "@/lib/session-feed";

import { ConfirmationNotice } from "./ConfirmationNotice";
import { PhotoPicker } from "./PhotoPicker";
import { SharedReportFields } from "./SharedReportFields";

/** Form for reporting a found item; seals the photo and private details server-side. */
export function FoundForm({ clientId }: { clientId: string | null }) {
  const qc = useQueryClient();
  const send = useServerFn(submitFound);
  const track = useTrackAgentAction();
  const [image, setImage] = useState<string | null>(null);
  const [imageSignals, setImageSignals] = useState<ImageSignals | undefined>(undefined);
  const [note, setNote] = useState("");
  const [location, setLocation] = useState("");
  const [when, setWhen] = useNowInput();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState<{
    title: string;
    alerts: number;
    confirmation: ConfirmationStatus;
    location: string;
    piiRedacted?: boolean | undefined;
  } | null>(null);

  const mutation = useMutation({
    mutationFn: (data: Parameters<typeof send>[0]) => track(() => send(data)),
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDone({
        title: res.data.item.title,
        alerts: res.data.alerts,
        confirmation: res.data.confirmation,
        location,
        piiRedacted: res.data.piiRedacted,
      });
      setImage(null);
      setImageSignals(undefined);
      setNote("");
      setTouched(false);
      void qc.invalidateQueries({ queryKey: ["found-items"] });
      void qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: () => toast.error("Could not reach the agents. Please try again."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!clientId) return;
    setTouched(true);
    if (!image) return void toast.error("Please add a photo of the item you found.");
    if (locationProblem(location)) return void toast.error("Please choose where you found it.");
    if (!when) return void toast.error("Please choose when you found it.");
    if (contactProblem(contact))
      return void toast.error("Please fix the email or phone number first.");
    setDone(null);
    mutation.mutate({
      data: {
        clientId,
        image,
        note,
        location,
        foundAt: new Date(when).toISOString(),
        finderName: name,
        finderContact: contact,
        imageSignals,
      },
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <PhotoPicker
        value={image}
        onChange={setImage}
        required
        touched={touched}
        onMetadata={(m) => setImageSignals(m.signals)}
      />
      <div>
        <Label htmlFor="found-note">
          Short note <span className="text-xs font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="found-note"
          className="mt-1.5"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={FOUND_NOTE_MAX}
          aria-describedby="found-note-hint"
          placeholder="e.g. Left on a table near the window"
        />
        <p id="found-note-hint" className="mt-1 text-xs text-muted-foreground">
          {note.trim().length} of {FOUND_NOTE_MAX} characters
        </p>
      </div>
      <SharedReportFields
        location={location}
        setLocation={setLocation}
        when={when}
        setWhen={setWhen}
        whenLabel="When you found it"
        name={name}
        setName={setName}
        contact={contact}
        setContact={setContact}
        touched={touched}
      />
      <Button type="submit" size="lg" className="w-full" disabled={mutation.isPending || !clientId}>
        {mutation.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
        {mutation.isPending ? "Agents are inspecting the photo…" : "Submit found item"}
      </Button>
      {done && (
        <div
          role="status"
          className="flex gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm"
        >
          <Lock className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          <p>
            <span className="font-semibold">“{done.title}” is now listed.</span> Your photo is
            sealed and 2 secret questions were created that only the real owner can answer.
            {done.alerts === 1
              ? " 1 person who reported a similar loss was alerted."
              : done.alerts > 1
                ? ` ${done.alerts} people who reported a similar loss were alerted.`
                : ""}
          </p>
        </div>
      )}
      {done && (
        <ConfirmationNotice
          kind="found"
          status={done.confirmation}
          title={done.title}
          location={done.location}
          piiRedacted={done.piiRedacted}
        />
      )}
    </form>
  );
}
