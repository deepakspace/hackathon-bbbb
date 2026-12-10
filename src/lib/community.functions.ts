import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { chatSchema, type BlockedSender, type ChatFeed } from "./community";
import {
  blockChatSender,
  checkModerator,
  listBlockedSenders,
  listChatMessages,
  listReportCounts,
  postChatMessage,
  removeChatMessage,
  reportChatMessage,
  unblockChatSender,
  type ChatResult,
} from "./community.server";

const visitor = z.object({ clientId: z.string().uuid() });

export const getChatMessages = createServerFn({ method: "GET" })
  .inputValidator((d) => visitor.parse(d))
  .handler(async ({ data }): Promise<ChatFeed> => listChatMessages(data.clientId));

export const sendChatMessage = createServerFn({ method: "POST" })
  .inputValidator((d) => chatSchema.extend(visitor.shape).parse(d))
  .handler(async ({ data }): Promise<ChatResult> => {
    try {
      const { clientId, ...input } = data;
      return await postChatMessage(clientId, input);
    } catch (err) {
      console.error(err);
      return { ok: false, error: "We could not send your message. Please try again." };
    }
  });

const moderator = z.object({ passcode: z.string().min(1).max(200) });
const onTarget = moderator.extend({ id: z.string().uuid() });
const FAILED: ChatResult = { ok: false, error: "That did not work. Please try again." };

async function guarded(run: () => Promise<ChatResult>): Promise<ChatResult> {
  try {
    return await run();
  } catch (err) {
    console.error(err);
    return FAILED;
  }
}

export const verifyModerator = createServerFn({ method: "POST" })
  .inputValidator((d) => moderator.parse(d))
  .handler(async ({ data }): Promise<ChatResult> => guarded(() => checkModerator(data.passcode)));

export const removeMessage = createServerFn({ method: "POST" })
  .inputValidator((d) => onTarget.parse(d))
  .handler(async ({ data }): Promise<ChatResult> =>
    guarded(() => removeChatMessage(data.passcode, data.id)),
  );

export const blockSender = createServerFn({ method: "POST" })
  .inputValidator((d) => onTarget.parse(d))
  .handler(async ({ data }): Promise<ChatResult> =>
    guarded(() => blockChatSender(data.passcode, data.id)),
  );

export const getBlockedSenders = createServerFn({ method: "POST" })
  .inputValidator((d) => moderator.parse(d))
  .handler(async ({ data }): Promise<BlockedSender[]> => listBlockedSenders(data.passcode));

export const unblockSender = createServerFn({ method: "POST" })
  .inputValidator((d) => onTarget.parse(d))
  .handler(async ({ data }): Promise<ChatResult> =>
    guarded(() => unblockChatSender(data.passcode, data.id)),
  );

export const reportMessage = createServerFn({ method: "POST" })
  .inputValidator((d) => visitor.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<ChatResult> =>
    guarded(() => reportChatMessage(data.clientId, data.id)),
  );

export const getReportCounts = createServerFn({ method: "POST" })
  .inputValidator((d) => moderator.parse(d))
  .handler(async ({ data }): Promise<Record<string, number>> => listReportCounts(data.passcode));
