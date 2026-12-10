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

/** Relative time, filled in after mount so server and browser clocks never disagree. */
export function TimeAgo({ iso }: { iso: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const update = () => setText(formatDistanceToNow(new Date(iso), { addSuffix: true }));
    update();
    const t = window.setInterval(update, 30_000);
    return () => window.clearInterval(t);
  }, [iso]);
  return <time dateTime={iso}>{text}</time>;
}
