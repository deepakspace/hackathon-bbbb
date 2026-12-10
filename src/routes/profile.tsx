import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Pencil, Save, UserRound, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CursorLight } from "@/components/campus/CursorLight";
import { BrandLogo } from "@/components/campus/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useVisitorProfile } from "@/hooks/use-visitor-profile";
import { EMPTY_PROFILE, profileSchema } from "@/lib/visitor-profile";

const TITLE = "Your Profile — FindLink";
const DESCRIPTION = "Manage your FindLink name and contact details for lost and found reports.";
export const Route = createFileRoute("/profile")({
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
  component: Profile,
});

function Profile() {
  const { profile, ready, saveProfile } = useVisitorProfile();
  const [draft, setDraft] = useState(EMPTY_PROFILE);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<boolean | null>(null);
  const showForm = editing ?? !(profile.name || profile.email || profile.phone);
  useEffect(() => {
    if (ready) setDraft(profile);
  }, [ready, profile]);
  const initials = profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
  function submit(event: FormEvent) {
    event.preventDefault();
    const result = profileSchema.safeParse(draft);
    if (!result.success) {
      toast.error("Please enter a valid email address.");
      return;
    }
    try {
      saveProfile(result.data);
      setSaved(true);
      setEditing(false);
    } catch {
      toast.error(
        "Your browser could not save these details. Please allow browser storage and try again.",
      );
    }
  }
  return (
    <div className="min-h-screen">
      <CursorLight />
      <header className="border-b border-border bg-card/60">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:flex sm:justify-between sm:px-6">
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
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <p className="text-xs font-semibold text-primary-glow">PERSONAL DETAILS</p>
        <h1 className="mt-2 text-3xl font-bold">Your profile</h1>
        <div className="mt-6 grid gap-6 md:mt-8 md:grid-cols-[16rem_minmax(0,1fr)] md:gap-8">
          <aside className="min-w-0 border-b border-primary/25 pb-5 md:border-b-0 md:border-r md:pr-8">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 md:flex md:flex-col md:items-start">
              <div className="min-w-0 md:order-2">
                <h2 className="break-words text-xl font-semibold">
                  {profile.name || "Campus visitor"}
                </h2>
                <p className="mt-2 break-words text-sm text-muted-foreground">
                  {profile.email || profile.phone || "No contact details saved"}
                </p>
              </div>
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/15 font-display text-xl font-bold text-primary-glow md:size-20 md:text-2xl">
                {initials || <UserRound className="size-8" aria-hidden />}
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Saved on this browser only. No sign-in required.
            </p>
          </aside>
          {!ready ? (
            <p className="text-sm text-muted-foreground">Loading profile…</p>
          ) : showForm ? (
            <form onSubmit={submit} className="min-w-0 space-y-5">
              <div>
                <Label htmlFor="profile-name">Full name</Label>
                <Input
                  id="profile-name"
                  autoComplete="name"
                  maxLength={100}
                  className="mt-2 h-12 bg-card focus-visible:border-primary"
                  value={draft.name}
                  onChange={(e) => {
                    setDraft({ ...draft, name: e.target.value });
                    setSaved(false);
                  }}
                />
              </div>
              <div>
                <Label htmlFor="profile-email">Email address</Label>
                <Input
                  id="profile-email"
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoComplete="email"
                  maxLength={100}
                  className="mt-2 h-12 bg-card focus-visible:border-primary"
                  value={draft.email}
                  onChange={(e) => {
                    setDraft({ ...draft, email: e.target.value });
                    setSaved(false);
                  }}
                />
              </div>
              <div>
                <Label htmlFor="profile-phone">Phone number</Label>
                <Input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={30}
                  className="mt-2 h-12 bg-card focus-visible:border-primary"
                  value={draft.phone}
                  onChange={(e) => {
                    setDraft({ ...draft, phone: e.target.value });
                    setSaved(false);
                  }}
                />
              </div>
              <div className="grid gap-3 border-t border-border pt-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                <Button type="submit" className="h-12 w-full sm:w-auto" disabled={!ready}>
                  <Save /> Save profile
                </Button>
                {editing === true && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12 w-full sm:w-auto sm:justify-self-start"
                    onClick={() => {
                      setDraft(profile);
                      setEditing(false);
                    }}
                  >
                    <X /> Cancel
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <section aria-label="Saved profile" className="min-w-0 space-y-5">
              <dl className="divide-y divide-border">
                {[
                  { label: "Full name", value: profile.name },
                  { label: "Email address", value: profile.email },
                  { label: "Phone number", value: profile.phone },
                ].map((field) => (
                  <div key={field.label} className="py-4 first:pt-0">
                    <dt className="text-sm text-muted-foreground">{field.label}</dt>
                    <dd className="mt-2 break-words text-base font-medium">
                      {field.value || "Not added"}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="grid gap-3 border-t border-border pt-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                <Button
                  type="button"
                  className="h-12 w-full sm:w-auto"
                  onClick={() => {
                    setDraft(profile);
                    setSaved(false);
                    setEditing(true);
                  }}
                >
                  <Pencil /> Edit profile
                </Button>
                <p
                  role="status"
                  className="flex min-h-5 min-w-0 items-center justify-center gap-2 text-sm text-success sm:justify-start"
                >
                  {saved && (
                    <>
                      <Check className="size-4 shrink-0" />
                      Profile saved
                    </>
                  )}
                </p>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
