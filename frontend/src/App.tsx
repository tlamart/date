import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  chooseBestGuess,
  createChallengeSeed,
  createSeededRandom,
  formatCorrectRatio,
  getWeekdayName,
  makeDateChallenge,
  makeRandomDate,
  modes,
  type ClientToServerEvents,
  type BestGuess,
  type ModeName,
  type MultiplayerRoomState,
  type QuizDate,
  type ServerToClientEvents,
  type SubmitAnswerResult,
  type WeekdayName,
} from "@date-trainer/shared";
import { ModeMenu } from "./components/ModeMenu";
import { MultiplayerView } from "./components/MultiplayerView";
import { SoloGame } from "./components/SoloGame";

const nextRoundDelay = 450;

type ResultState = "idle" | "success" | "error" | "done";
type Screen = "menu" | "game" | "multiplayer";
type GameKind = "solo" | "challenge";
function isTimedMode(mode: ModeName) {
  return modes[mode].duration !== null;
}

export function App() {
  const socket = useMemo<Socket<ServerToClientEvents, ClientToServerEvents>>(
    () => io({ autoConnect: false }),
    [],
  );
  const [screen, setScreen] = useState<Screen>("menu");
  const [gameKind, setGameKind] = useState<GameKind>("solo");
  const [challengeSeed, setChallengeSeed] = useState<string | null>(null);
  const [timedChallengeSeed, setTimedChallengeSeed] = useState<string | null>(null);
  const [currentMode, setCurrentMode] = useState<ModeName>("unlimited");
  const [currentDate, setCurrentDate] = useState<QuizDate | null>(null);
  const [currentAnswer, setCurrentAnswer] = useState<WeekdayName>("Lundi");
  const [selectedDay, setSelectedDay] = useState<WeekdayName | null>(null);
  const [resultText, setResultText] = useState("");
  const [resultState, setResultState] = useState<ResultState>("idle");
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [wrongAnswers, setWrongAnswers] = useState(0);
  const [bestGuess, setBestGuess] = useState<BestGuess>(null);
  const [dateHidden, setDateHidden] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [timerStartedAt, setTimerStartedAt] = useState(Date.now());
  const [elapsedBase, setElapsedBase] = useState(0);
  const [roundStartElapsedTime, setRoundStartElapsedTime] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [timedFinished, setTimedFinished] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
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
  const timedRandom = useRef<(() => number) | null>(null);
  const playerIdRef = useRef<string | null>(null);
  const roomStateRef = useRef<MultiplayerRoomState | null>(null);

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

  const revealDate = useCallback(() => {
    setDateHidden(false);
  }, []);

  const buildChallengeUrl = useCallback((seed: string) => {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("challenge", seed);
    return url.toString();
  }, []);

  const buildTwoMinutesUrl = useCallback((seed: string) => {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("twoMinutes", seed);
    return url.toString();
  }, []);

  const copyText = useCallback(async (text: string) => {
    if (navigator.clipboard !== undefined && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }

    window.prompt("Share link", text);
  }, []);

  const prepareDate = useCallback(() => {
    const challenge = makeDateChallenge();
    setChallengeSeed(challenge.seed);
    setCurrentDate(challenge.date);
    setCurrentAnswer(challenge.answer);
    setSelectedDay(null);
    setDateHidden(false);
    setShareMessage("");
    setResultText("");
    setResultState("idle");
  }, []);

  const prepareChallenge = useCallback((seed: string) => {
    const challenge = makeDateChallenge(seed);
    setCurrentDate(challenge.date);
    setCurrentAnswer(challenge.answer);
    setSelectedDay(null);
    setDateHidden(false);
    setShareMessage("");
    setResultText("");
    setResultState("idle");
  }, []);

  const prepareTimedDate = useCallback(() => {
    const random = timedRandom.current ?? Math.random;
    const nextDate = makeRandomDate(random);
    setCurrentDate(nextDate);
    setCurrentAnswer(
      getWeekdayName(nextDate.year, nextDate.monthIndex, nextDate.day),
    );
    setSelectedDay(null);
    setDateHidden(false);
    setShareMessage("");
    setResultText("");
    setResultState("idle");
  }, []);

  const startTwoMinutesChallenge = useCallback(
    (seed: string) => {
      clearNextRound();
      setGameKind("solo");
      setChallengeSeed(null);
      setTimedChallengeSeed(seed);
      setCurrentMode("twoMinutes");
      setScreen("game");
      setCorrectAnswers(0);
      setWrongAnswers(0);
      setBestGuess(null);
      setTimedFinished(false);
      setElapsedBase(0);
      setTimerStartedAt(Date.now());
      setNow(Date.now());
      setTimerActive(true);
      setRoundStartElapsedTime(0);
      timedRandom.current = createSeededRandom(seed);
      prepareTimedDate();
    },
    [clearNextRound, prepareTimedDate],
  );

  const startChallenge = useCallback(
    (seed: string) => {
      clearNextRound();
      setGameKind("challenge");
      setChallengeSeed(seed);
      setTimedChallengeSeed(null);
      timedRandom.current = null;
      setCurrentMode("unlimited");
      setScreen("game");
      setCorrectAnswers(0);
      setWrongAnswers(0);
      setBestGuess(null);
      setTimedFinished(false);
      setElapsedBase(0);
      setTimerStartedAt(Date.now());
      setNow(Date.now());
      setTimerActive(true);
      setRoundStartElapsedTime(0);
      prepareChallenge(seed);
    },
    [clearNextRound, prepareChallenge],
  );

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
    setGameKind("solo");
    setChallengeSeed(null);
    setTimedChallengeSeed(null);
    timedRandom.current = null;
    setTimedFinished(false);
    clearNextRound();

    const nextRoundStart = startTimer();
    setRoundStartElapsedTime(nextRoundStart);
    prepareDate();
  }, [clearNextRound, prepareDate, startTimer]);

  const startMode = useCallback(
    (modeName: ModeName) => {
      clearNextRound();
      setGameKind("solo");
      setChallengeSeed(null);
      setTimedChallengeSeed(null);
      setCurrentMode(modeName);
      setScreen("game");
      setCorrectAnswers(0);
      setWrongAnswers(0);
      setBestGuess(null);
      setTimedFinished(false);
      setElapsedBase(0);
      setTimerStartedAt(Date.now());
      setNow(Date.now());
      setTimerActive(true);

      if (modeName === "unlimited") {
        const challenge = makeDateChallenge();
        setChallengeSeed(challenge.seed);
        setCurrentDate(challenge.date);
        setCurrentAnswer(challenge.answer);
      } else {
        const seed = createChallengeSeed();
        const random = createSeededRandom(seed);
        timedRandom.current = random;
        setTimedChallengeSeed(seed);

        const nextDate = makeRandomDate(random);
        setCurrentDate(nextDate);
        setCurrentAnswer(
          getWeekdayName(nextDate.year, nextDate.monthIndex, nextDate.day),
        );
      }

      setSelectedDay(null);
      setDateHidden(false);
      setShareMessage("");
      setResultText("");
      setResultState("idle");
      setRoundStartElapsedTime(0);
    },
    [clearNextRound],
  );

  const showMenu = useCallback(() => {
    clearNextRound();
    setScreen("menu");
    setGameKind("solo");
    setChallengeSeed(null);
    setTimedChallengeSeed(null);
    timedRandom.current = null;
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

          prepareTimedDate();
        }, nextRoundDelay);
        return;
      }

      const stoppedElapsedTime = stopTimer();

      if (isCorrect && currentDate !== null) {
        const guessElapsedTime = stoppedElapsedTime - roundStartElapsedTime;
        setBestGuess((currentBestGuess) => {
          return chooseBestGuess(currentBestGuess, {
            elapsedTime: guessElapsedTime,
            dateLabel: currentDate.label,
          });
        });
      }
    },
    [
      currentAnswer,
      currentDate,
      currentMode,
      elapsedBase,
      finishTimedMode,
      markAnswer,
      prepareTimedDate,
      roundStartElapsedTime,
      selectedDay,
      stopTimer,
      timedFinished,
      timerStartedAt,
    ],
  );

  const shareCurrentDate = useCallback(async () => {
    if (currentDate === null || challengeSeed === null) {
      return;
    }

    const url = buildChallengeUrl(challengeSeed);
    await copyText(url);
    setShareMessage("Share link copied");
  }, [buildChallengeUrl, challengeSeed, copyText, currentDate]);

  const shareTwoMinutes = useCallback(async () => {
    if (timedChallengeSeed === null) {
      return;
    }

    await copyText(buildTwoMinutesUrl(timedChallengeSeed));
    setShareMessage("Share link copied");
  }, [buildTwoMinutesUrl, copyText, timedChallengeSeed]);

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
    const searchParams = new URLSearchParams(window.location.search);
    const seed = searchParams.get("challenge");
    if (seed !== null) {
      startChallenge(seed);
      return;
    }

    const twoMinutesSeed = searchParams.get("twoMinutes");
    if (twoMinutesSeed === null) {
      return;
    }

    startTwoMinutesChallenge(twoMinutesSeed);
  }, [startChallenge, startTwoMinutesChallenge]);

  useEffect(() => {
    socket.on("roomUpdated", (state) => {
      setRoomState(state);
    });
    socket.on("roundStarted", (state) => {
      setRoomState(state);
      setSelectedMultiplayerDay(null);
      setMultiplayerAnswerResult(null);
    });
    socket.on("answerResult", (result) => {
      setMultiplayerAnswerResult(result);
    });
    socket.on("gameEnded", (state) => {
      setRoomState(state);
      setSelectedMultiplayerDay(null);
      setMultiplayerAnswerResult(null);
    });

    return () => {
      socket.off("roomUpdated");
      socket.off("roundStarted");
      socket.off("answerResult");
      socket.off("gameEnded");
      socket.disconnect();
    };
  }, [socket]);

  useEffect(() => {
    playerIdRef.current = playerId;
  }, [playerId]);

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  useEffect(() => {
    const handleConnect = () => {
      const currentPlayerId = playerIdRef.current;
      const currentRoomState = roomStateRef.current;

      if (currentPlayerId === null || currentRoomState === null) {
        return;
      }

      socket.emit(
        "reconnectRoom",
        {
          roomCode: currentRoomState.code,
          playerId: currentPlayerId,
        },
        (ack) => {
          if (!ack.ok) {
            setMultiplayerError(ack.error);
            return;
          }

          setPlayerId(ack.data.playerId);
          setRoomState(ack.data.state);
        },
      );
    };

    socket.on("connect", handleConnect);

    return () => {
      socket.off("connect", handleConnect);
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

    const ratio = formatCorrectRatio({ correctAnswers, wrongAnswers });

    return `Correct: ${correctAnswers} · Wrong: ${wrongAnswers} · Ratio: ${ratio}`;
  }, [correctAnswers, currentMode, wrongAnswers]);

  const timedMode = isTimedMode(currentMode);
  const showEndControls = timedFinished || (!timedMode && selectedDay !== null);
  const showReplay = !timedMode && selectedDay !== null && gameKind === "solo";
  const showReset = !showReplay;
  const disableDayButtons = selectedDay !== null || timedFinished;

  return (
    <main className="app">
      <section className="quiz">
        {screen === "menu" ? (
          <ModeMenu onStartMode={startMode} onOpenMultiplayer={openMultiplayer} />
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
          <SoloGame
            bestGuess={bestGuess}
            currentAnswer={currentAnswer}
            currentDate={currentDate}
            dateHidden={dateHidden}
            disableDayButtons={disableDayButtons}
            elapsedTime={elapsedTime}
            resultState={resultState}
            resultText={resultText}
            scoreText={scoreText}
            selectedDay={selectedDay}
            shareMessage={shareMessage}
            showEndControls={showEndControls}
            showReplay={showReplay}
            showReset={showReset}
            timedFinished={timedFinished}
            timedMode={timedMode}
            timerProgress={timerProgress}
            onGuess={handleGuess}
            onHome={showMenu}
            onNext={startUnlimitedRound}
            onReset={() => {
              if (gameKind === "challenge" && challengeSeed !== null) {
                startChallenge(challengeSeed);
                return;
              }

              if (timedMode && timedChallengeSeed !== null) {
                startTwoMinutesChallenge(timedChallengeSeed);
                return;
              }

              startMode(currentMode);
            }}
            onRevealDate={revealDate}
            onShareCurrentDate={shareCurrentDate}
            onShareTwoMinutes={shareTwoMinutes}
          />
        )}
      </section>
    </main>
  );
}
