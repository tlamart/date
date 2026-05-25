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

export type ModeName = "unlimited" | "twoMinutes" | "hard";

export type ModeConfig = {
  duration: number | null;
  hideDateAfter: number | null;
};

export const modes: Record<ModeName, ModeConfig> = {
  unlimited: {
    duration: null,
    hideDateAfter: null,
  },
  twoMinutes: {
    duration: 2 * 60 * 1000,
    hideDateAfter: null,
  },
  hard: {
    duration: null,
    hideDateAfter: 3 * 1000,
  },
};

export type QuizDate = {
  day: number;
  monthIndex: number;
  year: number;
  label: string;
};

export type MultiplayerRoomStatus = "lobby" | "playing";

export type MultiplayerPlayer = {
  id: string;
  name: string;
  correctAnswers: number;
  wrongAnswers: number;
  connected: boolean;
  answered: boolean;
};

export type MultiplayerRound = {
  number: number;
  date: QuizDate;
  revealedAnswer: WeekdayName | null;
};

export type MultiplayerRoomState = {
  code: string;
  status: MultiplayerRoomStatus;
  maxPlayers: number;
  players: MultiplayerPlayer[];
  currentRound: MultiplayerRound | null;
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

export type RoomActionPayload = {
  roomCode: string;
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
  answerResult: (result: SubmitAnswerResult) => void;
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
