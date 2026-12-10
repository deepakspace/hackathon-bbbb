import type { TemplateEntry } from "./registry";
import { ReportEmail, type ReportEmailProps } from "./report-layout";

const LostReportEmail = (props: ReportEmailProps) => <ReportEmail {...props} kind="lost" />;
export const template = {
  component: LostReportEmail,
  subject: "FindLink — Your lost-item complaint is registered",
  displayName: "Lost-item report confirmation",
  previewData: { name: "Riya", reportId: "CT-LOST-1042", location: "Canteen" },
} satisfies TemplateEntry;
