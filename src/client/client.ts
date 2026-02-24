export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface SubscriptionInfo {
  id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
}

export interface CreateSubscriptionResponse {
  id: string;
  subscription: PushSubscription;
  createdAt: string;
}

export interface StoredMessage {
  id: string;
  subscriptionId: string;
  payload: unknown;
  rawPayload: string;
  headers: Record<string, string>;
  encoding: string;
  ttl: number;
  urgency: string;
  receivedAt: string;
}

export interface MessageListResponse {
  messages: StoredMessage[];
  total: number;
}

export interface MessageFilter {
  subscriptionId?: string;
  limit?: number;
  offset?: number;
}

export interface WaitOptions {
  /** Timeout in milliseconds (default: 5000) */
  timeout?: number;
  /** Filter by subscription ID */
  subscriptionId?: string;
  /** Poll interval in milliseconds (default: 250) */
  interval?: number;
}

export class LocalWebPushClient {
  private baseUrl: string;

  constructor(options: { url: string }) {
    this.baseUrl = options.url.replace(/\/$/, "");
  }

  private async request<T>(
    path: string,
    init?: RequestInit,
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`HTTP ${res.status}: ${body}`);
    }
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  // --- Subscriptions ---

  async createSubscription(
    baseUrl?: string,
  ): Promise<CreateSubscriptionResponse> {
    return this.request<CreateSubscriptionResponse>("/subscriptions", {
      method: "POST",
      body: JSON.stringify(baseUrl ? { baseUrl } : {}),
    });
  }

  async listSubscriptions(): Promise<SubscriptionInfo[]> {
    return this.request<SubscriptionInfo[]>("/subscriptions");
  }

  async getSubscription(id: string): Promise<SubscriptionInfo> {
    return this.request<SubscriptionInfo>(`/subscriptions/${id}`);
  }

  async deleteSubscription(id: string): Promise<void> {
    await this.request<void>(`/subscriptions/${id}`, { method: "DELETE" });
  }

  async deleteAllSubscriptions(): Promise<void> {
    await this.request<void>("/subscriptions", { method: "DELETE" });
  }

  // --- Messages ---

  async getMessages(filter?: MessageFilter): Promise<MessageListResponse> {
    const params = new URLSearchParams();
    if (filter?.subscriptionId)
      params.set("subscriptionId", filter.subscriptionId);
    if (filter?.limit !== undefined) params.set("limit", String(filter.limit));
    if (filter?.offset !== undefined)
      params.set("offset", String(filter.offset));
    const qs = params.toString();
    return this.request<MessageListResponse>(
      `/messages${qs ? `?${qs}` : ""}`,
    );
  }

  async getMessage(id: string): Promise<StoredMessage> {
    return this.request<StoredMessage>(`/messages/${id}`);
  }

  async deleteMessage(id: string): Promise<void> {
    await this.request<void>(`/messages/${id}`, { method: "DELETE" });
  }

  async deleteAllMessages(): Promise<void> {
    await this.request<void>("/messages", { method: "DELETE" });
  }

  // --- Testing Utilities ---

  /**
   * Poll until a new message arrives. Useful in integration tests.
   *
   * ```ts
   * const msg = await client.waitForMessage({ timeout: 5000 });
   * expect(msg.payload).toEqual({ ... });
   * ```
   */
  async waitForMessage(options?: WaitOptions): Promise<StoredMessage> {
    const timeout = options?.timeout ?? 5000;
    const interval = options?.interval ?? 250;
    const start = Date.now();

    // snapshot current count so we detect *new* messages
    const initial = await this.getMessages({
      subscriptionId: options?.subscriptionId,
      limit: 1,
    });
    const knownId = initial.messages[0]?.id;

    while (Date.now() - start < timeout) {
      const { messages } = await this.getMessages({
        subscriptionId: options?.subscriptionId,
        limit: 1,
      });
      if (messages.length > 0 && messages[0].id !== knownId) {
        return messages[0];
      }
      await new Promise((r) => setTimeout(r, interval));
    }
    throw new Error(
      `Timed out waiting for message after ${timeout}ms`,
    );
  }

  /** Clear all subscriptions and messages. */
  async reset(): Promise<void> {
    await Promise.all([
      this.deleteAllMessages(),
      this.deleteAllSubscriptions(),
    ]);
  }
}
