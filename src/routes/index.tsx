import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Activity, CircleHelp, MessagesSquare, Play, UserRound } from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { BrandLogo } from "@/components/campus/BrandLogo";
import { CursorLight } from "@/components/campus/CursorLight";
import { FoundBrowser } from "@/components/campus/FoundBrowser";
import { LostForm } from "@/components/campus/LostForm";
import { MatchCard } from "@/components/campus/MatchCard";
import { NotificationsBell } from "@/components/campus/NotificationsBell";
import { RecentlyReturned } from "@/components/campus/RecentlyReturned";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useClientId } from "@/hooks/use-client-id";
import { BASELINE_CAMPUS_STATS, displayCampusStats } from "@/lib/campus";
import { agentLogsQuery, foundItemsQuery, myCasesQuery, statsQuery } from "@/lib/campus.queries";
import { useSimulatedLogs, useSimulatedStats } from "@/lib/session-feed";

const AgentFeed = lazy(() =>
  import("@/components/campus/AgentFeed").then((m) => ({ default: m.AgentFeed })),
);
const FoundForm = lazy(() =>
  import("@/components/campus/FoundForm").then((m) => ({ default: m.FoundForm })),
);
const JudgeWalkthrough = lazy(() =>
  import("@/components/campus/JudgeWalkthrough").then((m) => ({ default: m.JudgeWalkthrough })),
);
const VerifyDialog = lazy(() =>
  import("@/components/campus/VerifyDialog").then((m) => ({ default: m.VerifyDialog })),
);

const SITE_URL = "https://hackathon-bbbb.vercel.app/";
const TITLE = "FindLink — AI Lost & Found";
const DESCRIPTION =
  "Report a lost or found item on campus. Four AI agents match it, verify the real owner with secret questions and arrange a safe handover.";

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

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
      { property: "og:url", content: SITE_URL },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: SITE_URL }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "FindLink",
          url: SITE_URL,
          applicationCategory: "UtilitiesApplication",
          operatingSystem: "Any",
          description: DESCRIPTION,
        }),
      },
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
    <main className="p-6 text-center text-sm text-muted-foreground">Page not found.</main>
  ),
});

function IndexErrorFallback({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm text-muted-foreground">FindLink hit a temporary connection hiccup.</p>
      <Button
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </main>
  );
}

function Index() {
  const clientId = useClientId();
  const isDesktop = useIsDesktop();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: items } = useSuspenseQuery(foundItemsQuery);
  const { data: stats } = useSuspenseQuery(statsQuery);
  const { data: serverLogs } = useSuspenseQuery(agentLogsQuery);
  const simLogs = useSimulatedLogs();
  const simStats = useSimulatedStats();
  const logs = useMemo(() => [...serverLogs, ...simLogs], [serverLogs, simLogs]);
  const cases = useQuery({ ...myCasesQuery(clientId ?? ""), enabled: clientId !== null });
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [tab, setTab] = useState("lost");
  const [feedOpen, setFeedOpen] = useState(false);
  const [feedScope, setFeedScope] = useState<"all" | "mine">("all");
  const [activeSample, setActiveSample] = useState<{ label: string; needle: string } | null>(null);
  const [judgeOpen, setJudgeOpen] = useState(false);
  const [judgeRunId, setJudgeRunId] = useState(0);

  const shownStats = displayCampusStats(stats, simStats);

  const matches = cases.data?.matches ?? [];
  const notes = cases.data?.notifications ?? [];
  const verifying = matches.find((m) => m.matchId === verifyId);
  const lastLog = logs[logs.length - 1];
  const activeAgent = lastLog?.status === "running" ? lastLog.agent : null;

  function setFilter(key: "q" | "place" | "type", value: string) {
    void navigate({
      to: ".",
      replace: true,
      resetScroll: false,
      search: (prev) => {
        const next = { ...prev };
        delete next[key];
        return value && value !== "all" ? { ...next, [key]: value } : next;
      },
    });
  }

  return (
    <div className="min-h-screen">
      <CursorLight />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to main content
      </a>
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
          <nav
            aria-label="Primary navigation"
            className="flex shrink-0 items-center gap-1.5 sm:gap-2"
          >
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
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto grid max-w-7xl gap-5 px-4 pb-24 pt-3.5 focus:outline-none sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:py-4"
      >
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
                    setFeedScope("mine");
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
                {
                  label: "Waiting for owner",
                  value: shownStats.waiting,
                  sub: "Live open items",
                },
                {
                  label: "Returned",
                  value: shownStats.returned,
                  sub:
                    stats.returned + simStats.returned > 0
                      ? `${BASELINE_CAMPUS_STATS.returned} seeded · +${stats.returned + simStats.returned} active`
                      : `Includes ${BASELINE_CAMPUS_STATS.returned} seeded`,
                },
                {
                  label: "Matches found",
                  value: shownStats.matches,
                  sub:
                    stats.matches + simStats.matches > 0
                      ? `${BASELINE_CAMPUS_STATS.matches} seeded · +${stats.matches + simStats.matches} active`
                      : `Includes ${BASELINE_CAMPUS_STATS.matches} seeded`,
                },
                {
                  label: "Suspicious claims blocked",
                  value: shownStats.blocked,
                  sub:
                    stats.blocked + simStats.blocked > 0
                      ? `${BASELINE_CAMPUS_STATS.blocked} seeded · +${stats.blocked + simStats.blocked} active`
                      : `Includes ${BASELINE_CAMPUS_STATS.blocked} seeded`,
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="flex flex-col rounded-xl border border-border bg-card px-3 py-2 shadow-card"
                >
                  <dt className="order-2 text-xs text-muted-foreground">
                    <span>{s.label}</span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">{s.sub}</span>
                  </dt>
                  <dd
                    className={`order-1 font-display text-xl font-bold ${
                      s.value === 0 ? "text-muted-foreground" : "text-primary"
                    }`}
                  >
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {judgeOpen && (
            <Suspense fallback={null}>
              <JudgeWalkthrough
                open={judgeOpen}
                runId={judgeRunId}
                onClose={() => setJudgeOpen(false)}
              />
            </Suspense>
          )}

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
                <Suspense fallback={<p className="text-sm text-muted-foreground">Loading form…</p>}>
                  <FoundForm clientId={clientId} />
                </Suspense>
              </div>
            </TabsContent>
          </Tabs>

          <FoundBrowser
            items={items}
            q={search.q ?? ""}
            place={search.place}
            type={search.type}
            onFilter={setFilter}
            highlightSample={activeSample}
          />
          <RecentlyReturned items={items} />
        </div>

        <div className="hidden lg:sticky lg:top-[5.25rem] lg:block lg:min-h-[32rem] lg:self-start">
          {isDesktop && (
            <Suspense fallback={null}>
              <AgentFeed
                clientId={clientId}
                scope={feedScope}
                onScopeChange={setFeedScope}
                onReset={() => {
                  setActiveSample(null);
                  setJudgeOpen(false);
                  setFeedScope("all");
                }}
              />
            </Suspense>
          )}
        </div>
      </main>

      {!feedOpen && (
        <button
          type="button"
          onClick={() => setFeedOpen(true)}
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
          {feedOpen && (
            <Suspense fallback={null}>
              <AgentFeed
                clientId={clientId}
                inDrawer
                scope={feedScope}
                onScopeChange={setFeedScope}
                onReset={() => {
                  setActiveSample(null);
                  setJudgeOpen(false);
                  setFeedScope("all");
                }}
              />
            </Suspense>
          )}
        </DialogContent>
      </Dialog>

      {verifying && clientId && (
        <Suspense fallback={null}>
          <VerifyDialog
            key={verifying.matchId}
            match={verifying}
            clientId={clientId}
            onClose={() => setVerifyId(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
