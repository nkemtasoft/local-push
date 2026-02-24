// Allow self-signed certs for testing
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import webpush from "web-push";
import https from "node:https";
import { createApp } from "../src/server/app.js";
import { generateSelfSignedCert } from "../src/server/services/crypto.js";
import { LocalWebPushClient } from "../src/client/index.js";

const TEST_PORT = 4099;
const TEST_URL = `https://localhost:${TEST_PORT}`;

// Real VAPID keys for testing
const VAPID_PUBLIC_KEY =
  "BJfsd89sJRCDeAwrh0AfVqpECdBGYxK_BgosaGa1kvmikvVpRY7UVN-ZNll0WQoK-bSwyM66QJE0M5fiXCO1kCg";
const VAPID_PRIVATE_KEY = "xA55pP4ZInWnjgmF5_wZAE3GP256l4BhDfJYeyVb4Ko";

let server: https.Server;
let client: LocalWebPushClient;

beforeAll(async () => {
  webpush.setVapidDetails(
    "mailto:test@test.com",
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,
  );

  const app = createApp();
  const { key, cert } = generateSelfSignedCert();
  server = https.createServer({ key, cert }, app);
  await new Promise<void>((resolve) => server.listen(TEST_PORT, resolve));
  client = new LocalWebPushClient({ url: TEST_URL });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("local-webpush", () => {
  it("should create a subscription", async () => {
    const result = await client.createSubscription(TEST_URL);

    expect(result.id).toBeDefined();
    expect(result.subscription.endpoint).toContain(`${TEST_URL}/push/`);
    expect(result.subscription.keys.p256dh).toBeDefined();
    expect(result.subscription.keys.auth).toBeDefined();
  });

  it("should list subscriptions", async () => {
    const subs = await client.listSubscriptions();
    expect(subs.length).toBeGreaterThan(0);
  });

  it("should receive and decrypt a push notification", async () => {
    await client.deleteAllMessages();
    const { subscription } = await client.createSubscription(TEST_URL);

    const payload = {
      type: "test-notification",
      data: { title: "Hello", message: "World" },
      fallbackTitle: "Test",
      fallbackMessage: "Test notification",
    };

    // Start polling BEFORE sending so the snapshot captures the empty state
    const msgPromise = client.waitForMessage({ timeout: 5000 });
    await webpush.sendNotification(subscription, JSON.stringify(payload));
    const msg = await msgPromise;

    expect(msg.payload).toEqual(payload);
    expect(msg.encoding).toBe("aes128gcm");
    expect(msg.subscriptionId).toBeDefined();
  });

  it("should filter messages by subscription", async () => {
    await client.deleteAllMessages();
    const { subscription, id } = await client.createSubscription(TEST_URL);

    const payload = { type: "filtered", data: { x: 42 }, fallbackTitle: "F", fallbackMessage: "F" };
    await webpush.sendNotification(subscription, JSON.stringify(payload));

    // Wait briefly for message to arrive
    await new Promise((r) => setTimeout(r, 500));

    const { messages } = await client.getMessages({ subscriptionId: id });
    expect(messages.length).toBe(1);
    expect((messages[0].payload as Record<string, unknown>).type).toBe("filtered");
  });

  it("should clear all messages", async () => {
    await client.deleteAllMessages();
    const { messages } = await client.getMessages();
    expect(messages.length).toBe(0);
  });

  it("should reset everything", async () => {
    await client.createSubscription(TEST_URL);
    await client.reset();

    const subs = await client.listSubscriptions();
    const { messages } = await client.getMessages();
    expect(subs.length).toBe(0);
    expect(messages.length).toBe(0);
  });

  it("should return 404 for unknown subscription push", async () => {
    const res = await fetch(`${TEST_URL}/push/nonexistent`, {
      method: "POST",
      body: Buffer.from("test"),
    });
    expect(res.status).toBe(404);
  });

  it("health check should return ok", async () => {
    const res = await fetch(`${TEST_URL}/api/v1/health`);
    const data = await res.json();
    expect(data.status).toBe("ok");
  });
});
