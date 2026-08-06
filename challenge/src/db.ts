import pg from "pg";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX ?? 10),
});

export const challengeMigration = `
CREATE SCHEMA IF NOT EXISTS challenge;
CREATE TABLE IF NOT EXISTS challenge.daily_challenges (
  challenge_date date PRIMARY KEY,
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  seed text NOT NULL,
  question_count integer NOT NULL DEFAULT 10 CHECK (question_count BETWEEN 1 AND 20),
  questions jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE challenge.daily_challenges ADD COLUMN IF NOT EXISTS version uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE challenge.daily_challenges ADD COLUMN IF NOT EXISTS question_count integer NOT NULL DEFAULT 10;
CREATE TABLE IF NOT EXISTS challenge.settings (
  key text PRIMARY KEY,
  value integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO challenge.settings(key, value) VALUES ('daily_question_count', 10) ON CONFLICT (key) DO NOTHING;
CREATE TABLE IF NOT EXISTS challenge.attempts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  username varchar(24) NOT NULL,
  challenge_date date NOT NULL REFERENCES challenge.daily_challenges(challenge_date),
  challenge_version uuid,
  status varchar(16) NOT NULL DEFAULT 'playing',
  current_index integer NOT NULL DEFAULT 0,
  correct_answers integer NOT NULL DEFAULT 0,
  wrong_answers integer NOT NULL DEFAULT 0,
  correct_time_ms bigint NOT NULL DEFAULT 0,
  current_presented_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (user_id, challenge_date)
);
ALTER TABLE challenge.attempts ADD COLUMN IF NOT EXISTS challenge_version uuid;
UPDATE challenge.attempts a SET challenge_version = d.version
FROM challenge.daily_challenges d WHERE a.challenge_date = d.challenge_date AND a.challenge_version IS NULL;
ALTER TABLE challenge.attempts ALTER COLUMN challenge_version SET NOT NULL;
CREATE TABLE IF NOT EXISTS challenge.answers (
  attempt_id uuid NOT NULL REFERENCES challenge.attempts(id) ON DELETE CASCADE,
  question_index integer NOT NULL,
  selected_day varchar(16) NOT NULL,
  correct boolean NOT NULL,
  response_time_ms integer NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (attempt_id, question_index)
);
CREATE INDEX IF NOT EXISTS challenge_attempt_ranking
  ON challenge.attempts(challenge_date, correct_answers DESC, correct_time_ms ASC)
  WHERE status = 'completed';
`;
