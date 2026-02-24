declare module "http_ece" {
  interface DecryptParams {
    version?: "aes128gcm" | "aesgcm";
    privateKey?: import("crypto").ECDH;
    authSecret?: Buffer;
    dh?: string | Buffer;
    salt?: string | Buffer;
    key?: Buffer;
    keyid?: string | Buffer;
    keymap?: Record<string, Buffer>;
    keylabel?: string;
    rs?: number;
    pad?: number;
  }

  function decrypt(buffer: Buffer, params: DecryptParams): Buffer;
  function encrypt(buffer: Buffer, params: DecryptParams): Buffer;

  export { decrypt, encrypt };
}
