import { authMigration, pool } from "./db";

await pool.query(authMigration);
await pool.end();
console.log("Authentication schema is up to date.");
