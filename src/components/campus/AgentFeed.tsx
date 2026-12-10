import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  Eye,
  Handshake,
  Radar,
  RotateCcw,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { resetMyDemo } from "@/lib/campus.functions";
import { agentLogsQuery } from "@/lib/campus.queries";
import {
  resetSessionFeedTracker,
  useSessionLogIds,
  useSimulatedLogs,
  useTrackAgentAction,
} from "@/lib/session-feed";
import { cn } from "@/lib/utils";

const AGENTS: { name: string; short: string; icon: LucideIcon; text: string; bg: string }[] = [
  {
    name: "Vision Agent",
    short: "Vision",
    icon: Eye,
    text: "text-agent-vision",
    bg: "bg-agent-vision",
  },
  {
    name: "Matcher Agent",
    short: "Matcher",
    icon: Radar,
    text: "text-agent-matcher",
    bg: "bg-agent-matcher",
  },
  {
    name: "Verifier Agent",
    short: "Verifier",
    icon: ShieldCheck,
    text: "text-agent-verifier",
    bg: "bg-agent-verifier",
  },
  {
    name: "Coordinator Agent",
    short: "Coordinate",
    icon: Handshake,
    text: "text-agent-coordinator",
    bg: "bg-agent-coordinator",
  },
];

const STATUS: Record<string, { label: string; cls: string }> = {
  running: { label: "RUNNING", cls: "border-feed-border text-feed-muted" },
  success: { label: "DONE", cls: "border-agent-coordinator/50 text-agent-coordinator" },
  warn: { label: "NOTE", cls: "border-agent-matcher/50 text-agent-matcher" },
  error: { label: "BLOCKED", cls: "border-agent-verifier/60 text-agent-verifier" },
};

function LogTime({ iso, hydrated }: { iso: string; hydrated: boolean }) {
  return (
    <span className="shrink-0 text-[11px] tabular-nums text-feed-muted">
      {hydrated ? new Date(iso).toLocaleTimeString([], { hour12: false }) : ""}
    </span>
  );
}

export function AgentFeed({
  clientId,
  inDrawer = false,
  className,
  scope: controlledScope,
  onScopeChange,
  onReset,
}: {
  clientId: string | null;
  inDrawer?: boolean;
  className?: string;
  scope?: "all" | "mine";
  onScopeChange?: (scope: "all" | "mine") => void;
  onReset?: () => void;
}) {
  const qc = useQueryClient();
  const reset = useServerFn(resetMyDemo);
  const track = useTrackAgentAction();
  const resetting = useMutation({
    mutationFn: (data: Parameters<typeof reset>[0]) => track(() => reset(data)),
    onSuccess: (res) => {
      if (!res.ok) return void toast.error(res.error);
      resetSessionFeedTracker();
      try {
        window.localStorage.removeItem("findlink-last-zone");
      } catch {
        /* storage unavailable */
      }
      onReset?.();
      toast.success("Demo reset. Your reports and alerts were cleared.");
      for (const key of ["my-cases", "found-items", "stats"])
        void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: () => toast.error("Could not reset the demo. Please try again."),
  });
  const { data: serverLogs } = useSuspenseQuery(agentLogsQuery);
  const simLogs = useSimulatedLogs();
  const logs = useMemo(() => [...serverLogs, ...simLogs], [serverLogs, simLogs]);
  const sessionIds = useSessionLogIds(logs);
  const [internalScope, setInternalScope] = useState<"all" | "mine">("all");
  const [showAll, setShowAll] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const scope = controlledScope ?? internalScope;
  const setScope = onScopeChange ?? setInternalScope;
  const visibleLogs = useMemo(() => {
    const filtered = scope === "mine" ? logs.filter((l) => sessionIds.has(l.id)) : logs;
    return showAll ? filtered : filtered.slice(-30);
  }, [logs, scope, sessionIds, showAll]);
  const totalFilteredCount =
    scope === "mine" ? logs.filter((l) => sessionIds.has(l.id)).length : logs.length;
  const scroller = useRef<HTMLDivElement>(null);
  const last = logs[logs.length - 1];
  const activeAgent = last?.status === "running" ? last.agent : null;

  useEffect(() => setHydrated(true), []);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [visibleLogs.length]);

  return (
    <aside
      data-tour="feed"
      aria-label="Admin live agent feed"
      className={cn(
        "flex h-[32rem] flex-col overflow-hidden rounded-2xl border border-feed-border bg-feed text-feed-foreground shadow-card lg:h-[calc(100vh-7rem)]",
        inDrawer && "h-full rounded-none border-0 shadow-none lg:h-full",
        className,
      )}
    >
      <div className="border-b border-feed-border px-4 py-3">
        <div className={cn("flex items-center justify-between gap-2", inDrawer && "pr-9")}>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="size-4 text-agent-coordinator" aria-hidden />
            Admin · Live Agent Feed
          </h2>
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-feed-muted">
            <span className="size-1.5 animate-pulse rounded-full bg-agent-coordinator" />
            live
            <button
              type="button"
              data-tour="reset"
              disabled={!clientId || resetting.isPending}
              onClick={() => clientId && resetting.mutate({ data: { clientId } })}
              className="ml-2 flex min-h-8 items-center gap-1 rounded border border-feed-border px-2 py-1 normal-case tracking-normal text-feed-foreground transition-colors hover:bg-feed-foreground/10 disabled:opacity-50"
            >
              <RotateCcw
                className={cn("size-3", resetting.isPending && "animate-spin")}
                aria-hidden
              />
              Reset my demo
            </button>
          </span>
        </div>
        <ol className="mt-3 grid grid-cols-4 gap-1.5">
          {AGENTS.map((a, i) => {
            const active = activeAgent === a.name;
            return (
              <li
                key={a.name}
                className={cn(
                  "rounded-lg border px-1 py-1.5 text-center transition-colors",
                  active ? "border-feed-foreground/40 bg-feed-foreground/10" : "border-feed-border",
                )}
              >
                <a.icon
                  className={cn("mx-auto size-4", a.text, active && "animate-pulse")}
                  aria-hidden
                />
                <p className="mt-1 whitespace-nowrap font-mono text-[9.5px] tracking-tight text-feed-muted">
                  {i + 1}. {a.short}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="border-b border-feed-border px-4 py-2 text-[11px] leading-relaxed text-feed-muted">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-feed-border px-1 py-px font-mono text-[9px] uppercase tracking-wider text-feed-foreground">
              Sample activity
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-session/40 bg-session/15 px-1.5 py-px font-mono text-[9px] uppercase tracking-wider text-session">
              <span className="size-1.5 rounded-full bg-session" aria-hidden />
              Your session
            </span>
          </div>
          <div
            role="group"
            aria-label="Filter agent feed"
            className="inline-flex rounded-full border border-feed-border bg-background/50 p-0.5 font-mono text-[10px]"
          >
            <button
              type="button"
              aria-pressed={scope === "mine"}
              onClick={() => setScope("mine")}
              className={cn(
                "min-h-7 rounded-full px-2.5 py-1 transition-colors",
                scope === "mine"
                  ? "bg-session/20 font-semibold text-session"
                  : "text-feed-muted hover:text-feed-foreground",
              )}
            >
              My Run ({logs.filter((l) => sessionIds.has(l.id)).length})
            </button>
            <button
              type="button"
              aria-pressed={scope === "all"}
              onClick={() => setScope("all")}
              className={cn(
                "min-h-7 rounded-full px-2.5 py-1 transition-colors",
                scope === "all"
                  ? "bg-feed-foreground/15 font-semibold text-feed-foreground"
                  : "text-feed-muted hover:text-feed-foreground",
              )}
            >
              All Demo Activity
            </button>
          </div>
        </div>
        Anonymised agent steps from everyone trying the demo. Steps from your actions here are
        highlighted in blue.
      </div>

      <div
        ref={scroller}
        role="log"
        aria-live="polite"
        aria-label="Live agent activity"
        tabIndex={0}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3"
      >
        {totalFilteredCount > visibleLogs.length && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="min-h-8 w-full rounded-lg border border-feed-border bg-background/40 px-2.5 py-1 font-mono text-xs text-feed-muted transition-colors hover:text-feed-foreground"
          >
            Show {totalFilteredCount - visibleLogs.length} older entries
          </button>
        )}
        {visibleLogs.length === 0 ? (
          <p className="font-mono text-xs leading-relaxed text-feed-muted">
            {scope === "mine"
              ? "No steps in your current session yet. Submit a report or verify a match to watch your pipeline run live."
              : "Agents are idle. Report a lost or found item and watch them collaborate here, step by step."}
          </p>
        ) : (
          visibleLogs.map((l) => {
            const agent = AGENTS.find((a) => a.name === l.agent);
            const st = STATUS[l.status] ?? STATUS["success"];
            const mine = sessionIds.has(l.id);
            const simulated = l.id < 0;
            return (
              <div
                key={l.id}
                className={cn(
                  "animate-feed-in font-mono text-xs leading-relaxed",
                  mine && "rounded-r-lg border-l-2 border-session bg-session/10 px-2.5 py-1.5",
                )}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={cn("size-1.5 shrink-0 rounded-full", agent?.bg ?? "bg-feed-muted")}
                  />
                  <span className={cn("font-medium", agent?.text ?? "text-feed-foreground")}>
                    [{l.agent}]
                  </span>
                  {mine && (
                    <span className="rounded border border-session/40 bg-session/20 px-1 py-px text-[10px] font-semibold tracking-wider text-session">
                      YOU
                    </span>
                  )}
                  {simulated && (
                    <span className="rounded border border-primary/40 bg-primary/15 px-1 py-px text-[10px] font-semibold tracking-wider text-primary-glow">
                      SIMULATED
                    </span>
                  )}
                  <LogTime iso={l.createdAt} hydrated={hydrated} />
                  <span
                    className={cn(
                      "ml-auto shrink-0 rounded border px-1 py-px text-[10px] tracking-wider",
                      st?.cls,
                    )}
                  >
                    {st?.label}
                  </span>
                </div>
                <p className="mt-0.5 pl-3.5 text-feed-foreground/90">{l.message}</p>
              </div>
            );
          })
        )}
        {activeAgent && (
          <p
            className="flex items-center gap-1.5 pl-3.5 font-mono text-[11px] text-feed-muted"
            aria-hidden
          >
            <span className="size-1 animate-bounce rounded-full bg-feed-muted" />
            <span className="size-1 animate-bounce rounded-full bg-feed-muted [animation-delay:120ms]" />
            <span className="size-1 animate-bounce rounded-full bg-feed-muted [animation-delay:240ms]" />
            {activeAgent} is working
          </p>
        )}
      </div>
    </aside>
  );
}
