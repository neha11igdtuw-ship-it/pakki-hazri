// API client with an offline outbox. Every write is signed on this phone before it is sent or queued,
// and carries its own id, so replaying it is safe.
import { canonical, sha256Hex, signIntent, type Intent, type SignedIntent } from "../../shared/intent.ts";
import { sameAsSigned } from "../../shared/verify.ts";
import type { Payment, Work } from "../../shared/ledger.ts";
import { forgetDevice, getDevice } from "./device.ts";

const TOKEN = "hazri.token";
const OUTBOX = "hazri.outbox";
type Queued = { userId: string; body: SignedIntent };

export const getToken = () => localStorage.getItem(TOKEN);
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN));
export const userId = () => getToken()?.split(".")[0] ?? "";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const token = getToken();
  const res = await fetch("/api" + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong", res.status);
  return data;
}

const queue = (): Queued[] => JSON.parse(localStorage.getItem(OUTBOX) ?? "[]");
const save = (q: Queued[]) => localStorage.setItem(OUTBOX, JSON.stringify(q));
export const queuedCount = () => queue().filter((q) => q.userId === userId()).length;

/** Entries already answered on this phone but not sent yet, so we do not ask twice. */
export const answeredOffline = () => new Set(queue().map((q) => JSON.parse(q.body.intent).refId as string | undefined));

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

/** Register this phone's public key once per session. Safe to repeat. */
let registered = "";
export async function registerDevice() {
  let device = await getDevice(userId());
  if (registered === device.keyId) return;
  try {
    await api("/devices", { spki: device.spki });
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 410) throw err;
    // Blocked after a "lost phone" report, but the owner has logged in here again with the new PIN.
    await forgetDevice(userId());
    device = await getDevice(userId());
    await api("/devices", { spki: device.spki });
  }
  registered = device.keyId;
}

/** Sign an entry and send it now, or keep it on the phone until there is signal. */
export async function send(entry: WithoutId<Intent>): Promise<"sent" | "queued"> {
  await registerDevice().catch((err) => { if (err instanceof ApiError && err.status < 500) throw err; }); // offline is fine
  const device = await getDevice(userId());
  const signed = await signIntent(device, { ...entry, id: crypto.randomUUID() } as Intent);
  try {
    await registerDevice();
    await api("/events", signed);
    return "sent";
  } catch (err) {
    if (err instanceof ApiError && err.status < 500) throw err;
    save([...queue(), { userId: userId(), body: signed }]);
    return "queued";
  }
}

/** Answer an entry. The phone first checks that what it displays is what the other side signed. */
export async function answer(workerId: string, item: Work | Payment, otherSideSigned: string, kind: "confirm" | "dispute") {
  const type = "wagePaise" in item ? "WORK_LOGGED" : "PAYMENT_LOGGED";
  const intent = JSON.parse(otherSideSigned);
  if (canonical(intent) !== otherSideSigned || intent.workerId !== workerId || !sameAsSigned(type, item, intent)) throw new Error("This entry does not match what the other side signed");
  const refHash = await sha256Hex(otherSideSigned);
  return send({ kind, workerId, refId: item.id, refHash, ...(kind === "dispute" ? { reason: "Not correct" } : {}) });
}

let flushing: Promise<string[]> | null = null;
/** Returns messages for queued writes the server refused. */
export function flush(): Promise<string[]> {
  flushing ??= (async () => {
    const refused: string[] = [];
    for (const item of queue().filter((q) => q.userId === userId())) {
      try {
        await registerDevice();
        await api("/events", item.body);
      } catch (err) {
        if (!(err instanceof ApiError) || err.status >= 500 || err.status === 401) break;
        refused.push(err.message);
      }
      save(queue().filter((q) => q.body.deviceSig !== item.body.deviceSig));
    }
    return refused;
  })().finally(() => (flushing = null));
  return flushing;
}
