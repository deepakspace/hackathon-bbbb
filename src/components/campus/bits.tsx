import { formatDistanceToNow } from "date-fns";
import {
  Backpack,
  BookOpen,
  Headphones,
  IdCard,
  KeyRound,
  Laptop,
  Package,
  Smartphone,
  Wallet,
  Watch,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

const ICONS: Record<string, LucideIcon> = {
  phone: Smartphone,
  earbuds: Headphones,
  "id card": IdCard,
  watch: Watch,
  bag: Backpack,
  keys: KeyRound,
  wallet: Wallet,
  laptop: Laptop,
  book: BookOpen,
};

export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  const Icon = ICONS[category.toLowerCase()] ?? Package;
  return <Icon className={className} aria-hidden />;
}

// One shared clock timer serves every TimeAgo label on the page instead of one interval per card.
let tickCount = 0;
let sharedTimer: number | null = null;
const tickListeners = new Set<() => void>();

function subscribeTick(cb: () => void): () => void {
  tickListeners.add(cb);
  if (sharedTimer === null && typeof window !== "undefined") {
    sharedTimer = window.setInterval(() => {
      tickCount += 1;
      for (const listener of tickListeners) listener();
    }, 30_000);
  }
  return () => {
    tickListeners.delete(cb);
    if (tickListeners.size === 0 && sharedTimer !== null) {
      window.clearInterval(sharedTimer);
      sharedTimer = null;
    }
  };
}

/** Relative time, filled in after mount so server and browser clocks never disagree. */
export function TimeAgo({ iso }: { iso: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const update = () => setText(formatDistanceToNow(new Date(iso), { addSuffix: true }));
    update();
    void tickCount;
    return subscribeTick(update);
  }, [iso]);
  return <time dateTime={iso}>{text}</time>;
}
