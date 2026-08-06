import crypto from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import { days, type WeekdayName } from "@date-trainer/shared";
import { challengeMigration, pool } from "./db";
import { ensureDailyChallenge, finalizePreviousAttempts, getDailyQuestionCount, isCorrect, isValidDailyQuestionCount, publicQuestion, utcDate, type DailyQuestion } from "./service";

const port = Number(process.env.PORT ?? 3003);
const authUrl = process.env.AUTH_INTERNAL_URL ?? "http://127.0.0.1:3002";
const internalKey = process.env.INTERNAL_API_KEY ?? "development-internal-key";
const sessionCookie = "date_trainer_session";

type User = { id: string; username: string; email: string };
type AuthenticatedRequest = Request & { user?: User };

function readCookie(request: Request, name: string) {
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const [key, value] = part.trim().split("=");
    if (key === name && value) return decodeURIComponent(value);
  }
  return undefined;
}

async function requireUser(request: AuthenticatedRequest, response: Response, next: NextFunction) {
  try {
    const authResponse = await fetch(`${authUrl}/internal/sessions/validate`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-api-key": internalKey },
      body: JSON.stringify({ sessionId: readCookie(request, sessionCookie) }),
    });
    if (!authResponse.ok) {
      response.status(401).json({ error: "Authentication required." });
      return;
    }
    const result = (await authResponse.json()) as { user: User };
    request.user = result.user;
    next();
  } catch (error) {
    next(error);
  }
}

async function loadAttempt(userId: string, day: string) {
  const result = await pool.query(
    `SELECT id, status, current_index AS "currentIndex", correct_answers AS "correctAnswers",
            wrong_answers AS "wrongAnswers", correct_time_ms::int AS "correctTimeMs",
            challenge_version AS "challengeVersion", current_presented_at AS "presentedAt", completed_at AS "completedAt"
     FROM challenge.attempts WHERE user_id = $1 AND challenge_date = $2`,
    [userId, day],
  );
  return result.rows[0] ?? null;
}

const app = express();
app.use(express.json({ limit: "16kb" }));
app.get("/health/live", (_request, response) => response.json({ ok: true }));
app.get("/health/ready", async (_request, response) => {
  try {
    await pool.query("SELECT 1");
    response.json({ ok: true });
  } catch {
    response.status(503).json({ ok: false });
  }
});

app.get("/api/daily/today", requireUser, async (request: AuthenticatedRequest, response) => {
  const day = utcDate();
  const daily = await ensureDailyChallenge(pool, day);
  const attempt = await loadAttempt(request.user!.id, day);
  response.json({
    date: day,
    questionCount: daily.questionCount,
    challengeVersion: daily.version,
    attempt,
    question:
      attempt?.status === "playing" ? publicQuestion(daily.questions[attempt.currentIndex]) : null,
  });
});

app.post("/api/daily/today/start", requireUser, async (request: AuthenticatedRequest, response) => {
  const day = utcDate();
  const daily = await ensureDailyChallenge(pool, day);
  await pool.query(
    `INSERT INTO challenge.attempts(id, user_id, username, challenge_date, challenge_version)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id, challenge_date) DO NOTHING`,
    [crypto.randomUUID(), request.user!.id, request.user!.username, day, daily.version],
  );
  const attempt = await loadAttempt(request.user!.id, day);
  response.json({ attempt, questionCount: daily.questionCount, challengeVersion: daily.version, question: attempt.status === "playing" ? publicQuestion(daily.questions[attempt.currentIndex]) : null });
});

app.post("/api/daily/today/answers", requireUser, async (request: AuthenticatedRequest, response) => {
  const body = request.body as { questionId?: number; challengeVersion?: string; answer?: WeekdayName };
  if (!Number.isInteger(body.questionId) || !days.includes(body.answer as WeekdayName)) {
    response.status(400).json({ error: "Invalid daily answer." });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const day = utcDate();
    const daily = await ensureDailyChallenge(client, day);
    if (body.challengeVersion !== daily.version) {
      await client.query("ROLLBACK");
      response.status(409).json({ code: "DAILY_CHALLENGE_RESET", error: "Today’s challenge was reset by an administrator." });
      return;
    }
    const result = await client.query<{
      id: string; current_index: number; current_presented_at: Date; status: string; challenge_version: string;
    }>(
      `SELECT id, current_index, current_presented_at, status, challenge_version FROM challenge.attempts
       WHERE user_id = $1 AND challenge_date = $2 FOR UPDATE`,
      [request.user!.id, day],
    );
    const attempt = result.rows[0];
    if (!attempt || attempt.status !== "playing") {
      await client.query("ROLLBACK");
      response.status(409).json({ error: "No active daily attempt." });
      return;
    }
    if (attempt.challenge_version !== daily.version) {
      await client.query("ROLLBACK");
      response.status(409).json({ code: "DAILY_CHALLENGE_RESET", error: "Today’s challenge was reset by an administrator." });
      return;
    }
    const question = daily.questions[attempt.current_index] as DailyQuestion;
    if (question.id !== body.questionId) {
      await client.query("ROLLBACK");
      response.status(409).json({ error: "This is not the current question." });
      return;
    }
    const correct = isCorrect(question, body.answer!);
    const responseTimeMs = Math.max(0, Date.now() - new Date(attempt.current_presented_at).getTime());
    const nextIndex = attempt.current_index + 1;
    const completed = nextIndex >= daily.questions.length;
    await client.query(
      `INSERT INTO challenge.answers(attempt_id, question_index, selected_day, correct, response_time_ms)
       VALUES ($1, $2, $3, $4, $5)`,
      [attempt.id, attempt.current_index, body.answer, correct, responseTimeMs],
    );
    await client.query(
      `UPDATE challenge.attempts SET current_index = $2,
       correct_answers = correct_answers + $3, wrong_answers = wrong_answers + $4,
       correct_time_ms = correct_time_ms + $5, current_presented_at = now(),
       status = $6::varchar,
       completed_at = CASE WHEN $6::varchar = 'completed'::varchar THEN now() ELSE NULL END
       WHERE id = $1`,
      [attempt.id, nextIndex, correct ? 1 : 0, correct ? 0 : 1, correct ? responseTimeMs : 0, completed ? "completed" : "playing"],
    );
    await client.query("COMMIT");
    const updated = await loadAttempt(request.user!.id, day);
    response.json({
      correct,
      correctAnswer: getAnswer(question),
      responseTimeMs,
      attempt: updated,
      questionCount: daily.questionCount,
      challengeVersion: daily.version,
      question: completed ? null : publicQuestion(daily.questions[nextIndex]),
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as { code?: string }).code === "23505") {
      response.status(409).json({ error: "Question already answered." });
      return;
    }
    throw error;
  } finally {
    client.release();
  }
});

function getAnswer(question: DailyQuestion) {
  const date = new Date(Date.UTC(question.year, question.monthIndex, question.day));
  return days[(date.getUTCDay() + 6) % 7];
}

app.get("/api/daily/today/leaderboard", requireUser, async (request: AuthenticatedRequest, response) => {
  const day = utcDate();
  const rankings = await pool.query(
    `WITH ranked AS (
       SELECT user_id, username, correct_answers AS "correctAnswers",
              wrong_answers AS "wrongAnswers", correct_time_ms::int AS "correctTimeMs",
              row_number() OVER (ORDER BY correct_answers DESC, correct_time_ms ASC, completed_at ASC, username ASC)::int AS rank
       FROM challenge.attempts WHERE challenge_date = $1 AND status = 'completed'
     ) SELECT * FROM ranked WHERE rank <= 10 OR user_id = $2 ORDER BY rank`,
    [day, request.user!.id],
  );
  const fastest = await pool.query(
    `SELECT a.username, q.value->>'label' AS "dateLabel", n.response_time_ms AS "responseTimeMs"
     FROM challenge.answers n JOIN challenge.attempts a ON a.id = n.attempt_id
     JOIN challenge.daily_challenges d ON d.challenge_date = a.challenge_date
     JOIN LATERAL jsonb_array_elements(d.questions) WITH ORDINALITY q(value, ordinality)
       ON q.ordinality = n.question_index + 1
     WHERE a.challenge_date = $1 AND n.correct = true
     ORDER BY n.response_time_ms ASC, n.answered_at ASC LIMIT 1`,
    [day],
  );
  response.json({ date: day, entries: rankings.rows.filter((row) => row.rank <= 10), me: rankings.rows.find((row) => row.user_id === request.user!.id) ?? null, fastestGuess: fastest.rows[0] ?? null });
});

function internal(request: Request) {
  return request.header("x-internal-api-key") === internalKey;
}

app.get("/internal/admin/settings/daily", async (request, response) => {
  if (!internal(request)) return response.status(403).json({ error: "Forbidden." });
  response.json({ questionCount: await getDailyQuestionCount(pool) });
});

app.put("/internal/admin/settings/daily", async (request, response) => {
  if (!internal(request)) return response.status(403).json({ error: "Forbidden." });
  const questionCount = Number(request.body?.questionCount);
  if (!isValidDailyQuestionCount(questionCount)) return response.status(400).json({ error: "Daily question count must be between 1 and 20." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(20260806)");
    const current = await getDailyQuestionCount(client);
    if (current === questionCount) {
      await client.query("COMMIT");
      return response.json({ questionCount, reset: false, invalidatedAttempts: 0 });
    }
    if (request.body?.resetToday !== true) {
      await client.query("ROLLBACK");
      return response.status(409).json({ code: "RESET_REQUIRED", error: "Changing the count requires resetting today’s attempts." });
    }
    const day = utcDate();
    const deleted = await client.query("DELETE FROM challenge.attempts WHERE challenge_date = $1", [day]);
    await client.query("DELETE FROM challenge.daily_challenges WHERE challenge_date = $1", [day]);
    await client.query("UPDATE challenge.settings SET value = $1, updated_at = now() WHERE key = 'daily_question_count'", [questionCount]);
    const daily = await ensureDailyChallenge(client, day);
    await client.query("COMMIT");
    response.json({ questionCount, challengeVersion: daily.version, reset: true, invalidatedAttempts: deleted.rowCount ?? 0 });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  console.error(error);
  response.status(500).json({ error: "Internal server error." });
});

await pool.query(challengeMigration);

if (process.env.RUN_DAILY_MAINTENANCE === "true") {
  const maintainDailyChallenge = async () => {
    try {
      await finalizePreviousAttempts(pool);
    } catch (error) {
      console.error("Daily challenge maintenance failed", error);
    }
  };

  await maintainDailyChallenge();
  setInterval(maintainDailyChallenge, 60_000);
  console.log("Daily challenge maintenance enabled.");
}

app.listen(port, () => console.log(`Daily challenge service listening on ${port}`));
