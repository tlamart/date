import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  days,
  formatElapsedTime,
  getWeekdayName,
  makeRandomDate,
  modes,
  type ClientToServerEvents,
  type ModeName,
  type MultiplayerRoomState,
  type QuizDate,
  type ServerToClientEvents,
  type SubmitAnswerResult,
  type WeekdayName,
} from "@date-trainer/shared";

const nextRoundDelay = 450;

type ResultState = "idle" | "success" | "error" | "done";
type Screen = "menu" | "game" | "multiplayer";

function isTimedMode(mode: ModeName) {
  return modes[mode].duration !== null;
}

export function App() {
  const socket = useMemo<Socket<ServerToClientEvents, ClientToServerEvents>>(
    () => io({ autoConnect: false }),
    [],
  );
  const [screen, setScreen] = useState<Screen>("menu");
  const [currentMode, setCurrentMode] = useState<ModeName>("unlimited");
  const [currentDate, setCurrentDate] = useState<QuizDate | null>(null);
  const [currentAnswer, setCurrentAnswer] = useState<WeekdayName>("Lundi");
  const [selectedDay, setSelectedDay] = useState<WeekdayName | null>(null);
  const [resultText, setResultText] = useState("");
  const [resultState, setResultState] = useState<ResultState>("idle");
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [wrongAnswers, setWrongAnswers] = useState(0);
  const [shouldResetStreak, setShouldResetStreak] = useState(false);
  const [dateHidden, setDateHidden] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [timerStartedAt, setTimerStartedAt] = useState(Date.now());
  const [elapsedBase, setElapsedBase] = useState(0);
  const [roundStartElapsedTime, setRoundStartElapsedTime] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [timedFinished, setTimedFinished] = useState(false);
  const [playerName, setPlayerName] = useState("Player");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [multiplayerError, setMultiplayerError] = useState("");
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<MultiplayerRoomState | null>(null);
  const [selectedMultiplayerDay, setSelectedMultiplayerDay] =
    useState<WeekdayName | null>(null);
  const [multiplayerAnswerResult, setMultiplayerAnswerResult] =
    useState<SubmitAnswerResult | null>(null);

  const nextRoundTimeout = useRef<number | null>(null);

  const mode = modes[currentMode];
  const elapsedTime = timerActive ? elapsedBase + now - timerStartedAt : elapsedBase;
  const remainingTimedTime =
    mode.duration === null ? null : Math.max(0, mode.duration - elapsedTime);
  const timerProgress =
    mode.duration === null || remainingTimedTime === null
      ? 1
      : Math.max(0, remainingTimedTime / mode.duration);

  const clearNextRound = useCallback(() => {
    if (nextRoundTimeout.current !== null) {
      window.clearTimeout(nextRoundTimeout.current);
      nextRoundTimeout.current = null;
    }
  }, []);

  const openMultiplayer = useCallback(() => {
    clearNextRound();
    setTimerActive(false);
    setScreen("multiplayer");
    setMultiplayerError("");
  }, [clearNextRound]);

  const ensureSocketConnected = useCallback(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, [socket]);

  const prepareDate = useCallback(() => {
    const nextDate = makeRandomDate();
    setCurrentDate(nextDate);
    setCurrentAnswer(
      getWeekdayName(nextDate.year, nextDate.monthIndex, nextDate.day),
    );
    setSelectedDay(null);
    setDateHidden(false);
    setResultText("");
    setResultState("idle");
  }, []);

  const startTimer = useCallback((resetElapsedTime = false) => {
    const nextElapsedBase = resetElapsedTime ? 0 : elapsedBase;
    setElapsedBase(nextElapsedBase);
    setTimerStartedAt(Date.now());
    setNow(Date.now());
    setTimerActive(true);
    return nextElapsedBase;
  }, [elapsedBase]);

  const stopTimer = useCallback(() => {
    const stoppedElapsedTime = elapsedTime;
    setElapsedBase(stoppedElapsedTime);
    setTimerActive(false);
    setNow(Date.now());
    return stoppedElapsedTime;
  }, [elapsedTime]);

  const finishTimedMode = useCallback(() => {
    clearNextRound();
    setTimerActive(false);
    setElapsedBase(mode.duration ?? 0);
    setDateHidden(false);
    setTimedFinished(true);
    setResultText("Time's up");
    setResultState("done");
  }, [clearNextRound, mode.duration]);

  const startUnlimitedRound = useCallback(() => {
    setScreen("game");
    setTimedFinished(false);
    clearNextRound();

    let nextRoundStart = elapsedBase;
    if (shouldResetStreak) {
      setCorrectAnswers(0);
      setShouldResetStreak(false);
      nextRoundStart = startTimer(true);
    } else {
      nextRoundStart = startTimer();
    }

    setRoundStartElapsedTime(nextRoundStart);
    prepareDate();
  }, [
    clearNextRound,
    elapsedBase,
    prepareDate,
    shouldResetStreak,
    startTimer,
  ]);

  const startMode = useCallback(
    (modeName: ModeName) => {
      clearNextRound();
      setCurrentMode(modeName);
      setScreen("game");
      setCorrectAnswers(0);
      setWrongAnswers(0);
      setShouldResetStreak(false);
      setTimedFinished(false);
      setElapsedBase(0);
      setTimerStartedAt(Date.now());
      setNow(Date.now());
      setTimerActive(true);

      const nextDate = makeRandomDate();
      setCurrentDate(nextDate);
      setCurrentAnswer(
        getWeekdayName(nextDate.year, nextDate.monthIndex, nextDate.day),
      );
      setSelectedDay(null);
      setDateHidden(false);
      setResultText("");
      setResultState("idle");
      setRoundStartElapsedTime(0);
    },
    [clearNextRound],
  );

  const showMenu = useCallback(() => {
    clearNextRound();
    setScreen("menu");
    setTimerActive(false);
    setDateHidden(false);
    setTimedFinished(false);
    setResultText("");
    setResultState("idle");
  }, [clearNextRound]);

  const leaveMultiplayerRoom = useCallback(() => {
    if (roomState !== null) {
      socket.emit("leaveRoom", { roomCode: roomState.code }, () => {});
    }

    setRoomState(null);
    setPlayerId(null);
    setSelectedMultiplayerDay(null);
    setMultiplayerAnswerResult(null);
    setMultiplayerError("");
    showMenu();
  }, [roomState, showMenu, socket]);

  const markAnswer = useCallback(
    (day: WeekdayName, isCorrect: boolean) => {
      setSelectedDay(day);

      if (isCorrect) {
        setCorrectAnswers((value) => value + 1);
        setResultText("Correct");
        setResultState("success");
      } else {
        setWrongAnswers((value) => value + 1);
        setResultText("Wrong");
        setResultState("error");
      }
    },
    [],
  );

  const handleGuess = useCallback(
    (day: WeekdayName) => {
      if (selectedDay !== null || timedFinished) {
        return;
      }

      const isCorrect = day === currentAnswer;
      setDateHidden(false);
      markAnswer(day, isCorrect);

      if (isTimedMode(currentMode)) {
        nextRoundTimeout.current = window.setTimeout(() => {
          const duration = modes[currentMode].duration;
          const nextElapsedTime = elapsedBase + Date.now() - timerStartedAt;

          if (duration !== null && nextElapsedTime >= duration) {
            finishTimedMode();
            return;
          }

          prepareDate();
        }, nextRoundDelay);
        return;
      }

      stopTimer();

      if (!isCorrect) {
        setElapsedBase(roundStartElapsedTime);
        setShouldResetStreak(true);
      }
    },
    [
      currentAnswer,
      currentMode,
      elapsedBase,
      finishTimedMode,
      markAnswer,
      prepareDate,
      roundStartElapsedTime,
      selectedDay,
      stopTimer,
      timedFinished,
      timerStartedAt,
    ],
  );

  useEffect(() => {
    if (!timerActive) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 100);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [timerActive]);

  useEffect(() => {
    if (!isTimedMode(currentMode) || screen !== "game" || timedFinished) {
      return;
    }

    if (remainingTimedTime === 0) {
      finishTimedMode();
    }
  }, [
    currentMode,
    finishTimedMode,
    remainingTimedTime,
    screen,
    timedFinished,
  ]);

  useEffect(() => {
    if (mode.hideDateAfter === null || selectedDay !== null || screen !== "game") {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setDateHidden(true);
    }, mode.hideDateAfter);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [currentDate, mode.hideDateAfter, screen, selectedDay]);

  useEffect(() => {
    socket.on("roomUpdated", (state) => {
      setRoomState(state);
    });
    socket.on("answerResult", (result) => {
      setMultiplayerAnswerResult(result);
    });

    return () => {
      socket.off("roomUpdated");
      socket.off("answerResult");
      socket.disconnect();
    };
  }, [socket]);

  useEffect(() => {
    setSelectedMultiplayerDay(null);
    setMultiplayerAnswerResult(null);
  }, [roomState?.currentRound?.number]);

  const createMultiplayerRoom = useCallback(() => {
    ensureSocketConnected();
    setMultiplayerError("");

    socket.emit("createRoom", { playerName }, (ack) => {
      if (!ack.ok) {
        setMultiplayerError(ack.error);
        return;
      }

      setPlayerId(ack.data.playerId);
      setRoomCodeInput(ack.data.roomCode);
      setRoomState(ack.data.state);
    });
  }, [ensureSocketConnected, playerName, socket]);

  const joinMultiplayerRoom = useCallback(() => {
    ensureSocketConnected();
    setMultiplayerError("");

    socket.emit(
      "joinRoom",
      { roomCode: roomCodeInput, playerName },
      (ack) => {
        if (!ack.ok) {
          setMultiplayerError(ack.error);
          return;
        }

        setPlayerId(ack.data.playerId);
        setRoomCodeInput(ack.data.roomCode);
        setRoomState(ack.data.state);
      },
    );
  }, [ensureSocketConnected, playerName, roomCodeInput, socket]);

  const startMultiplayerGame = useCallback(() => {
    if (roomState === null) {
      return;
    }

    setMultiplayerError("");
    socket.emit("startGame", { roomCode: roomState.code }, (ack) => {
      if (!ack.ok) {
        setMultiplayerError(ack.error);
        return;
      }

      setRoomState(ack.data);
    });
  }, [roomState, socket]);

  const submitMultiplayerAnswer = useCallback(
    (day: WeekdayName) => {
      if (roomState === null || selectedMultiplayerDay !== null) {
        return;
      }

      setSelectedMultiplayerDay(day);
      setMultiplayerError("");

      socket.emit(
        "submitAnswer",
        { roomCode: roomState.code, answer: day },
        (ack) => {
          if (!ack.ok) {
            setMultiplayerError(ack.error);
            setSelectedMultiplayerDay(null);
            return;
          }

          setMultiplayerAnswerResult(ack.data);
        },
      );
    },
    [roomState, selectedMultiplayerDay, socket],
  );

  const scoreText = useMemo(() => {
    if (isTimedMode(currentMode)) {
      return `Correct: ${correctAnswers} · Wrong: ${wrongAnswers}`;
    }

    return `Good answers: ${correctAnswers}`;
  }, [correctAnswers, currentMode, wrongAnswers]);

  const timedMode = isTimedMode(currentMode);
  const showEndControls = timedFinished || (!timedMode && selectedDay !== null);
  const showReplay = selectedDay === currentAnswer && !timedMode;
  const showReset = !showReplay;
  const disableDayButtons = selectedDay !== null || timedFinished;

  return (
    <main className="app">
      <section className="quiz">
        {screen === "menu" ? (
          <div className="menu" id="menu">
            <button
              className="mode-button"
              type="button"
              data-mode="unlimited"
              aria-label="Unlimited guesses"
              onClick={() => startMode("unlimited")}
            >
              <span aria-hidden="true">∞</span>
            </button>
            <button
              className="mode-button"
              type="button"
              data-mode="twoMinutes"
              aria-label="Two minute challenge"
              onClick={() => startMode("twoMinutes")}
            >
              <span aria-hidden="true">⏳</span>
            </button>
            <button
              className="mode-button"
              type="button"
              data-mode="hard"
              aria-label="Hard mode"
              onClick={() => startMode("hard")}
            >
              <span aria-hidden="true">🔥</span>
            </button>
            <button
              className="mode-button"
              type="button"
              aria-label="Multiplayer"
              onClick={openMultiplayer}
            >
              <span aria-hidden="true">👥</span>
            </button>
          </div>
        ) : screen === "multiplayer" ? (
          <MultiplayerView
            playerId={playerId}
            playerName={playerName}
            roomCodeInput={roomCodeInput}
            roomState={roomState}
            selectedDay={selectedMultiplayerDay}
            answerResult={multiplayerAnswerResult}
            error={multiplayerError}
            onPlayerNameChange={setPlayerName}
            onRoomCodeChange={setRoomCodeInput}
            onCreateRoom={createMultiplayerRoom}
            onJoinRoom={joinMultiplayerRoom}
            onStartGame={startMultiplayerGame}
            onSubmitAnswer={submitMultiplayerAnswer}
            onLeaveRoom={leaveMultiplayerRoom}
          />
        ) : (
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
                    onClick={() => handleGuess(day)}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <p className={`result ${resultState}`} id="result" aria-live="polite">
              {resultText}
            </p>

            {showEndControls ? (
              <div className="end-controls" id="endControls">
                <button
                  className="control-button icon-button"
                  id="homeButton"
                  type="button"
                  aria-label="Home"
                  onClick={showMenu}
                >
                  <span aria-hidden="true">🏠</span>
                </button>
                {showReplay ? (
                  <button
                    className="control-button icon-button"
                    id="replayButton"
                    type="button"
                    aria-label="Next date"
                    onClick={startUnlimitedRound}
                  >
                    <span aria-hidden="true">⏭️</span>
                  </button>
                ) : null}
                {showReset ? (
                  <button
                    className="control-button icon-button"
                    id="resetButton"
                    type="button"
                    aria-label="Reset"
                    onClick={() => startMode(currentMode)}
                  >
                    <span aria-hidden="true">🔄</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}

type MultiplayerViewProps = {
  playerId: string | null;
  playerName: string;
  roomCodeInput: string;
  roomState: MultiplayerRoomState | null;
  selectedDay: WeekdayName | null;
  answerResult: SubmitAnswerResult | null;
  error: string;
  onPlayerNameChange: (name: string) => void;
  onRoomCodeChange: (code: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onStartGame: () => void;
  onSubmitAnswer: (day: WeekdayName) => void;
  onLeaveRoom: () => void;
};

function MultiplayerView({
  playerId,
  playerName,
  roomCodeInput,
  roomState,
  selectedDay,
  answerResult,
  error,
  onPlayerNameChange,
  onRoomCodeChange,
  onCreateRoom,
  onJoinRoom,
  onStartGame,
  onSubmitAnswer,
  onLeaveRoom,
}: MultiplayerViewProps) {
  const currentPlayer = roomState?.players.find((player) => player.id === playerId);
  const revealedAnswer =
    roomState?.currentRound?.revealedAnswer ?? answerResult?.correctAnswer ?? null;
  const hasAnswered = currentPlayer?.answered ?? false;

  if (roomState === null) {
    return (
      <div className="multiplayer-panel">
        <div className="field-group">
          <label htmlFor="playerName">Name</label>
          <input
            id="playerName"
            maxLength={24}
            value={playerName}
            onChange={(event) => onPlayerNameChange(event.target.value)}
          />
        </div>
        <div className="multiplayer-actions">
          <button className="control-button text-button" type="button" onClick={onCreateRoom}>
            Create room
          </button>
        </div>
        <div className="join-row">
          <input
            aria-label="Room code"
            maxLength={4}
            placeholder="Code"
            value={roomCodeInput}
            onChange={(event) => onRoomCodeChange(event.target.value.toUpperCase())}
          />
          <button className="control-button text-button" type="button" onClick={onJoinRoom}>
            Join
          </button>
        </div>
        {error.length > 0 ? <p className="result error">{error}</p> : null}
      </div>
    );
  }

  if (roomState.status === "lobby") {
    return (
      <div className="multiplayer-panel">
        <div className="room-code">{roomState.code}</div>
        <PlayerList players={roomState.players} />
        {error.length > 0 ? <p className="result error">{error}</p> : null}
        <div className="end-controls">
          <button className="control-button icon-button" type="button" aria-label="Home" onClick={onLeaveRoom}>
            <span aria-hidden="true">🏠</span>
          </button>
          <button className="control-button text-button" type="button" onClick={onStartGame}>
            Start
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="multiplayer-top">
        <div className="room-pill">{roomState.code}</div>
        <div className="score">
          Round {roomState.currentRound?.number ?? 0}
        </div>
      </div>

      <PlayerList players={roomState.players} />

      <div className="date-display" aria-live="polite">
        {roomState.currentRound?.date.label}
      </div>

      <div className="days" aria-label="Choisir un jour de la semaine">
        {days.map((day) => {
          const isCorrectAnswer = revealedAnswer === day;
          const isIncorrectSelection =
            selectedDay === day && revealedAnswer !== null && selectedDay !== revealedAnswer;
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
              disabled={hasAnswered}
              onClick={() => onSubmitAnswer(day)}
            >
              {day}
            </button>
          );
        })}
      </div>

      <p className={`result ${answerResult?.correct ? "success" : answerResult ? "error" : ""}`}>
        {answerResult
          ? answerResult.correct
            ? "Correct"
            : "Wrong"
          : hasAnswered
            ? "Waiting for other players"
            : ""}
      </p>

      <div className="end-controls">
        <button className="control-button icon-button" type="button" aria-label="Home" onClick={onLeaveRoom}>
          <span aria-hidden="true">🏠</span>
        </button>
      </div>
    </>
  );
}

function PlayerList({ players }: { players: MultiplayerRoomState["players"] }) {
  return (
    <div className="player-list">
      {players.map((player) => (
        <div className="player-row" key={player.id}>
          <span className="player-name">{player.name}</span>
          <span className="player-score">
            {player.correctAnswers}/{player.wrongAnswers}
          </span>
          <span className={`player-status${player.connected ? "" : " disconnected"}`}>
            {player.connected ? (player.answered ? "Ready" : "Playing") : "Offline"}
          </span>
        </div>
      ))}
    </div>
  );
}
