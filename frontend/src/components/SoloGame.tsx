import {
  days,
  formatElapsedTime,
  type BestGuess,
  type QuizDate,
  type WeekdayName,
} from "@date-trainer/shared";

type ResultState = "idle" | "success" | "error" | "done";

type SoloGameProps = {
  bestGuess: BestGuess;
  currentAnswer: WeekdayName;
  currentDate: QuizDate | null;
  dateHidden: boolean;
  disableDayButtons: boolean;
  elapsedTime: number;
  resultState: ResultState;
  resultText: string;
  scoreText: string;
  selectedDay: WeekdayName | null;
  shareMessage: string;
  showEndControls: boolean;
  showReplay: boolean;
  showReset: boolean;
  timedFinished: boolean;
  timedMode: boolean;
  timerProgress: number;
  onGuess: (day: WeekdayName) => void;
  onHome: () => void;
  onNext: () => void;
  onReset: () => void;
  onRevealDate: () => void;
  onShareCurrentDate: () => void;
  onShareTwoMinutes: () => void;
};

export function SoloGame({
  bestGuess,
  currentAnswer,
  currentDate,
  dateHidden,
  disableDayButtons,
  elapsedTime,
  resultState,
  resultText,
  scoreText,
  selectedDay,
  shareMessage,
  showEndControls,
  showReplay,
  showReset,
  timedFinished,
  timedMode,
  timerProgress,
  onGuess,
  onHome,
  onNext,
  onReset,
  onRevealDate,
  onShareCurrentDate,
  onShareTwoMinutes,
}: SoloGameProps) {
  return (
    <section className="practice-session" aria-labelledby="exercise-title">
      <div className="session-heading">
        <button className="header-button" id="homeButton" type="button" onClick={onHome}>
          <span aria-hidden="true">←</span> Home
        </button>
        <span>{timedMode ? "Two-minute challenge" : "Practice"}</span>
      </div>
      <div className="stats" id="stats">
        {timedMode ? (
          <div className="timer" id="timer" aria-hidden="true">
            <div
              className="timer-fill"
              id="timerFill"
              style={{ transform: `scaleX(${timerProgress})` }}
            />
          </div>
        ) : selectedDay !== null ? (
          <div className="elapsed-time" id="elapsedTime" aria-live="off">
            {formatElapsedTime(elapsedTime)}
          </div>
        ) : null}
        <div className="score" id="score">
          {scoreText}
        </div>
      </div>

      <div className="exercise-prompt">
        <h1 id="exercise-title">Which day of the week?</h1>
        <div className="exercise-date">
          <div
            className={`date-display${dateHidden ? " date-hidden" : ""}`}
            id="dateDisplay"
            lang="fr"
            aria-live="polite"
          >
            {currentDate?.label}
          </div>
          {dateHidden ? (
            <button className="header-button reveal-button" type="button" onClick={onRevealDate}>
              Show date
            </button>
          ) : null}
        </div>
      </div>

      <div className="days" id="dayButtons" role="group" aria-label="Choose a weekday">
        {days.map((day) => {
          const isCorrectAnswer = selectedDay !== null && day === currentAnswer;
          const isIncorrectSelection =
            selectedDay === day && selectedDay !== currentAnswer;
          const className = [
            "day-button",
            isCorrectAnswer ? "correct" : "",
            isIncorrectSelection ? "incorrect" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <button
              key={day}
              type="button"
              className={className}
              data-day={day}
              disabled={disableDayButtons}
              onClick={() => onGuess(day)}
            >
              <span lang="fr">{day}</span>
            </button>
          );
        })}
      </div>

      <p className={`result ${resultState}`} id="result" aria-live="polite">
        {resultState !== "idle" ? (
          <>
            {resultText}
            {resultState === "error" ? <> · The answer was <span lang="fr">{currentAnswer}</span>.</> : null}
          </>
        ) : null}
      </p>

      {!timedMode && bestGuess !== null ? (
        <p className="best-guess">
          Best: {formatElapsedTime(bestGuess.elapsedTime)} · {bestGuess.dateLabel}
        </p>
      ) : null}

      {!timedMode && selectedDay !== null ? (
        <p className="share-message" aria-live="polite">
          {shareMessage}
        </p>
      ) : null}

      {timedMode && timedFinished ? (
        <p className="share-message" aria-live="polite">
          {shareMessage}
        </p>
      ) : null}

      {showEndControls ? (
        <div className="end-controls" id="endControls">
          {showReplay ? (
            <button
              className="control-button text-button"
              id="replayButton"
              type="button"
              aria-label="Next date"
              onClick={onNext}
            >
              Next date <span aria-hidden="true">→</span>
            </button>
          ) : null}
          {!timedMode && currentDate !== null ? (
            <button
              className="control-button text-button secondary"
              type="button"
              aria-label="Share date"
              onClick={onShareCurrentDate}
            >
              Share
            </button>
          ) : null}
          {timedMode && timedFinished ? (
            <button
              className="control-button text-button secondary"
              type="button"
              aria-label="Share challenge"
              onClick={onShareTwoMinutes}
            >
              Share
            </button>
          ) : null}
          {showReset ? (
            <button
              className="control-button text-button"
              id="resetButton"
              type="button"
              aria-label="Play again"
              onClick={onReset}
            >
              Play again
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
