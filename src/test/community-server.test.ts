import { beforeEach, describe, expect, it, vi } from "vitest";

import { CHAT_PER_MINUTE } from "@/lib/community";
import { fakeAdmin, resetDb, rowsOf } from "./fake-db";

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      const q = fakeAdmin.from(table) as ReturnType<typeof fakeAdmin.from> & {
        upsert?: (
          payload: Record<string, unknown>,
          opts?: { onConflict?: string; ignoreDuplicates?: boolean },
        ) => Promise<{ error: null }>;
      };
      q.upsert = async (payload, opts) => {
        const rows = rowsOf(table);
        const keys = (opts?.onConflict ?? "").split(",").filter(Boolean);
        const existing =
          keys.length > 0 ? rows.find((r) => keys.every((k) => r[k] === payload[k])) : undefined;
        if (!existing) {
          rows.push({
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            ...payload,
          });
        } else if (!opts?.ignoreDuplicates) {
          Object.assign(existing, payload);
        }
        return { error: null };
      };
      return q;
    },
  },
}));

vi.mock("@/lib/supabase-public.server", () => ({
  createPublicSupabaseClient: () => ({ rpc: rpcMock }),
}));

const {
  blockChatSender,
  checkModerator,
  listBlockedSenders,
  listChatMessages,
  listReportCounts,
  postChatMessage,
  removeChatMessage,
  reportChatMessage,
  unblockChatSender,
} = await import("@/lib/community.server");

const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const PASS = "campus-mod-secret-2026";

beforeEach(() => {
  resetDb();
  rpcMock.mockReset();
  delete process.env["MODERATOR_PASSCODE"];
});

describe("community chat server rules", () => {
  it("lists chat messages oldest-first and counts unique recent posters", async () => {
    rowsOf("community_messages").push(
      {
        id: "m1",
        client_id: alice,
        author_name: "Alice",
        body: "Hi",
        created_at: "2026-12-10T10:00:00Z",
      },
      {
        id: "m2",
        client_id: alice,
        author_name: "Alice",
        body: "Again",
        created_at: "2026-12-10T10:01:00Z",
      },
      {
        id: "m3",
        client_id: bob,
        author_name: "Bob",
        body: "Hey",
        created_at: "2026-12-10T10:02:00Z",
      },
    );
    rpcMock.mockResolvedValue({
      error: null,
      data: [
        {
          id: "m3",
          author_name: "Bob",
          body: "Hey",
          created_at: "2026-12-10T10:02:00Z",
          mine: false,
        },
        {
          id: "m1",
          author_name: "Alice",
          body: "Hi",
          created_at: "2026-12-10T10:00:00Z",
          mine: true,
        },
      ],
    });
    const feed = await listChatMessages(alice);
    expect(feed.messages.map((m) => m.id)).toEqual(["m1", "m3"]);
    expect(feed.chatting).toBe(2);
  });

  it("enforces per-minute spam limits and blocks flagged senders", async () => {
    for (let i = 0; i < CHAT_PER_MINUTE; i++) {
      await expect(postChatMessage(alice, { name: "", body: `msg ${i}` })).resolves.toEqual({
        ok: true,
      });
    }
    expect(rowsOf("community_messages")[0]?.["author_name"]).toBe("Guest");

    const overLimit = await postChatMessage(alice, { name: "Alice", body: "too fast" });
    expect(overLimit).toEqual({
      ok: false,
      error: "You are sending messages very quickly. Please wait a moment.",
    });

    rowsOf("community_blocks").push({
      id: "b1",
      client_id: bob,
      author_name: "Bob",
      created_at: new Date().toISOString(),
    });
    const blocked = await postChatMessage(bob, { name: "Bob", body: "hello" });
    expect(blocked).toEqual({
      ok: false,
      error: "A moderator has blocked you from posting in this chat.",
    });
  });

  it("prevents reporting missing or own messages and deduplicates repeat reports", async () => {
    await expect(reportChatMessage(alice, "missing-id")).resolves.toEqual({
      ok: false,
      error: "That message is already gone.",
    });

    await postChatMessage(alice, { name: "Alice", body: "Lost bag" });
    const msgId = String(rowsOf("community_messages")[0]?.["id"]);

    await expect(reportChatMessage(alice, msgId)).resolves.toEqual({
      ok: false,
      error: "You cannot report your own message.",
    });

    await expect(reportChatMessage(bob, msgId)).resolves.toEqual({ ok: true });
    await expect(reportChatMessage(bob, msgId)).resolves.toEqual({ ok: true });
    expect(rowsOf("community_reports")).toHaveLength(1);
  });

  it("guards moderation actions with MODERATOR_PASSCODE and removes blocked user messages", async () => {
    await expect(checkModerator(PASS)).resolves.toEqual({
      ok: false,
      error: "Moderation is not set up yet. A moderator passcode has to be added first.",
    });

    process.env["MODERATOR_PASSCODE"] = PASS;
    await expect(checkModerator("wrong-passcode")).resolves.toEqual({
      ok: false,
      error: "That moderator passcode is not correct.",
    });
    await expect(checkModerator(PASS)).resolves.toEqual({ ok: true });

    await postChatMessage(alice, { name: "Alice", body: "Spam 1" });
    await postChatMessage(alice, { name: "Alice", body: "Spam 2" });
    const firstId = String(rowsOf("community_messages")[0]?.["id"]);
    await reportChatMessage(bob, firstId);

    expect(await listReportCounts(PASS)).toEqual({ [firstId]: 1 });
    await expect(blockChatSender(PASS, firstId)).resolves.toEqual({ ok: true });
    expect(rowsOf("community_messages")).toHaveLength(0);

    const blockedList = await listBlockedSenders(PASS);
    expect(blockedList).toHaveLength(1);
    expect(blockedList[0]?.name).toBe("Alice");

    await expect(unblockChatSender(PASS, blockedList[0]!.id)).resolves.toEqual({ ok: true });
    expect(await listBlockedSenders(PASS)).toHaveLength(0);

    await postChatMessage(bob, { name: "Bob", body: "Delete me" });
    const bobMsgId = String(rowsOf("community_messages")[0]?.["id"]);
    await expect(removeChatMessage(PASS, bobMsgId)).resolves.toEqual({ ok: true });
    expect(rowsOf("community_messages")).toHaveLength(0);
  });
});
