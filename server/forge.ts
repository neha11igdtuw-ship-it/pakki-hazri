// Stage demo: the worst insider. They hold OUR signing key and rewrite history properly:
// change a wage, then rebuild every hash and server signature after it.
import { pool, requireDemoDatabase } from "./db.ts";
import { loadChain, keysFor } from "./chain.ts";
import { signText, verifyText } from "./crypto.ts";
import { canonical } from "../shared/intent.ts";
import { eventHash, GENESIS, verifyLedger } from "../shared/verify.ts";

requireDemoDatabase();
const phone = process.argv[2] ?? "9000000001";
const user = (await pool.query("SELECT id FROM users WHERE phone = $1", [phone])).rows[0];
if (!user) throw new Error("No such demo user. Run npm run seed first");

const rows = await loadChain(user.id);
const victim = rows.find((r) => r.type === "WORK_LOGGED");
if (!victim || victim.type !== "WORK_LOGGED") throw new Error("Nothing to forge");
victim.payload.wagePaise = 99_900;
victim.intent = canonical({ ...JSON.parse(victim.intent), wagePaise: 99_900 });

let prev = GENESIS;
let serverLayerOk = true;
for (const r of rows) {
  r.prevHash = prev;
  r.hash = await eventHash(r);
  r.sig = signText(r.hash);
  serverLayerOk &&= verifyText(r.hash, r.sig);
  prev = r.hash;
  await pool.query("UPDATE events SET payload=$3, intent=$4, prev_hash=$5, hash=$6, sig=$7 WHERE worker_id=$1 AND seq=$2", [r.workerId, r.seq, r.payload, r.intent, r.prevHash, r.hash, r.sig]);
}
const check = await verifyLedger(user.id, rows, await keysFor(rows), verifyText);
console.log(`Rebuilt ${rows.length} records with the server's own key.`);
console.log(`Hash chain and server signatures: ${serverLayerOk ? "PASS (the forgery fooled this layer)" : "fail"}`);
console.log(`Phone signatures: ${check.ok ? "PASS" : `FAIL, record #${check.brokenAt} ${check.why}`}`);
console.log("Restore with: npm run seed");
await pool.end();
