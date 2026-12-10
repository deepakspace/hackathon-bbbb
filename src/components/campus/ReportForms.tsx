import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Camera,
  Eraser,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  SearchX,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { contactProblem, LOCATIONS } from "@/lib/campus";
import { submitFound, submitLost } from "@/lib/campus.functions";
import { fileToJpegDataUrl } from "@/lib/image";
import {
  confirmationBadge,
  confirmationMessage,
  reportShareText,
  whatsappShareUrl,
  type ConfirmationStatus,
} from "@/lib/report-confirmation";
import { useVisitorProfile } from "@/hooks/use-visitor-profile";

import { toLocalInputValue } from "@/lib/datetime";

function PhotoPicker({
  value,
  onChange,
  required,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  required: boolean;
}) {
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const id = useId();
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      onChange(await fileToJpegDataUrl(file));
    } catch {
      toast.error("That photo could not be read. Please try another image.");
    }
  }
  return (
    <div>
      <Label htmlFor={id}>Photo {required ? "" : "(optional)"}</Label>
      <input
        id={id}
        ref={gallery}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={pick}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={pick}
      />
      {value ? (
        <div className="relative mt-1.5 overflow-hidden rounded-xl border border-border">
          <img src={value} alt="Selected item" className="h-44 w-full object-cover" />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute right-2 top-2 size-8"
            onClick={() => onChange(null)}
            aria-label="Remove photo"
          >
            <X className="size-4" />
          </Button>
        </div>
      ) : (
        <div className="mt-1.5 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-input bg-muted/50 px-4 py-7 text-center">
          <p className="text-sm text-muted-foreground">Add a clear photo of the item</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={() => camera.current?.click()}>
              <Camera /> Take photo
            </Button>
            <Button type="button" variant="outline" onClick={() => gallery.current?.click()}>
              <ImagePlus /> Choose from gallery
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function useNowInput(): [string, (v: string) => void] {
  const [v, setV] = useState("");
  useEffect(() => setV(toLocalInputValue(new Date())), []);
  return [v, setV];
}

function SharedFields(props: {
  location: string;
  setLocation: (v: string) => void;
  when: string;
  setWhen: (v: string) => void;
  whenLabel: string;
  name: string;
  setName: (v: string) => void;
  contact: string;
  setContact: (v: string) => void;
}) {
  const ids = { loc: useId(), when: useId(), name: useId(), contact: useId(), err: useId() };
  const problem = contactProblem(props.contact);
  const { profile, ready } = useVisitorProfile();
  const { setName, setContact } = props;
  useEffect(() => {
    if (!ready) return;
    setName(profile.name);
    setContact(profile.email || profile.phone);
  }, [ready, profile, setName, setContact]);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <Label htmlFor={ids.loc}>Location</Label>
        <Select value={props.location} onValueChange={props.setLocation}>
          <SelectTrigger id={ids.loc} className="mt-1.5 h-11 text-base sm:h-9 sm:text-sm">
            <SelectValue placeholder="Choose a place" />
          </SelectTrigger>
          <SelectContent>
            {LOCATIONS.map((l) => (
              <SelectItem key={l} value={l}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor={ids.when}>{props.whenLabel}</Label>
        <Input
          id={ids.when}
          type="datetime-local"
          className="mt-1.5 h-11 sm:h-9"
          value={props.when}
          onChange={(e) => props.setWhen(e.target.value)}
          required
        />
      </div>
      <div>
        <Label htmlFor={ids.name}>Your name</Label>
        <Input
          id={ids.name}
          className="mt-1.5 h-11 sm:h-9"
          autoComplete="name"
          value={props.name}
          onChange={(e) => props.setName(e.target.value)}
          placeholder="e.g. Riya Kapoor"
          maxLength={100}
        />
      </div>
      <div>
        <Label htmlFor={ids.contact}>Email or phone</Label>
        <Input
          id={ids.contact}
          className="mt-1.5 h-11 sm:h-9"
          value={props.contact}
          onChange={(e) => props.setContact(e.target.value)}
          placeholder="For match alerts"
          maxLength={100}
          aria-invalid={problem ? true : undefined}
          aria-describedby={ids.err}
        />
        <p
          id={ids.err}
          className={
            problem ? "mt-1 text-xs text-destructive" : "mt-1 text-xs text-muted-foreground"
          }
        >
          {problem ??
            "Uses your saved profile if you have one — change it here when reporting for someone else."}
        </p>
      </div>
    </div>
  );
}

export function FoundForm({ clientId }: { clientId: string | null }) {
  const qc = useQueryClient();
  const send = useServerFn(submitFound);
  const [image, setImage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [location, setLocation] = useState("");
  const [when, setWhen] = useNowInput();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [done, setDone] = useState<{
    title: string;
    alerts: number;
    confirmation: ConfirmationStatus;
    location: string;
  } | null>(null);

  const mutation = useMutation({
    mutationFn: send,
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
      });
      setImage(null);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["found-items"] });
      void qc.invalidateQueries({ queryKey: ["stats"] });
      void qc.invalidateQueries({ queryKey: ["agent-logs"] });
    },
    onError: () => toast.error("Could not reach the agents. Please try again."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!clientId) return;
    if (!image) return void toast.error("Please add a photo of the item you found.");
    if (!location) return void toast.error("Please choose where you found it.");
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
      },
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <PhotoPicker value={image} onChange={setImage} required />
      <div>
        <Label htmlFor="found-note">Short note (optional)</Label>
        <Textarea
          id="found-note"
          className="mt-1.5"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={600}
          placeholder="e.g. Left on a table near the window"
        />
      </div>
      <SharedFields
        location={location}
        setLocation={setLocation}
        when={when}
        setWhen={setWhen}
        whenLabel="When you found it"
        name={name}
        setName={setName}
        contact={contact}
        setContact={setContact}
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
        />
      )}
    </form>
  );
}

const BADGE_TONE = {
  sent: "border-success/40 bg-success/10 text-success",
  waiting: "border-primary/40 bg-primary/10 text-primary-glow",
  none: "border-border bg-muted text-muted-foreground",
} as const;

/** Shown after a report is saved, so it only ever renders in the browser. */
function ConfirmationNotice(props: {
  kind: "lost" | "found";
  status: ConfirmationStatus;
  title: string;
  location: string;
}) {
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
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${BADGE_TONE[badge.tone]}`}
      >
        {badge.label}
      </span>
      <p className="text-muted-foreground">{confirmationMessage(props.status)}</p>
      <Button asChild variant="outline" className="h-11 w-full sm:w-auto">
        <a href={share} target="_blank" rel="noopener noreferrer">
          <MessageCircle /> Share on WhatsApp
        </a>
      </Button>
      <p className="text-xs text-muted-foreground">
        Opens WhatsApp with a summary ready. You choose who to send it to.
      </p>
    </div>
  );
}

const SAMPLES = [
  {
    label: "Earbuds case",
    location: "Canteen",
    text: "Black boAt earbuds case, I left it on a canteen table after lunch. It has a small sticker on the lid.",
  },
  {
    label: "Casio watch",
    location: "Sports Complex",
    text: "Silver Casio digital watch with a green fabric strap, took it off during football practice.",
  },
  {
    label: "Keys",
    location: "Parking Lot",
    text: "Bunch of three keys with a superhero keychain, probably dropped near my bike.",
  },
  {
    label: "Student ID",
    location: "Block A",
    text: "My student ID card on a blue lanyard, lost somewhere between classes.",
  },
] as const;

export function LostForm({ clientId }: { clientId: string | null }) {
  const qc = useQueryClient();
  const send = useServerFn(submitLost);
  const [image, setImage] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [when, setWhen] = useNowInput();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [noMatch, setNoMatch] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    status: ConfirmationStatus;
    title: string;
    location: string;
  } | null>(null);

  const mutation = useMutation({
    mutationFn: send,
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const top = res.data.matches[0];
      setConfirmation({ status: res.data.confirmation, title: res.data.lostTitle, location });
      setNoMatch(!top);
      if (top) toast.success(`${top.confidence}% match found: ${top.item.title}`);
      setImage(null);
      setDescription("");
      void qc.invalidateQueries({ queryKey: ["my-cases"] });
      void qc.invalidateQueries({ queryKey: ["stats"] });
      void qc.invalidateQueries({ queryKey: ["agent-logs"] });
    },
    onError: () => toast.error("Could not reach the agents. Please try again."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!clientId) return;
    if (!image && description.trim().length < 5)
      return void toast.error("Add a photo or describe what you lost.");
    if (!location) return void toast.error("Please choose where you last had it.");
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
      },
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div data-tour="samples" className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Try a sample:</span>
        {SAMPLES.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setDescription(s.text);
              setLocation(s.location);
            }}
            className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-medium transition-colors hover:border-primary hover:text-primary"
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
              setImage(null);
              setNoMatch(false);
              setConfirmation(null);
            }}
            className="ml-auto flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Eraser className="size-3.5" aria-hidden /> Clear form
          </button>
        )}
      </div>
      <div>
        <Label htmlFor="lost-description">What did you lose?</Label>
        <Textarea
          id="lost-description"
          className="mt-1.5"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={800}
          placeholder="e.g. Black boAt earbuds case, I left it on a canteen table after lunch"
        />
      </div>
      <PhotoPicker value={image} onChange={setImage} required={false} />
      <SharedFields
        location={location}
        setLocation={setLocation}
        when={when}
        setWhen={setWhen}
        whenLabel="When you last had it"
        name={name}
        setName={setName}
        contact={contact}
        setContact={setContact}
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
