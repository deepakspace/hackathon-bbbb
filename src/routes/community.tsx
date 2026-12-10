import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Ban, Flag, Send, ShieldAlert, ShieldCheck, Trash2, Users } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { BrandLogo } from "@/components/campus/BrandLogo";
import { CursorLight } from "@/components/campus/CursorLight";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useClientId } from "@/hooks/use-client-id";
import { useVisitorProfile } from "@/hooks/use-visitor-profile";
import { CHAT_MAX, CHAT_NAME_MAX, chatMessageProblem, chattingLabel } from "@/lib/community";
import {
  blockSender,
  getBlockedSenders,
  getChatMessages,
  getReportCounts,
  removeMessage,
  reportMessage,
  sendChatMessage,
  unblockSender,
  verifyModerator,
} from "@/lib/community.functions";

const TITLE = "Community chat — FindLink";
const DESCRIPTION =
  "An open chat for everyone using FindLink: ask if anyone has seen your item, share where you found something, and help each other.";

export const Route = createFileRoute("/community")({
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
  component: Community,
});

const MOD_KEY = "findlink-moderator";

function timeLabel(iso: string) {
  return new Date(iso).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Community() {
  const clientId = useClientId();
  const { profile, ready } = useVisitorProfile();
  const load = useServerFn(getChatMessages);
  const send = useServerFn(sendChatMessage);
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ready) setName((n) => n || profile.name.slice(0, CHAT_NAME_MAX));
  }, [ready, profile]);

  const messages = useQuery({
    queryKey: ["community", clientId],
    queryFn: () => load({ data: { clientId: clientId! } }),
    enabled: !!clientId,
    refetchInterval: 3000,
  });
  const list = messages.data?.messages ?? [];
  const lastId = list.at(-1)?.id;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  const mutation = useMutation({
    mutationFn: (id: string) => send({ data: { clientId: id, name, body } }),
    onSuccess: async (result) => {
      if (!result.ok) return void toast.error(result.error);
      setBody("");
      await queryClient.invalidateQueries({ queryKey: ["community"] });
    },
    onError: () => toast.error("We could not send your message. Please try again."),
  });

  // Moderator mode: the passcode is kept for this browser tab only and checked by the server on every action.
  const verify = useServerFn(verifyModerator);
  const remove = useServerFn(removeMessage);
  const block = useServerFn(blockSender);
  const unblock = useServerFn(unblockSender);
  const loadBlocked = useServerFn(getBlockedSenders);
  const [passcode, setPasscode] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [modOpen, setModOpen] = useState(false);

  useEffect(() => {
    try {
      setPasscode(window.sessionStorage.getItem(MOD_KEY));
    } catch {
      setPasscode(null);
    }
  }, []);

  function leaveModerator() {
    try {
      window.sessionStorage.removeItem(MOD_KEY);
    } catch {
      /* storage unavailable */
    }
    setPasscode(null);
  }

  const unlock = useMutation({
    mutationFn: (value: string) => verify({ data: { passcode: value } }),
    onSuccess: (result, value) => {
      if (!result.ok) return void toast.error(result.error);
      try {
        window.sessionStorage.setItem(MOD_KEY, value);
      } catch {
        /* storage unavailable */
      }
      setPasscode(value);
      setPasscodeInput("");
      setModOpen(false);
    },
    onError: () => toast.error("That did not work. Please try again."),
  });

  const blocked = useQuery({
    queryKey: ["community-blocked", passcode],
    queryFn: () => loadBlocked({ data: { passcode: passcode! } }),
    enabled: !!passcode,
  });

  const loadReports = useServerFn(getReportCounts);
  const reports = useQuery({
    queryKey: ["community-reports", passcode],
    queryFn: () => loadReports({ data: { passcode: passcode! } }),
    enabled: !!passcode,
    refetchInterval: 10000,
  });

  // Reporting: any visitor can flag someone else's message for the moderator.
  const report = useServerFn(reportMessage);
  const [reported, setReported] = useState<string[]>([]);
  const flag = useMutation({
    mutationFn: (id: string) => report({ data: { clientId: clientId!, id } }),
    onSuccess: (result, id) => {
      if (!result.ok) return void toast.error(result.error);
      setReported((r) => [...r, id]);
      toast.success("Thanks. A moderator will review this message.");
    },
    onError: () => toast.error("That did not work. Please try again."),
  });

  const moderate = useMutation({
    mutationFn: (action: { kind: "remove" | "block" | "unblock"; id: string }) => {
      const data = { passcode: passcode!, id: action.id };
      return action.kind === "remove"
        ? remove({ data })
        : action.kind === "block"
          ? block({ data })
          : unblock({ data });
    },
    onSuccess: async (result, action) => {
      if (!result.ok) return void toast.error(result.error);
      toast.success(
        action.kind === "remove"
          ? "Message removed."
          : action.kind === "block"
            ? "Sender blocked and their messages removed."
            : "Sender unblocked.",
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["community"] }),
        queryClient.invalidateQueries({ queryKey: ["community-blocked"] }),
        queryClient.invalidateQueries({ queryKey: ["community-reports"] }),
      ]);
    },
    onError: () => toast.error("That did not work. Please try again."),
  });

  const problem = chatMessageProblem(body);
  const tooLong = body.trim().length > CHAT_MAX;

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (problem || !clientId || mutation.isPending) return;
    mutation.mutate(clientId);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="min-h-screen">
      <CursorLight />
      <header className="border-b border-border bg-card/60">
        <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:flex sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo />
            <span className="truncate font-display text-lg font-bold">FindLink</span>
          </div>
          <Button asChild variant="outline" size="icon" className="size-11 shrink-0">
            <Link to="/" aria-label="Back to lost and found" title="Back to lost and found">
              <ArrowLeft />
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <p className="text-xs font-semibold text-primary-glow">COMMUNITY</p>
        <h1 className="mt-2 text-3xl font-bold">Community chat</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          One open chat for everyone. Ask if anyone has seen your item, or tell people where you
          found something.
        </p>

        <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl border border-primary/30 bg-primary/10 p-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-primary-glow" aria-hidden />
          <p className="min-w-0 text-sm text-muted-foreground">
            Everyone can read this chat. Do not post phone numbers, or the hidden details that prove
            an item is yours.
          </p>
        </div>

        <section
          aria-label="Messages"
          className="mt-4 overflow-hidden rounded-xl border border-border bg-card"
        >
          <p className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground sm:px-4">
            <Users className="size-3.5 shrink-0" aria-hidden />
            {messages.data ? chattingLabel(messages.data.chatting) : "Loading…"}
          </p>
          <div
            ref={listRef}
            role="log"
            aria-live="polite"
            aria-label="Chat messages"
            tabIndex={0}
            className="h-[50vh] min-h-64 space-y-3 overflow-y-auto p-3 sm:p-4"
          >
            {!clientId || messages.isPending ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Loading messages…</p>
            ) : messages.isError ? (
              <p className="py-10 text-center text-sm text-destructive">
                Messages could not be loaded. Retrying…
              </p>
            ) : list.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No messages yet. Say hello and start the conversation.
              </p>
            ) : (
              list.map((m) => (
                <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] min-w-0 rounded-2xl px-3 py-2 ${m.mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}
                  >
                    <p
                      className={`text-xs font-semibold ${m.mine ? "opacity-80" : "text-primary-glow"}`}
                    >
                      {m.mine ? "You" : m.name}
                    </p>
                    <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{m.body}</p>
                    <p
                      className={`mt-1 text-[11px] ${m.mine ? "opacity-70" : "text-muted-foreground"}`}
                    >
                      {timeLabel(m.createdAt)}
                    </p>
                    {!passcode && !m.mine && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="mt-1 -ml-2 h-9 text-xs text-muted-foreground"
                        disabled={!clientId || flag.isPending || reported.includes(m.id)}
                        onClick={() => flag.mutate(m.id)}
                      >
                        <Flag /> {reported.includes(m.id) ? "Reported" : "Report"}
                      </Button>
                    )}
                    {passcode && (reports.data?.[m.id] ?? 0) > 0 && (
                      <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                        <Flag className="size-3" aria-hidden /> Reported by {reports.data?.[m.id]}
                      </p>
                    )}
                    {passcode && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={moderate.isPending}
                          onClick={() => moderate.mutate({ kind: "remove", id: m.id })}
                        >
                          <Trash2 /> Remove
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={moderate.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Block ${m.mine ? "yourself" : m.name} and remove all their messages?`,
                              )
                            )
                              moderate.mutate({ kind: "block", id: m.id });
                          }}
                        >
                          <Ban /> Block sender
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={submit} className="space-y-3 border-t border-border p-3 sm:p-4">
            <div className="space-y-1.5">
              <Label htmlFor="chat-name">Your name (optional)</Label>
              <Input
                id="chat-name"
                value={name}
                maxLength={CHAT_NAME_MAX}
                onChange={(e) => setName(e.target.value)}
                placeholder="Guest"
                autoComplete="nickname"
                className="h-11"
              />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="chat-body">Message</Label>
                <Textarea
                  id="chat-body"
                  value={body}
                  rows={2}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder="Write a message to everyone"
                  aria-invalid={tooLong}
                  aria-describedby="chat-count"
                />
              </div>
              <Button
                type="submit"
                size="icon"
                className="size-11 shrink-0"
                disabled={!!problem || !clientId || mutation.isPending}
                aria-label="Send message"
              >
                <Send />
              </Button>
            </div>
            <p
              id="chat-count"
              className={`text-xs ${tooLong ? "text-destructive" : "text-muted-foreground"}`}
            >
              {tooLong
                ? `Please keep it under ${CHAT_MAX} characters.`
                : `${body.trim().length}/${CHAT_MAX}`}
            </p>
          </form>
        </section>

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
              <Button type="button" variant="outline" size="sm" onClick={leaveModerator}>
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
                if (passcodeInput) unlock.mutate(passcodeInput);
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
              <Button type="submit" className="h-11" disabled={!passcodeInput || unlock.isPending}>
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
              {blocked.data && blocked.data.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {blocked.data.map((b) => (
                    <li
                      key={b.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-muted px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{b.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Blocked {timeLabel(b.createdAt)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={moderate.isPending}
                        onClick={() => moderate.mutate({ kind: "unblock", id: b.id })}
                      >
                        Unblock
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  {blocked.isPending ? "Loading…" : "No one is blocked."}
                </p>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
