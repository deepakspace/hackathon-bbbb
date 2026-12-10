import {
  CheckCircle2,
  Eye,
  Handshake,
  KeyRound,
  Loader2,
  Play,
  Radar,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { appendSimulatedLog, clearSimulatedLogs, setSimulatedStats } from "@/lib/session-feed";
import { cn } from "@/lib/utils";

import { VerifiedHandoverPass } from "./HandoverPanel";

type Stage = {
  id: number;
  agent: "Vision Agent" | "Matcher Agent" | "Verifier Agent" | "Coordinator Agent";
  title: string;
  detail: string;
  badge: string;
  icon: typeof Eye;
  color: string;
};

const STAGES: readonly Stage[] = [
  {
    id: 1,
    agent: "Vision Agent",
    title: "Vision + PII Shield",
    detail:
      'Extracted "Black boAt earbuds case" · 0 visible marks detected · PII auto-redacted before sealing.',
    badge: "PII Protected",
    icon: Eye,
    color: "text-agent-vision",
  },
  {
    id: 2,
    agent: "Matcher Agent",
    title: "Cross-Report Matching",
    detail:
      "Compared against campus reports (Semantic 96 · Appearance 90 · Place 95 · Time 92) → 94% confidence.",
    badge: "94% Match",
    icon: Radar,
    color: "text-agent-matcher",
  },
  {
    id: 3,
    agent: "Verifier Agent",
    title: "Contextual + Fuzzy Grading",
    detail:
      'Pivoted to contextual Qs · "right bud missing tip" ≈ "missing silicone tip on right earbud" → Semantic match: 96%.',
    badge: "96% Verified",
    icon: ShieldCheck,
    color: "text-agent-verifier",
  },
  {
    id: 4,
    agent: "Coordinator Agent",
    title: "Desk Pass QR & PIN Handover",
    detail:
      "Booked Student Activity Center Desk · Issued QR Desk Pass + PIN 4829 · Handover confirmed & returned.",
    badge: "PIN 4829 · Returned",
    icon: Handshake,
    color: "text-agent-coordinator",
  },
];

export function JudgeWalkthrough({
  open,
  runId,
  onClose,
}: {
  open: boolean;
  runId: number;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
    if (!open) return;

    clearSimulatedLogs();
    setStep(1);
    setDone(false);

    const schedule = (ms: number, fn: () => void) => {
      timers.current.push(window.setTimeout(fn, ms));
    };

    appendSimulatedLog({
      agent: "Vision Agent",
      message: "[Judge Mode] Inspecting photo & stripping PII before sealing…",
      status: "running",
    });

    schedule(1800, () => {
      appendSimulatedLog({
        agent: "Vision Agent",
        message: '[Judge Mode] Extracted "Black boAt earbuds case" · 0 marks · PII auto-redacted.',
        status: "success",
      });
      appendSimulatedLog({
        agent: "Matcher Agent",
        message: "[Judge Mode] Scoring against found items across semantic, visual, place & time…",
        status: "running",
      });
      setStep(2);
      setSimulatedStats({ matches: 1 });
    });

    schedule(4200, () => {
      appendSimulatedLog({
        agent: "Matcher Agent",
        message: "[Judge Mode] 94% match found at Canteen. Handing over to Verifier.",
        status: "success",
      });
      appendSimulatedLog({
        agent: "Verifier Agent",
        message:
          '[Judge Mode] 0 marks found — pivoted to contextual Qs; grading "right bud missing tip"…',
        status: "running",
      });
      setStep(3);
    });

    schedule(6800, () => {
      appendSimulatedLog({
        agent: "Verifier Agent",
        message: "[Judge Mode] Semantic match: 96% — VERIFIED. Unlocking item for owner.",
        status: "success",
      });
      appendSimulatedLog({
        agent: "Coordinator Agent",
        message: "[Judge Mode] Issuing QR Desk Pass & PIN 4829 at Student Activity Center Desk…",
        status: "running",
      });
      setStep(4);
    });

    schedule(9000, () => {
      appendSimulatedLog({
        agent: "Coordinator Agent",
        message: "[Judge Mode] Handover PIN 4829 confirmed at Desk — item marked as returned.",
        status: "success",
      });
      setDone(true);
      setSimulatedStats({ matches: 1, returned: 1 });
    });

    return () => {
      for (const t of timers.current) window.clearTimeout(t);
      timers.current = [];
    };
  }, [open, runId, replayCount]);

  if (!open) return null;

  return (
    <section
      aria-label="Judge Mode interactive simulation"
      className="rounded-2xl border border-primary/50 bg-card p-4 shadow-card sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge className="bg-primary text-primary-foreground">Judge Mode</Badge>
          <h2 className="text-sm font-semibold sm:text-base">
            End-to-End 4-Agent Simulation {done ? "· Completed" : "· Running live…"}
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setReplayCount((c) => c + 1)}
          >
            {done ? (
              <Play className="size-3.5" aria-hidden />
            ) : (
              <RotateCcw className="size-3.5" aria-hidden />
            )}
            {done ? "Replay" : "Restart"}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8"
            aria-label="Close Judge Mode simulation"
            onClick={() => {
              clearSimulatedLogs();
              onClose();
            }}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
        {STAGES.map((s) => {
          const active = !done && step === s.id;
          const completed = done || step > s.id;
          return (
            <li
              key={s.id}
              className={cn(
                "rounded-xl border p-3 transition-colors",
                active && "border-primary bg-primary/10",
                completed && "border-success/40 bg-success/5",
                !active && !completed && "border-border bg-muted/30 opacity-60",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  {active ? (
                    <Loader2 className={cn("size-3.5 animate-spin", s.color)} aria-hidden />
                  ) : completed ? (
                    <CheckCircle2 className="size-3.5 text-success" aria-hidden />
                  ) : (
                    <s.icon className={cn("size-3.5", s.color)} aria-hidden />
                  )}
                  {s.id}. {s.title}
                </span>
                <span className="rounded-full border border-border bg-background/70 px-2 py-0.5 font-mono text-[10px]">
                  {s.badge}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{s.detail}</p>
            </li>
          );
        })}
      </ol>

      {(step === 4 || done) && (
        <div className="mt-3">
          <VerifiedHandoverPass
            passId="DEMO4829"
            itemTitle="Black boAt earbuds case"
            spot="Student Activity Center Desk"
            timeText="Today · Immediate Pickup"
            instructions="Scan this Campus Desk QR or show Desk PIN 4829 with your Student ID to confirm collection."
            pin="4829"
            finderName="Campus Finder"
          />
        </div>
      )}

      {done && (
        <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
          <KeyRound className="size-3.5 shrink-0" aria-hidden />
          <span>
            Full loop verified in ~9s with 0 API credits spent — watch every highlighted{" "}
            <strong className="font-mono">YOU</strong> step in My Run.
          </span>
        </p>
      )}
    </section>
  );
}
