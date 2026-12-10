import { Clock, Lock, MapPin, Search } from "lucide-react";
import { useMemo } from "react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LOCATIONS, itemAgeStatus, itemStatusLabel, type PublicFoundItem } from "@/lib/campus";

import { SEALED_NOTE } from "./MatchCard";
import { CategoryIcon, TimeAgo } from "./bits";

const ALL = "all";

export function FoundBrowser({
  items,
  q,
  place,
  type,
  onFilter,
  highlightSample,
}: {
  items: PublicFoundItem[];
  q: string;
  place?: string | undefined;
  type?: string | undefined;
  onFilter: (key: "q" | "place" | "type", value: string) => void;
  highlightSample: { label: string; needle: string } | null;
}) {
  const types = useMemo(() => [...new Set(items.map((i) => i.category))].sort(), [items]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter(
      (it) =>
        (!place || it.location === place) &&
        (!type || it.category === type) &&
        (!needle ||
          `${it.title} ${it.publicDescription} ${it.category} ${it.brand ?? ""} ${it.location}`
            .toLowerCase()
            .includes(needle)),
    );
  }, [items, place, type, q]);

  return (
    <section aria-labelledby="found-heading">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="found-heading" className="text-xl font-semibold">
          Recently found on campus
        </h2>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3.5" aria-hidden /> Photos and identifying details stay sealed
        </p>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{SEALED_NOTE}</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={q}
            onChange={(e) => onFilter("q", e.target.value)}
            placeholder="Search found items"
            aria-label="Search found items"
            className="h-11 bg-card pl-9"
          />
        </div>
        <Select value={place ?? ALL} onValueChange={(v) => onFilter("place", v)}>
          <SelectTrigger aria-label="Filter by place" className="h-11 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All places</SelectItem>
            {LOCATIONS.map((l) => (
              <SelectItem key={l} value={l}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={type ?? ALL} onValueChange={(v) => onFilter("type", v)}>
          <SelectTrigger aria-label="Filter by type" className="h-11 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {types.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {shown.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No found items match these filters.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((it) => {
            const ageNudge = itemAgeStatus(it.foundAt, it.status);
            const matchesSample =
              highlightSample !== null &&
              `${it.title} ${it.publicDescription} ${it.category}`
                .toLowerCase()
                .includes(highlightSample.needle);
            return (
              <li
                key={it.id}
                className={`rounded-2xl border bg-card p-4 transition-shadow hover:shadow-card ${
                  matchesSample
                    ? "border-primary bg-primary/5 ring-1 ring-primary/50"
                    : "border-border"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <CategoryIcon category={it.category} className="size-5" />
                  </span>
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {matchesSample && (
                      <Badge className="bg-primary text-[10px] text-primary-foreground">
                        Matches {highlightSample.label}
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={
                        it.status === "available"
                          ? "border-accent bg-accent/20 text-accent"
                          : it.status === "returned"
                            ? "border-success/40 bg-success/10 text-success"
                            : "border-border bg-muted text-muted-foreground"
                      }
                    >
                      {itemStatusLabel(it.status)}
                    </Badge>
                  </div>
                </div>
                <h3 className="mt-3 truncate font-semibold">{it.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                  {it.publicDescription}
                </p>
                <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <MapPin className="size-3.5" aria-hidden /> {it.location}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden /> <TimeAgo iso={it.foundAt} />
                  </span>
                </p>
                {ageNudge && (
                  <p
                    className={`mt-2 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      ageNudge.urgent
                        ? "border-destructive/40 bg-destructive/10 text-destructive"
                        : "border-agent-matcher/40 bg-agent-matcher/10 text-agent-matcher"
                    }`}
                  >
                    {ageNudge.label}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
