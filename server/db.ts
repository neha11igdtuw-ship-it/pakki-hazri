import pg from "pg";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres:///pakki_hazri?host=/tmp",
});

// A dropped idle connection must not crash the server; the pool opens a new one.
pool.on("error", (err) => console.error("Database connection lost:", err.message));

/** Guard for scripts that wipe or falsify data. */
export function requireDemoDatabase() {
  const url = process.env.DATABASE_URL;
  const local = !url || /@(localhost|127\.0\.0\.1)[:/]|host=(\/tmp|\/var\/run)/.test(url);
  if (process.env.NODE_ENV === "production" || (!local && process.env.ALLOW_DEMO_DATA !== "1"))
    throw new Error("Refusing to touch a non-local database. Set ALLOW_DEMO_DATA=1 only for a demo database");
}

// Plain PostgreSQL that also runs on YugabyteDB: app-generated ids, no sequences.
export async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('worker','contractor')),
      name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, pin_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY, contractor_id TEXT NOT NULL REFERENCES users(id),
      name TEXT NOT NULL, code TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS memberships (
      site_id TEXT NOT NULL REFERENCES sites(id), worker_id TEXT NOT NULL REFERENCES users(id),
      PRIMARY KEY (site_id, worker_id));
    CREATE TABLE IF NOT EXISTS events (
      worker_id TEXT NOT NULL REFERENCES users(id), seq INT NOT NULL, type TEXT NOT NULL,
      payload JSONB NOT NULL, actor_id TEXT NOT NULL, actor_role TEXT NOT NULL,
      at TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL, sig TEXT NOT NULL,
      client_id TEXT NOT NULL,
      PRIMARY KEY (worker_id, seq), UNIQUE (actor_id, client_id));
    ALTER TABLE events ADD COLUMN IF NOT EXISTS intent TEXT;
    ALTER TABLE events ADD COLUMN IF NOT EXISTS key_id TEXT;
    ALTER TABLE events ADD COLUMN IF NOT EXISTS device_sig TEXT;
    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), spki TEXT NOT NULL);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS session_epoch INT NOT NULL DEFAULT 0;
    ALTER TABLE devices ADD COLUMN IF NOT EXISTS revoked BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE IF NOT EXISTS certificates (
      id TEXT PRIMARY KEY, worker_id TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL, sig TEXT NOT NULL);
  `);
}
