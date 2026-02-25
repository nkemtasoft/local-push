import { v4 as uuidv4 } from "uuid";
import { generateSubscriptionKeys } from "./crypto.js";
import type { StoredSubscription, PushSubscriptionJSON } from "../types.js";
import { broadcastSSE } from "./sse.js";

const subscriptions = new Map<string, StoredSubscription>();

export function createSubscription(baseUrl: string): {
  subscription: PushSubscriptionJSON;
  stored: StoredSubscription;
} {
  const id = uuidv4();
  const keys = generateSubscriptionKeys();
  const endpoint = `${baseUrl.replace(/\/$/, "")}/push/${id}`;

  const stored: StoredSubscription = {
    id,
    endpoint,
    keys: {
      p256dh: keys.publicKey,
      auth: keys.auth,
    },
    privateKey: keys.privateKey,
    authSecret: keys.auth,
    createdAt: new Date().toISOString(),
  };

  subscriptions.set(id, stored);

  broadcastSSE({
    type: "subscription:created",
    data: {
      id: stored.id,
      endpoint: stored.endpoint,
      keys: stored.keys,
      createdAt: stored.createdAt,
    },
  });

  return {
    subscription: {
      endpoint: stored.endpoint,
      keys: stored.keys,
    },
    stored,
  };
}

export function getSubscription(id: string): StoredSubscription | undefined {
  return subscriptions.get(id);
}

export function listSubscriptions(): StoredSubscription[] {
  return Array.from(subscriptions.values());
}

export function deleteSubscription(id: string): boolean {
  const deleted = subscriptions.delete(id);
  if (deleted) {
    broadcastSSE({ type: "subscription:deleted", data: { id } });
  }
  return deleted;
}

export function deleteAllSubscriptions(): void {
  subscriptions.clear();
  broadcastSSE({ type: "subscriptions:cleared" });
}
