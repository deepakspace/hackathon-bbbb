<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Render the shared BrandLogo in app headers and mirror its vector geometry in the favicon; keep legacy browser-storage keys unchanged when rebranding. Why: consistent branding without losing saved visitor data.

- Visitor profile details are validated and stored only in browser storage, read after hydration, and used as editable report defaults; they never establish identity or permissions. Why: preserve the no-sign-in flow without implying an authenticated account.

- Agent logic lives in `src/lib/agents/*.server.ts` (one file per agent, plus `reports`, `claims`, `records`), exported via `agents.server.ts`; `campus.functions.ts` only validates (`report-schemas.ts`) and calls it. Why: secrets and expected answers must never reach the browser bundle.
- `src/test/recovery-flow.test.ts` runs the pipelines on `fake-db.ts` with scripted model answers; extend it when a pipeline rule changes. Why: the flow has no other automatic check.
- New reports are capped per visitor per hour by `canSubmitReport`, checked before any model call. Why: ad-hoc guard on AI spend; not real rate limiting.
- Shared rules and thresholds (match threshold, attempt limit, verdict) live in `src/lib/campus.ts` and are covered by `src/test/campus-rules.test.ts`. Why: one tested source for both server and UI.
- Hidden item data (photo, distinctive marks, secret questions, finder contact) stays in `found_item_secrets`, which has no browser access; only server code using the admin client reads it, and private fields are returned only for a verified match owned by the caller's client id. Why: anti-fraud.
- There is no sign-in: visitors are identified by a random id kept in the browser (`useClientId`), and server functions scope reports, matches and alerts to it. Why: zero-friction hackathon demo.
- Agent log messages are publicly readable; never put hidden details or answers in them. Why: the feed is shown to everyone.
- Model calls use `@lovable.dev/ai-gateway` streaming with JSON-schema output, validated with zod. Why: buffered calls can outlast request timeouts.
- "Reset my demo" (`resetVisitor`) only undoes the calling visitor's own reports, submissions, alerts and claims; never add a reset that touches other visitors' data. Why: the endpoint is public.
- Found-item search and filters live in the `/` route's URL search params (`q`, `place`, `type`), all optional. Why: shareable, survives reload.
- Optional ownership proof is reviewed server-side separately from secret-answer grading; videos contribute three browser-extracted still frames and no media is persisted. Why: supplemental evidence must not bypass the two-answer ownership rule or expose private uploads.
- Sender-email status is an explicitly dated snapshot of Lovable's email-domain check, not a live verification API; update it only from a real check and never infer readiness from a domain name. Why: no supported in-app domain-status endpoint is available.
- Public found-item and agent-feed reads use fixed-column, bounded database functions via the publishable client; their base tables have no visitor grants or read policies. Why: public browsing must not allow unrestricted direct table queries or expose future columns.
- Real report-registration emails use fixed templates after saving each report, dedupe by report id, validate email contacts and bound recent recipient/visitor report volume; failures never undo registration. Why: public forms must not become arbitrary email senders or lose reports when delivery is unavailable.
- Email sending uses Lovable managed synchronous delivery with no queue or email tables; the template preview authenticates itself under `/lovable/`. Why: delivery and unsubscribe state are managed externally and preview requests must not be redirected.
- Cursor lighting uses a pointer-transparent viewport overlay with animation-frame position updates and disables itself for touch or reduced-motion preferences. Why: decorative feedback must not block controls or disrupt accessibility.

- Found items move `available` → `claimed` (ownership verified, handover pending) → `returned` (the verified owner confirms collection via `markReturned`); the Returned stat counts only `returned`, and the rule lives in `canMarkReturned`. Why: verification alone does not prove the handover happened.
- Report contacts are optional but must pass `contactProblem` (email or 7–15 digit phone) in both the form and the server validator. Why: one shared check keeps inline errors and server rejection consistent.
- Help-page feedback is validated by `src/lib/feedback.ts`, saved server-side with the admin client into `feedback_submissions` (no visitor grants or policies) and capped per visitor per hour; it sends no email. Why: a public form must not expose other people's messages or become a spam channel.
- The WhatsApp option on report confirmations is a recipient-less `wa.me` share link built by `whatsappShareUrl` from public report details only; the server sends no WhatsApp messages. Why: no WhatsApp Business account is connected and hidden item details must not leave the app.
- Community chat: admin-client writes, reads via bounded `read_community_messages`, polled; moderation checks `MODERATOR_PASSCODE` server-side on every call; blocks and reports are moderator-only. Why: an open no-sign-in chat must not expose visitor ids.
- Match explanations come from `explainMatch`, using only the four stored scores. Why: never leak hidden item details.
