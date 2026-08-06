import { useEffect, useState } from "react";
import { days, formatElapsedTime, type QuizDate, type WeekdayName } from "@date-trainer/shared";

type Attempt = { status: "playing" | "completed"; currentIndex: number; correctAnswers: number; wrongAnswers: number; correctTimeMs: number; challengeVersion: string };
type DailyState = { date: string; questionCount: number; challengeVersion: string; attempt: Attempt | null; question: (QuizDate & { id: number }) | null };
type Leaderboard = { entries: Array<{ rank: number; username: string; correctAnswers: number; correctTimeMs: number }>; me: { rank: number } | null; fastestGuess: { username: string; dateLabel: string; responseTimeMs: number } | null };

export function DailyChallenge({ onHome }: { onHome: () => void }) {
  const [state, setState] = useState<DailyState | null>(null);
  const [leaderboard, setLeaderboard] = useState<Leaderboard | null>(null);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/daily/today");
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Unable to load the daily challenge.");
    setState(body);
    if (body.attempt?.status === "completed") await loadLeaderboard();
  }

  async function loadLeaderboard() {
    const response = await fetch("/api/daily/today/leaderboard");
    if (response.ok) setLeaderboard(await response.json());
  }

  useEffect(() => { load().catch((caught) => setError(String(caught.message ?? caught))); }, []);

  async function start() {
    setBusy(true);
    try {
      const response = await fetch("/api/daily/today/start", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setState((current) => ({ date: current?.date ?? "", ...body }));
    } catch (caught) { setError(String((caught as Error).message)); } finally { setBusy(false); }
  }

  async function answer(day: WeekdayName) {
    if (!state?.question || busy) return;
    setBusy(true);
    setResult("");
    try {
      const response = await fetch("/api/daily/today/answers", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ questionId: state.question.id, challengeVersion: state.challengeVersion, answer: day }),
      });
      const body = await response.json();
      if (!response.ok) {
        if (body.code === "DAILY_CHALLENGE_RESET") { setResult("Today’s challenge was reset by an administrator. Start the new challenge."); await load(); return; }
        throw new Error(body.error);
      }
      setResult(body.correct ? `Correct · ${formatElapsedTime(body.responseTimeMs)}` : `Wrong · ${body.correctAnswer}`);
      setState((current) => current ? { ...current, attempt: body.attempt, questionCount: body.questionCount, challengeVersion: body.challengeVersion, question: body.question } : current);
      if (body.attempt.status === "completed") await loadLeaderboard();
    } catch (caught) { setError(String((caught as Error).message)); } finally { setBusy(false); }
  }

  return (
    <div className="daily-panel">
      <div className="end-controls"><button className="control-button icon-button" type="button" aria-label="Home" onClick={onHome}>🏠</button></div>
      <h2>Daily challenge</h2>
      <p>{state?.date}</p>
      {error ? <p className="result error">{error}</p> : null}
      {state?.attempt === null ? <button className="control-button text-button" disabled={busy} onClick={start}>Start today’s {state.questionCount} dates</button> : null}
      {state?.question ? (
        <>
          <div className="score">{state.attempt?.currentIndex ?? 0}/{state.questionCount} · Correct {state.attempt?.correctAnswers ?? 0}</div>
          <div className="date-display">{state.question.label}</div>
          <div className="days">{days.map((day) => <button className="day-button" disabled={busy} key={day} onClick={() => answer(day)}>{day}</button>)}</div>
          <p className="result">{result}</p>
        </>
      ) : null}
      {state?.attempt?.status === "completed" ? <DailyResults attempt={state.attempt} questionCount={state.questionCount} leaderboard={leaderboard} /> : null}
    </div>
  );
}

function DailyResults({ attempt, questionCount, leaderboard }: { attempt: Attempt; questionCount: number; leaderboard: Leaderboard | null }) {
  return <div className="daily-results"><h3>Finished</h3><p>{attempt.correctAnswers} correct · {attempt.wrongAnswers} wrong · {formatElapsedTime(attempt.correctTimeMs)}</p>{leaderboard?.entries.map((entry) => <div className="ranking-row" key={entry.rank}><span>#{entry.rank}</span><strong>{entry.username}</strong><span>{entry.correctAnswers}/{questionCount}</span><span>{formatElapsedTime(entry.correctTimeMs)}</span></div>)}{leaderboard?.me && leaderboard.me.rank > 10 ? <p>Your rank: #{leaderboard.me.rank}</p> : null}{leaderboard?.fastestGuess ? <p>Fastest: {leaderboard.fastestGuess.username} · {formatElapsedTime(leaderboard.fastestGuess.responseTimeMs)} · {leaderboard.fastestGuess.dateLabel}</p> : null}</div>;
}
