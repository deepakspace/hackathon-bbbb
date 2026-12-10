import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import type { TemplateEntry } from "./registry";

export interface HandoverEmailProps {
  name?: string;
  itemTitle?: string;
  spot?: string;
  timeText?: string;
  instructions?: string;
  pin?: string;
}

const colors = {
  page: "#ffffff",
  primary: "#16181b",
  accent: "#eab308",
  ink: "#16181b",
  muted: "#5b6272",
  border: "#e4e5eb",
};

function HandoverReadyEmail({
  name,
  itemTitle,
  spot,
  timeText,
  instructions,
  pin,
}: HandoverEmailProps) {
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>Ownership verified — your FindLink handover pass and PIN are ready.</Preview>
      <Body
        style={{ backgroundColor: colors.page, fontFamily: "Arial, sans-serif", color: colors.ink }}
      >
        <Container style={{ maxWidth: "560px", padding: "32px 24px" }}>
          <Text
            style={{ color: colors.primary, fontSize: "18px", fontWeight: 700, margin: "0 0 24px" }}
          >
            FindLink
          </Text>
          <Heading style={{ fontSize: "24px", lineHeight: "32px", margin: "0 0 20px" }}>
            Ownership verified — ready for collection
          </Heading>
          <Text>Hi {name?.trim() || "there"},</Text>
          <Text>
            Your ownership check for <strong>{itemTitle || "your lost item"}</strong> passed. Use
            the handover details and 4-digit desk PIN below when collecting it.
          </Text>
          <Section
            style={{
              borderLeft: `3px solid ${colors.accent}`,
              borderTop: `1px solid ${colors.border}`,
              padding: "12px 16px",
              margin: "24px 0",
            }}
          >
            <Text style={{ fontSize: "13px", margin: "4px 0" }}>
              Handover spot: {spot || "Campus Security Desk"}
            </Text>
            <Text style={{ fontSize: "13px", margin: "4px 0" }}>
              Time: {timeText || "During campus hours"}
            </Text>
            {pin && (
              <Text style={{ fontSize: "16px", fontWeight: 700, margin: "8px 0 4px" }}>
                Handover PIN: {pin}
              </Text>
            )}
            <Text style={{ fontSize: "13px", margin: "4px 0" }}>
              Instructions: {instructions || "Bring your student ID."}
            </Text>
          </Section>
          <Text style={{ color: colors.muted, fontSize: "13px", lineHeight: "20px" }}>
            Once you collect your item, confirm collection inside FindLink using your 4-digit
            handover PIN.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export const template = {
  component: HandoverReadyEmail,
  subject: "FindLink — Ownership verified & handover PIN ready",
  displayName: "Handover ready confirmation",
  previewData: {
    name: "Riya",
    itemTitle: "Black boAt earbuds case",
    spot: "Student Activity Center Desk",
    timeText: "Today at 4:00 PM",
    instructions: "Bring your student ID.",
    pin: "4829",
  },
} satisfies TemplateEntry;
