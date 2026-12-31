import express, { type Request, type Response, type NextFunction } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { z } from "zod";
import { pool } from "./db.ts";
import { append, checkChain, keysFor, loadChain, Rejected } from "./chain.ts";
import { checkPin, hashPin, issueToken, readToken, signText, verifyText } from "./crypto.ts";
import { canonical, checkDeviceSignature, sha256Hex, type SignedIntent } from "../shared/intent.ts";
import type { Row } from "../shared/verify.ts";
import { addDays, BACKDATE_LIMIT_DAYS, fold, summarize, todayIST, type Role } from "../shared/ledger.ts";

type User = { id: string; role: Role; name: string; phone: string };
type Authed = Request & { user: User };

const phone = z.string().regex(/^\d{10}$/, "Enter a 10 digit mobile number");
const pin = z.string().regex(/^\d{4}$/, "PIN must be 4 digits");
const name = z.string().trim().min(2).max(60);
const date = z.iso.date(); // rejects days that do not exist, such as 30 February
const uuid = z.uuid();
const paise = z.number().int().positive().max(10_000_000);
const target = { id: uuid, workerId: uuid };

const schemas = {
  register: z.object({ name, phone, pin, role: z.enum(["worker", "contractor"]) }),
  login: z.object({ phone, pin }),
  signed: z.object({ intent: z.string().max(2000), keyId: z.string().max(64), deviceSig: z.string().max(200) }),
  intent: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("work"), ...target, contractorId: uuid, siteId: uuid, date, wagePaise: paise, dayFraction: z.union([z.literal(0.5), z.literal(1)]) }),
    z.strictObject({ kind: z.literal("payment"), ...target, contractorId: uuid, date, amountPaise: paise, method: z.enum(["cash", "upi", "bank"]) }),
    z.strictObject({ kind: z.literal("confirm"), ...target, refId: uuid, refHash: z.string() }),
    z.strictObject({ kind: z.literal("dispute"), ...target, refId: uuid, refHash: z.string(), reason: z.string().min(1).max(200) }),
  ]),
};

/** Check the phone's signature before trusting a single field. */
async function openIntent(user: User, signed: SignedIntent) {
  let raw: unknown;
  try { raw = JSON.parse(signed.intent); } catch { throw new Rejected("Unreadable entry"); }
  const intent = schemas.intent.parse(raw);
  if (canonical(intent) !== signed.intent) throw new Rejected("Unreadable entry");
  const key = (await pool.query("SELECT spki FROM devices WHERE id = $1 AND user_id = $2 AND NOT revoked", [signed.keyId, user.id])).rows[0];
  if (!key) throw new Rejected("This phone is not registered. Log in again", 403);
  if (!(await checkDeviceSignature(key.spki, signed.intent, signed.deviceSig))) throw new Rejected("Signature does not match", 403);
  return intent;
}

/** Signed text of each entry, so the other phone can check what it is about to confirm. */
const intentsOf = (chain: Row[]) => new Map(chain.flatMap((r) => (r.type === "WORK_LOGGED" || r.type === "PAYMENT_LOGGED" ? [[r.payload.id, r.intent] as const] : [])));

const handle = (fn: (req: Authed, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as Authed, res).catch(next);

function checkDate(value: string) {
  const today = todayIST();
  if (value > today) throw new Rejected("Date cannot be in the future");
  if (value < addDays(today, -BACKDATE_LIMIT_DAYS)) throw new Rejected(`Only the last ${BACKDATE_LIMIT_DAYS} days can be logged`);
}

/** Fixed-window counter. Per process; use a shared store when scaled out. */
function counter(max: number, windowMs: number) {
  const seen = new Map<string, { n: number; until: number }>();
  setInterval(() => { for (const [k, v] of seen) if (v.until < Date.now()) seen.delete(k); }, windowMs).unref();
  return {
    /** Count first, then decide, so parallel requests cannot slip through together. */
    hit(key: string) {
      const now = Date.now();
      let v = seen.get(key);
      if (!v || v.until < now) seen.set(key, (v = { n: 0, until: now + windowMs }));
      return ++v.n <= max;
    },
    clear: (key: string) => seen.delete(key),
  };
}

async function workersOf(contractorId: string) {
  const { rows } = await pool.query(
    `SELECT DISTINCT u.id, u.name, u.phone, s.id AS "siteId", s.name AS "siteName" FROM memberships m
       JOIN sites s ON s.id = m.site_id JOIN users u ON u.id = m.worker_id
      WHERE s.contractor_id = $1 ORDER BY u.name`,
    [contractorId],
  );
  return rows as { id: string; name: string; phone: string; siteId: string; siteName: string }[];
}

/** Which worker's ledger is this request about, and may this user touch it? */
async function targetWorker(user: User, workerId?: string) {
  if (user.role === "worker") return user.id;
  if (!workerId || !(await workersOf(user.id)).some((w) => w.id === workerId)) throw new Rejected("Not your worker", 403);
  return workerId;
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));
  const pinTries = counter(5, 15 * 60_000);
  const perIp = counter(120, 60_000);
  const limited: express.RequestHandler = (req, res, next) =>
    perIp.hit(req.ip ?? "") ? next() : void res.status(429).json({ error: "Too many requests. Try again in a minute" });

  app.use((_req, res, next) => {
    res.set({
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      ...(process.env.NODE_ENV === "production" ? { "Strict-Transport-Security": "max-age=31536000" } : {}),
    });
    next();
  });
  app.get("/healthz", handle(async (_req, res) => { await pool.query("SELECT 1"); res.json({ ok: true }); }));
  app.use(["/api/register", "/api/login", "/api/verify", "/api/sites/join"], limited);
  app.use(express.json({ limit: "20kb" }));

  app.post("/api/register", handle(async (req, res) => {
    const b = schemas.register.parse(req.body);
    const id = randomUUID();
    const { rowCount } = await pool.query("INSERT INTO users VALUES ($1,$2,$3,$4,$5) ON CONFLICT (phone) DO NOTHING", [id, b.role, b.name, b.phone, hashPin(b.pin)]);
    if (!rowCount) throw new Rejected("This number is already registered", 409);
    res.json({ token: issueToken(id, 0) });
  }));

  app.post("/api/login", handle(async (req, res) => {
    const b = schemas.login.parse(req.body);
    if (!pinTries.hit(b.phone)) throw new Rejected("Too many attempts. Try again in 15 minutes", 429);
    const { rows } = await pool.query("SELECT id, pin_hash, session_epoch FROM users WHERE phone = $1", [b.phone]);
    if (!rows[0] || !checkPin(b.pin, rows[0].pin_hash)) throw new Rejected("Wrong number or PIN", 401);
    pinTries.clear(b.phone);
    res.json({ token: issueToken(rows[0].id, rows[0].session_epoch) });
  }));

  // Public: anyone holding the link or QR can check a certificate.
  app.get("/api/verify/:id", handle(async (req, res) => {
    const { rows } = await pool.query("SELECT worker_id, body, sig FROM certificates WHERE id = $1", [req.params.id]);
    if (!rows[0]) throw new Rejected("Certificate not found", 404);
    const { worker_id, body, sig } = rows[0];
    if (!verifyText(body, sig)) return res.json({ valid: false, problem: "The certificate itself was altered" });
    const cert = JSON.parse(body);
    const chain = await loadChain(worker_id);
    const check = await checkChain(worker_id, chain);
    if (!check.ok) return res.json({ valid: false, problem: `Record #${check.brokenAt} ${check.why}` });
    if (chain[cert.headSeq - 1]?.hash !== cert.headHash) return res.json({ valid: false, problem: "Records this certificate was based on are missing" });
    // Recount from the signed records: the claim itself must not depend on trusting our server.
    const s = summarize(chain.slice(0, cert.headSeq), cert.to);
    if (s.daysWorked !== cert.daysWorked || s.eligible !== cert.eligible || s.windowStart !== cert.from) return res.json({ valid: false, problem: "The certificate claims more or fewer days than the records show" });
    res.json({ valid: true, certificate: cert });
  }));

  // --- authenticated routes ---
  const api = express.Router();

  api.use(async (req, res, next) => {
    try {
      const token = readToken(req.headers.authorization?.replace("Bearer ", "") ?? "");
      const user = token && (await pool.query("SELECT id, role, name, phone FROM users WHERE id = $1 AND session_epoch = $2", [token.userId, token.epoch])).rows[0];
      if (!user) return void res.status(401).json({ error: "Please log in" });
      (req as Authed).user = user;
      next();
    } catch (err) {
      next(err);
    }
  });

  api.get("/me", handle(async (req, res) => {
    const u = req.user;
    // Phones poll this. Answer "unchanged" cheaply instead of resending and re-verifying everything.
    const v = (await pool.query(
      `WITH mine AS (SELECT m.worker_id, m.site_id FROM memberships m JOIN sites s ON s.id = m.site_id WHERE m.worker_id = $1 OR s.contractor_id = $1)
       SELECT (SELECT count(*) FROM events WHERE worker_id = $1 OR worker_id IN (SELECT worker_id FROM mine)) AS events,
              (SELECT count(*) FROM mine) AS members, (SELECT count(*) FROM sites WHERE contractor_id = $1) AS sites`, [u.id])).rows[0];
    const version = `${u.id}.${todayIST()}.${v.events}.${v.members}.${v.sites}`;
    if (req.query.v === version) return res.json({ unchanged: true });
    if (u.role === "worker") {
      const chain = await loadChain(u.id);
      const sites = (await pool.query(
        `SELECT s.id, s.name, s.contractor_id AS "contractorId", c.name AS "contractorName" FROM memberships m
           JOIN sites s ON s.id = m.site_id JOIN users c ON c.id = s.contractor_id WHERE m.worker_id = $1 ORDER BY s.name`, [u.id])).rows;
      return res.json({ version, user: u, sites, summary: summarize(chain), ...fold(chain), intents: Object.fromEntries(intentsOf(chain)), intact: (await checkChain(u.id, chain)).ok });
    }
    const sites = (await pool.query("SELECT id, name, code FROM sites WHERE contractor_id = $1 ORDER BY name", [u.id])).rows;
    const members = await workersOf(u.id);
    const workers = await Promise.all([...new Set(members.map((m) => m.id))].map(async (id) => {
      const mine = members.filter((m) => m.id === id);
      const chain = await loadChain(id);
      const { work, payments } = fold(chain);
      const intents = intentsOf(chain);
      const w = work.filter((x) => x.contractorId === u.id);
      const p = payments.filter((x) => x.contractorId === u.id);
      const earned = w.filter((x) => x.status === "confirmed").reduce((s, x) => s + Math.round(x.wagePaise * x.dayFraction), 0);
      const paid = p.filter((x) => x.status === "confirmed").reduce((s, x) => s + x.amountPaise, 0);
      return { id, name: mine[0].name, siteIds: mine.map((m) => m.siteId), work: w, payments: p, intents: Object.fromEntries([...w, ...p].map((x) => [x.id, intents.get(x.id)])), duePaise: earned - paid };
    }));
    res.json({ version, user: u, sites, workers });
  }));

  api.post("/sites", handle(async (req, res) => {
    if (req.user.role !== "contractor") throw new Rejected("Contractors only", 403);
    const b = z.object({ name }).parse(req.body);
    const code = randomBytes(3).toString("hex").toUpperCase();
    await pool.query("INSERT INTO sites VALUES ($1,$2,$3,$4)", [randomUUID(), req.user.id, b.name, code]);
    res.json({ code });
  }));

  api.post("/sites/join", handle(async (req, res) => {
    if (req.user.role !== "worker") throw new Rejected("Workers only", 403);
    const b = z.object({ code: z.string().trim().toUpperCase() }).parse(req.body);
    const site = (await pool.query("SELECT id FROM sites WHERE code = $1", [b.code])).rows[0];
    if (!site) throw new Rejected("No site with that code", 404);
    await pool.query("INSERT INTO memberships VALUES ($1,$2) ON CONFLICT DO NOTHING", [site.id, req.user.id]);
    res.json({ ok: true });
  }));

  // Register the public half of this phone's key. The private half never leaves the phone.
  api.post("/devices", handle(async (req, res) => {
    const { spki } = z.object({ spki: z.string().max(300) }).parse(req.body);
    const id = await sha256Hex(spki);
    await pool.query("INSERT INTO devices VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING", [id, req.user.id, spki]);
    const { rows } = await pool.query("SELECT revoked FROM devices WHERE id = $1 AND user_id = $2", [id, req.user.id]);
    if (!rows[0]) throw new Rejected("This key belongs to another account", 409);
    if (rows[0].revoked) throw new Rejected("This phone's key was blocked", 410);
    res.json({ keyId: id });
  }));

  // Lost phone: new PIN, every other phone's key blocked, every other session ended.
  // Entries those phones already signed stay valid.
  api.post("/secure", handle(async (req, res) => {
    const b = z.object({ pin, newPin: pin, keepKeyId: z.string() }).parse(req.body);
    const u = req.user;
    if (!pinTries.hit(u.phone)) throw new Rejected("Too many attempts. Try again in 15 minutes", 429);
    const { rows } = await pool.query("SELECT pin_hash FROM users WHERE id = $1", [u.id]);
    if (!checkPin(b.pin, rows[0].pin_hash)) throw new Rejected("Wrong PIN", 403);
    pinTries.clear(u.phone);
    // One statement, so a failure cannot leave the account half secured.
    const done = await pool.query(
      `WITH blocked AS (UPDATE devices SET revoked = TRUE WHERE user_id = $1 AND id <> $3)
       UPDATE users SET pin_hash = $2, session_epoch = session_epoch + 1 WHERE id = $1 RETURNING session_epoch`,
      [u.id, hashPin(b.newPin), b.keepKeyId]);
    res.json({ token: issueToken(u.id, done.rows[0].session_epoch) });
  }));

  // The only way to write to a ledger: a signed intent.
  api.post("/events", handle(async (req, res) => {
    const u = req.user;
    const signed = schemas.signed.parse(req.body);
    const i = await openIntent(u, signed);
    if ((await targetWorker(u, i.workerId)) !== i.workerId) throw new Rejected("Not your ledger", 403);
    const save = (build: Parameters<typeof append>[4]) => append(i.workerId, u, i.id, signed, build);

    if (i.kind === "work" || i.kind === "payment") {
      checkDate(i.date);
      if (u.role === "contractor" && i.contractorId !== u.id) throw new Rejected("Not your entry", 403);
      const site = (await pool.query(
        `SELECT s.id, s.name, c.name AS contractor_name FROM sites s JOIN users c ON c.id = s.contractor_id
           JOIN memberships m ON m.site_id = s.id AND m.worker_id = $1
          WHERE s.contractor_id = $2 AND ($3::text IS NULL OR s.id = $3) LIMIT 1`,
        [i.workerId, i.contractorId, i.kind === "work" ? i.siteId : null])).rows[0];
      if (!site) throw new Rejected("Worker is not on this site", 403);
      await save((history) => {
        const { work, payments } = fold(history);
        if ([...work, ...payments].some((x) => x.id === i.id)) throw new Rejected("Duplicate entry", 409);
        if (i.kind === "payment")
          return { type: "PAYMENT_LOGGED", payload: { id: i.id, date: i.date, contractorId: i.contractorId, contractorName: site.contractor_name, amountPaise: i.amountPaise, method: i.method } };
        if (work.some((w) => w.date === i.date && w.siteId === i.siteId && w.status !== "disputed")) throw new Rejected("This day is already logged for this site", 409);
        return { type: "WORK_LOGGED", payload: { id: i.id, date: i.date, siteId: i.siteId, siteName: site.name, contractorId: i.contractorId, contractorName: site.contractor_name, wagePaise: i.wagePaise, dayFraction: i.dayFraction } };
      });
    } else {
      const chain = await loadChain(i.workerId);
      const refIntent = intentsOf(chain).get(i.refId);
      if (!refIntent) throw new Rejected("Entry not found", 404);
      if ((await sha256Hex(refIntent)) !== i.refHash) throw new Rejected("The entry you saw is not the one stored", 409);
      await save((history) => {
        const { work, payments } = fold(history);
        const item = [...work, ...payments].find((x) => x.id === i.refId);
        if (!item || (u.role === "contractor" && item.contractorId !== u.id)) throw new Rejected("Entry not found", 404);
        if (item.loggedBy === u.role) throw new Rejected("The other side has to confirm this", 403);
        if (item.status !== "pending") throw new Rejected("Already resolved", 409);
        return i.kind === "confirm" ? { type: "CONFIRMED", payload: { refId: i.refId } } : { type: "DISPUTED", payload: { refId: i.refId, reason: i.reason } };
      });
    }
    res.json({ ok: true });
  }));

  // Everything needed to check the ledger without us: see tools/verify.ts.
  api.get("/export", handle(async (req, res) => {
    if (req.user.role !== "worker") throw new Rejected("Workers only", 403);
    const rows = await loadChain(req.user.id);
    res.json({ workerId: req.user.id, rows, keys: await keysFor(rows) });
  }));

  api.post("/certificates", handle(async (req, res) => {
    if (req.user.role !== "worker") throw new Rejected("Workers only", 403);
    const chain = await loadChain(req.user.id);
    const s = summarize(chain);
    if (!s.daysWorked) throw new Rejected("No confirmed days yet");
    if (!(await checkChain(req.user.id, chain)).ok) throw new Rejected("Records failed the integrity check", 409);
    const id = randomBytes(12).toString("base64url");
    const head = chain[chain.length - 1];
    // Disclose only what a verifier needs: no phone number, no wage amounts.
    const body = canonical({ id, workerName: req.user.name, issuedAt: new Date().toISOString(), from: s.windowStart, to: s.windowEnd, daysWorked: s.daysWorked, eligible: s.eligible, contractors: s.contractors, headSeq: head.seq, headHash: head.hash });
    await pool.query("INSERT INTO certificates VALUES ($1,$2,$3,$4)", [id, req.user.id, body, signText(body)]);
    const url = `${process.env.PUBLIC_URL ?? req.get("origin") ?? `${req.protocol}://${req.get("host")}`}/verify/${id}`;
    res.json({ id, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 240 }) });
  }));

  app.use("/api", api);

  const dist = fileURLToPath(new URL("../web/dist", import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile("index.html", { root: dist }));
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    if (err instanceof Rejected) return res.status(err.status).json({ error: err.message });
    const status = (err as { status?: number }).status; // malformed or oversized body
    if (status && status >= 400 && status < 500) return res.status(status).json({ error: "Bad request" });
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  });
  return app;
}
