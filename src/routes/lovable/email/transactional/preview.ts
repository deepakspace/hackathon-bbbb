import * as React from "react";
import { render } from "@react-email/render";
import { createFileRoute } from "@tanstack/react-router";
import { TEMPLATES } from "@/lib/email-templates/registry";

// Renders all registered templates with their previewData.
// Gated by LOVABLE_API_KEY — only the Go API calls this.

export const Route = createFileRoute("/lovable/email/transactional/preview")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) {
          return Response.json({ error: "Server configuration error" }, { status: 500 });
        }

        // Verify the caller is authorized with LOVABLE_API_KEY using an explicit Bearer token and constant-time comparison.
        const authHeader = request.headers.get("Authorization") ?? "";
        const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
        const token = bearerMatch?.[1] ?? "";
        let diff = token.length ^ apiKey.length;
        for (let i = 0; i < apiKey.length; i++) {
          diff |= (token.charCodeAt(i) || 0) ^ apiKey.charCodeAt(i);
        }
        if (!bearerMatch || diff !== 0) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }

        const results: Array<{
          templateName: string;
          displayName: string;
          subject: string;
          html: string;
          status: "ready" | "preview_data_required" | "render_failed";
          errorMessage?: string;
        }> = [];

        for (const [name, entry] of Object.entries(TEMPLATES)) {
          const displayName = entry.displayName || name;

          if (!entry.previewData) {
            results.push({
              templateName: name,
              displayName,
              subject: "",
              html: "",
              status: "preview_data_required",
            });
            continue;
          }

          try {
            const html = await render(React.createElement(entry.component, entry.previewData));
            const resolvedSubject =
              typeof entry.subject === "function"
                ? entry.subject(entry.previewData)
                : entry.subject;

            results.push({
              templateName: name,
              displayName,
              subject: resolvedSubject,
              html,
              status: "ready",
            });
          } catch (err) {
            console.error("Failed to render template for preview", {
              template: name,
              error: err,
            });
            results.push({
              templateName: name,
              displayName,
              subject: "",
              html: "",
              status: "render_failed",
              errorMessage: err instanceof Error ? err.message : String(err),
            });
          }
        }

        return Response.json({ templates: results });
      },
    },
  },
});
