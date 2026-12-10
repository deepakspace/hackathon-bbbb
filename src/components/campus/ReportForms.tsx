import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eraser, Loader2, Lock, SearchX, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  FOUND_NOTE_MAX,
  LOST_DESCRIPTION_MAX,
  LOST_DESCRIPTION_MIN,
  contactProblem,
  locationProblem,
  lostDescriptionProblem,
} from "@/lib/campus";
import { submitFound, submitLost } from "@/lib/campus.functions";
import { toLocalInputValue } from "@/lib/datetime";
import type { ImageSignals } from "@/lib/image";
import type { ConfirmationStatus } from "@/lib/report-confirmation";
import { useTrackAgentAction } from "@/lib/session-feed";
import { cn } from "@/lib/utils";

import { useNowInput } from "@/hooks/use-now-input";
import { ConfirmationNotice } from "./ConfirmationNotice";
import { PhotoPicker } from "./PhotoPicker";
import { SharedReportFields } from "./SharedReportFields";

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

const SAMPLES = [
  {
    label: "Earbuds case",
    location: "Canteen",
    minutesAgo: 90,
    needle: "earbuds",
    text: "Black boAt earbuds case, I left it on a canteen table after lunch. It has a small sticker on the lid.",
  },
  {
    label: "Casio watch",
    location: "Sports Complex",
    minutesAgo: 120,
    needle: "casio",
    text: "Silver Casio digital watch with a green fabric strap, took it off during football practice.",
  },
  {
    label: "Keys",
    location: "Parking Lot",
    minutesAgo: 60,
    needle: "key",
    text: "Bunch of three keys with a superhero keychain, probably dropped near my bike.",
  },
  {
    label: "Student ID",
    location: "Block A",
    minutesAgo: 150,
    needle: "id",
    text: "My student ID card on a blue lanyard, lost somewhere between classes.",
  },
] as const;

export function LostForm({
  clientId,
  onSampleSelect,
}: {
  clientId: string | null;
  onSampleSelect?: (sample: { label: string; needle: string } | null) => void;
}) {
  const qc = useQueryClient();
  const send = useServerFn(submitLost);
  const track = useTrackAgentAction();
  const [image, setImage] = useState<string | null>(null);
  const [imageSignals, setImageSignals] = useState<ImageSignals | undefined>(undefined);
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [when, setWhen] = useNowInput();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [touched, setTouched] = useState(false);
  const [noMatch, setNoMatch] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    status: ConfirmationStatus;
    title: string;
    location: string;
    piiRedacted?: boolean | undefined;
  } | null>(null);

  const descProblem = lostDescriptionProblem(description, image !== null);
  const showDescError = touched && descProblem !== null;

  const mutation = useMutation({
    mutationFn: (data: Parameters<typeof send>[0]) => track(() => send(data)),
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const top = res.data.matches[0];
      setConfirmation({
        status: res.data.confirmation,
        title: res.data.lostTitle,
        location,
        piiRedacted: res.data.piiRedacted,
      });
      setNoMatch(!top);
      if (top) toast.success(`${top.confidence}% match found: ${top.item.title}`);
      setImage(null);
      setImageSignals(undefined);
      setDescription("");
      setTouched(false);
      onSampleSelect?.(null);
      void qc.invalidateQueries({ queryKey: ["my-cases"] });
      void qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: () => toast.error("Could not reach the agents. Please try again."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!clientId) return;
    setTouched(true);
    if (descProblem) return void toast.error("Add a photo or describe what you lost.");
    if (locationProblem(location)) return void toast.error("Please choose where you last had it.");
    if (!when) return void toast.error("Please choose when you last had it.");
    if (contactProblem(contact))
      return void toast.error("Please fix the email or phone number first.");
    setNoMatch(false);
    setConfirmation(null);
    mutation.mutate({
      data: {
        clientId,
        image,
        description,
        location,
        lostAt: new Date(when).toISOString(),
        ownerName: name,
        ownerContact: contact,
        imageSignals,
      },
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div data-tour="samples" className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Try a sample:</span>
        {SAMPLES.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setDescription(s.text);
              setLocation(s.location);
              setWhen(toLocalInputValue(new Date(Date.now() - s.minutesAgo * 60_000)));
              onSampleSelect?.({ label: s.label, needle: s.needle });
            }}
            className="min-h-8 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium transition-colors hover:border-primary hover:text-primary"
          >
            {s.label}
          </button>
        ))}
        {(description || location || image) && (
          <button
            type="button"
            onClick={() => {
              setDescription("");
              setLocation("");
              setWhen(toLocalInputValue(new Date()));
              setImage(null);
              setTouched(false);
              setNoMatch(false);
              setConfirmation(null);
              onSampleSelect?.(null);
            }}
            className="ml-auto flex min-h-8 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Eraser className="size-3.5" aria-hidden /> Clear form
          </button>
        )}
      </div>
      <div>
        <Label htmlFor="lost-description">
          What did you lose?{" "}
          {image ? (
            <span className="text-xs font-normal text-muted-foreground">(optional with photo)</span>
          ) : (
            <span className="text-primary-glow" aria-hidden="true">
              *
            </span>
          )}
        </Label>
        <Textarea
          id="lost-description"
          className={cn("mt-1.5", showDescError && "border-destructive")}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={LOST_DESCRIPTION_MAX}
          aria-required={!image}
          aria-invalid={showDescError ? true : undefined}
          aria-describedby="lost-description-note"
          placeholder="e.g. Black boAt earbuds case, I left it on a canteen table after lunch"
        />
        <p
          id="lost-description-note"
          role={showDescError ? "alert" : undefined}
          className={cn(
            "mt-1 text-xs",
            showDescError ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {showDescError
            ? descProblem
            : image
              ? `Optional with photo · ${description.trim().length} of ${LOST_DESCRIPTION_MAX} characters`
              : `At least ${LOST_DESCRIPTION_MIN} characters (or attach a photo) · ${description.trim().length} of ${LOST_DESCRIPTION_MAX}`}
        </p>
      </div>
      <PhotoPicker
        value={image}
        onChange={setImage}
        required={false}
        onMetadata={(m) => setImageSignals(m.signals)}
      />
      <SharedReportFields
        location={location}
        setLocation={setLocation}
        when={when}
        setWhen={setWhen}
        whenLabel="When you last had it"
        name={name}
        setName={setName}
        contact={contact}
        setContact={setContact}
        touched={touched}
      />
      <Button
        data-tour="submit"
        type="submit"
        size="lg"
        className="w-full"
        disabled={mutation.isPending || !clientId}
      >
        {mutation.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
        {mutation.isPending ? "Agents are searching found items…" : "Find my item"}
      </Button>
      {confirmation && (
        <ConfirmationNotice
          kind="lost"
          status={confirmation.status}
          title={confirmation.title}
          location={confirmation.location}
          piiRedacted={confirmation.piiRedacted}
        />
      )}
      {noMatch && (
        <div
          role="status"
          className="flex gap-3 rounded-xl border border-border bg-muted p-4 text-sm"
        >
          <SearchX className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p>
            <span className="font-semibold">No confident match yet.</span> Your report stays open —
            the Matcher Agent re-checks it every time someone hands in a new item and will alert you
            here.
          </p>
        </div>
      )}
    </form>
  );
}
