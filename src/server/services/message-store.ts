import type { StoredMessage, MessageFilter } from "../types.js";
import { config } from "../config.js";
import { broadcastSSE } from "./sse.js";

const messages: StoredMessage[] = [];

export function addMessage(message: StoredMessage): void {
  messages.unshift(message);

  if (messages.length > config.maxMessages) {
    messages.length = config.maxMessages;
  }

  broadcastSSE({ type: "message", data: message });
}

export function listMessages(filter?: MessageFilter): StoredMessage[] {
  let result = messages;

  if (filter?.subscriptionId) {
    result = result.filter((m) => m.subscriptionId === filter.subscriptionId);
  }

  const offset = filter?.offset ?? 0;
  const limit = filter?.limit ?? 50;
  return result.slice(offset, offset + limit);
}

export function getMessage(id: string): StoredMessage | undefined {
  return messages.find((m) => m.id === id);
}

export function deleteMessage(id: string): boolean {
  const idx = messages.findIndex((m) => m.id === id);
  if (idx === -1) return false;
  messages.splice(idx, 1);
  broadcastSSE({ type: "message:deleted", data: { id } });
  return true;
}

export function deleteAllMessages(): void {
  messages.length = 0;
  broadcastSSE({ type: "messages:cleared" });
}

export function getMessageCount(): number {
  return messages.length;
}
