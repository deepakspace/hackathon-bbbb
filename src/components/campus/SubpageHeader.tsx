import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { BrandLogo } from "./BrandLogo";

import { Button } from "@/components/ui/button";

export function SubpageHeader({
  maxWidth = "max-w-5xl",
}: {
  maxWidth?: "max-w-3xl" | "max-w-5xl";
}) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <header className="border-b border-border bg-card/60">
        <div
          className={`mx-auto grid ${maxWidth} grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:flex sm:justify-between sm:px-6`}
        >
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
    </>
  );
}
