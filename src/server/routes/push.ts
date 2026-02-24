import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { getSubscription } from "../services/subscription-manager.js";
import { addMessage } from "../services/message-store.js";
import { decryptPayload } from "../services/crypto.js";
import type { StoredMessage } from "../types.js";

export const pushRouter = Router();

pushRouter.post("/:subscriptionId", (req, res) => {
  const { subscriptionId } = req.params;
  const subscription = getSubscription(subscriptionId);

  if (!subscription) {
    res.status(404).json({ error: "Subscription not found" });
    return;
  }

  const body = req.body as Buffer;
  // Content-Encoding is stashed by middleware (body-parser chokes on aes128gcm)
  const encoding =
    (req as any)._pushContentEncoding ||
    (req.headers["content-encoding"] as string) ||
    "aes128gcm";
  const ttl = parseInt((req.headers["ttl"] as string) || "0", 10);
  const urgency = (req.headers["urgency"] as string) || "normal";

  let rawPayload = "";
  let payload: unknown = null;

  if (body && body.length > 0) {
    try {
      // Extract aesgcm-specific headers if needed
      let senderPublicKey: string | undefined;
      let salt: string | undefined;

      if (encoding === "aesgcm") {
        const cryptoKeyHeader = req.headers["crypto-key"] as string;
        if (cryptoKeyHeader) {
          const dhMatch = cryptoKeyHeader.match(/dh=([A-Za-z0-9_-]+)/);
          if (dhMatch) senderPublicKey = dhMatch[1];
        }
        const encryptionHeader = req.headers["encryption"] as string;
        if (encryptionHeader) {
          const saltMatch = encryptionHeader.match(/salt=([A-Za-z0-9_-]+)/);
          if (saltMatch) salt = saltMatch[1];
        }
      }

      rawPayload = decryptPayload(
        body,
        subscription.privateKey,
        subscription.authSecret,
        encoding,
        senderPublicKey,
        salt,
      );

      try {
        payload = JSON.parse(rawPayload);
      } catch {
        payload = rawPayload;
      }
    } catch (err) {
      console.error("Failed to decrypt push payload:", err);
      rawPayload = "[decryption failed]";
      payload = rawPayload;
    }
  }

  const message: StoredMessage = {
    id: uuidv4(),
    subscriptionId,
    payload,
    rawPayload,
    headers: {
      "content-encoding": encoding,
      ttl: String(ttl),
      urgency,
      authorization: (req.headers["authorization"] as string) || "",
    },
    encoding,
    ttl,
    urgency,
    receivedAt: new Date().toISOString(),
  };

  addMessage(message);

  res.status(201).json({ messageId: message.id });
});
