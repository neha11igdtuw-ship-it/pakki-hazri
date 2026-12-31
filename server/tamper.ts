// Stage demo: play a dishonest database admin and quietly raise one wage.
import { pool, requireDemoDatabase } from "./db.ts";

requireDemoDatabase();
const phone = process.argv[2] ?? "9000000001";
const { rowCount } = await pool.query(
  `UPDATE events SET payload = jsonb_set(payload, '{wagePaise}', '99900')
    WHERE (worker_id, seq) = (SELECT e.worker_id, e.seq FROM events e JOIN users u ON u.id = e.worker_id
                               WHERE u.phone = $1 AND e.type = 'WORK_LOGGED' ORDER BY e.seq LIMIT 1)`,
  [phone],
);
console.log(rowCount ? "Edited one record directly in the database. Re-check the certificate. Restore with: npm run seed" : "Nothing to edit");
await pool.end();
