import { adminMigration, pool } from "./db";
await pool.query(adminMigration);
await pool.end();
console.log("Admin schema is up to date.");
