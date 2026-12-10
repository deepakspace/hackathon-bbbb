import { z } from "zod";

export const CHAT_MAX = 500;
export const CHAT_NAME_MAX = 40;
/** A visitor can post this many chat messages per minute. */
export const CHAT_PER_MINUTE = 8;
export const CHAT_DEFAULT_NAME = "Guest";

export const chatSchema = z.object({
  name: z.string().trim().max(CHAT_NAME_MAX),
  body: z.string().trim().min(1).max(CHAT_MAX),
});
export type ChatInput = z.infer<typeof chatSchema>;

export type ChatMessage = {
  id: string;
  name: string;
  body: string;
  createdAt: string;
  mine: boolean;
};
export type ChatFeed = { messages: ChatMessage[]; chatting: number };

/** "People chatting" counts everyone who posted within this many hours. */
export const CHAT_ACTIVE_HOURS = 24;
export function chattingLabel(people: number): string {
  if (people <= 0) return "No one has posted today";
  return people === 1 ? "1 person chatting today" : `${people} people chatting today`;
}

/** A visitor can report this many messages per hour. */
export const CHAT_REPORTS_PER_HOUR = 20;
export function canReportChat(reportedInLastHour: number): boolean {
  return reportedInLastHour < CHAT_REPORTS_PER_HOUR;
}

/** The name shown beside a message; an empty name becomes "Guest". */
export function chatDisplayName(name: string): string {
  return name.trim().slice(0, CHAT_NAME_MAX) || CHAT_DEFAULT_NAME;
}

/** Inline problem for the message box, or null when it can be sent. */
export function chatMessageProblem(body: string): string | null {
  const length = body.trim().length;
  if (length === 0) return "Write a message first.";
  if (length > CHAT_MAX) return `Please keep it under ${CHAT_MAX} characters.`;
  return null;
}

export function canPostChat(sentInLastMinute: number): boolean {
  return sentInLastMinute < CHAT_PER_MINUTE;
}

/** The moderator passcode must be at least this long, or moderation stays switched off. */
export const MOD_PASSCODE_MIN = 12;

/** True only when a passcode is set, long enough, and the given one equals it exactly. */
export function passcodeMatches(given: string, expected: string | undefined): boolean {
  if (!expected || expected.length < MOD_PASSCODE_MIN) return false;
  let diff = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++)
    diff |= (given.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  return diff === 0;
}

export type BlockedSender = { id: string; name: string; createdAt: string };
