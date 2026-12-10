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

export interface ReportEmailProps {
  name?: string;
  reportId?: string;
  location?: string;
}

// Email-safe counterparts of the site's primary/accent tokens.
const colors = {
  page: "#ffffff",
  primary: "#16181b",
  accent: "#eab308",
  ink: "#16181b",
  muted: "#5b6272",
  border: "#e4e5eb",
};

export function ReportEmail({
  kind,
  name,
  reportId,
  location,
}: ReportEmailProps & { kind: "lost" | "found" }) {
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>Your {kind}-item report has been registered with FindLink.</Preview>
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
            Your {kind}-item report is registered
          </Heading>
          <Text>Hi {name?.trim() || "there"},</Text>
          <Text>
            {kind === "lost"
              ? "Your lost-item complaint has been registered. We are checking found items for possible matches. You can return to the app in the same browser to see your matches and alerts."
              : "Your found-item report has been registered. Thank you for helping return someone's belongings. Your photo and identifying details stay private until ownership is verified."}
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
              Report reference: {reportId || "Available in the app"}
            </Text>
            <Text style={{ fontSize: "13px", margin: "4px 0" }}>
              Location: {location || "As provided in your report"}
            </Text>
          </Section>
          <Text style={{ color: colors.muted, fontSize: "13px", lineHeight: "20px" }}>
            This confirms registration, not ownership or recovery. Do not share secret verification
            answers or arrange an unverified handover.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
