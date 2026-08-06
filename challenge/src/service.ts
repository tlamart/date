import crypto from "node:crypto";
import {
  createSeededRandom,
  getWeekdayName,
  makeRandomDate,
  type QuizDate,
} from "@date-trainer/shared";
import type { Pool, PoolClient } from "pg";

export type DailyQuestion = QuizDate & { id: number };
export type DailyChallengeData = { questions: DailyQuestion[]; version: string; questionCount: number };

function utcDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export async function getDailyQuestionCount(pool: Pool | PoolClient) {
  const result = await pool.query<{ value: number }>("SELECT value FROM challenge.settings WHERE key = 'daily_question_count'");
  return result.rows[0]?.value ?? 10;
}

export function isValidDailyQuestionCount(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= 20;
}

export function buildDailyQuestions(seed: string, questionCount: number): DailyQuestion[] {
  if (!isValidDailyQuestionCount(questionCount)) throw new RangeError("Daily question count must be between 1 and 20.");
  const random = createSeededRandom(seed);
  return Array.from({ length: questionCount }, (_, id) => ({ id, ...makeRandomDate(random) }));
}

export async function ensureDailyChallenge(pool: Pool | PoolClient, day = utcDate()): Promise<DailyChallengeData> {
  const existing = await pool.query<DailyChallengeData>(
    `SELECT questions, version, question_count AS "questionCount"
     FROM challenge.daily_challenges WHERE challenge_date = $1`,
    [day],
  );
  if (existing.rows[0]) return existing.rows[0];

  const questionCount = await getDailyQuestionCount(pool);
  const seed = crypto.randomBytes(24).toString("base64url");
  const questions = buildDailyQuestions(seed, questionCount);
  const inserted = await pool.query<DailyChallengeData>(
    `INSERT INTO challenge.daily_challenges(challenge_date, seed, question_count, questions)
     VALUES ($1, $2, $3, $4::jsonb)
     ON CONFLICT (challenge_date) DO UPDATE SET challenge_date = EXCLUDED.challenge_date
     RETURNING questions, version, question_count AS "questionCount"`,
    [day, seed, questionCount, JSON.stringify(questions)],
  );
  return inserted.rows[0];
}

export function publicQuestion(question: DailyQuestion) {
  return {
    id: question.id,
    day: question.day,
    monthIndex: question.monthIndex,
    year: question.year,
    label: question.label,
  };
}

export function isCorrect(question: DailyQuestion, answer: string) {
  return answer === getWeekdayName(question.year, question.monthIndex, question.day);
}

export async function finalizePreviousAttempts(pool: Pool) {
  const today = utcDate();
  await pool.query(
    `UPDATE challenge.attempts
     SET status = 'completed',
         wrong_answers = wrong_answers + (d.question_count - current_index),
         current_index = d.question_count,
         completed_at = now()
     FROM challenge.daily_challenges d
     WHERE challenge.attempts.challenge_date = d.challenge_date
       AND status = 'playing' AND challenge.attempts.challenge_date < $1`,
    [today],
  );
  await ensureDailyChallenge(pool, today);
}

export { utcDate };
