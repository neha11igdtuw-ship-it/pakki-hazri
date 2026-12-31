import { createHash, createHmac, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, scryptSync, sign, timingSafeEqual, verify } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Production supplies SIGNING_KEY from a secrets manager; development generates one once.
function loadKey() {
  if (process.env.SIGNING_KEY) return process.env.SIGNING_KEY;
  if (process.env.NODE_ENV === "production") throw new Error("SIGNING_KEY is required in production");
  const file = new URL("../.data/signing.pem", import.meta.url);
  if (!existsSync(file)) {
    mkdirSync(new URL("../.data/", import.meta.url), { recursive: true });
    const { privateKey } = generateKeyPairSync("ed25519");
    writeFileSync(file, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  }
  return readFileSync(file, "utf8");
}
const pem = loadKey();
const privateKey = createPrivateKey(pem);
const publicKey = createPublicKey(privateKey);
const sessionSecret = createHash("sha256").update("session:" + pem).digest();

export const signText = (text: string) => sign(null, Buffer.from(text), privateKey).toString("base64");
export const verifyText = (text: string, signature: string) => verify(null, Buffer.from(text), publicKey, Buffer.from(signature, "base64"));

export function hashPin(pin: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}
export function checkPin(pin: string, stored: string) {
  return timingSafeEqual(Buffer.from(hashPin(pin, stored.split(":")[0])), Buffer.from(stored));
}

const mac = (s: string) => createHmac("sha256", sessionSecret).update(s).digest("base64url");
/** `epoch` is bumped when a person secures their account, which ends every older session. */
export function issueToken(userId: string, epoch: number, now = Date.now()) {
  const body = `${userId}.${now + 7 * 86400_000}.${epoch}`;
  return `${body}.${mac(body)}`;
}
export function readToken(token: string): { userId: string; epoch: number } | null {
  const [userId, expires, epoch, tag] = token.split(".");
  if (!tag || Number(expires) < Date.now()) return null;
  const expected = mac(`${userId}.${expires}.${epoch}`);
  return tag.length === expected.length && timingSafeEqual(Buffer.from(tag), Buffer.from(expected)) ? { userId, epoch: Number(epoch) } : null;
}
