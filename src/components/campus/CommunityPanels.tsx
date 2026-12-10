import { Ban, Flag, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BlockedSender, ChatMessage } from "@/lib/community";

function formatCommunityTime(iso: string) {
  return new Date(iso).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Single chat bubble supporting visitor reporting and moderator actions. */
export function ChatMessageBubble({
  message,
  isModerator,
  reportCount,
  reportedByMe,
  canFlag,
  flagPending,
  moderatePending,
  onReport,
  onModerate,
}: {
  message: ChatMessage;
  isModerator: boolean;
  reportCount: number;
  reportedByMe: boolean;
  canFlag: boolean;
  flagPending: boolean;
  moderatePending: boolean;
  onReport: (id: string) => void;
  onModerate: (action: { kind: "remove" | "block"; id: string }) => void;
}) {
  return (
    <div className={`flex ${message.mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] min-w-0 rounded-2xl px-3 py-2 ${message.mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}
      >
        <p
          className={`text-xs font-semibold ${message.mine ? "text-primary-foreground" : "text-primary-glow"}`}
        >
          {message.mine ? "You" : message.name}
        </p>
        <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{message.body}</p>
        <p
          className={`mt-1 text-xs ${message.mine ? "text-primary-foreground" : "text-muted-foreground"}`}
        >
          {formatCommunityTime(message.createdAt)}
        </p>
        {!isModerator && !message.mine && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="mt-1 -ml-2 h-9 text-xs text-muted-foreground"
            disabled={!canFlag || flagPending || reportedByMe}
            onClick={() => onReport(message.id)}
          >
            <Flag /> {reportedByMe ? "Reported" : "Report"}
          </Button>
        )}
        {isModerator && reportCount > 0 && (
          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">
            <Flag className="size-3" aria-hidden /> Reported by {reportCount}
          </p>
        )}
        {isModerator && (
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={moderatePending}
              onClick={() => onModerate({ kind: "remove", id: message.id })}
            >
              <Trash2 /> Remove
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={moderatePending}
              onClick={() => {
                if (
                  window.confirm(
                    `Block ${message.mine ? "yourself" : message.name} and remove all their messages?`,
                  )
                )
                  onModerate({ kind: "block", id: message.id });
              }}
            >
              <Ban /> Block sender
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Moderator sign-in and blocked-senders management section for community chat. */
export function ModeratorPanel({
  passcode,
  unlockPending,
  moderatePending,
  blocked,
  blockedLoading,
  onUnlock,
  onLeave,
  onUnblock,
}: {
  passcode: string | null;
  unlockPending: boolean;
  moderatePending: boolean;
  blocked: BlockedSender[] | undefined;
  blockedLoading: boolean;
  onUnlock: (value: string) => void;
  onLeave: () => void;
  onUnblock: (id: string) => void;
}) {
  const [passcodeInput, setPasscodeInput] = useState("");
  const [modOpen, setModOpen] = useState(false);

  return (
    <section
      aria-labelledby="mod-heading"
      className="mt-6 rounded-xl border border-border bg-card p-3 sm:p-4"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 id="mod-heading" className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="size-4 shrink-0 text-primary-glow" aria-hidden />
          <span className="truncate">{passcode ? "Moderator mode is on" : "Moderator"}</span>
        </h2>
        {passcode ? (
          <Button type="button" variant="outline" size="sm" onClick={onLeave}>
            Leave moderator mode
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={modOpen}
            onClick={() => setModOpen((v) => !v)}
          >
            Moderator sign-in
          </Button>
        )}
      </div>
      {!passcode && modOpen && (
        <form
          className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (passcodeInput) onUnlock(passcodeInput);
          }}
        >
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="mod-passcode">Moderator passcode</Label>
            <Input
              id="mod-passcode"
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              autoComplete="off"
              className="h-11"
            />
          </div>
          <Button type="submit" className="h-11" disabled={!passcodeInput || unlockPending}>
            Unlock
          </Button>
        </form>
      )}
      {passcode && (
        <div className="mt-3">
          <p className="text-sm text-muted-foreground">
            Use Remove or Block sender on any message above. Messages that visitors reported are
            marked. Blocking also removes everything that person posted.
          </p>
          <h3 className="mt-4 text-sm font-semibold">Blocked senders</h3>
          {blocked && blocked.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {blocked.map((b) => (
                <li
                  key={b.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-muted px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{b.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Blocked {formatCommunityTime(b.createdAt)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={moderatePending}
                    onClick={() => onUnblock(b.id)}
                  >
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {blockedLoading ? "Loading…" : "No one is blocked."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
