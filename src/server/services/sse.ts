import type { Response } from "express";

const sseClients = new Set<Response>();

export function addSSEClient(res: Response): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write('data: {"type":"connected"}\n\n');
  sseClients.add(res);

  res.on("close", () => {
    sseClients.delete(res);
  });
}

export function broadcastSSE(event: { type: string; data?: unknown }): void {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

export function closeAllSSEClients(): void {
  for (const client of sseClients) {
    client.end();
  }
  sseClients.clear();
}

export function getSSEClientCount(): number {
  return sseClients.size;
}
