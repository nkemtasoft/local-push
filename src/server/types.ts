export interface SubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscriptionJSON {
  endpoint: string;
  keys: SubscriptionKeys;
}

export interface StoredSubscription {
  id: string;
  endpoint: string;
  keys: SubscriptionKeys;
  /** ECDH private key (base64url) — kept for decrypting incoming payloads */
  privateKey: string;
  /** Raw auth secret (base64url) */
  authSecret: string;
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

export interface MessageFilter {
  subscriptionId?: string;
  limit?: number;
  offset?: number;
}
