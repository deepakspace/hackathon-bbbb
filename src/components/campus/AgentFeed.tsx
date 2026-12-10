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
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { resetMyDemo } from "@/lib/campus.functions";
import { agentLogsQuery } from "@/lib/campus.queries";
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
    short: "Coordinator",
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

function LogTime({ iso }: { iso: string }) {
  const [text, setText] = useState("");
  useEffect(() => setText(new Date(iso).toLocaleTimeString([], { hour12: false })), [iso]);
  return <span className="shrink-0 text-[10px] text-feed-muted">{text}</span>;
}

export function AgentFeed({ clientId }: { clientId: string | null }) {
  const qc = useQueryClient();
  const reset = useServerFn(resetMyDemo);
  const resetting = useMutation({
    mutationFn: reset,
    onSuccess: (res) => {
      if (!res.ok) return void toast.error(res.error);
      toast.success("Demo reset. Your reports and alerts were cleared.");
      for (const key of ["my-cases", "found-items", "agent-logs", "stats"])
        void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: () => toast.error("Could not reset the demo. Please try again."),
  });
  const { data: logs } = useSuspenseQuery(agentLogsQuery);
  const scroller = useRef<HTMLDivElement>(null);
  const last = logs[logs.length - 1];
  const activeAgent = last?.status === "running" ? last.agent : null;

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs.length]);

  return (
    <aside
      data-tour="feed"
      aria-label="Admin live agent feed"
      className="flex h-[32rem] flex-col overflow-hidden rounded-2xl border border-feed-border bg-feed text-feed-foreground shadow-card lg:h-[calc(100vh-7rem)]"
    >
      <div className="border-b border-feed-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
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
              className="ml-2 flex items-center gap-1 rounded border border-feed-border px-1.5 py-1 normal-case tracking-normal text-feed-foreground transition-colors hover:bg-feed-foreground/10 disabled:opacity-50"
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
                  "rounded-lg border px-1.5 py-2 text-center transition-colors",
                  active ? "border-feed-foreground/40 bg-feed-foreground/10" : "border-feed-border",
                )}
              >
                <a.icon
                  className={cn("mx-auto size-4", a.text, active && "animate-pulse")}
                  aria-hidden
                />
                <p className="mt-1 truncate font-mono text-[10px] text-feed-muted">
                  {i + 1}. {a.short}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="border-b border-feed-border px-4 py-2 text-[11px] leading-relaxed text-feed-muted">
        <span className="mr-1.5 rounded border border-feed-border px-1 py-px font-mono text-[9px] uppercase tracking-wider text-feed-foreground">
          Sample activity
        </span>
        Anonymised agent steps from everyone trying the demo, not only you. No names, contacts or
        hidden details appear here.
      </p>

      <div
        ref={scroller}
        role="log"
        aria-live="polite"
        aria-label="Live agent activity"
        tabIndex={0}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3"
      >
        {logs.length === 0 ? (
          <p className="font-mono text-xs leading-relaxed text-feed-muted">
            Agents are idle. Report a lost or found item and watch them collaborate here, step by
            step.
          </p>
        ) : (
          logs.map((l) => {
            const agent = AGENTS.find((a) => a.name === l.agent);
            const st = STATUS[l.status] ?? STATUS["success"];
            return (
              <div key={l.id} className="animate-feed-in font-mono text-xs leading-relaxed">
                <div className="flex items-center gap-2">
                  <span
                    className={cn("size-1.5 shrink-0 rounded-full", agent?.bg ?? "bg-feed-muted")}
                  />
                  <span className={cn("font-medium", agent?.text ?? "text-feed-foreground")}>
                    [{l.agent}]
                  </span>
                  <LogTime iso={l.createdAt} />
                  <span
                    className={cn(
                      "ml-auto shrink-0 rounded border px-1 py-px text-[9px] tracking-wider",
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
