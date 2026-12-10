import type { TemplateEntry } from "./registry";
import { ReportEmail, type ReportEmailProps } from "./report-layout";

const FoundReportEmail = (props: ReportEmailProps) => <ReportEmail {...props} kind="found" />;
export const template = {
  component: FoundReportEmail,
  subject: "FindLink — Your found-item report is registered",
  displayName: "Found-item report confirmation",
  previewData: { name: "Arjun", reportId: "CT-FOUND-1043", location: "Library" },
} satisfies TemplateEntry;
