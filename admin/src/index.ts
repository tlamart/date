import express, { type NextFunction, type Request, type Response } from "express";
import { adminMigration, pool } from "./db";

const port = Number(process.env.PORT ?? 3004);
const authUrl = process.env.AUTH_INTERNAL_URL ?? "http://127.0.0.1:3002";
const challengeUrl = process.env.CHALLENGE_INTERNAL_URL ?? "http://127.0.0.1:3003";
const internalKey = process.env.INTERNAL_API_KEY ?? "development-internal-key";
type AdminUser = { id: string; username: string; email: string; role: "admin" };
type AdminRequest = Request & { admin?: AdminUser };

function sessionId(request: Request) {
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const [key, value] = part.trim().split("=");
    if (key === "date_trainer_session" && value) return decodeURIComponent(value);
  }
  return undefined;
}

async function requireAdmin(request: AdminRequest, response: Response, next: NextFunction) {
  try {
    const authResponse = await fetch(`${authUrl}/internal/sessions/validate`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-api-key": internalKey },
      body: JSON.stringify({ sessionId: sessionId(request) }),
    });
    const result = authResponse.ok ? await authResponse.json() as { user: AdminUser } : null;
    if (!result || result.user.role !== "admin") return response.status(403).json({ error: "Administrator access required." });
    request.admin = result.user;
    next();
  } catch (error) { next(error); }
}

async function audit(request: AdminRequest, action: string, target: string | null, succeeded: boolean, metadata: object = {}) {
  await pool.query(
    "INSERT INTO admin.audit_log(actor_id, action, target, succeeded, metadata) VALUES ($1, $2, $3, $4, $5::jsonb)",
    [request.admin!.id, action, target, succeeded, JSON.stringify(metadata)],
  );
}

async function relay(response: Response, upstream: globalThis.Response) {
  const body = await upstream.json().catch(() => ({}));
  response.status(upstream.status).json(body);
  return body;
}

const app = express();
app.use(express.json({ limit: "16kb" }));
app.get("/health/live", (_request, response) => response.json({ ok: true }));
app.get("/health/ready", async (_request, response) => {
  try { await pool.query("SELECT 1"); response.json({ ok: true }); }
  catch { response.status(503).json({ ok: false }); }
});
app.use("/api/admin", requireAdmin);

app.get("/api/admin/users", async (request, response) => {
  const query = new URLSearchParams();
  for (const key of ["query", "cursor", "limit"]) if (typeof request.query[key] === "string") query.set(key, request.query[key] as string);
  await relay(response, await fetch(`${authUrl}/internal/admin/users?${query}`, { headers: { "x-internal-api-key": internalKey } }));
});

app.post("/api/admin/users", async (request: AdminRequest, response) => {
  const upstream = await fetch(`${authUrl}/internal/admin/users`, { method: "POST", headers: { "content-type": "application/json", "x-internal-api-key": internalKey }, body: JSON.stringify(request.body) });
  const body = await relay(response, upstream) as { user?: { id: string } };
  await audit(request, "user.create", body.user?.id ?? null, upstream.ok);
});

app.delete("/api/admin/users/:userId", async (request: AdminRequest, response) => {
  const userId = String(request.params.userId);
  const upstream = await fetch(`${authUrl}/internal/admin/users/${userId}`, { method: "DELETE", headers: { "x-internal-api-key": internalKey } });
  await relay(response, upstream);
  await audit(request, "user.delete", userId, upstream.ok);
});

app.put("/api/admin/users/:userId/password", async (request: AdminRequest, response) => {
  const userId = String(request.params.userId);
  const upstream = await fetch(`${authUrl}/internal/admin/users/${userId}/password`, { method: "PUT", headers: { "content-type": "application/json", "x-internal-api-key": internalKey }, body: JSON.stringify(request.body) });
  await relay(response, upstream);
  await audit(request, "user.password", userId, upstream.ok);
});

app.get("/api/admin/settings/daily", async (_request, response) => {
  await relay(response, await fetch(`${challengeUrl}/internal/admin/settings/daily`, { headers: { "x-internal-api-key": internalKey } }));
});

app.put("/api/admin/settings/daily", async (request: AdminRequest, response) => {
  const upstream = await fetch(`${challengeUrl}/internal/admin/settings/daily`, { method: "PUT", headers: { "content-type": "application/json", "x-internal-api-key": internalKey }, body: JSON.stringify(request.body) });
  const body = await relay(response, upstream) as { invalidatedAttempts?: number; questionCount?: number };
  await audit(request, "daily.count", "daily_question_count", upstream.ok, { questionCount: body.questionCount, invalidatedAttempts: body.invalidatedAttempts });
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  console.error(error); response.status(500).json({ error: "Internal server error." });
});
await pool.query(adminMigration);
app.listen(port, () => console.log(`Admin service listening on ${port}`));
