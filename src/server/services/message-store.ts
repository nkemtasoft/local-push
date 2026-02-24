import type { Response } from "express";
import type { StoredMessage, MessageFilter } from "../types.js";
import { config } from "../config.js";

const messages: StoredMessage[] = [];
const sseClients = new Set<Response>();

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
  return true;
}

export function deleteAllMessages(): void {
  messages.length = 0;
}

export function getMessageCount(): number {
  return messages.length;
}

// --- SSE ---

export function addSSEClient(res: Response): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write("data: {\"type\":\"connected\"}\n\n");
  sseClients.add(res);

  res.on("close", () => {
    sseClients.delete(res);
  });
}

function broadcastSSE(event: { type: string; data: unknown }): void {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}
