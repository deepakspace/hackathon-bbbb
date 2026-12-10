import { LocateFixed } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useVisitorProfile } from "@/hooks/use-visitor-profile";
import { LOCATIONS, contactProblem, locationProblem } from "@/lib/campus";
import { toLocalInputValue } from "@/lib/datetime";
import { cn } from "@/lib/utils";

const LAST_ZONE_KEY = "findlink-last-zone";
const QUICK_ZONES = ["Library", "Canteen", "Student Activity Center", "Sports Complex"] as const;

export function SharedReportFields(props: {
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
  const [timePreset, setTimePreset] = useState<string | null>("Just now");

  useEffect(() => {
    if (!props.when) return;
    const diffMs = Math.abs(Date.now() - Date.parse(props.when));
    if (diffMs <= 90_000) {
      setTimePreset("Just now");
    } else {
      setTimePreset((prev) => (prev === "Just now" ? null : prev));
    }
  }, [props.when]);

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

  function applyTimeMinutesAgo(label: string, minutes: number) {
    setTimePreset(label);
    props.setWhen(toLocalInputValue(new Date(Date.now() - minutes * 60_000)));
  }

  function applyThisMorning() {
    setTimePreset("This morning");
    const d = new Date();
    d.setHours(9, 0, 0, 0);
    if (d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
    props.setWhen(toLocalInputValue(d));
  }

  const formattedWhen = props.when
    ? new Date(props.when).toLocaleString([], {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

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
            className="inline-flex min-h-8 items-center gap-1 text-xs font-medium text-primary-glow hover:underline"
          >
            <LocateFixed className="size-3.5" aria-hidden /> Use current campus zone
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
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_ZONES.map((zone) => (
            <button
              key={zone}
              type="button"
              aria-pressed={props.location === zone}
              onClick={() => selectLocation(zone)}
              className={cn(
                "min-h-8 rounded-full border px-3 py-1 text-xs transition-colors",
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
          role={locErr ? "alert" : undefined}
          className={
            locErr ? "mt-1.5 text-xs text-destructive" : "mt-1.5 text-xs text-muted-foreground"
          }
        >
          {locErr ?? "Required — pick or tap the closest campus spot."}
        </p>
      </div>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={ids.when}>
            {props.whenLabel}{" "}
            <span className="text-primary-glow" aria-hidden="true">
              *
            </span>
          </Label>
          {formattedWhen && (
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {timePreset === "Just now" ? `Just now · ${formattedWhen}` : formattedWhen}
            </span>
          )}
        </div>
        <Input
          id={ids.when}
          type="datetime-local"
          className={cn(
            "mt-1.5 h-11 font-sans tabular-nums tracking-normal sm:h-9 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-datetime-edit-fields-wrapper]:tracking-normal [&::-webkit-datetime-edit-text]:px-0.5 [&::-webkit-datetime-edit]:p-0",
            whenErr && "border-destructive",
          )}
          value={props.when}
          onChange={(e) => {
            setTimePreset(null);
            props.setWhen(e.target.value);
          }}
          aria-required="true"
          aria-invalid={whenErr ? true : undefined}
          aria-describedby={whenErr ? ids.whenErr : undefined}
          required
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[
            { label: "Just now", fn: () => applyTimeMinutesAgo("Just now", 0) },
            { label: "15m ago", fn: () => applyTimeMinutesAgo("15m ago", 15) },
            { label: "1 hour ago", fn: () => applyTimeMinutesAgo("1 hour ago", 60) },
            { label: "This morning", fn: applyThisMorning },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={timePreset === preset.label}
              onClick={preset.fn}
              className={cn(
                "min-h-8 rounded-full border px-3 py-1 text-xs transition-colors",
                timePreset === preset.label
                  ? "border-primary bg-primary/15 font-medium text-primary-glow"
                  : "border-border bg-muted/40 text-muted-foreground hover:border-primary/60 hover:text-foreground",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {whenErr && (
          <p id={ids.whenErr} role="alert" className="mt-1.5 text-xs text-destructive">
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
          role={problem ? "alert" : undefined}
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
