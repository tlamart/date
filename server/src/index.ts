import express from "express";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Server } from "socket.io";
import {
  createRoomCode,
  days,
  getWeekdayName,
  makeRandomDate,
  type ClientToServerEvents,
  type MultiplayerAck,
  type MultiplayerPlayer,
  type MultiplayerRoomState,
  type QuizDate,
  type ServerToClientEvents,
  type SubmitAnswerResult,
  type WeekdayName,
} from "@date-trainer/shared";

const port = Number(process.env.PORT ?? 3001);
const maxPlayers = 8;
const maxRounds = 10;
const revealDelay = 1200;
const inactiveRoomTtl = 5 * 60 * 1000;

type InternalRound = {
  number: number;
  date: QuizDate;
  answer: WeekdayName;
  revealedAnswer: WeekdayName | null;
};

type InternalRoom = {
  code: string;
  status: "lobby" | "playing" | "finished";
  maxPlayers: number;
  maxRounds: number;
  players: Map<string, MultiplayerPlayer>;
  currentRound: InternalRound | null;
  revealTimeout: NodeJS.Timeout | null;
  cleanupTimeout: NodeJS.Timeout | null;
};

type InterServerEvents = Record<string, never>;
type SocketData = {
  roomCode?: string;
};

const app = express();
const server = createServer(app);
const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(server, {
  cors: {
    origin: "*",
  },
});

const rooms = new Map<string, InternalRoom>();

function sanitizePlayerName(name: string) {
  const trimmedName = name.trim();
  return trimmedName.length === 0 ? "Player" : trimmedName.slice(0, 24);
}

function serializeRoom(room: InternalRoom): MultiplayerRoomState {
  return {
    code: room.code,
    status: room.status,
    maxPlayers: room.maxPlayers,
    players: [...room.players.values()],
    currentRound:
      room.currentRound === null
        ? null
        : {
            number: room.currentRound.number,
            date: room.currentRound.date,
            revealedAnswer: room.currentRound.revealedAnswer,
          },
  };
}

function emitRoom(room: InternalRoom) {
  io.to(room.code).emit("roomUpdated", serializeRoom(room));
}

function clearCleanup(room: InternalRoom) {
  if (room.cleanupTimeout !== null) {
    clearTimeout(room.cleanupTimeout);
    room.cleanupTimeout = null;
  }
}

function scheduleCleanup(room: InternalRoom) {
  if (room.cleanupTimeout !== null) {
    return;
  }

  room.cleanupTimeout = setTimeout(() => {
    if (connectedPlayers(room).length === 0) {
      if (room.revealTimeout !== null) {
        clearTimeout(room.revealTimeout);
      }
      rooms.delete(room.code);
    }
  }, inactiveRoomTtl);
}

function ackError<T>(error: string): MultiplayerAck<T> {
  return {
    ok: false,
    error,
  };
}

function ackOk<T>(data: T): MultiplayerAck<T> {
  return {
    ok: true,
    data,
  };
}

function makeUniqueRoomCode() {
  let code = createRoomCode();

  while (rooms.has(code)) {
    code = createRoomCode();
  }

  return code;
}

function makeRound(previousRound: InternalRound | null): InternalRound {
  const date = makeRandomDate();

  return {
    number: previousRound === null ? 1 : previousRound.number + 1,
    date,
    answer: getWeekdayName(date.year, date.monthIndex, date.day),
    revealedAnswer: null,
  };
}

function startNextRound(room: InternalRoom) {
  if (room.revealTimeout !== null) {
    clearTimeout(room.revealTimeout);
    room.revealTimeout = null;
  }

  if (room.currentRound !== null && room.currentRound.number >= room.maxRounds) {
    finishGame(room);
    return;
  }

  room.players.forEach((player) => {
    player.answered = false;
  });
  room.currentRound = makeRound(room.currentRound);
  const state = serializeRoom(room);
  io.to(room.code).emit("roundStarted", state);
  emitRoom(room);
}

function finishGame(room: InternalRoom) {
  room.status = "finished";
  room.players.forEach((player) => {
    player.answered = false;
  });
  const state = serializeRoom(room);
  io.to(room.code).emit("gameEnded", state);
  emitRoom(room);
}

function revealAndQueueNextRound(room: InternalRoom) {
  if (room.currentRound === null || room.revealTimeout !== null) {
    return;
  }

  room.currentRound.revealedAnswer = room.currentRound.answer;
  emitRoom(room);

  room.revealTimeout = setTimeout(() => {
    room.revealTimeout = null;
    startNextRound(room);
  }, revealDelay);
}

function connectedPlayers(room: InternalRoom) {
  return [...room.players.values()].filter((player) => player.connected);
}

function answeredConnectedPlayers(room: InternalRoom) {
  return connectedPlayers(room).filter((player) => player.answered);
}

function maybeRevealRound(room: InternalRoom) {
  const connected = connectedPlayers(room);

  if (
    connected.length > 0 &&
    answeredConnectedPlayers(room).length === connected.length
  ) {
    revealAndQueueNextRound(room);
  }
}

function leaveCurrentRoom(socketId: string, roomCode: string | undefined) {
  if (roomCode === undefined) {
    return;
  }

  const room = rooms.get(roomCode);
  if (room === undefined) {
    return;
  }

  const player = room.players.get(socketId);
  if (player !== undefined) {
    player.connected = false;
  }

  if (connectedPlayers(room).length === 0) {
    scheduleCleanup(room);
    return;
  }

  maybeRevealRound(room);
  emitRoom(room);
}

function isValidAnswer(answer: string): answer is WeekdayName {
  return days.includes(answer as WeekdayName);
}

io.on("connection", (socket) => {
  socket.on("createRoom", (payload, callback) => {
    const code = makeUniqueRoomCode();
    const player: MultiplayerPlayer = {
      id: socket.id,
      name: sanitizePlayerName(payload.playerName),
      correctAnswers: 0,
      wrongAnswers: 0,
      connected: true,
      answered: false,
    };
    const room: InternalRoom = {
      code,
      status: "lobby",
      maxPlayers,
      maxRounds,
      players: new Map([[socket.id, player]]),
      currentRound: null,
      revealTimeout: null,
      cleanupTimeout: null,
    };

    rooms.set(code, room);
    socket.data.roomCode = code;
    socket.join(code);

    const state = serializeRoom(room);
    callback(ackOk({ roomCode: code, playerId: socket.id, state }));
    emitRoom(room);
  });

  socket.on("joinRoom", (payload, callback) => {
    const code = payload.roomCode.trim().toUpperCase();
    const room = rooms.get(code);

    if (room === undefined) {
      callback(ackError("Room not found."));
      return;
    }

    clearCleanup(room);

    if (room.players.size >= room.maxPlayers) {
      callback(ackError("Room is full."));
      return;
    }

    leaveCurrentRoom(socket.id, socket.data.roomCode);

    const player: MultiplayerPlayer = {
      id: socket.id,
      name: sanitizePlayerName(payload.playerName),
      correctAnswers: 0,
      wrongAnswers: 0,
      connected: true,
      answered: false,
    };

    room.players.set(socket.id, player);
    socket.data.roomCode = code;
    socket.join(code);

    const state = serializeRoom(room);
    callback(ackOk({ roomCode: code, playerId: socket.id, state }));
    emitRoom(room);
  });

  socket.on("reconnectRoom", (payload, callback) => {
    const code = payload.roomCode.trim().toUpperCase();
    const room = rooms.get(code);

    if (room === undefined) {
      callback(ackError("Room not found."));
      return;
    }

    const player = room.players.get(payload.playerId);
    if (player === undefined) {
      callback(ackError("Player not found."));
      return;
    }

    clearCleanup(room);
    leaveCurrentRoom(socket.id, socket.data.roomCode);
    room.players.delete(payload.playerId);
    player.id = socket.id;
    player.connected = true;
    room.players.set(socket.id, player);
    socket.data.roomCode = code;
    socket.join(code);

    const state = serializeRoom(room);
    callback(ackOk({ roomCode: code, playerId: socket.id, state }));
    maybeRevealRound(room);
    emitRoom(room);
  });

  socket.on("startGame", (payload, callback) => {
    const room = rooms.get(payload.roomCode);

    if (room === undefined) {
      callback(ackError("Room not found."));
      return;
    }

    if (!room.players.has(socket.id)) {
      callback(ackError("Join the room before starting."));
      return;
    }

    room.status = "playing";
    room.players.forEach((player) => {
      player.correctAnswers = 0;
      player.wrongAnswers = 0;
      player.answered = false;
    });
    room.currentRound = null;
    startNextRound(room);
    callback(ackOk(serializeRoom(room)));
  });

  socket.on("submitAnswer", (payload, callback) => {
    const room = rooms.get(payload.roomCode);

    if (room === undefined || room.currentRound === null) {
      callback(ackError("No active round."));
      return;
    }

    if (room.status !== "playing") {
      callback(ackError("Game has not started."));
      return;
    }

    const player = room.players.get(socket.id);
    if (player === undefined) {
      callback(ackError("Join the room before answering."));
      return;
    }

    if (player.answered) {
      callback(ackError("You already answered this round."));
      return;
    }

    if (!isValidAnswer(payload.answer)) {
      callback(ackError("Invalid answer."));
      return;
    }

    const correct = payload.answer === room.currentRound.answer;
    player.answered = true;

    if (correct) {
      player.correctAnswers += 1;
    } else {
      player.wrongAnswers += 1;
    }

    const result: SubmitAnswerResult = {
      correct,
      correctAnswer: room.currentRound.answer,
    };

    callback(ackOk(result));
    socket.emit("answerResult", result);
    maybeRevealRound(room);
    emitRoom(room);
  });

  socket.on("leaveRoom", (payload, callback) => {
    socket.leave(payload.roomCode);
    leaveCurrentRoom(socket.id, payload.roomCode);
    socket.data.roomCode = undefined;
    callback(ackOk({}));
  });

  socket.on("disconnect", () => {
    leaveCurrentRoom(socket.id, socket.data.roomCode);
  });
});

const dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDist = path.resolve(dirname, "../../frontend/dist");

app.use(express.static(frontendDist));
app.get(/.*/, (_request, response) => {
  response.sendFile(path.join(frontendDist, "index.html"));
});

server.listen(port, () => {
  console.log(`Multiplayer server listening on http://localhost:${port}`);
});
