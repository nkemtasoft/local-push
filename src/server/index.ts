#!/usr/bin/env node
import https from "node:https";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { generateSelfSignedCert } from "./services/crypto.js";
import { closeAllSSEClients } from "./services/sse.js";

const app = createApp();
const { key, cert } = generateSelfSignedCert();

const server = https.createServer({ key, cert }, app);

server.listen(config.port, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║         local-webpush  v0.2.0            ║
  ╠══════════════════════════════════════════╣
  ║  Dashboard:  https://localhost:${String(config.port).padEnd(5)}     ║
  ║  API:        https://localhost:${String(config.port).padEnd(5)}/api ║
  ╚══════════════════════════════════════════╝

  Self-signed certificate — browsers will show a warning.
  For backend services, set NODE_TLS_REJECT_UNAUTHORIZED=0
  `);
});

function gracefulShutdown(signal: string): void {
  console.log(`\nReceived ${signal}, shutting down gracefully...`);
  // Close all long-lived SSE connections first so server.close() can drain
  closeAllSSEClients();
  server.close(() => {
    console.log("Server closed.");
    process.exit(0);
  });
  // Force exit if connections don't drain within 5 seconds
  setTimeout(() => {
    console.error("Forced exit after shutdown timeout.");
    process.exit(1);
  }, 5000).unref();
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

export { createApp } from "./app.js";
export { generateSelfSignedCert } from "./services/crypto.js";
