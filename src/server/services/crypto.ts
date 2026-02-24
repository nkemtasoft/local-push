import crypto from "node:crypto";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http_ece from "http_ece";

export interface GeneratedKeys {
  publicKey: string;
  privateKey: string;
  auth: string;
}

function toBase64Url(buf: Buffer): string {
  return buf.toString("base64url");
}

function fromBase64Url(str: string): Buffer {
  return Buffer.from(str, "base64url");
}

export function generateSubscriptionKeys(): GeneratedKeys {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();

  return {
    publicKey: toBase64Url(ecdh.getPublicKey() as Buffer),
    privateKey: toBase64Url(ecdh.getPrivateKey() as Buffer),
    auth: toBase64Url(crypto.randomBytes(16)),
  };
}

/**
 * Decrypt an encrypted push message payload.
 *
 * For aes128gcm (default): salt and sender public key are embedded in the
 * binary content header — only privateKey + authSecret are needed.
 *
 * For aesgcm (legacy): the sender's public key comes from the Crypto-Key
 * header (`dh=...`) and the salt from the Encryption header (`salt=...`).
 */
export function decryptPayload(
  body: Buffer,
  privateKeyBase64url: string,
  authSecretBase64url: string,
  encoding: string,
  /** Required for aesgcm — sender's DH public key from Crypto-Key header */
  senderPublicKey?: string,
  /** Required for aesgcm — salt from Encryption header */
  salt?: string,
): string {
  const receiverPrivate = fromBase64Url(privateKeyBase64url);
  const authSecret = fromBase64Url(authSecretBase64url);

  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(receiverPrivate);

  const params: Record<string, unknown> = {
    version: encoding === "aesgcm" ? "aesgcm" : "aes128gcm",
    privateKey: ecdh,
    authSecret,
  };

  if (encoding === "aesgcm") {
    if (senderPublicKey) params.dh = senderPublicKey;
    if (salt) params.salt = salt;
  }

  const decrypted: Buffer = http_ece.decrypt(
    body,
    params as Parameters<typeof http_ece.decrypt>[1],
  );
  return decrypted.toString("utf-8");
}

/**
 * Generate a self-signed certificate for the HTTPS server.
 * The web-push library always uses https.request(), so we must serve TLS.
 */
export function generateSelfSignedCert(): { key: string; cert: string } {
  const { privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });

  const keyPem = privateKey
    .export({ type: "pkcs8", format: "pem" })
    .toString();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lwp-"));
  const keyPath = path.join(tmpDir, "key.pem");
  const certPath = path.join(tmpDir, "cert.pem");

  try {
    fs.writeFileSync(keyPath, keyPem);
    execSync(
      `openssl req -new -x509 -key "${keyPath}" -out "${certPath}" -days 3650 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" 2>/dev/null`,
    );
    const cert = fs.readFileSync(certPath, "utf-8");
    return { key: keyPem, cert };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
