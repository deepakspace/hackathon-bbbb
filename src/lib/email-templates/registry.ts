import type { ComponentType } from "react";
import { template as lostReport } from "./lost-report-confirmation";
import { template as foundReport } from "./found-report-confirmation";
import { template as handoverReady } from "./handover-ready";

export interface TemplateEntry {
  // Each template has its own props; `any` is the only type every component accepts.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: ComponentType<any>;
  subject: string | ((data: Record<string, unknown>) => string);
  displayName?: string;
  previewData?: Record<string, unknown>;
  /** Fixed recipient — overrides caller-provided recipientEmail when set. */
  to?: string;
}

/**
 * Template registry — maps template names to their React Email components.
 * Import and register new templates here after creating them in this directory.
 *
 * Example:
 *   import { template as welcomeTemplate } from './welcome'
 *   // then add to TEMPLATES: 'welcome': welcomeTemplate
 */
export const TEMPLATES: Record<string, TemplateEntry> = {
  "lost-report-confirmation": lostReport,
  "found-report-confirmation": foundReport,
  "handover-ready": handoverReady,
};
