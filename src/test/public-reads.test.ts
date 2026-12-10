import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
import { listFoundItems, listAgentLogs } from "@/lib/agents.server";

beforeEach(() => {
  rpc.mockReset();
});

describe("bounded public reads", () => {
  it("reads found items only through the fixed public projection", async () => {
    rpc.mockResolvedValue({
      error: null,
      data: [
        {
          id: "item-1",
          title: "Phone",
          category: "Phone",
          brand: null,
          primary_color: null,
          public_description: "A phone",
          location: "Library",
          found_at: "2026-12-10T00:00:00Z",
          status: "available",
          created_at: "2026-12-10T00:00:00Z",
          private_details: "must not escape",
        },
      ],
    });
    const items = await listFoundItems();
    expect(rpc).toHaveBeenCalledExactlyOnceWith("read_public_found_items");
    expect(items[0]).toMatchObject({ title: "Phone", location: "Library" });
    expect(items[0]).not.toHaveProperty("private_details");
  });
  it("reads agent logs only through the fixed feed projection", async () => {
    rpc.mockResolvedValue({
      error: null,
      data: [
        {
          id: 2,
          agent: "Matcher Agent",
          message: "Matching",
          status: "running",
          created_at: "2026-12-10T00:00:00Z",
          private_details: "must not escape",
        },
        {
          id: 1,
          agent: "Vision Agent",
          message: "Ready",
          status: "success",
          created_at: "2026-12-10T00:00:00Z",
        },
      ],
    });
    const logs = await listAgentLogs();
    expect(rpc).toHaveBeenCalledExactlyOnceWith("read_public_agent_logs");
    expect(logs.map((log) => log.id)).toEqual([1, 2]);
    expect(logs[1]).not.toHaveProperty("private_details");
  });
});
