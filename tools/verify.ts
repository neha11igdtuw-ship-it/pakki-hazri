// Check an exported ledger on your own machine, with no contact with our server.
// Usage: npm run verify-export -- my-ledger.json
import { readFileSync } from "node:fs";
import { verifyLedger } from "../shared/verify.ts";
import { summarize } from "../shared/ledger.ts";

const file = process.argv[2];
if (!file) throw new Error("Usage: npm run verify-export -- <file.json>");
const { workerId, rows, keys } = JSON.parse(readFileSync(file, "utf8"));
const check = await verifyLedger(workerId, rows, keys);
if (!check.ok) {
  console.log(`NOT VALID: record #${check.brokenAt} ${check.why}`);
  process.exit(1);
}
console.log(`VALID: ${rows.length} records, ${summarize(rows).daysWorked} confirmed days`);
console.log("Compare these with the phone key shown in each person's app:");
for (const k of keys) console.log(`  ${k.id.slice(0, 16)}  ${k.userId === workerId ? "worker" : "contractor"}`);
