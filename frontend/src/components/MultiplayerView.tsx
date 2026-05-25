import {
  days,
  type MultiplayerRoomState,
  type SubmitAnswerResult,
  type WeekdayName,
} from "@date-trainer/shared";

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

export function MultiplayerView({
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

  if (roomState.status === "finished") {
    return (
      <div className="multiplayer-panel">
        <div className="room-pill">{roomState.code}</div>
        <p className="result success">Game ended</p>
        <PlayerList players={roomState.players} />
        {error.length > 0 ? <p className="result error">{error}</p> : null}
        <div className="end-controls">
          <button className="control-button icon-button" type="button" aria-label="Home" onClick={onLeaveRoom}>
            <span aria-hidden="true">🏠</span>
          </button>
          <button className="control-button text-button" type="button" onClick={onStartGame}>
            Restart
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
