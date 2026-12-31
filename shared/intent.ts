// What a person actually signs on their phone, and the crypto around it.
// Uses WebCrypto only, so the same code runs in the browser, the server and the offline verifier.
export type Intent =
  | { kind: "work"; id: string; workerId: string; contractorId: string; siteId: string; date: string; wagePaise: number; dayFraction: 0.5 | 1 }
  | { kind: "payment"; id: string; workerId: string; contractorId: string; date: string; amountPaise: number; method: "cash" | "upi" | "bank" }
  // refHash pins the exact entry being answered, so it cannot be swapped afterwards.
  | { kind: "confirm" | "dispute"; id: string; workerId: string; refId: string; refHash: string; reason?: string };

export type SignedIntent = { intent: string; keyId: string; deviceSig: string };

/** JSON with sorted keys, because JSONB does not preserve key order. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const entries = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}

const bytes = (text: string) => new TextEncoder().encode(text);
const toBase64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function sha256Hex(text: string) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const CURVE = { name: "ECDSA", namedCurve: "P-256" };
const SIGNATURE = { name: "ECDSA", hash: "SHA-256" };

export type Device = { keyId: string; spki: string; privateKey: CryptoKey };

/** The private key is non-extractable: script can use it but never read or send it. */
export async function createDevice(): Promise<Device> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ["sign", "verify"]);
  const spki = toBase64(await crypto.subtle.exportKey("spki", pair.publicKey));
  return { keyId: await sha256Hex(spki), spki, privateKey: pair.privateKey };
}

export async function signIntent(device: Device, intent: Intent): Promise<SignedIntent> {
  const text = canonical(intent);
  return { intent: text, keyId: device.keyId, deviceSig: toBase64(await crypto.subtle.sign(SIGNATURE, device.privateKey, bytes(text))) };
}

export async function checkDeviceSignature(spki: string, text: string, signature: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("spki", fromBase64(spki), CURVE, false, ["verify"]);
    return await crypto.subtle.verify(SIGNATURE, key, fromBase64(signature), bytes(text));
  } catch {
    return false;
  }
}
