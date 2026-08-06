import { challengeMigration, pool } from "./db";

await pool.query(challengeMigration);
await pool.end();
console.log("Challenge schema is up to date.");
