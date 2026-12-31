import type pg from "pg";
import { pool } from "./db.ts";
import { signText, verifyText } from "./crypto.ts";
import type { SignedIntent } from "../shared/intent.ts";
import { eventHash, GENESIS, verifyLedger, type DeviceKey, type Row } from "../shared/verify.ts";
import type { EventBody, Role } from "../shared/ledger.ts";

export async function loadChain(workerId: string, db: pg.Pool | pg.PoolClient = pool): Promise<Row[]> {
  const { rows } = await db.query(
    `SELECT worker_id AS "workerId", seq, type, payload, actor_id AS "actorId", actor_role AS "actorRole",
            at, prev_hash AS "prevHash", hash, sig, intent, key_id AS "keyId", device_sig AS "deviceSig"
       FROM events WHERE worker_id = $1 ORDER BY seq`,
    [workerId],
  );
  return rows;
}

export async function keysFor(rows: Row[]): Promise<DeviceKey[]> {
  const { rows: keys } = await pool.query(`SELECT id, user_id AS "userId", spki FROM devices WHERE id = ANY($1)`, [[...new Set(rows.map((r) => r.keyId))]]);
  return keys;
}

export const checkChain = async (workerId: string, rows: Row[]) => verifyLedger(workerId, rows, await keysFor(rows), verifyText);

export class Rejected extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

/**
 * Append one event. `build` sees the current history and returns the new event or throws.
 * Every rule concerns one worker, so locking that worker's row is enough: writers to the same ledger
 * queue up and different workers never block each other. (SERIALIZABLE made unrelated workers conflict.)
 * The (worker_id, seq) key and the retry below stay as a safety net.
 * A repeated clientId (offline retry) is a no-op.
 */
export async function append(
  workerId: string,
  actor: { id: string; role: Role },
  clientId: string,
  signed: SignedIntent,
  build: (history: Row[]) => EventBody,
  at = new Date().toISOString(),
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
      await client.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [workerId]);
      const seen = await client.query("SELECT intent FROM events WHERE actor_id = $1 AND client_id = $2", [actor.id, clientId]);
      if (seen.rowCount && seen.rows[0].intent !== signed.intent) throw new Rejected("Duplicate entry", 409);
      if (!seen.rowCount) {
        const history = await loadChain(workerId, client);
        const last = history.at(-1);
        const row = { ...build(history), workerId, seq: (last?.seq ?? 0) + 1, actorId: actor.id, actorRole: actor.role, at, prevHash: last?.hash ?? GENESIS, ...signed };
        const hash = await eventHash(row);
        await client.query(`INSERT INTO events (worker_id, seq, type, payload, actor_id, actor_role, at, prev_hash, hash, sig, client_id, intent, key_id, device_sig)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`, [
          workerId, row.seq, row.type, row.payload, actor.id, actor.role, at, row.prevHash, hash, signText(hash), clientId, signed.intent, signed.keyId, signed.deviceSig,
        ]);
      }
      await client.query("COMMIT");
      return;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {}); // keep the original error if the connection died
      const code = (err as { code?: string }).code;
      // Lost a race: serialization failure, deadlock (how YugabyteDB often reports it) or a taken seq.
      if (["40001", "40P01", "23505"].includes(code ?? "") && attempt < 10) {
        await new Promise((r) => setTimeout(r, Math.random() * 40 * attempt));
        continue;
      }
      throw err;
    } finally {
      client.release();
    }
  }
}
