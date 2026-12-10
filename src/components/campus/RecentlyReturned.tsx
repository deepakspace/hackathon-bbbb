import { CircleCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { PublicFoundItem } from "@/lib/campus";

export function RecentlyReturned({ items }: { items: PublicFoundItem[] }) {
  const returned = items.filter((it) => it.status === "returned").slice(0, 5);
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
          {returned.length} {returned.length === 1 ? "completed return" : "completed returns"}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Items whose verified owner confirmed collection via Desk PIN or Campus Pass.
      </p>
      {returned.length === 0 ? (
        <p className="mt-4 rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
          No items have been marked as returned yet. Verify a match and confirm collection with your
          Desk PIN to log the first return.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {returned.map((it) => (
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
        </ul>
      )}
    </section>
  );
}
