// Full check of one worker's ledger. Needs no database and no server secret.
import { canonical, checkDeviceSignature, sha256Hex, type Intent } from "./intent.ts";
import type { LedgerEvent } from "./ledger.ts";

export const GENESIS = "0".repeat(64);
export type Row = LedgerEvent & { workerId: string; prevHash: string; hash: string; sig: string; intent: string; keyId: string; deviceSig: string };
export type DeviceKey = { id: string; userId: string; spki: string };
export type Check = { ok: true } | { ok: false; brokenAt: number; why: string };

export const eventHash = (r: Omit<Row, "hash" | "sig">) =>
  sha256Hex(canonical({
    workerId: r.workerId, seq: r.seq, type: r.type, payload: r.payload, actorId: r.actorId, actorRole: r.actorRole,
    at: r.at, prevHash: r.prevHash, intent: r.intent, keyId: r.keyId, deviceSig: r.deviceSig,
  }));

/** Does the stored record say exactly what the person signed? */
export function sameAsSigned(type: string, payload: any, i: any): boolean {
  const same = (...fields: string[]) => fields.every((f) => payload[f] === i[f]);
  if (type === "WORK_LOGGED") return i.kind === "work" && same("id", "contractorId", "siteId", "date", "wagePaise", "dayFraction");
  if (type === "PAYMENT_LOGGED") return i.kind === "payment" && same("id", "contractorId", "date", "amountPaise", "method");
  return i.kind === (type === "CONFIRMED" ? "confirm" : "dispute") && same("refId", "reason");
}

export async function verifyLedger(workerId: string, rows: Row[], keys: DeviceKey[], serverSigOk?: (hash: string, sig: string) => boolean): Promise<Check> {
  const keyById = new Map(keys.map((k) => [k.id, k]));
  const entries = new Map<string, { intent: string; contractorId: string }>();
  let prev = GENESIS;
  for (let n = 0; n < rows.length; n++) {
    const r = rows[n];
    const fail = (why: string): Check => ({ ok: false, brokenAt: n + 1, why });

    if (r.workerId !== workerId || r.seq !== n + 1 || r.prevHash !== prev) return fail("is out of order or has a missing neighbour");
    if ((await eventHash(r)) !== r.hash || (serverSigOk && !serverSigOk(r.hash, r.sig))) return fail("was altered after it was saved");

    const key = keyById.get(r.keyId);
    if (!key || key.userId !== r.actorId || (await sha256Hex(key.spki)) !== key.id) return fail("was signed by an unknown phone");
    if (!(await checkDeviceSignature(key.spki, r.intent, r.deviceSig))) return fail("does not match what was signed on the phone");

    const intent: Intent = JSON.parse(r.intent);
    if (intent.workerId !== workerId || !sameAsSigned(r.type, r.payload, intent)) return fail("does not match what was signed on the phone");

    let contractorId: string;
    if (intent.kind === "work" || intent.kind === "payment") {
      if (entries.has(intent.id)) return fail("reuses an earlier entry's id");
      contractorId = intent.contractorId;
      entries.set(intent.id, { intent: r.intent, contractorId });
    } else {
      const target = entries.get(intent.refId);
      if (!target || (await sha256Hex(target.intent)) !== intent.refHash) return fail("answers a different entry from the one stored");
      contractorId = target.contractorId;
    }
    if (r.actorId !== (r.actorRole === "worker" ? workerId : contractorId)) return fail("was signed by someone who is not a party to it");
    prev = r.hash;
  }
  return { ok: true };
}
