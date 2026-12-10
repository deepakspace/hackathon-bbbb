import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, SendHorizontal, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MAX_VERIFY_ATTEMPTS, type Handover, type MatchView } from "@/lib/campus";
import { answerVerification, beginVerification } from "@/lib/campus.functions";
import { getDeviceFingerprint } from "@/lib/fingerprint";
import { useTrackAgentAction } from "@/lib/session-feed";
import { cn } from "@/lib/utils";
import { OwnershipProof } from "./OwnershipProof";

type Msg = { from: "agent" | "you"; text: string; tone?: "good" | "bad" };
type Phase = "loading" | "asking" | "grading" | "retry" | "verified" | "closed";

export function VerifyDialog({
  match,
  clientId,
  onClose,
}: {
  match: MatchView;
  clientId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const begin = useServerFn(beginVerification);
  const answer = useServerFn(answerVerification);
  const track = useTrackAgentAction();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [draft, setDraft] = useState("");
  const [attemptsLeft, setAttemptsLeft] = useState(match.attemptsLeft);
  const [proof, setProof] = useState<string[]>([]);
  const [proofBusy, setProofBusy] = useState(false);
  const [result, setResult] = useState<{ handover: Handover; photoUrl: string | null } | null>(
    null,
  );
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const say = (m: Msg) => setMsgs((prev) => [...prev, m]);

  const start = useMutation({
    mutationFn: (data: Parameters<typeof begin>[0]) => track(() => begin(data)),
    onSuccess: (res) => {
      if (!res.ok) {
        say({ from: "agent", text: res.error, tone: "bad" });
        setPhase("closed");
        return;
      }
      if (res.data.status !== "pending" || res.data.attemptsLeft <= 0) {
        say({ from: "agent", text: "This match is no longer open for verification.", tone: "bad" });
        setPhase("closed");
        return;
      }
      setQuestions(res.data.questions);
      setAttemptsLeft(res.data.attemptsLeft);
      say({
        from: "agent",
        text: `I'm the Verifier Agent. Before I unlock this item I need to be sure it's yours. I'll ask 2 questions about details only the owner would know. You have ${res.data.attemptsLeft} attempt(s).`,
      });
      say({ from: "agent", text: `Question 1 of 2: ${res.data.questions[0] ?? ""}` });
      setPhase("asking");
    },
    onError: () => {
      say({
        from: "agent",
        text: "I couldn't start the check. Please close this and try again.",
        tone: "bad",
      });
      setPhase("closed");
    },
  });

  const grade = useMutation({
    mutationFn: (data: Parameters<typeof answer>[0]) => track(() => answer(data)),
    onSuccess: (res) => {
      if (!res.ok) {
        say({ from: "agent", text: res.error, tone: "bad" });
        setPhase("closed");
        return;
      }
      void qc.invalidateQueries({ queryKey: ["my-cases"] });
      void qc.invalidateQueries({ queryKey: ["found-items"] });
      void qc.invalidateQueries({ queryKey: ["stats"] });
      setAttemptsLeft(res.data.attemptsLeft);
      if (res.data.proofReview) say({ from: "agent", text: res.data.proofReview });
      if (res.data.verdict === "verified" && res.data.handover) {
        say({
          from: "agent",
          text: `Verified ✓ Semantic match: ${res.data.confidence}%. Both answers match the sealed details — the item is unlocked for you.`,
          tone: "good",
        });
        say({
          from: "agent",
          text: `Coordinator Agent here: meet at ${res.data.handover.spot}, ${res.data.handover.timeText}. ${res.data.handover.instructions}${res.data.handover.pin ? ` Handover PIN: ${res.data.handover.pin}.` : ""}`,
          tone: "good",
        });
        setResult({ handover: res.data.handover, photoUrl: res.data.photoUrl });
        setPhase("verified");
        return;
      }
      if (res.data.attemptsLeft > 0) {
        say({
          from: "agent",
          text: `Rejected ✗ (Semantic match: ${res.data.confidence}%). Those answers don't match what I see on the item. Your report is still saved and you have ${res.data.attemptsLeft} attempt(s) left — take a moment to recall the detail, then try again.`,
          tone: "bad",
        });
        setPhase("retry");
      } else {
        say({
          from: "agent",
          text: `Rejected ✗ (Semantic match: ${res.data.confidence}%). This match is now routed to Campus Security Desk review to prevent fraud. Bring your Student ID & Case Ref ${match.matchId.slice(0, 8).toUpperCase()} to the Security Office (Main Gate).`,
          tone: "bad",
        });
        setPhase("closed");
      }
    },
    onError: () => {
      say({ from: "agent", text: "I couldn't grade that. Please try again.", tone: "bad" });
      setPhase("retry");
    },
  });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start.mutate({
      data: { clientId, matchId: match.matchId, deviceHash: getDeviceFingerprint() },
    });
  }, [start, clientId, match.matchId]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs.length, phase]);

  function onSend(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || phase !== "asking" || proofBusy) return;
    setDraft("");
    say({ from: "you", text });
    const next = [...answers, text];
    setAnswers(next);
    if (next.length < questions.length) {
      say({
        from: "agent",
        text: `Question ${next.length + 1} of ${questions.length}: ${questions[next.length] ?? ""}`,
      });
      return;
    }
    setPhase("grading");
    grade.mutate({
      data: {
        clientId,
        matchId: match.matchId,
        answers: next,
        proof,
        deviceHash: getDeviceFingerprint(),
        localTime: new Date().toLocaleString("en-IN", {
          weekday: "long",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }),
      },
    });
  }

  function retry() {
    setAnswers([]);
    say({ from: "agent", text: `Let's try again. Question 1 of 2: ${questions[0] ?? ""}` });
    setPhase("asking");
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[85dvh] max-h-[48rem] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-border p-5 text-left">
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" aria-hidden /> Ownership verification
          </DialogTitle>
          <DialogDescription>
            {match.item.title} · {match.confidence}% match. Answers are checked privately and never
            shown to anyone.
          </DialogDescription>
          {phase !== "verified" && (
            <p role="status" className="text-xs font-medium text-muted-foreground">
              Attempts left:{" "}
              <span className={attemptsLeft <= 1 ? "text-destructive" : "text-foreground"}>
                {attemptsLeft} of {MAX_VERIFY_ATTEMPTS}
              </span>
              {attemptsLeft <= 1 && attemptsLeft > 0
                ? " · Forgot a detail? The help desk can review your claim in person."
                : ""}
            </p>
          )}
        </DialogHeader>

        <div
          className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5"
          role="log"
          aria-live="polite"
          aria-label="Verification conversation"
          tabIndex={0}
        >
          {msgs.map((m, i) => (
            <div key={i} className={cn("flex", m.from === "you" ? "justify-end" : "justify-start")}>
              <p
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
                  m.from === "you" && "rounded-br-sm bg-primary text-primary-foreground",
                  m.from === "agent" && !m.tone && "rounded-bl-sm bg-muted",
                  m.tone === "good" && "rounded-bl-sm border border-success/30 bg-success/10",
                  m.tone === "bad" &&
                    "rounded-bl-sm border border-destructive/30 bg-destructive/10",
                )}
              >
                {m.text}
              </p>
            </div>
          ))}
          {(phase === "loading" || phase === "grading") && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {phase === "loading"
                ? "Verifier Agent is preparing the security check…"
                : "Verifier Agent is grading your answers…"}
            </p>
          )}
          {result?.photoUrl && (
            <img
              src={result.photoUrl}
              alt={`Finder's photo of ${match.item.title}`}
              className="max-h-64 w-full rounded-xl border border-border object-cover"
            />
          )}
          <div ref={end} />
        </div>

        <div className="shrink-0 border-t border-border p-4">
          {(phase === "asking" || phase === "retry" || phase === "grading") && (
            <OwnershipProof
              disabled={phase === "grading"}
              onChange={setProof}
              onBusy={setProofBusy}
            />
          )}
          {phase === "retry" ? (
            <Button className="w-full" onClick={retry}>
              Try again
            </Button>
          ) : phase === "verified" || phase === "closed" ? (
            <Button
              className="w-full"
              variant={phase === "verified" ? "default" : "secondary"}
              onClick={onClose}
            >
              {phase === "verified" ? "See handover details" : "Close"}
            </Button>
          ) : (
            <form onSubmit={onSend} className="space-y-2">
              <p className="text-[11px] text-muted-foreground">
                Natural phrasing works — e.g. &ldquo;right bud missing tip&rdquo; matches
                &ldquo;missing silicone tip on right earbud&rdquo;.
              </p>
              <div className="flex gap-2">
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type your answer…"
                  aria-label="Your answer"
                  maxLength={200}
                  disabled={phase !== "asking"}
                  autoFocus
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={phase !== "asking" || !draft.trim() || proofBusy}
                  aria-label="Send answer"
                >
                  <SendHorizontal />
                </Button>
              </div>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
