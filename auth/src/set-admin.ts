import { authMigration, pool } from "./db";

const emailIndex = process.argv.indexOf("--email");
const email = emailIndex >= 0 ? process.argv[emailIndex + 1]?.trim().toLocaleLowerCase("en-US") : undefined;
if (!email) {
  console.error("Usage: npm --workspace auth run set-admin -- --email admin@example.com");
  process.exitCode = 1;
} else {
  await pool.query(authMigration);
  const result = await pool.query(
    "UPDATE auth.users SET role = 'admin', deleted_at = NULL WHERE email_normalized = $1 RETURNING username, email",
    [email],
  );
  if (!result.rows[0]) {
    console.error(`No account found for ${email}.`);
    process.exitCode = 1;
  } else {
    console.log(`Promoted ${result.rows[0].username} (${result.rows[0].email}) to admin.`);
  }
}
await pool.end();
