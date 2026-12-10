import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CircleCheck,
  CircleHelp,
  Clock,
  Lock,
  MapPin,
  MessagesSquare,
  Search,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { AgentFeed } from "@/components/campus/AgentFeed";
import { BrandLogo } from "@/components/campus/BrandLogo";
import { CursorLight } from "@/components/campus/CursorLight";
import { CategoryIcon, TimeAgo } from "@/components/campus/bits";
import { MatchCard, SEALED_NOTE } from "@/components/campus/MatchCard";
import { NotificationsBell } from "@/components/campus/NotificationsBell";
import { FoundForm, LostForm } from "@/components/campus/ReportForms";
import { VerifyDialog } from "@/components/campus/VerifyDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { itemStatusLabel, LOCATIONS, type PublicFoundItem } from "@/lib/campus";
import { useClientId } from "@/hooks/use-client-id";
import { agentLogsQuery, foundItemsQuery, myCasesQuery, statsQuery } from "@/lib/campus.queries";

const TITLE = "FindLink — AI Lost & Found";
const DESCRIPTION =
  "Report a lost or found item on campus. Four AI agents match it, verify the real owner with secret questions and arrange a safe handover.";

const searchSchema = z.object({
  q: z.string().optional(),
  place: z.string().optional(),
  type: z.string().optional(),
});

const WORKFLOW = [
  {
    title: "Report it",
    text: "Choose I Lost Something or I Found Something, add a photo or a short description, the place and the time.",
  },
  {
    title: "Agents find a match",
    text: "Your report is read and compared with every other report. Likely matches appear under Your matches with a score.",
  },
  {
    title: "Prove it's yours",
    text: "Tap Verify ownership and answer 2 secret questions about hidden details. You get 3 attempts.",
  },
  {
    title: "Collect and confirm",
    text: "Once verified you see the photo and a safe meeting spot and time. Collect the item, then tap Mark as returned.",
  },
] as const;

export const Route = createFileRoute("/")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(foundItemsQuery),
      context.queryClient.ensureQueryData(agentLogsQuery),
      context.queryClient.ensureQueryData(statsQuery),
    ]);
  },
  component: Index,
  errorComponent: () => (
    <div className="flex min-h-screen items-center justify-center p-6 text-center text-sm text-muted-foreground">
      FindLink could not load right now. Please refresh the page.
    </div>
  ),
  notFoundComponent: () => (
    <div className="p-6 text-center text-sm text-muted-foreground">Page not found.</div>
  ),
});

function Index() {
  const clientId = useClientId();
  const { data: items } = useSuspenseQuery(foundItemsQuery);
  const { data: stats } = useSuspenseQuery(statsQuery);
  const cases = useQuery({ ...myCasesQuery(clientId ?? ""), enabled: clientId !== null });
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [tab, setTab] = useState("lost");

  const matches = cases.data?.matches ?? [];
  const notes = cases.data?.notifications ?? [];
  const verifying = matches.find((m) => m.matchId === verifyId);

  return (
    <div className="min-h-screen">
      <CursorLight />
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold leading-tight">FindLink</p>
              <p className="truncate text-xs text-muted-foreground">
                Lost &amp; found · Connected by AI
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button asChild variant="outline" size="icon" className="size-11">
              <Link to="/community" aria-label="Community chat" title="Community chat">
                <MessagesSquare className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="icon" className="size-11">
              <Link to="/help" aria-label="Help and feedback" title="Help and feedback">
                <CircleHelp className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="icon" className="size-11">
              <Link to="/profile" aria-label="Your profile" title="Your profile">
                <UserRound className="size-4" />
              </Link>
            </Button>
            <NotificationsBell notes={notes} loaded={cases.isSuccess} />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-8">
          <section className="overflow-hidden rounded-3xl bg-hero-gradient p-6 text-hero-foreground shadow-card sm:p-8">
            <p className="inline-flex items-center gap-2 rounded-full border border-hero-foreground/20 bg-hero-foreground/10 px-3 py-1 text-xs font-medium">
              <span className="size-1.5 rounded-full bg-accent" /> 4 AI agents on duty
            </p>
            <h1 className="mt-4 max-w-2xl text-3xl font-bold sm:text-4xl">
              Lost it? Found it?{" "}
              <span className="text-accent">Let the agents connect the dots.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-hero-muted">
              Upload a photo or describe the item. Our agents read it, match it against every
              report, quiz the claimant with secret questions and set up a safe handover.
            </p>
          </section>

          <section
            aria-labelledby="workflow-heading"
            className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6"
          >
            <h2 id="workflow-heading" className="text-xl font-semibold">
              How it works
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Four steps from report to return. No sign-in needed.
            </p>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {WORKFLOW.map((w, i) => (
                <li
                  key={w.title}
                  className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl border border-border bg-muted/40 p-3"
                >
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-display text-sm font-bold text-primary-foreground"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold">{w.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{w.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="Live numbers">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Waiting for owner", value: stats.waiting },
                { label: "Returned", value: stats.returned },
                { label: "Matches found", value: stats.matches },
                { label: "Suspicious claims blocked", value: stats.blocked },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-border bg-card px-4 py-3 shadow-card"
                >
                  <dd className="font-display text-2xl font-bold text-primary">{s.value}</dd>
                  <dt className="text-xs text-muted-foreground">{s.label}</dt>
                </div>
              ))}
            </dl>
          </section>

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="grid h-14 w-full grid-cols-2 rounded-2xl bg-secondary p-1.5">
              <TabsTrigger
                value="lost"
                className="h-11 rounded-xl text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                I Lost Something
              </TabsTrigger>
              <TabsTrigger
                value="found"
                className="h-11 rounded-xl text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                I Found Something
              </TabsTrigger>
            </TabsList>
            <TabsContent value="lost" className="mt-4 space-y-6">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
                <LostForm clientId={clientId} />
              </div>
              {matches.length > 0 && (
                <section
                  data-tour="matches"
                  aria-labelledby="matches-heading"
                  className="space-y-4"
                >
                  <h2 id="matches-heading" className="text-xl font-semibold">
                    Your matches
                  </h2>
                  {matches.map((m) => (
                    <MatchCard
                      key={m.matchId}
                      match={m}
                      notes={notes.filter((n) => n.matchId === m.matchId)}
                      clientId={clientId}
                      onVerify={() => setVerifyId(m.matchId)}
                    />
                  ))}
                </section>
              )}
            </TabsContent>
            <TabsContent value="found" className="mt-4">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
                <FoundForm clientId={clientId} />
              </div>
            </TabsContent>
          </Tabs>

          <FoundBrowser items={items} />
          <RecentlyReturned items={items} />
        </div>

        <div className="lg:sticky lg:top-[5.25rem] lg:self-start">
          <AgentFeed clientId={clientId} />
        </div>
      </main>

      {verifying && clientId && (
        <VerifyDialog
          key={verifying.matchId}
          match={verifying}
          clientId={clientId}
          onClose={() => setVerifyId(null)}
        />
      )}
    </div>
  );
}

function RecentlyReturned({ items }: { items: PublicFoundItem[] }) {
  const returned = items.filter((it) => it.status === "returned").slice(0, 5);
  return (
    <section
      aria-labelledby="returned-heading"
      className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6"
    >
      <h2 id="returned-heading" className="text-xl font-semibold">
        Recently returned
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Items whose verified owner confirmed they collected them.
      </p>
      {returned.length === 0 ? (
        <p className="mt-4 rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
          Nothing has been marked as returned yet. Verify a match and collect your item to be the
          first.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {returned.map((it) => (
            <li
              key={it.id}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-3 first:pt-0 last:pb-0"
            >
              <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{it.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  Found at {it.location} · back with its owner
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const ALL = "all";

function FoundBrowser({ items }: { items: PublicFoundItem[] }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const q = search.q ?? "";
  const types = [...new Set(items.map((i) => i.category))].sort();

  function setFilter(key: "q" | "place" | "type", value: string) {
    void navigate({
      to: ".",
      replace: true,
      resetScroll: false,
      search: (prev) => {
        const next = { ...prev };
        delete next[key];
        return value && value !== ALL ? { ...next, [key]: value } : next;
      },
    });
  }

  const needle = q.trim().toLowerCase();
  const shown = items.filter(
    (it) =>
      (!search.place || it.location === search.place) &&
      (!search.type || it.category === search.type) &&
      (!needle ||
        `${it.title} ${it.publicDescription} ${it.category} ${it.brand ?? ""} ${it.location}`
          .toLowerCase()
          .includes(needle)),
  );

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
            onChange={(e) => setFilter("q", e.target.value)}
            placeholder="Search found items"
            aria-label="Search found items"
            className="h-11 bg-card pl-9"
          />
        </div>
        <Select value={search.place ?? ALL} onValueChange={(v) => setFilter("place", v)}>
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
        <Select value={search.type ?? ALL} onValueChange={(v) => setFilter("type", v)}>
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
          {shown.map((it) => (
            <li
              key={it.id}
              className="rounded-2xl border border-border bg-card p-4 transition-shadow hover:shadow-card"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <CategoryIcon category={it.category} className="size-5" />
                </span>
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
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
