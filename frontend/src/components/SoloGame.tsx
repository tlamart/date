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
    <>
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

      <div
        className={`date-display${dateHidden ? " date-hidden" : ""}`}
        id="dateDisplay"
        aria-live="polite"
      >
        {currentDate?.label}
      </div>

      {dateHidden ? (
        <button
          className="control-button icon-button reveal-button"
          type="button"
          aria-label="Show date"
          onClick={onRevealDate}
        >
          <span aria-hidden="true">👁️</span>
        </button>
      ) : null}

      <div className="days" id="dayButtons" aria-label="Choisir un jour de la semaine">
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
              {day}
            </button>
          );
        })}
      </div>

      <p className={`result ${resultState}`} id="result" aria-live="polite">
        {resultText}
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
          <button
            className="control-button icon-button"
            id="homeButton"
            type="button"
            aria-label="Home"
            onClick={onHome}
          >
            <span aria-hidden="true">🏠</span>
          </button>
          {showReplay ? (
            <button
              className="control-button icon-button"
              id="replayButton"
              type="button"
              aria-label="Next date"
              onClick={onNext}
            >
              <span aria-hidden="true">⏭️</span>
            </button>
          ) : null}
          {!timedMode && currentDate !== null ? (
            <button
              className="control-button icon-button"
              type="button"
              aria-label="Share date"
              onClick={onShareCurrentDate}
            >
              <span aria-hidden="true">🔗</span>
            </button>
          ) : null}
          {timedMode && timedFinished ? (
            <button
              className="control-button icon-button"
              type="button"
              aria-label="Share challenge"
              onClick={onShareTwoMinutes}
            >
              <span aria-hidden="true">🔗</span>
            </button>
          ) : null}
          {showReset ? (
            <button
              className="control-button icon-button"
              id="resetButton"
              type="button"
              aria-label="Reset"
              onClick={onReset}
            >
              <span aria-hidden="true">🔄</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
