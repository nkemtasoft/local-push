import crypto from "node:crypto";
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
 * Uses pure Node.js crypto — no openssl CLI dependency.
 */
export function generateSelfSignedCert(): { key: string; cert: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });

  const certPem = generateSelfSignedX509(privateKey, publicKey);
  const keyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

  return { key: keyPem, cert: certPem };
}

function generateSelfSignedX509(
  privateKey: crypto.KeyObject,
  publicKey: crypto.KeyObject,
): string {
  // Serialize public key to DER for embedding in the certificate
  const pubDer = publicKey.export({ type: "spki", format: "der" });

  // Build a minimal self-signed X.509v3 certificate in DER
  const serialNumber = crypto.randomBytes(8);
  // Ensure serial is positive (clear high bit)
  serialNumber[0] &= 0x7f;

  const now = new Date();
  const notBefore = formatASN1Time(now);
  const notAfter = formatASN1Time(new Date(now.getTime() + 10 * 365.25 * 24 * 60 * 60 * 1000));

  const issuer = buildDN("localhost");
  const subject = issuer;

  // SubjectAltName extension: DNS:localhost, IP:127.0.0.1
  const sanExt = buildSANExtension();

  // TBSCertificate
  const tbs = buildSequence([
    // version [0] EXPLICIT v3
    buildExplicit(0, buildInteger(2)),
    // serialNumber
    buildInteger(serialNumber),
    // signature algorithm: ecdsa-with-SHA256 (1.2.840.10045.4.3.2)
    buildSequence([Buffer.from("06082a8648ce3d040302", "hex")]),
    // issuer
    issuer,
    // validity
    buildSequence([notBefore, notAfter]),
    // subject
    subject,
    // subjectPublicKeyInfo (from DER export)
    pubDer,
    // extensions [3] EXPLICIT
    buildExplicit(3, buildSequence([sanExt])),
  ]);

  // Sign the TBSCertificate
  const signer = crypto.createSign("SHA256");
  signer.update(tbs);
  const signature = signer.sign(privateKey);

  // Full certificate
  const cert = buildSequence([
    tbs,
    // signatureAlgorithm
    buildSequence([Buffer.from("06082a8648ce3d040302", "hex")]),
    // signatureValue (BIT STRING)
    buildBitString(signature),
  ]);

  const b64 = cert.toString("base64");
  const lines = b64.match(/.{1,64}/g) || [];
  return `-----BEGIN CERTIFICATE-----\n${lines.join("\n")}\n-----END CERTIFICATE-----\n`;
}

// --- ASN.1 DER helpers ---

function buildTag(tag: number, content: Buffer): Buffer {
  const len = encodeLength(content.length);
  return Buffer.concat([Buffer.from([tag]), len, content]);
}

function buildSequence(items: Buffer[]): Buffer {
  return buildTag(0x30, Buffer.concat(items));
}

function buildSet(items: Buffer[]): Buffer {
  return buildTag(0x31, Buffer.concat(items));
}

function buildInteger(value: number | Buffer): Buffer {
  let buf: Buffer;
  if (typeof value === "number") {
    if (value < 128) {
      buf = Buffer.from([value]);
    } else {
      const hex = value.toString(16);
      buf = Buffer.from(hex.length % 2 ? "0" + hex : hex, "hex");
    }
  } else {
    buf = value;
  }
  // Ensure positive: prepend 0x00 if high bit set
  if (buf[0] & 0x80) {
    buf = Buffer.concat([Buffer.from([0x00]), buf]);
  }
  return buildTag(0x02, buf);
}

function buildBitString(content: Buffer): Buffer {
  // Prepend unused-bits byte (0)
  return buildTag(0x03, Buffer.concat([Buffer.from([0x00]), content]));
}

function buildOctetString(content: Buffer): Buffer {
  return buildTag(0x04, content);
}

function buildExplicit(tag: number, content: Buffer): Buffer {
  return buildTag(0xa0 | tag, content);
}

function encodeLength(len: number): Buffer {
  if (len < 128) return Buffer.from([len]);
  if (len < 256) return Buffer.from([0x81, len]);
  return Buffer.from([0x82, (len >> 8) & 0xff, len & 0xff]);
}

function formatASN1Time(date: Date): Buffer {
  const y = date.getUTCFullYear();
  const str =
    String(y % 100).padStart(2, "0") +
    String(date.getUTCMonth() + 1).padStart(2, "0") +
    String(date.getUTCDate()).padStart(2, "0") +
    String(date.getUTCHours()).padStart(2, "0") +
    String(date.getUTCMinutes()).padStart(2, "0") +
    String(date.getUTCSeconds()).padStart(2, "0") +
    "Z";
  return buildTag(0x17, Buffer.from(str, "ascii")); // UTCTime
}

function buildDN(cn: string): Buffer {
  // CN OID: 2.5.4.3
  const cnOid = Buffer.from("0603550403", "hex");
  const cnValue = buildTag(0x0c, Buffer.from(cn, "utf-8")); // UTF8String
  return buildSequence([buildSet([buildSequence([cnOid, cnValue])])]);
}

function buildSANExtension(): Buffer {
  // OID: subjectAltName 2.5.29.17
  const oid = Buffer.from("0603551d11", "hex");

  // DNS:localhost [2] implicit
  const dnsName = buildTag(0x82, Buffer.from("localhost", "ascii"));
  // IP:127.0.0.1 [7] implicit
  const ipAddr = buildTag(0x87, Buffer.from([127, 0, 0, 1]));

  const sanValue = buildSequence([dnsName, ipAddr]);
  return buildSequence([oid, buildOctetString(sanValue)]);
}
