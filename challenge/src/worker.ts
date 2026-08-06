import { challengeMigration, pool } from "./db";
import { finalizePreviousAttempts } from "./service";

await pool.query(challengeMigration);

async function run() {
  try {
    await finalizePreviousAttempts(pool);
  } catch (error) {
    console.error("Daily worker failed", error);
  }
}

await run();
setInterval(run, 60_000);
console.log("Daily challenge worker started.");
