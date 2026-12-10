import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CheckCircle2, Lightbulb, MapPin, Send } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { BrandLogo } from "@/components/campus/BrandLogo";
import { CursorLight } from "@/components/campus/CursorLight";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useClientId } from "@/hooks/use-client-id";
import { useVisitorProfile } from "@/hooks/use-visitor-profile";
import { contactProblem, MAX_VERIFY_ATTEMPTS } from "@/lib/campus";
import { FEEDBACK_MAX, FEEDBACK_TOPICS, feedbackMessageProblem } from "@/lib/feedback";
import { sendFeedback } from "@/lib/feedback.functions";

const TITLE = "Help & Feedback — FindLink";
const DESCRIPTION =
  "Answers to common questions about reporting, matching and collecting items on FindLink, and a form to send us feedback.";

const FAQ = [
  {
    q: "How do I report a lost item?",
    a: "Open the home page, choose I Lost Something, then add a photo or a short description with where and when you last had it. Matches appear under Your matches.",
  },
  {
    q: "I found something. What should I do?",
    a: "Choose I Found Something and add a photo, the place and the time. The photo and any identifying details stay sealed; other visitors only see a general description.",
  },
  {
    q: "Why can't I see the photo of a found item?",
    a: "Photos and distinctive details are hidden so that only the real owner can describe them. They are shown to you after your ownership is verified.",
  },
  {
    q: "How does ownership verification work?",
    a: `You answer 2 secret questions about hidden details of the item. You have ${MAX_VERIFY_ATTEMPTS} attempts, and you can add a photo or short video as extra proof.`,
  },
  {
    q: "I used all my attempts. What now?",
    a: "Your report is still saved. Bring your student ID to the Security Office (Main Gate) help desk and they can review your claim in person.",
  },
  {
    q: "How do I collect my item?",
    a: "Once you are verified you get a meeting spot and time. After you have collected the item, tap Mark as returned on the match.",
  },
  {
    q: "Do I need an account?",
    a: "No. Your reports are tied to this browser, so use the same browser and device to come back to them.",
  },
] as const;

const TIPS = [
  `Verification asks 2 secret questions and gives you ${MAX_VERIFY_ATTEMPTS} attempts.`,
  "Out of attempts? Take your student ID to the Security Office (Main Gate) help desk.",
  "Your reports stay in this browser, so come back on the same device.",
] as const;

export const Route = createFileRoute("/help")({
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
  component: Help,
});

function Help() {
  const clientId = useClientId();
  const { profile, ready } = useVisitorProfile();
  const send = useServerFn(sendFeedback);
  const [topic, setTopic] = useState<(typeof FEEDBACK_TOPICS)[number]>("Suggestion");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [touched, setTouched] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (ready) setContact((c) => c || profile.email || profile.phone);
  }, [ready, profile]);

  const messageError = touched ? feedbackMessageProblem(message) : null;
  const contactError = contactProblem(contact);

  const mutation = useMutation({
    mutationFn: (id: string) => send({ data: { clientId: id, topic, message, contact } }),
    onSuccess: (result) => {
      if (!result.ok) return void toast.error(result.error);
      setSent(true);
      setMessage("");
      setTouched(false);
    },
    onError: () => toast.error("We could not save your message. Please try again."),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (feedbackMessageProblem(message) || contactError || !clientId) return;
    mutation.mutate(clientId);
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
        <p className="text-xs font-semibold text-primary-glow">SUPPORT</p>
        <h1 className="mt-2 text-3xl font-bold">Help &amp; feedback</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Quick answers about using FindLink, and a place to tell us what went wrong or what would
          make it better.
        </p>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <section aria-labelledby="faq-heading" className="min-w-0">
            <h2 id="faq-heading" className="text-xl font-semibold">
              Common questions
            </h2>
            <Accordion type="single" collapsible className="mt-3">
              {FAQ.map((item) => (
                <AccordionItem key={item.q} value={item.q}>
                  <AccordionTrigger className="min-h-12 text-left text-sm">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl border border-primary/30 bg-primary/10 p-4">
              <MapPin className="mt-0.5 size-5 shrink-0 text-primary-glow" aria-hidden />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">Need help in person?</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Visit the Security Office (Main Gate) help desk with your student ID.
                </p>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="feedback-heading"
            className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6"
          >
            <h2 id="feedback-heading" className="text-xl font-semibold">
              Send feedback
            </h2>
            <ul
              aria-label="Quick tips"
              className="mt-3 space-y-2 rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground"
            >
              {TIPS.map((tip) => (
                <li key={tip} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                  <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-primary-glow" aria-hidden />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
            {sent ? (
              <div role="status" className="mt-4">
                <CheckCircle2 className="size-8 text-primary-glow" aria-hidden />
                <p className="mt-3 font-semibold">Thanks, your message was saved.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  The FindLink team can now read it.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-4 h-12 w-full"
                  onClick={() => setSent(false)}
                >
                  Send another message
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="mt-4 space-y-5">
                <fieldset>
                  <legend className="text-sm font-medium">What is it about?</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {FEEDBACK_TOPICS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={topic === t}
                        onClick={() => setTopic(t)}
                        className={`min-h-11 rounded-full border px-3 text-sm transition-colors ${topic === t ? "border-primary bg-primary text-primary-foreground" : "border-border bg-muted/40 text-foreground hover:border-primary/60"}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <Label htmlFor="feedback-message">Your message</Label>
                  <Textarea
                    id="feedback-message"
                    rows={5}
                    maxLength={FEEDBACK_MAX}
                    className="mt-2 bg-background focus-visible:border-primary"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    aria-invalid={messageError !== null}
                    aria-describedby="feedback-message-note"
                    placeholder="Tell us what happened or what you would like to see"
                  />
                  <p
                    id="feedback-message-note"
                    className={`mt-1.5 text-xs ${messageError ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {messageError ?? `${message.trim().length} of ${FEEDBACK_MAX} characters`}
                  </p>
                </div>
                <div>
                  <Label htmlFor="feedback-contact">Email or phone (optional)</Label>
                  <Input
                    id="feedback-contact"
                    maxLength={120}
                    autoCapitalize="none"
                    className="mt-2 h-12 bg-background focus-visible:border-primary"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    aria-invalid={contactError !== null}
                    aria-describedby="feedback-contact-note"
                  />
                  <p
                    id="feedback-contact-note"
                    className={`mt-1.5 text-xs ${contactError ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {contactError ?? "Add this only if you would like a reply."}
                  </p>
                </div>
                <Button
                  type="submit"
                  className="h-12 w-full"
                  disabled={mutation.isPending || clientId === null}
                >
                  <Send /> {mutation.isPending ? "Sending…" : "Send feedback"}
                </Button>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
