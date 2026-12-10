import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import {
  Activity,
  CircleCheck,
  CircleHelp,
  Clock,
  KeyRound,
  Lock,
  MapPin,
  MessagesSquare,
  Play,
  Search,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { AgentFeed } from "@/components/campus/AgentFeed";
import { BrandLogo } from "@/components/campus/BrandLogo";
import { CursorLight } from "@/components/campus/CursorLight";
import { JudgeWalkthrough } from "@/components/campus/JudgeWalkthrough";
import { CategoryIcon, TimeAgo } from "@/components/campus/bits";
import { MatchCard, SEALED_NOTE } from "@/components/campus/MatchCard";
import { NotificationsBell } from "@/components/campus/NotificationsBell";
import { FoundForm, LostForm } from "@/components/campus/ReportForms";
import { VerifyDialog } from "@/components/campus/VerifyDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEMO_RETURNED_SHOWCASE,
  LOCATIONS,
  displayCampusStats,
  itemAgeStatus,
  itemStatusLabel,
  type PublicFoundItem,
} from "@/lib/campus";
import { useClientId } from "@/hooks/use-client-id";
import { useSimulatedLogs } from "@/lib/session-feed";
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
    const ensureSafe = async <T,>(run: () => Promise<T>, key: readonly string[], fallback: T) => {
      try {
        await run();
      } catch {
        if (context.queryClient.getQueryData(key) === undefined) {
          context.queryClient.setQueryData(key, fallback);
        }
      }
    };
    await Promise.all([
      ensureSafe(
        () => context.queryClient.ensureQueryData(foundItemsQuery),
        foundItemsQuery.queryKey,
        [],
      ),
      ensureSafe(
        () => context.queryClient.ensureQueryData(agentLogsQuery),
        agentLogsQuery.queryKey,
        [],
      ),
      ensureSafe(() => context.queryClient.ensureQueryData(statsQuery), statsQuery.queryKey, {
        waiting: 0,
        returned: 0,
        matches: 0,
        blocked: 0,
      }),
    ]);
  },
  component: Index,
  errorComponent: IndexErrorFallback,
  notFoundComponent: () => (
    <div className="p-6 text-center text-sm text-muted-foreground">Page not found.</div>
  ),
});

function IndexErrorFallback({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm text-muted-foreground">FindLink hit a temporary connection hiccup.</p>
      <Button
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

function Index() {
  const clientId = useClientId();
  const { data: items } = useSuspenseQuery(foundItemsQuery);
  const { data: rawStats } = useSuspenseQuery(statsQuery);
  const { data: serverLogs } = useSuspenseQuery(agentLogsQuery);
  const simLogs = useSimulatedLogs();
  const logs = [...serverLogs, ...simLogs];
  const stats = displayCampusStats(rawStats);
  const cases = useQuery({ ...myCasesQuery(clientId ?? ""), enabled: clientId !== null });
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [tab, setTab] = useState("lost");
  const [feedOpen, setFeedOpen] = useState(false);
  const [activeSample, setActiveSample] = useState<{ label: string; needle: string } | null>(null);
  const [judgeOpen, setJudgeOpen] = useState(false);
  const [judgeRunId, setJudgeRunId] = useState(0);

  const matches = cases.data?.matches ?? [];
  const notes = cases.data?.notifications ?? [];
  const verifying = matches.find((m) => m.matchId === verifyId);
  const lastLog = logs[logs.length - 1];
  const activeAgent = lastLog?.status === "running" ? lastLog.agent : null;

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

      <main className="mx-auto grid max-w-7xl gap-5 px-4 pb-24 pt-3.5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:py-4">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <section className="overflow-hidden rounded-2xl bg-hero-gradient p-4 text-hero-foreground shadow-card sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 rounded-full border border-hero-foreground/20 bg-hero-foreground/10 px-2.5 py-0.5 text-[11px] font-medium">
                <span className="size-1.5 rounded-full bg-accent" /> 4 AI agents on duty
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setJudgeOpen(true);
                    setJudgeRunId((n) => n + 1);
                  }}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-primary bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <Play className="size-3" aria-hidden /> Simulate Full Match &amp; Claim
                </button>
                <button
                  type="button"
                  onClick={() => setFeedOpen(true)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-feed/80 px-3 py-0.5 text-xs font-medium text-feed-foreground transition-colors hover:border-primary lg:hidden"
                >
                  <Activity className="size-3.5 text-agent-coordinator" aria-hidden />
                  {activeAgent ? `${activeAgent}…` : "Live Agent Feed"}
                </button>
              </div>
            </div>
            <h1 className="mt-2.5 max-w-2xl text-2xl font-bold leading-tight sm:text-3xl">
              Lost it? Found it?{" "}
              <span className="text-accent">Let the agents connect the dots.</span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-hero-muted">
              Upload a photo or describe the item. Our agents match it, quiz the claimant with
              secret questions and set up a safe handover.
            </p>
          </section>

          <section
            aria-labelledby="workflow-heading"
            className="rounded-2xl border border-border bg-card p-3.5 shadow-card sm:p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="workflow-heading" className="text-base font-semibold">
                How it works
              </h2>
              <p className="text-xs text-muted-foreground">
                Four steps from report to return · no sign-in needed
              </p>
            </div>
            <ol className="mt-2.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {WORKFLOW.map((w, i) => (
                <li
                  key={w.title}
                  className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 rounded-xl border border-border bg-muted/40 p-2.5"
                >
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary font-display text-xs font-bold text-primary-foreground"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold">{w.title}</h3>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {w.text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="Live numbers">
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { label: "Waiting for owner", value: stats.waiting },
                { label: "Returned", value: stats.returned },
                { label: "Matches found", value: stats.matches },
                { label: "Suspicious claims blocked", value: stats.blocked },
              ].map((s) => (
                <div
                  key={s.label}
                  className={`rounded-xl border border-border bg-card px-3 py-2 shadow-card transition-opacity ${
                    s.value === 0 ? "opacity-70" : ""
                  }`}
                >
                  <dd
                    className={`font-display text-xl font-bold ${
                      s.value === 0 ? "text-muted-foreground/70" : "text-primary"
                    }`}
                  >
                    {s.value}
                  </dd>
                  <dt className="text-[11px] text-muted-foreground">{s.label}</dt>
                </div>
              ))}
            </dl>
          </section>

          <JudgeWalkthrough
            open={judgeOpen}
            runId={judgeRunId}
            onClose={() => setJudgeOpen(false)}
          />

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="grid h-12 w-full grid-cols-2 rounded-2xl bg-secondary p-1">
              <TabsTrigger
                value="lost"
                className="h-10 rounded-xl text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                I Lost Something
              </TabsTrigger>
              <TabsTrigger
                value="found"
                className="h-10 rounded-xl text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                I Found Something
              </TabsTrigger>
            </TabsList>
            <TabsContent value="lost" className="mt-3 space-y-5">
              <div className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
                <LostForm clientId={clientId} onSampleSelect={setActiveSample} />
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

          <FoundBrowser items={items} highlightSample={activeSample} />
          <RecentlyReturned items={items} />
        </div>

        <div className="hidden lg:sticky lg:top-[5.25rem] lg:block lg:self-start">
          <AgentFeed
            clientId={clientId}
            onReset={() => {
              setActiveSample(null);
              setJudgeOpen(false);
            }}
          />
        </div>
      </main>

      {!feedOpen && (
        <button
          type="button"
          onClick={() => setFeedOpen(true)}
          aria-label="Open live agent feed"
          className="fixed inset-x-3 bottom-3 z-30 flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-primary/50 bg-feed/95 px-4 py-2.5 text-xs font-semibold text-feed-foreground shadow-lg backdrop-blur transition-colors hover:border-primary lg:hidden"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className="size-2 shrink-0 animate-pulse rounded-full bg-agent-coordinator"
              aria-hidden
            />
            <Activity className="size-4 shrink-0 text-agent-coordinator" aria-hidden />
            <span className="truncate">
              {activeAgent ? `${activeAgent} working…` : "4 Agents Active"}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="rounded-full border border-feed-border bg-secondary px-2.5 py-1 text-[11px] font-semibold text-primary-glow">
              View Live Logs
            </span>
            <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {logs.length}
            </span>
          </span>
        </button>
      )}

      <Dialog open={feedOpen} onOpenChange={setFeedOpen}>
        <DialogContent className="flex h-[82dvh] max-h-[44rem] w-[calc(100%-1rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-2xl border-feed-border bg-feed p-0 text-feed-foreground [&>button:last-child]:right-3 [&>button:last-child]:top-3">
          <DialogHeader className="sr-only">
            <DialogTitle>Admin · Live Agent Feed</DialogTitle>
            <DialogDescription>
              Real-time activity from the Vision, Matcher, Verifier, and Coordinator agents.
            </DialogDescription>
          </DialogHeader>
          <AgentFeed clientId={clientId} inDrawer onReset={() => setActiveSample(null)} />
        </DialogContent>
      </Dialog>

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
  const realReturned = items.filter((it) => it.status === "returned").slice(0, 5);
  const showcaseNeeded = Math.max(0, 4 - realReturned.length);
  const demoEntries = DEMO_RETURNED_SHOWCASE.slice(0, showcaseNeeded);
  return (
    <section
      aria-labelledby="returned-heading"
      className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="returned-heading" className="text-xl font-semibold">
          Recently returned
        </h2>
        <span className="text-xs text-muted-foreground">
          {realReturned.length + demoEntries.length} completed handovers
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Items whose verified owner confirmed collection via Desk PIN or Campus Pass.
      </p>
      <ul className="mt-4 divide-y divide-border">
        {realReturned.map((it) => (
          <li
            key={it.id}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{it.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                Found at {it.location} · verified &amp; collected
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-success/40 bg-success/10 text-[10px] text-success"
            >
              Returned
            </Badge>
          </li>
        ))}
        {demoEntries.map((d) => (
          <li
            key={d.id}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{d.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                Found at {d.location} · {d.returnedAgo}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              <KeyRound className="size-3 text-success" aria-hidden /> PIN {d.pin}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const ALL = "all";

function FoundBrowser({
  items,
  highlightSample,
}: {
  items: PublicFoundItem[];
  highlightSample: { label: string; needle: string } | null;
}) {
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
