import { createApp } from "./app.ts";
import { migrate, pool } from "./db.ts";

const port = Number(process.env.PORT ?? 8787);
await migrate();
const server = createApp().listen(port, () => console.log(`Pakki Hazri on http://localhost:${port}`));

for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.once(signal, () => server.close(() => pool.end().then(() => process.exit(0))));
