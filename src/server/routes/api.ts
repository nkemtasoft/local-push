import { Router } from "express";
import {
  createSubscription,
  getSubscription,
  listSubscriptions,
  deleteSubscription,
  deleteAllSubscriptions,
} from "../services/subscription-manager.js";
import {
  listMessages,
  getMessage,
  deleteMessage,
  deleteAllMessages,
  getMessageCount,
} from "../services/message-store.js";
import { addSSEClient } from "../services/sse.js";
import { config } from "../config.js";

export const apiRouter = Router();

// --- Health ---

apiRouter.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// --- Subscriptions ---

apiRouter.post("/subscriptions", (req, res) => {
  const baseUrl =
    req.body?.baseUrl ||
    config.baseUrl ||
    `${req.protocol}://${req.get("host")}`;

  const { subscription, stored } = createSubscription(baseUrl);

  res.status(201).json({
    id: stored.id,
    subscription,
    createdAt: stored.createdAt,
  });
});

apiRouter.get("/subscriptions", (_req, res) => {
  const subs = listSubscriptions().map((s) => ({
    id: s.id,
    endpoint: s.endpoint,
    keys: s.keys,
    createdAt: s.createdAt,
  }));
  res.json(subs);
});

apiRouter.get("/subscriptions/:id", (req, res) => {
  const sub = getSubscription(req.params.id);
  if (!sub) {
    res.status(404).json({ error: "Subscription not found" });
    return;
  }
  res.json({
    id: sub.id,
    endpoint: sub.endpoint,
    keys: sub.keys,
    createdAt: sub.createdAt,
  });
});

apiRouter.delete("/subscriptions/:id", (req, res) => {
  const deleted = deleteSubscription(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: "Subscription not found" });
    return;
  }
  res.status(204).end();
});

apiRouter.delete("/subscriptions", (_req, res) => {
  deleteAllSubscriptions();
  res.status(204).end();
});

// --- Messages ---

apiRouter.get("/messages", (req, res) => {
  const filter = {
    subscriptionId: req.query.subscriptionId as string | undefined,
    limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
    offset: req.query.offset
      ? parseInt(req.query.offset as string, 10)
      : undefined,
  };
  const msgs = listMessages(filter);
  res.json({ messages: msgs, total: getMessageCount() });
});

apiRouter.get("/messages/:id", (req, res) => {
  const msg = getMessage(req.params.id);
  if (!msg) {
    res.status(404).json({ error: "Message not found" });
    return;
  }
  res.json(msg);
});

apiRouter.delete("/messages/:id", (req, res) => {
  const deleted = deleteMessage(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: "Message not found" });
    return;
  }
  res.status(204).end();
});

apiRouter.delete("/messages", (_req, res) => {
  deleteAllMessages();
  res.status(204).end();
});

// --- SSE ---

apiRouter.get("/events", (_req, res) => {
  addSSEClient(res);
});
