import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { createApp } from "../server/app.ts";
import { migrate, pool } from "../server/db.ts";
import { loadChain, keysFor } from "../server/chain.ts";
import { issueToken, signText, verifyText } from "../server/crypto.ts";
import { addDays, todayIST } from "../shared/ledger.ts";
import { canonical, createDevice, sha256Hex, signIntent, type Device, type Intent } from "../shared/intent.ts";
import { eventHash, GENESIS, verifyLedger } from "../shared/verify.ts";

let server: Server;
let base: string;
const tokens: Record<string, string> = {};
const devices: Record<string, Device> = {};
let siteId = "", workerId = "", contractorId = "";

async function call(who: string | null, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: (await res.json()) as any };
}

before(async () => {
  assert.match(process.env.DATABASE_URL ?? "", /test/, "tests wipe the database: use npm test");
  await migrate();
  await pool.query("TRUNCATE certificates, events, devices, memberships, sites, users");
  server = createApp().listen(0);
  base = `http://localhost:${(server.address() as { port: number }).port}/api`;
  for (const [who, role, phone] of [["w", "worker", "9111111111"], ["c", "contractor", "9222222222"], ["x", "contractor", "9333333333"]]) {
    tokens[who] = (await call(null, "/register", { name: "User " + who, phone, pin: "4321", role })).data.token;
    devices[who] = await createDevice();
    await call(who, "/devices", { spki: devices[who].spki });
  }
  const { code } = (await call("c", "/sites", { name: "Test site" })).data;
  await call("w", "/sites/join", { code });
  const me = (await call("w", "/me")).data;
  siteId = me.sites[0].id;
  workerId = me.user.id;
  contractorId = me.sites[0].contractorId;
});
after(async () => { server.close(); await pool.end(); });

async function post(who: string, intent: Record<string, unknown>, device = devices[who]) {
  return call(who, "/events", await signIntent(device, intent as Intent));
}
const day = (daysAgo = 0, id = randomUUID()) => ({ kind: "work", id, workerId, contractorId, siteId, date: addDays(todayIST(), -daysAgo), wagePaise: 70_000, dayFraction: 1 });
async function answerTo(refId: string, kind = "confirm") {
  const { intents } = (await call("w", "/me")).data;
  return { kind, id: randomUUID(), workerId, refId, refHash: await sha256Hex(intents[refId]) };
}
const reset = () => pool.query("TRUNCATE certificates, events");

test("routes require a login", async () => {
  assert.equal((await call(null, "/me")).status, 401);
});

test("no future or old back-dated days", async () => {
  assert.equal((await post("w", day(-1))).status, 400);
  assert.equal((await post("w", day(8))).status, 400);
});

test("days that do not exist are refused", async () => {
  const { status, data } = await post("w", { ...day(), date: "2020-02-30" });
  assert.equal(status, 400);
  assert.match(data.error, /invalid/i, "refused as a bad date, not as too old");
});

test("malformed JSON is a client error, not a crash", async () => {
  const res = await fetch(base + "/login", { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" });
  assert.equal(res.status, 400);
});

test("an offline retry does not create a second entry", async () => {
  const entry = day();
  assert.equal((await post("w", entry)).status, 200);
  assert.equal((await post("w", entry)).status, 200);
  assert.equal((await call("w", "/me")).data.work.length, 1);
  assert.equal((await post("w", day())).status, 409);
  assert.equal((await post("w", { ...entry, wagePaise: 99_900 })).status, 409, "same id, different content");
});

test("only the counterparty can confirm, and strangers cannot touch the ledger", async () => {
  const refId = (await call("w", "/me")).data.work[0].id;
  assert.equal((await post("w", await answerTo(refId))).status, 403);
  assert.equal((await post("x", await answerTo(refId))).status, 403);
  assert.equal((await post("c", await answerTo(refId))).status, 200);
  assert.equal((await call("w", "/me")).data.summary.daysWorked, 1);
});

test("a stolen session without the phone cannot write", async () => {
  assert.equal((await post("w", day(1), await createDevice())).status, 403, "unregistered key");
  assert.equal((await post("w", day(1), devices.c)).status, 403, "someone else's key");
  const signed = await signIntent(devices.w, day(1) as Intent);
  assert.equal((await call("w", "/events", { ...signed, intent: signed.intent.replace("70000", "99900") })).status, 403, "edited in transit");
});

test("confirming a different version of the entry is refused", async () => {
  await post("w", day(6));
  const refId = (await call("w", "/me")).data.work.at(-1).id;
  assert.equal((await post("c", { ...(await answerTo(refId)), refHash: await sha256Hex("something else") })).status, 409);
});

test("concurrent writes keep one unbroken chain", async () => {
  const results = await Promise.all([1, 2, 3, 4, 5].map((n) => post("w", day(n))));
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200, 200]);
  assert.equal((await call("w", "/me")).data.intact, true);
});

test("a whole crew can be written at once without unrelated workers colliding", async () => {
  const { code } = (await call("c", "/sites", { name: "Crew site" })).data;
  const crew = await Promise.all(Array.from({ length: 12 }, async (_, n) => {
    const who = `crew${n}`;
    tokens[who] = (await call(null, "/register", { name: who, phone: String(9400000000 + n), pin: "4321", role: "worker" })).data.token;
    await call(who, "/sites/join", { code });
    const me = (await call(who, "/me")).data;
    return { workerId: me.user.id, siteId: me.sites[0].id };
  }));
  const writes = crew.flatMap((w) => [1, 2, 3, 4].map((d) => post("c", { ...day(d), ...w })));
  assert.deepEqual([...new Set((await Promise.all(writes)).map((r) => r.status))], [200]);
});

test("polling is answered cheaply until something changes", async () => {
  const { version } = (await call("w", "/me")).data;
  assert.deepEqual((await call("w", `/me?v=${version}`)).data, { unchanged: true });
  await post("w", day(7));
  assert.notEqual((await call("w", `/me?v=${version}`)).data.version, version);
});

test("a certificate verifies, then fails after the database is edited", async () => {
  const cert = (await call("w", "/certificates", {})).data;
  const good = (await call(null, `/verify/${cert.id}`)).data;
  assert.equal(good.valid, true);
  assert.equal(JSON.stringify(good).includes("9111111111"), false, "no phone number on the public page");
  await pool.query("UPDATE events SET payload = jsonb_set(payload, '{wagePaise}', '99900') WHERE seq = 1");
  const bad = (await call(null, `/verify/${cert.id}`)).data;
  assert.equal(bad.valid, false);
  assert.match(bad.problem, /#1/);
});

async function confirmedDay() {
  await reset();
  const entry = day();
  await post("w", entry);
  await post("c", await answerTo(entry.id));
}

/** Rebuild hashes and server signatures, as an insider holding the server key could. */
async function rebuild(rows: Awaited<ReturnType<typeof loadChain>>) {
  let prev = GENESIS;
  for (const r of rows) {
    r.prevHash = prev;
    r.hash = prev = await eventHash(r);
    r.sig = signText(r.hash);
  }
  return verifyLedger(workerId, rows, await keysFor(rows), verifyText);
}

test("an insider with the server key still cannot forge an entry", async () => {
  await confirmedDay();
  assert.equal((await rebuild(await loadChain(workerId))).ok, true, "an honest rebuild passes, so the next failures are the forgery");

  const wage = await loadChain(workerId);
  (wage[0].payload as any).wagePaise = 99_900;
  wage[0].intent = canonical({ ...JSON.parse(wage[0].intent), wagePaise: 99_900 });
  assert.deepEqual(await rebuild(wage), { ok: false, brokenAt: 1, why: "does not match what was signed on the phone" });
});

test("an insider colluding with one side cannot keep the other side's confirmation", async () => {
  await confirmedDay();
  const rows = await loadChain(workerId);
  const changed = { ...JSON.parse(rows[0].intent), wagePaise: 99_900 };
  Object.assign(rows[0], await signIntent(devices.w, changed)); // the worker willingly re-signs
  (rows[0].payload as any).wagePaise = 99_900;
  assert.deepEqual(await rebuild(rows), { ok: false, brokenAt: 2, why: "answers a different entry from the one stored" });
});

test("an exported ledger verifies without the server", async () => {
  await confirmedDay();
  const { workerId: id, rows, keys } = (await call("w", "/export")).data;
  assert.deepEqual(await verifyLedger(id, rows, keys), { ok: true });
});

test("a certificate that overstates the days is rejected, even with a valid server signature", async () => {
  await confirmedDay();
  const { id } = (await call("w", "/certificates", {})).data;
  const { body } = (await pool.query("SELECT body FROM certificates WHERE id = $1", [id])).rows[0];
  const inflated = canonical({ ...JSON.parse(body), daysWorked: 90, eligible: true });
  await pool.query("UPDATE certificates SET body = $2, sig = $3 WHERE id = $1", [id, inflated, signText(inflated)]);
  assert.equal((await call(null, `/verify/${id}`)).data.valid, false);
});

test("deleting the latest records is detected", async () => {
  await confirmedDay();
  const cert = (await call("w", "/certificates", {})).data;
  await pool.query("DELETE FROM events WHERE seq = 2");
  assert.equal((await call(null, `/verify/${cert.id}`)).data.valid, false);
});

test("securing an account blocks the lost phone but keeps its old entries", async () => {
  await confirmedDay();
  const lostToken = tokens.w;
  const lost = devices.w;
  const fresh = await createDevice();
  await call("w", "/devices", { spki: fresh.spki });
  assert.equal((await call("w", "/secure", { pin: "0000", newPin: "8765", keepKeyId: fresh.keyId })).status, 403);
  tokens.w = (await call("w", "/secure", { pin: "4321", newPin: "8765", keepKeyId: fresh.keyId })).data.token;
  devices.w = fresh;

  assert.equal((await post("w", day(1), lost)).status, 403, "lost phone cannot sign");
  assert.equal((await call("w", "/devices", { spki: lost.spki })).status, 410, "or enrol again");
  assert.equal((await post("w", day(1))).status, 200);
  assert.equal((await call("w", "/me")).data.intact, true, "old entries still verify");
  const current = tokens.w;
  tokens.w = lostToken;
  assert.equal((await call("w", "/me")).status, 401, "old session ended");
  tokens.w = current;
});

test("a session token cannot be altered", async () => {
  tokens.fake = issueToken(contractorId, 0).replace(contractorId, workerId);
  assert.equal((await call("fake", "/me")).status, 401);
});

test("repeated wrong PINs are locked out", async () => {
  // In parallel, because a guesser would not wait politely.
  const tries = await Promise.all(Array.from({ length: 12 }, () => call(null, "/login", { phone: "9111111111", pin: "0000" })));
  assert.equal(tries.filter((r) => r.status === 401).length, 5);
  assert.equal(tries.filter((r) => r.status === 429).length, 7);
});
