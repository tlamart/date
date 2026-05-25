export const months = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

export const days = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
] as const;

export type WeekdayName = (typeof days)[number];

export type ModeName = "unlimited" | "twoMinutes";

export type ModeConfig = {
  duration: number | null;
  hideDateAfter: number | null;
};

export const modes: Record<ModeName, ModeConfig> = {
  unlimited: {
    duration: null,
    hideDateAfter: 3 * 1000,
  },
  twoMinutes: {
    duration: 2 * 60 * 1000,
    hideDateAfter: null,
  },
};

export type QuizDate = {
  day: number;
  monthIndex: number;
  year: number;
  label: string;
};

export type DateChallenge = {
  seed: string;
  date: QuizDate;
  answer: WeekdayName;
};

export type AnswerScore = {
  correctAnswers: number;
  wrongAnswers: number;
};

export type BestGuess = {
  elapsedTime: number;
  dateLabel: string;
} | null;

export type MultiplayerRoomStatus = "lobby" | "playing" | "finished";

export type MultiplayerPlayer = {
  id: string;
  name: string;
  correctAnswers: number;
  wrongAnswers: number;
  correctAnswerTimesMs: number[];
  connected: boolean;
  answered: boolean;
  ready: boolean;
};

export type MultiplayerRound = {
  number: number;
  date: QuizDate;
  startedAt: number;
  revealedAnswer: WeekdayName | null;
  winningPlayerId: string | null;
};

export type MultiplayerRankingEntry = {
  rank: number;
  playerId: string;
  name: string;
  correctAnswers: number;
  wrongAnswers: number;
  averageCorrectTimeMs: number | null;
};

export type MultiplayerRoomState = {
  code: string;
  status: MultiplayerRoomStatus;
  hostPlayerId: string;
  maxPlayers: number;
  roundCount: number;
  players: MultiplayerPlayer[];
  currentRound: MultiplayerRound | null;
  rankings: MultiplayerRankingEntry[] | null;
};

export type MultiplayerAck<T = unknown> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: string;
    };

export type CreateRoomPayload = {
  playerName: string;
};

export type JoinRoomPayload = {
  roomCode: string;
  playerName: string;
};

export type ReconnectRoomPayload = {
  roomCode: string;
  playerId: string;
};

export type RoomActionPayload = {
  roomCode: string;
};

export type SetRoundCountPayload = {
  roomCode: string;
  roundCount: number;
};

export type SetReadyPayload = {
  roomCode: string;
  ready: boolean;
};

export type SubmitAnswerPayload = {
  roomCode: string;
  answer: WeekdayName;
};

export type JoinRoomResult = {
  roomCode: string;
  playerId: string;
  state: MultiplayerRoomState;
};

export type SubmitAnswerResult = {
  correct: boolean;
  correctAnswer: WeekdayName;
};

export type ServerToClientEvents = {
  roomUpdated: (state: MultiplayerRoomState) => void;
  roundStarted: (state: MultiplayerRoomState) => void;
  answerResult: (result: SubmitAnswerResult) => void;
  gameEnded: (state: MultiplayerRoomState) => void;
};

export type ClientToServerEvents = {
  createRoom: (
    payload: CreateRoomPayload,
    callback: (ack: MultiplayerAck<JoinRoomResult>) => void,
  ) => void;
  joinRoom: (
    payload: JoinRoomPayload,
    callback: (ack: MultiplayerAck<JoinRoomResult>) => void,
  ) => void;
  reconnectRoom: (
    payload: ReconnectRoomPayload,
    callback: (ack: MultiplayerAck<JoinRoomResult>) => void,
  ) => void;
  setRoundCount: (
    payload: SetRoundCountPayload,
    callback: (ack: MultiplayerAck<MultiplayerRoomState>) => void,
  ) => void;
  setReady: (
    payload: SetReadyPayload,
    callback: (ack: MultiplayerAck<MultiplayerRoomState>) => void,
  ) => void;
  startGame: (
    payload: RoomActionPayload,
    callback: (ack: MultiplayerAck<MultiplayerRoomState>) => void,
  ) => void;
  submitAnswer: (
    payload: SubmitAnswerPayload,
    callback: (ack: MultiplayerAck<SubmitAnswerResult>) => void,
  ) => void;
  leaveRoom: (
    payload: RoomActionPayload,
    callback: (ack: MultiplayerAck) => void,
  ) => void;
};

export const minimumYear = 1700;
export const maximumYear = 2099;
export const minimumMultiplayerRounds = 1;
export const maximumMultiplayerRounds = 10;

export function isLeapYear(year: number) {
  return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
}

export function daysInMonth(year: number, monthIndex: number) {
  const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (monthIndex === 1 && isLeapYear(year)) {
    return 29;
  }
  return monthLengths[monthIndex];
}

export function getWeekdayName(
  year: number,
  monthIndex: number,
  day: number,
): WeekdayName {
  const month = monthIndex + 1;
  const adjustment = Math.floor((14 - month) / 12);
  const adjustedYear = year + 4800 - adjustment;
  const adjustedMonth = month + 12 * adjustment - 3;
  const julianDayNumber =
    day +
    Math.floor((153 * adjustedMonth + 2) / 5) +
    365 * adjustedYear +
    Math.floor(adjustedYear / 4) -
    Math.floor(adjustedYear / 100) +
    Math.floor(adjustedYear / 400) -
    32045;

  return days[julianDayNumber % 7];
}

export function formatYear(year: number) {
  return String(year).padStart(4, "0");
}

export function makeRandomDate(random = Math.random): QuizDate {
  const year =
    Math.floor(random() * (maximumYear - minimumYear + 1)) + minimumYear;
  const monthIndex = Math.floor(random() * 12);
  const day = Math.floor(random() * daysInMonth(year, monthIndex)) + 1;

  return {
    day,
    monthIndex,
    year,
    label: `${day} ${months[monthIndex]} ${formatYear(year)}`,
  };
}

export function createChallengeSeed(random = Math.random) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let seed = "";

  for (let index = 0; index < 10; index += 1) {
    seed += alphabet[Math.floor(random() * alphabet.length)];
  }

  return seed;
}

export function createSeededRandom(seed: string) {
  let hash = 2166136261;

  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return () => {
    hash += 0x6d2b79f5;
    let value = hash;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeDateChallenge(seed = createChallengeSeed()): DateChallenge {
  const date = makeRandomDate(createSeededRandom(seed));

  return {
    seed,
    date,
    answer: getWeekdayName(date.year, date.monthIndex, date.day),
  };
}

export function countAnswers(score: AnswerScore) {
  return score.correctAnswers + score.wrongAnswers;
}

export function getCorrectRatio(score: AnswerScore) {
  const totalAnswers = countAnswers(score);

  if (totalAnswers === 0) {
    return 0;
  }

  return score.correctAnswers / totalAnswers;
}

export function formatCorrectRatio(score: AnswerScore) {
  return `${Math.round(getCorrectRatio(score) * 100)}%`;
}

export function applyAnswer(score: AnswerScore, isCorrect: boolean): AnswerScore {
  if (isCorrect) {
    return {
      ...score,
      correctAnswers: score.correctAnswers + 1,
    };
  }

  return {
    ...score,
    wrongAnswers: score.wrongAnswers + 1,
  };
}

export function chooseBestGuess(
  currentBestGuess: BestGuess,
  candidate: Exclude<BestGuess, null>,
): BestGuess {
  if (
    currentBestGuess !== null &&
    currentBestGuess.elapsedTime <= candidate.elapsedTime
  ) {
    return currentBestGuess;
  }

  return candidate;
}

export function clampRoundCount(roundCount: number) {
  if (!Number.isFinite(roundCount)) {
    return maximumMultiplayerRounds;
  }

  return Math.min(
    maximumMultiplayerRounds,
    Math.max(minimumMultiplayerRounds, Math.round(roundCount)),
  );
}

export function getAverageCorrectAnswerTime(times: number[]) {
  if (times.length === 0) {
    return null;
  }

  const total = times.reduce((sum, time) => sum + time, 0);
  return total / times.length;
}

export function rankMultiplayerPlayers(
  players: Pick<
    MultiplayerPlayer,
    "id" | "name" | "correctAnswers" | "wrongAnswers" | "correctAnswerTimesMs"
  >[],
): MultiplayerRankingEntry[] {
  return [...players]
    .map((player) => ({
      rank: 0,
      playerId: player.id,
      name: player.name,
      correctAnswers: player.correctAnswers,
      wrongAnswers: player.wrongAnswers,
      averageCorrectTimeMs: getAverageCorrectAnswerTime(
        player.correctAnswerTimesMs,
      ),
    }))
    .sort((left, right) => {
      if (right.correctAnswers !== left.correctAnswers) {
        return right.correctAnswers - left.correctAnswers;
      }

      const leftAverage = left.averageCorrectTimeMs ?? Number.POSITIVE_INFINITY;
      const rightAverage =
        right.averageCorrectTimeMs ?? Number.POSITIVE_INFINITY;

      if (leftAverage !== rightAverage) {
        return leftAverage - rightAverage;
      }

      return left.name.localeCompare(right.name);
    })
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));
}

export function formatElapsedTime(milliseconds: number) {
  return `${(milliseconds / 1000).toFixed(1)}s`;
}

export function createRoomCode(random = Math.random) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";

  for (let index = 0; index < 4; index += 1) {
    code += alphabet[Math.floor(random() * alphabet.length)];
  }

  return code;
}
