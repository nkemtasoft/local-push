#!/usr/bin/env node
import https from "node:https";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { generateSelfSignedCert } from "./services/crypto.js";

const app = createApp();
const { key, cert } = generateSelfSignedCert();

const server = https.createServer({ key, cert }, app);

server.listen(config.port, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║         local-webpush  v0.1.0            ║
  ╠══════════════════════════════════════════╣
  ║  Dashboard:  https://localhost:${String(config.port).padEnd(5)}     ║
  ║  API:        https://localhost:${String(config.port).padEnd(5)}/api ║
  ╚══════════════════════════════════════════╝

  Self-signed certificate — browsers will show a warning.
  For backend services, set NODE_TLS_REJECT_UNAUTHORIZED=0
  `);
});

export { createApp } from "./app.js";
export { generateSelfSignedCert } from "./services/crypto.js";
