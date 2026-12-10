import { Bell, Mail, MessageSquareText, Smartphone } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NotificationView } from "@/lib/campus";

import { TimeAgo } from "./bits";

const CHANNEL = {
  in_app: { icon: Smartphone, label: "In-app" },
  email: { icon: Mail, label: "Email (simulated)" },
  sms: { icon: MessageSquareText, label: "SMS (simulated)" },
} as const;

export function NotificationsBell({
  notes,
  loaded,
}: {
  notes: NotificationView[];
  loaded: boolean;
}) {
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!loaded) return;
    if (seen.current === null) {
      seen.current = new Set(notes.map((n) => n.id));
      return;
    }
    for (const n of notes) {
      if (seen.current.has(n.id)) continue;
      seen.current.add(n.id);
      if (n.channel === "in_app") toast(n.title, { description: n.body });
    }
  }, [notes, loaded]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          data-tour="bell"
          variant="outline"
          size="icon"
          className="relative size-11"
          aria-label={`Notifications (${notes.length})`}
        >
          <Bell />
          {notes.length > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">
              {notes.length > 9 ? "9+" : notes.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b border-border px-4 py-3 text-sm font-semibold">Match alerts</p>
        <div className="max-h-96 overflow-y-auto">
          {notes.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              No alerts yet. You'll be notified here when the agents find a match.
            </p>
          ) : (
            notes.map((n) => {
              const ch =
                n.channel === "email" || n.channel === "sms" ? CHANNEL[n.channel] : CHANNEL.in_app;
              return (
                <div key={n.id} className="border-b border-border px-4 py-3 last:border-0">
                  <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <ch.icon className="size-3.5" aria-hidden /> {ch.label} ·{" "}
                    <TimeAgo iso={n.createdAt} />
                  </p>
                  <p className="mt-1 text-sm font-medium">{n.title}</p>
                  <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">{n.body}</p>
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
