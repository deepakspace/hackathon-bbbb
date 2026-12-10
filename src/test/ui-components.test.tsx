import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  useServerFn: () => vi.fn(async () => ({ ok: true, data: {} })),
  createServerFn: () => ({
    validator: () => ({ handler: () => vi.fn() }),
    inputValidator: () => ({ handler: () => vi.fn() }),
    handler: () => vi.fn(),
  }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

const { AgentFeed } = await import("@/components/campus/AgentFeed");
const { FoundForm, LostForm } = await import("@/components/campus/ReportForms");
const { MatchCard } = await import("@/components/campus/MatchCard");
const { RecentlyReturned } = await import("@/components/campus/RecentlyReturned");
const { SubpageHeader } = await import("@/components/campus/SubpageHeader");
const { JudgeWalkthrough } = await import("@/components/campus/JudgeWalkthrough");
const { setSimulatedStats, clearSimulatedLogs, useSessionLogIds } =
  await import("@/lib/session-feed");

function wrap(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

const baseMatch = {
  matchId: "12345678-aaaa-4bbb-8ccc-dddddddddddd",
  confidence: 92,
  reasoning: "Matches your description and location.",
  breakdown: { semantic: 94, visual: 90, location: 100, time: 84 },
  status: "pending",
  attemptsLeft: 3,
  lostTitle: "Black boAt earbuds case",
  item: {
    id: "item-1",
    title: "Black boAt earbuds case",
    category: "Earbuds",
    brand: "boAt",
    primaryColor: "Black",
    publicDescription: "A black earbuds case found in the canteen.",
    location: "Canteen",
    foundAt: new Date().toISOString(),
    status: "available",
  },
  handover: null,
  photoUrl: null,
  finderName: null,
};

describe("Campus UI components & accessibility", () => {
  it("renders SubpageHeader with a skip-to-content link and back link", () => {
    wrap(<SubpageHeader />);
    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(skip).toHaveAttribute("href", "#main-content");
    expect(screen.getByRole("link", { name: "Back to lost and found" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("shows inline validation errors and aria-invalid cues on empty LostForm submit", () => {
    wrap(<LostForm clientId="client-123" />);
    const desc = screen.getByLabelText(/What did you lose/i);
    expect(desc).toHaveAttribute("aria-required", "true");
    expect(screen.getByText(/At least 5 characters/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Find my item/i }));
    expect(desc).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/Add at least 5 characters or attach a photo/i)).toBeInTheDocument();
    expect(screen.getByText(/Please choose a campus location/i)).toBeInTheDocument();
  });

  it("pre-fills LostForm when clicking a quick sample and clears on Clear form", () => {
    const onSample = vi.fn();
    wrap(<LostForm clientId="client-123" onSampleSelect={onSample} />);

    fireEvent.click(screen.getByRole("button", { name: "Earbuds case" }));
    expect(onSample).toHaveBeenCalledWith({ label: "Earbuds case", needle: "earbuds" });
    expect(screen.getByLabelText(/What did you lose/i)).toHaveValue(
      "Black boAt earbuds case, I left it on a canteen table after lunch. It has a small sticker on the lid.",
    );

    fireEvent.click(screen.getByRole("button", { name: /Clear form/i }));
    expect(onSample).toHaveBeenCalledWith(null);
    expect(screen.getByLabelText(/What did you lose/i)).toHaveValue("");
  });

  it("shows required photo alert on FoundForm empty submit", () => {
    wrap(<FoundForm clientId="client-123" />);
    fireEvent.click(screen.getByRole("button", { name: /Submit found item/i }));
    expect(screen.getByText("Please add a photo of the item you found.")).toHaveAttribute(
      "role",
      "alert",
    );
  });

  it("renders MatchCard states: sealed, verified Desk PIN, and locked Security Desk escalation", () => {
    const onVerify = vi.fn();
    const { rerender } = wrap(
      <MatchCard match={baseMatch} notes={[]} clientId="c1" onVerify={onVerify} />,
    );
    expect(screen.getByText(/3 of 3 attempts left/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Verify ownership/i }));
    expect(onVerify).toHaveBeenCalledOnce();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MatchCard
          match={{
            ...baseMatch,
            status: "verified",
            item: { ...baseMatch.item, status: "claimed" },
            handover: {
              spot: "Student Activity Center Desk",
              timeText: "Today at 4:00 PM",
              instructions: "Bring student ID.",
              pin: "4829",
            },
          }}
          notes={[]}
          clientId="c1"
          onVerify={onVerify}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("4829")).toBeInTheDocument();
    expect(screen.getByText("Verified Handover Pass")).toBeInTheDocument();
    expect(screen.getByText("Campus Desk QR")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Desk Scan · Verify & Close/i })).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MatchCard
          match={{ ...baseMatch, status: "locked", attemptsLeft: 0 }}
          notes={[]}
          clientId="c1"
          onVerify={onVerify}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Routed to Campus Security Desk Review")).toBeInTheDocument();
    expect(screen.getByText("12345678")).toBeInTheDocument();
  });

  it("renders JudgeWalkthrough interactive simulation panel", () => {
    const onClose = vi.fn();
    wrap(<JudgeWalkthrough open runId={1} onClose={onClose} />);
    expect(screen.getByText(/End-to-End 4-Agent Simulation/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. Vision \+ PII Shield/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close Judge Mode simulation/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stabilizes useSessionLogIds without infinite re-render when passed fresh log arrays", () => {
    let renders = 0;
    function Harness() {
      renders += 1;
      const freshLogs = [
        {
          id: 1,
          agent: "Vision" as const,
          status: "done" as const,
          message: "Inspected photo",
          createdAt: new Date().toISOString(),
        },
      ];
      const ids = useSessionLogIds(freshLogs);
      return <span data-testid="count">{ids.size}</span>;
    }
    wrap(<Harness />);
    expect(screen.getByTestId("count")).toHaveTextContent("0");
    expect(renders).toBeLessThan(5);
  });

  it("defaults Just now pill to selected and clears it when choosing a past sample", () => {
    wrap(<LostForm clientId="client-1" />);
    expect(screen.getByRole("button", { name: "Just now" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Earbuds case" }));
    expect(screen.getByRole("button", { name: "Just now" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("switches AgentFeed cleanly into controlled My Run mode and distinguishes seeded vs run returns", () => {
    clearSimulatedLogs();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(["agent-logs"], []);
    const onScopeChange = vi.fn();
    const { container } = render(
      <QueryClientProvider client={qc}>
        <AgentFeed clientId="client-1" scope="mine" onScopeChange={onScopeChange} />
        <FoundForm clientId="client-1" />
        <RecentlyReturned items={[]} />
      </QueryClientProvider>,
    );
    expect(container.querySelectorAll('input[type="file"]').length).toBe(1);
    expect(screen.getByRole("button", { name: /Upload or take photo/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /My Run \(/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "All Demo Activity" }));
    expect(onScopeChange).toHaveBeenCalledWith("all");
    expect(screen.getByText("Hydro Flask insulated bottle (Navy)")).toBeInTheDocument();
    expect(screen.getAllByText("Sample · Returned").length).toBeGreaterThanOrEqual(2);

    act(() => {
      setSimulatedStats({ returned: 1 });
    });
    expect(screen.getByText("This run · Returned")).toBeInTheDocument();
    act(() => {
      clearSimulatedLogs();
    });
  });

  it("distinguishes simulated Judge Mode feed rows with a SIMULATED badge", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(
      ["agent-logs"],
      [
        {
          id: -1,
          agent: "Vision Agent",
          message: "[Judge Mode] Inspecting photo…",
          status: "running",
          createdAt: new Date().toISOString(),
        },
        {
          id: 5,
          agent: "Matcher Agent",
          message: "Live match scored 92%.",
          status: "success",
          createdAt: new Date().toISOString(),
        },
      ],
    );
    render(
      <QueryClientProvider client={qc}>
        <AgentFeed clientId="client-1" scope="all" />
      </QueryClientProvider>,
    );
    expect(screen.getAllByText("SIMULATED")).toHaveLength(1);
    expect(screen.getByText("Live match scored 92%.")).toBeInTheDocument();
  });

  it("distinguishes simulated Judge Mode feed rows with a SIMULATED badge", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(
      ["agent-logs"],
      [
        {
          id: -1,
          agent: "Vision Agent",
          message: "[Judge Mode] Inspecting photo…",
          status: "running",
          createdAt: new Date().toISOString(),
        },
        {
          id: 5,
          agent: "Matcher Agent",
          message: "Live match scored 92%.",
          status: "success",
          createdAt: new Date().toISOString(),
        },
      ],
    );
    render(
      <QueryClientProvider client={qc}>
        <AgentFeed clientId="client-1" scope="all" />
      </QueryClientProvider>,
    );
    expect(screen.getAllByText("SIMULATED")).toHaveLength(1);
    expect(screen.getByText("Live match scored 92%.")).toBeInTheDocument();
  });
});
