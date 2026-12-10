import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Camera,
  Eraser,
  ImagePlus,
  Loader2,
  LocateFixed,
  Lock,
  MessageCircle,
  QrCode,
  SearchX,
  ShieldCheck,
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
import {
  FOUND_NOTE_MAX,
  LOCATIONS,
  LOST_DESCRIPTION_MAX,
  LOST_DESCRIPTION_MIN,
  contactProblem,
  locationProblem,
  lostDescriptionProblem,
} from "@/lib/campus";
import { submitFound, submitLost } from "@/lib/campus.functions";
import { applyPrivacyPresetBlur, prepareReportPhoto, type ImageSignals } from "@/lib/image";
import {
  confirmationBadge,
  confirmationMessage,
  reportShareText,
  whatsappShareUrl,
  type ConfirmationStatus,
} from "@/lib/report-confirmation";
import { useTrackAgentAction } from "@/lib/session-feed";
import { cn } from "@/lib/utils";
import { useVisitorProfile } from "@/hooks/use-visitor-profile";

import { toLocalInputValue } from "@/lib/datetime";
import { LostPosterDialog } from "./LostPosterDialog";

const LAST_ZONE_KEY = "findlink-last-zone";
const QUICK_ZONES = ["Library", "Canteen", "Student Activity Center", "Sports Complex"] as const;

function PhotoPicker({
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
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const id = useId();
  const redactId = useId();
  const errorId = useId();
  const [autoRedact, setAutoRedact] = useState(true);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ signals?: ImageSignals; piiLabels: string[] }>({
    piiLabels: [],
  });
  const missing = required && touched && !value;
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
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
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground"
        >
          <input
            id={redactId}
            type="checkbox"
            checked={autoRedact}
            onChange={(e) => setAutoRedact(e.target.checked)}
            className="size-3.5 accent-primary"
          />
          Auto-redact PII (IDs, faces, numbers)
        </label>
      </div>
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
              className="absolute right-2 top-2 size-8"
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
                    className="text-[11px] font-medium text-muted-foreground underline hover:text-foreground"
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
                  className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium hover:border-primary"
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
          className={cn(
            "mt-1.5 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-input bg-muted/50 px-4 py-7 text-center",
            missing && "border-destructive/70",
          )}
        >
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
      {missing && (
        <p id={errorId} className="mt-1.5 text-xs text-destructive">
          Please add a photo of the item you found.
        </p>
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
  touched?: boolean;
}) {
  const ids = {
    loc: useId(),
    locErr: useId(),
    when: useId(),
    whenErr: useId(),
    name: useId(),
    contact: useId(),
    err: useId(),
  };
  const problem = contactProblem(props.contact);
  const locErr = props.touched ? locationProblem(props.location) : null;
  const whenErr = props.touched && !props.when ? "Please choose a date and time." : null;
  const { profile, ready } = useVisitorProfile();
  const { setName, setContact } = props;
  useEffect(() => {
    if (!ready) return;
    setName(profile.name);
    setContact(profile.email || profile.phone);
  }, [ready, profile, setName, setContact]);
  function selectLocation(loc: string) {
    props.setLocation(loc);
    try {
      window.localStorage.setItem(LAST_ZONE_KEY, loc);
    } catch {
      /* storage unavailable */
    }
  }

  function useCurrentZone() {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(LAST_ZONE_KEY);
    } catch {
      /* storage unavailable */
    }
    if (saved && (LOCATIONS as readonly string[]).includes(saved)) {
      props.setLocation(saved);
      toast.success(`Using your recent campus zone: ${saved}`);
      return;
    }
    if (!navigator.geolocation) {
      selectLocation("Student Activity Center");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        selectLocation("Student Activity Center");
        toast.success("Location detected — defaulted to Student Activity Center.");
      },
      () => {
        selectLocation("Library");
        toast.info("Location access declined — selected Library (change anytime).");
      },
      { timeout: 3000 },
    );
  }

  function applyTimeMinutesAgo(minutes: number) {
    props.setWhen(toLocalInputValue(new Date(Date.now() - minutes * 60_000)));
  }

  function applyThisMorning() {
    const d = new Date();
    d.setHours(9, 0, 0, 0);
    if (d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
    props.setWhen(toLocalInputValue(d));
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={ids.loc}>
            Location{" "}
            <span className="text-primary-glow" aria-hidden="true">
              *
            </span>
          </Label>
          <button
            type="button"
            onClick={useCurrentZone}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-glow hover:underline"
          >
            <LocateFixed className="size-3" aria-hidden /> Use current campus zone
          </button>
        </div>
        <Select value={props.location} onValueChange={selectLocation}>
          <SelectTrigger
            id={ids.loc}
            aria-required="true"
            aria-invalid={locErr ? true : undefined}
            aria-describedby={ids.locErr}
            className={cn(
              "mt-1.5 h-11 text-base sm:h-9 sm:text-sm",
              locErr && "border-destructive",
            )}
          >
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
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {QUICK_ZONES.map((zone) => (
            <button
              key={zone}
              type="button"
              onClick={() => selectLocation(zone)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                props.location === zone
                  ? "border-primary bg-primary/15 font-medium text-primary-glow"
                  : "border-border bg-muted/40 text-muted-foreground hover:border-primary/60",
              )}
            >
              {zone}
            </button>
          ))}
        </div>
        <p
          id={ids.locErr}
          className={
            locErr ? "mt-1 text-xs text-destructive" : "mt-1 text-xs text-muted-foreground"
          }
        >
          {locErr ?? "Required — pick or tap the closest campus spot."}
        </p>
      </div>
      <div>
        <Label htmlFor={ids.when}>
          {props.whenLabel}{" "}
          <span className="text-primary-glow" aria-hidden="true">
            *
          </span>
        </Label>
        <Input
          id={ids.when}
          type="datetime-local"
          className={cn("mt-1.5 h-11 sm:h-9", whenErr && "border-destructive")}
          value={props.when}
          onChange={(e) => props.setWhen(e.target.value)}
          aria-required="true"
          aria-invalid={whenErr ? true : undefined}
          aria-describedby={whenErr ? ids.whenErr : undefined}
          required
        />
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {[
            { label: "Just now", fn: () => applyTimeMinutesAgo(0) },
            { label: "15m ago", fn: () => applyTimeMinutesAgo(15) },
            { label: "1 hour ago", fn: () => applyTimeMinutesAgo(60) },
            { label: "This morning", fn: applyThisMorning },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={preset.fn}
              className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
            >
              {preset.label}
            </button>
          ))}
        </div>
        {whenErr && (
          <p id={ids.whenErr} className="mt-1 text-xs text-destructive">
            {whenErr}
          </p>
        )}
      </div>
      <div>
        <Label htmlFor={ids.name}>
          Your name <span className="text-xs font-normal text-muted-foreground">(optional)</span>
        </Label>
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
        <Label htmlFor={ids.contact}>
          Email or phone{" "}
          <span className="text-xs font-normal text-muted-foreground">(optional)</span>
        </Label>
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
    piiRedacted?: boolean;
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
      {props.kind === "lost" && (
        <LostPosterDialog
          open={posterOpen}
          onClose={() => setPosterOpen(false)}
          title={props.title}
          location={props.location}
          link={`${window.location.origin}/?q=${encodeURIComponent(props.title)}`}
        />
      )}
    </div>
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
    piiRedacted?: boolean;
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
              setWhen(toLocalInputValue(new Date()));
              setImage(null);
              setTouched(false);
              setNoMatch(false);
              setConfirmation(null);
              onSampleSelect?.(null);
            }}
            className="ml-auto flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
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
