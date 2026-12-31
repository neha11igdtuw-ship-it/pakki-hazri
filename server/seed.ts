// Demo data for a local or stage database. Wipes every table first.
import { randomUUID } from "node:crypto";
import { migrate, pool, requireDemoDatabase } from "./db.ts";
import { append } from "./chain.ts";
import { hashPin } from "./crypto.ts";
import { createDevice, sha256Hex, signIntent, type Intent } from "../shared/intent.ts";
import type { EventBody } from "../shared/ledger.ts";
import { addDays, todayIST } from "../shared/ledger.ts";

requireDemoDatabase();

export const DEMO_PIN = "1234"; // demo accounts only

await migrate();
await pool.query("TRUNCATE certificates, events, devices, memberships, sites, users");

async function user(role: "worker" | "contractor", name: string, phone: string) {
  const id = randomUUID();
  await pool.query("INSERT INTO users VALUES ($1,$2,$3,$4,$5)", [id, role, name, phone, hashPin(DEMO_PIN)]);
  // Stand-in phones for the demo history. Their private keys vanish when this script ends.
  const device = await createDevice();
  await pool.query("INSERT INTO devices VALUES ($1,$2,$3)", [device.keyId, id, device.spki]);
  return { id, role, name, device };
}
const ramesh = await user("worker", "Ramesh Kumar", "9000000001");
const sunita = await user("worker", "Sunita Devi", "9000000002");
const verma = await user("contractor", "Verma Constructions", "9000000003");

const site = { id: randomUUID(), name: "Rohini Sector 24 Tower", code: "ROH024" };
await pool.query("INSERT INTO sites VALUES ($1,$2,$3,$4)", [site.id, verma.id, site.name, site.code]);
for (const w of [ramesh, sunita]) await pool.query("INSERT INTO memberships VALUES ($1,$2)", [site.id, w.id]);

const today = todayIST();
const when = (daysAgo: number) => new Date(`${addDays(today, -daysAgo)}T13:00:00Z`).toISOString();

type Person = typeof ramesh;
async function write(worker: Person, actor: Person, intent: Intent, body: EventBody, daysAgo: number) {
  const signed = await signIntent(actor.device, intent);
  await append(worker.id, actor, intent.id, signed, () => body, when(daysAgo));
  return signed.intent;
}
const confirm = async (worker: Person, refId: string, refIntent: string, daysAgo: number) =>
  write(worker, worker, { kind: "confirm", id: randomUUID(), workerId: worker.id, refId, refHash: await sha256Hex(refIntent) }, { type: "CONFIRMED", payload: { refId } }, daysAgo);

async function day(worker: Person, daysAgo: number, confirmed = true) {
  const entry = { id: randomUUID(), date: addDays(today, -daysAgo), siteId: site.id, contractorId: verma.id, wagePaise: 70_000, dayFraction: 1 as const };
  const text = await write(worker, verma, { kind: "work", workerId: worker.id, ...entry }, { type: "WORK_LOGGED", payload: { ...entry, siteName: site.name, contractorName: verma.name } }, daysAgo);
  if (confirmed) await confirm(worker, entry.id, text, daysAgo);
}
async function paid(worker: Person, daysAgo: number, rupees: number) {
  const entry = { id: randomUUID(), date: addDays(today, -daysAgo), contractorId: verma.id, amountPaise: rupees * 100, method: "upi" as const };
  const text = await write(worker, verma, { kind: "payment", workerId: worker.id, ...entry }, { type: "PAYMENT_LOGGED", payload: { ...entry, contractorName: verma.name } }, daysAgo);
  await confirm(worker, entry.id, text, daysAgo);
}

// Ramesh: 89 confirmed days plus one waiting, so the live demo crosses 90 with one tap.
for (let d = 89; d >= 1; d--) {
  await day(ramesh, d);
  if (d % 15 === 0) await paid(ramesh, d, 9800);
}
await day(ramesh, 0, false);
for (let d = 12; d >= 1; d--) await day(sunita, d);

console.log(`Seeded. PIN for all demo accounts is in server/seed.ts
  worker      9000000001  Ramesh Kumar
  worker      9000000002  Sunita Devi
  contractor  9000000003  Verma Constructions (site code ${site.code})`);
await pool.end();
