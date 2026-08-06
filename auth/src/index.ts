import crypto from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import express, { type Request, type Response } from "express";
import { createClient } from "redis";
import { authMigration, pool } from "./db";

const port = Number(process.env.PORT ?? 3002);
const redisUrl = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
const internalKey = process.env.INTERNAL_API_KEY ?? "development-internal-key";
const secureCookies = process.env.NODE_ENV === "production";
const idleSeconds = 7 * 24 * 60 * 60;
const absoluteSeconds = 30 * 24 * 60 * 60;
const sessionCookie = "date_trainer_session";

type PublicUser = { id: string; username: string; email: string; role: "user" | "admin" };
type StoredSession = { userId: string; createdAt: number };

const redis = createClient({ url: redisUrl });
redis.on("error", (error) => console.error("Redis error", error));

function normalize(value: string) {
  return value.trim().toLocaleLowerCase("en-US");
}

function parseCookies(request: Request) {
  return Object.fromEntries(
    (request.headers.cookie ?? "")
      .split(";")
      .map((part) => part.trim().split("="))
      .filter(([key, value]) => key && value)
      .map(([key, value]) => [key, decodeURIComponent(value)]),
  );
}

function setSessionCookie(response: Response, sessionId: string) {
  response.cookie(sessionCookie, sessionId, {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "lax",
    path: "/",
    maxAge: absoluteSeconds * 1000,
  });
}

async function createSession(user: PublicUser) {
  const sessionId = crypto.randomBytes(32).toString("base64url");
  const stored: StoredSession = { userId: user.id, createdAt: Date.now() };
  await redis.set(`session:${sessionId}`, JSON.stringify(stored), { EX: idleSeconds });
  await redis.sAdd(`user-sessions:${user.id}`, sessionId);
  return sessionId;
}

async function readSession(sessionId: string | undefined) {
  if (!sessionId) return null;
  const raw = await redis.get(`session:${sessionId}`);
  if (!raw) return null;
  const stored = JSON.parse(raw) as Partial<StoredSession>;
  if (!stored.userId || !stored.createdAt) {
    await redis.del(`session:${sessionId}`);
    return null;
  }
  const remaining = Math.floor(
    (stored.createdAt + absoluteSeconds * 1000 - Date.now()) / 1000,
  );
  if (remaining <= 0) {
    await redis.del(`session:${sessionId}`);
    return null;
  }
  await redis.expire(`session:${sessionId}`, Math.min(idleSeconds, remaining));
  const result = await pool.query<PublicUser>(
    "SELECT id, username, email, role FROM auth.users WHERE id = $1 AND deleted_at IS NULL",
    [stored.userId],
  );
  if (!result.rows[0]) {
    await redis.del(`session:${sessionId}`);
    await redis.sRem(`user-sessions:${stored.userId}`, sessionId);
    return null;
  }
  return result.rows[0];
}

async function revokeUserSessions(userId: string) {
  const sessionIds = await redis.sMembers(`user-sessions:${userId}`);
  if (sessionIds.length > 0) await redis.del(sessionIds.map((id) => `session:${id}`));
  await redis.del(`user-sessions:${userId}`);
}

function isInternalRequest(request: Request) {
  return request.header("x-internal-api-key") === internalKey;
}

function validateRegistration(body: unknown) {
  const input = body as Record<string, unknown>;
  const username = typeof input?.username === "string" ? input.username.trim() : "";
  const email = typeof input?.email === "string" ? input.email.trim() : "";
  const password = typeof input?.password === "string" ? input.password : "";
  if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(username)) {
    return { error: "Username must be 3–24 letters, numbers, _ or -." } as const;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    return { error: "Enter a valid email address." } as const;
  }
  if (password.length < 12 || password.length > 128) {
    return { error: "Password must be between 12 and 128 characters." } as const;
  }
  return { username, email, password } as const;
}

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "16kb" }));

async function allowAuthenticationAttempt(request: Request, response: Response) {
  const key = `auth-rate:${request.ip ?? "unknown"}:${Math.floor(Date.now() / 900_000)}`;
  const attempts = await redis.incr(key);
  if (attempts === 1) await redis.expire(key, 900);
  if (attempts > 30) {
    response.status(429).json({ error: "Too many authentication attempts. Try again later." });
    return false;
  }
  return true;
}

app.get("/health/live", (_request, response) => response.json({ ok: true }));
app.get("/health/ready", async (_request, response) => {
  try {
    await Promise.all([pool.query("SELECT 1"), redis.ping()]);
    response.json({ ok: true });
  } catch {
    response.status(503).json({ ok: false });
  }
});

app.post("/api/auth/register", async (request, response) => {
  if (!(await allowAuthenticationAttempt(request, response))) return;
  const input = validateRegistration(request.body);
  if ("error" in input) {
    response.status(400).json(input);
    return;
  }
  try {
    const id = crypto.randomUUID();
    const passwordHash = await hash(input.password, {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const result = await pool.query<PublicUser>(
      `INSERT INTO auth.users
       (id, username, username_normalized, email, email_normalized, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, username, email, role`,
      [id, input.username, normalize(input.username), input.email, normalize(input.email), passwordHash],
    );
    const user = result.rows[0];
    setSessionCookie(response, await createSession(user));
    response.status(201).json({ user });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      response.status(409).json({ error: "Username or email is already registered." });
      return;
    }
    throw error;
  }
});

app.post("/api/auth/login", async (request, response) => {
  if (!(await allowAuthenticationAttempt(request, response))) return;
  const body = request.body as Record<string, unknown>;
  const login = typeof body?.login === "string" ? normalize(body.login) : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const result = await pool.query<PublicUser & { password_hash: string }>(
    `SELECT id, username, email, role, password_hash FROM auth.users
     WHERE (username_normalized = $1 OR email_normalized = $1) AND deleted_at IS NULL LIMIT 1`,
    [login],
  );
  const row = result.rows[0];
  if (!row || !(await verify(row.password_hash, password))) {
    response.status(401).json({ error: "Invalid login or password." });
    return;
  }
  const user = { id: row.id, username: row.username, email: row.email, role: row.role };
  setSessionCookie(response, await createSession(user));
  response.json({ user });
});

app.post("/api/auth/logout", async (request, response) => {
  const sessionId = parseCookies(request)[sessionCookie];
  if (sessionId) {
    const raw = await redis.get(`session:${sessionId}`);
    const stored = raw ? JSON.parse(raw) as Partial<StoredSession> : null;
    await redis.del(`session:${sessionId}`);
    if (stored?.userId) await redis.sRem(`user-sessions:${stored.userId}`, sessionId);
  }
  response.clearCookie(sessionCookie, { path: "/" });
  response.status(204).end();
});

app.get("/api/auth/session", async (request, response) => {
  const user = await readSession(parseCookies(request)[sessionCookie]);
  if (!user) {
    response.status(401).json({ user: null });
    return;
  }
  response.json({ user });
});

app.post("/internal/sessions/validate", async (request, response) => {
  if (!isInternalRequest(request)) {
    response.status(403).json({ valid: false });
    return;
  }
  const sessionId = (request.body as { sessionId?: string }).sessionId;
  const user = await readSession(sessionId);
  response.status(user ? 200 : 401).json({ valid: user !== null, user });
});

app.get("/internal/admin/users", async (request, response) => {
  if (!isInternalRequest(request)) return response.status(403).json({ error: "Forbidden." });
  const query = typeof request.query.query === "string" ? normalize(request.query.query) : "";
  const limit = Math.min(100, Math.max(1, Number(request.query.limit) || 25));
  const offset = Math.max(0, Number(request.query.cursor) || 0);
  const result = await pool.query(
    `SELECT id, username, email, role, deleted_at AS "deletedAt", created_at AS "createdAt",
            count(*) OVER()::int AS "totalCount"
     FROM auth.users
     WHERE ($1 = '' OR username_normalized LIKE '%' || $1 || '%' OR email_normalized LIKE '%' || $1 || '%')
     ORDER BY created_at DESC, id LIMIT $2 OFFSET $3`,
    [query, limit, offset],
  );
  response.json({ users: result.rows, nextCursor: offset + result.rows.length < (result.rows[0]?.totalCount ?? 0) ? String(offset + result.rows.length) : null });
});

app.post("/internal/admin/users", async (request, response) => {
  if (!isInternalRequest(request)) return response.status(403).json({ error: "Forbidden." });
  const input = validateRegistration(request.body);
  if ("error" in input) return response.status(400).json(input);
  try {
    const passwordHash = await hash(input.password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    const result = await pool.query(
      `INSERT INTO auth.users(id, username, username_normalized, email, email_normalized, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, username, email, role, created_at AS "createdAt"`,
      [crypto.randomUUID(), input.username, normalize(input.username), input.email, normalize(input.email), passwordHash],
    );
    response.status(201).json({ user: result.rows[0] });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return response.status(409).json({ error: "Username or email is already registered." });
    throw error;
  }
});

app.delete("/internal/admin/users/:userId", async (request, response) => {
  if (!isInternalRequest(request)) return response.status(403).json({ error: "Forbidden." });
  const result = await pool.query(
    `UPDATE auth.users SET deleted_at = now() WHERE id = $1 AND role = 'user' AND deleted_at IS NULL
     RETURNING id, username`,
    [request.params.userId],
  );
  if (!result.rows[0]) return response.status(409).json({ error: "Only active non-admin users can be deleted." });
  await revokeUserSessions(request.params.userId);
  response.json({ user: result.rows[0] });
});

app.put("/internal/admin/users/:userId/password", async (request, response) => {
  if (!isInternalRequest(request)) return response.status(403).json({ error: "Forbidden." });
  const password = typeof request.body?.password === "string" ? request.body.password : "";
  if (password.length < 12 || password.length > 128) return response.status(400).json({ error: "Password must be between 12 and 128 characters." });
  const passwordHash = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const result = await pool.query(
    `UPDATE auth.users SET password_hash = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING id, username`,
    [request.params.userId, passwordHash],
  );
  if (!result.rows[0]) return response.status(404).json({ error: "User not found." });
  await revokeUserSessions(request.params.userId);
  response.json({ user: result.rows[0] });
});

app.use((error: unknown, _request: Request, response: Response, _next: unknown) => {
  console.error(error);
  response.status(500).json({ error: "Internal server error." });
});

await redis.connect();
await pool.query(authMigration);
app.listen(port, () => console.log(`Authentication service listening on ${port}`));
