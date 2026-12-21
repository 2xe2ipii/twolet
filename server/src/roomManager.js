// roomManager.js
// Classic (1v1) + Royale combined

const {
  PHASES,
  MODES,
  REJOIN_GRACE_MS,
  MATCH_OFFER_WINDOW_MS,
} = require("./constants");

const {
  buildMatchSettings,
  DEFAULT_MATCH_SETTINGS,
} = require("./matchSettings");

const { MATCH_MODES, MATCH_PHASES, createMatch, act } = require("./match");

const {
  randomLetter,
  randId,
  generateRoomCode,
  validateMove,
} = require("./utils");

const rooms = Object.create(null);
const pendingMatches = Object.create(null); // 1v1 queue matches waiting for accept
let queue = []; // FIFO 1v1 matchmaking queue

// -------------------- Internal Helpers --------------------

const clearTimer = (id) => {
  if (id) clearTimeout(id);
};

const clearDuelWakeTimer = (room) => {
  if (!room) return;
  clearTimer(room.wakeTimeoutId);
  room.wakeTimeoutId = null;
  room.wakeAt = null;
};

const clearAllTimers = (room) => {
  if (!room) return;

  clearDuelWakeTimer(room);

  clearTimer(room.preTimeoutId);
  clearTimer(room.pickTimeoutId);
  clearTimer(room.roundTimeoutId);
  clearTimer(room.resultTimeoutId);

  room.preTimeoutId = null;
  room.pickTimeoutId = null;
  room.roundTimeoutId = null;
  room.resultTimeoutId = null;

  // Classic disconnect timers
  if (room.mode === MODES?.CLASSIC || room.mode == null) {
    clearTimer(room.p1DisconnectTimeoutId);
    clearTimer(room.p2DisconnectTimeoutId);
    room.p1DisconnectTimeoutId = null;
    room.p2DisconnectTimeoutId = null;
  }

  // Royale disconnect timers (optional grace)
  if (room.mode === MODES?.ROYALE && room.disconnectTimeouts) {
    for (const k of Object.keys(room.disconnectTimeouts)) {
      clearTimer(room.disconnectTimeouts[k]);
    }
    room.disconnectTimeouts = Object.create(null);
  }
};

const clearDisconnectTimerClassic = (room, role) => {
  if (!room) return;
  if (role === "p1") {
    clearTimer(room.p1DisconnectTimeoutId);
    room.p1DisconnectTimeoutId = null;
  } else {
    clearTimer(room.p2DisconnectTimeoutId);
    room.p2DisconnectTimeoutId = null;
  }
};

const getRoom = (code) => rooms[code];

// Duel identity helpers
const roleOfKey = (r, k) =>
  k === r.p1Key ? "p1" : k === r.p2Key ? "p2" : null;
const roleOfSocket = (r, id) =>
  r.p1 === id ? "p1" : r.p2 === id ? "p2" : null;
const opponentSocketId = (r, role) => (role === "p1" ? r.p2 : r.p1);
const socketIdOfKey = (r, k) =>
  k === r.p1Key ? r.p1 : k === r.p2Key ? r.p2 : null;

const WIRE_PHASE_BY_MATCH_PHASE = {
  [MATCH_PHASES.COUNTDOWN]: PHASES.PRE,
  [MATCH_PHASES.PICK]: PHASES.PICKING,
  [MATCH_PHASES.RACE]: PHASES.RACING,
  [MATCH_PHASES.ROUND_RESULT]: PHASES.ROUND_RESULT,
  [MATCH_PHASES.MATCH_OVER]: PHASES.GAME_OVER,
};

// Phase computation
const computePhase = (room) => {
  if (!room) return PHASES.LOBBY;
  if (room.mode !== MODES.ROYALE) {
    if (!room.match) return PHASES.LOBBY;
    return WIRE_PHASE_BY_MATCH_PHASE[room.match.phase] || PHASES.LOBBY;
  }
  if (room.matchOver) return PHASES.GAME_OVER;
  if (room.resultActive) return PHASES.ROUND_RESULT;
  if (room.preActive) return PHASES.PRE;
  if (room.roundActive) return PHASES.RACING;
  if (room.pickingActive) return PHASES.PICKING;
  return PHASES.LOBBY;
};

// -------------------- Royale Helpers --------------------

const getNextHost = (room) => {
  if (!room || !room.players) return null;
  return room.players.find((p) => p.connected);
};

const updateRoyaleHost = (io, room) => {
  const nextHost = getNextHost(room);
  if (nextHost) {
    room.hostId = nextHost.id;
    io.to(room.code).emit("host_update", { hostId: room.hostId });
  }
};

const sortLeaderboardCopy = (players) =>
  [...players].sort((a, b) => (b.score || 0) - (a.score || 0));

const broadcastRoyaleState = (io, room) => {
  if (!room || room.mode !== MODES.ROYALE) return;

  const playerList = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    score: p.score,
    isHost: p.id === room.hostId,
    connected: p.connected,
    ready: p.ready,
    finishedRound: !!p.finishedRound,
    roundPoints: p.roundPoints || 0,
  }));

  io.to(room.code).emit("royale_state_update", {
    phase: computePhase(room),
    players: playerList,
    round: room.currentRound,
    totalRounds: room.settings
      ? room.settings.rounds
      : DEFAULT_MATCH_SETTINGS[MODES.ROYALE].rounds,
    settings: room.settings,
    letters: room.activeLetters,
    roundEndsAt: room.roundEndsAt,
    resultEndsAt: room.resultEndsAt,
    preEndsAt: room.preEndsAt,
  });
};

// NEW: Explicit Leave Room (button click)
const handleLeaveRoom = (io, code, room, socketId) => {
  if (!room) return;

  // ROYALE: remove immediately (Royale Match Leave/Forfeit is handled in #8)
  if (room.mode === MODES.ROYALE) {
    room.players = room.players.filter((p) => p.id !== socketId);

    if (room.players.length === 0) {
      clearAllTimers(room);
      delete rooms[code];
      return;
    }

    if (room.hostId === socketId) updateRoyaleHost(io, room);

    broadcastRoyaleState(io, room);
    return;
  }

  // DUEL: intentional Leave
  const role = roleOfSocket(room, socketId);
  if (!role) return;

  const playerKey = role === "p1" ? room.p1Key : room.p2Key;
  clearDisconnectTimerClassic(room, role);

  const leaveSocketRoom = (sid) => {
    const sock = io.sockets?.sockets?.get(sid);
    if (sock) sock.leave(code);
  };

  // Active Match -> Forfeit immediately, tell both players Match Over, stop sending to leaver
  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) {
    dispatchDuelAction(
      io,
      code,
      room,
      { type: "Leave", playerKey },
      Date.now()
    );
    clearAllTimers(room);

    if (role === "p1") {
      room.p1 = null;
      room.p1Ready = false;
    } else {
      room.p2 = null;
      room.p2Ready = false;
    }

    leaveSocketRoom(socketId);

    if (!room.p1 && !room.p2) {
      delete rooms[code];
    }
    return;
  }

  // Match Over -> leave cleanly without disturbing the other player
  if (room.match && room.match.phase === MATCH_PHASES.MATCH_OVER) {
    if (role === "p1") {
      room.p1 = null;
      room.p1Ready = false;
    } else {
      room.p2 = null;
      room.p2Ready = false;
    }
    room.rematch[role] = false;
    leaveSocketRoom(socketId);

    if (!room.p1 && !room.p2) {
      clearAllTimers(room);
      delete rooms[code];
    }
    return;
  }

  // Lobby (no Match yet) -> not a Forfeit; notify opponent and close room
  if (role === "p1") {
    room.p1 = null;
    room.p1Ready = false;
  } else {
    room.p2 = null;
    room.p2Ready = false;
  }
  leaveSocketRoom(socketId);
  clearAllTimers(room);

  const opp = opponentSocketId(room, role);
  if (opp) {
    io.to(opp).emit("opponent_left");
    leaveSocketRoom(opp);
  }
  delete rooms[code];
};

// NEW: Reset Royale to Lobby (Host only)
// Intended to be triggered at GAME_OVER so the same lobby can restart.
// - Keeps the room + players
// - Clears timers and round/game state
// - Resets all player scores/ready/round flags
const resetRoyaleToLobby = (io, code, room, socketId) => {
  if (!room || room.mode !== MODES.ROYALE) return;
  if (room.hostId !== socketId) return;

  clearAllTimers(room);

  room.matchOver = false;
  room.settings = null;
  room.currentRound = 0;
  room.roundActive = false;
  room.resultActive = false;
  room.preActive = false;
  room.pickingActive = false;

  room.activeLetters = [];
  room.roundWinners = [];
  room.lastWinningWord = null;

  room.preEndsAt = null;
  room.roundEndsAt = null;
  room.resultEndsAt = null;

  room.players.forEach((p) => {
    p.score = 0;
    p.ready = false;
    p.finishedRound = false;
    p.roundPoints = 0;
  });

  broadcastRoyaleState(io, room);
};

// -------------------- Duel Match Driver --------------------

const scheduleDuelWake = (io, code, room, wakeAt) => {
  if (
    room.wakeAt === wakeAt &&
    (wakeAt === null || room.wakeTimeoutId !== null)
  ) {
    return;
  }
  clearDuelWakeTimer(room);
  if (wakeAt == null) return;

  room.wakeAt = wakeAt;
  const delay = Math.max(0, wakeAt - Date.now());
  room.wakeTimeoutId = setTimeout(() => {
    const still = rooms[code];
    if (
      !still ||
      !still.match ||
      still.match.phase === MATCH_PHASES.MATCH_OVER
    ) {
      return;
    }
    still.wakeTimeoutId = null;
    still.wakeAt = null;
    dispatchDuelAction(io, code, still, { type: "Wake" }, Date.now());
  }, delay);
};

const emitDuelMessage = (io, code, room, msg) => {
  let target = null;
  if (msg.to === "all") {
    target = io.to(code);
  } else {
    const sid = socketIdOfKey(room, msg.to);
    if (sid) target = io.to(sid);
  }
  if (!target) return;

  switch (msg.type) {
    case "Countdown":
      target.emit("pre_game", {
        endsAt: msg.payload.endsAt,
        settings: msg.payload.settings,
      });
      break;
    case "Pick":
      target.emit("pick_start", { endsAt: msg.payload.endsAt });
      break;
    case "Race":
      target.emit("round_start", {
        letters: msg.payload.letterPair,
        endsAt: msg.payload.endsAt,
      });
      break;
    case "AttemptFailed":
      target.emit("attempt_failed", {
        text: msg.payload.text,
        playerId: socketIdOfKey(room, msg.payload.playerKey),
      });
      break;
    case "RoundResult":
      target.emit("round_result", {
        winnerRole: msg.payload.winnerKey
          ? roleOfKey(room, msg.payload.winnerKey)
          : null,
        word: msg.payload.word,
        scores: {
          p1: msg.payload.scores[room.p1Key] ?? 0,
          p2: msg.payload.scores[room.p2Key] ?? 0,
        },
        endsAt: msg.payload.endsAt,
      });
      break;
    case "Paused":
      target.emit("match_paused", {
        graceEndsAt: msg.payload.graceEndsAt,
        remainingMs: msg.payload.remainingMs,
      });
      break;
    case "Resumed":
      target.emit("match_resumed", {
        phase: WIRE_PHASE_BY_MATCH_PHASE[msg.payload.phase] || PHASES.LOBBY,
        endsAt: msg.payload.endsAt,
      });
      break;
    case "MatchOver":
      room.rematch = { p1: false, p2: false };
      target.emit("match_over", {
        winnerRole: msg.payload.winnerKey
          ? roleOfKey(room, msg.payload.winnerKey)
          : null,
        winningWord: msg.payload.winningWord,
        scores: {
          p1: msg.payload.scores[room.p1Key] ?? 0,
          p2: msg.payload.scores[room.p2Key] ?? 0,
        },
        forfeit: Boolean(msg.payload.forfeit),
        forfeitedRole: msg.payload.forfeitedBy
          ? roleOfKey(room, msg.payload.forfeitedBy)
          : null,
      });
      break;
  }
};

const applyDuelResult = (io, code, room, { match, effects }) => {
  room.match = match;
  for (const msg of effects.messages) {
    emitDuelMessage(io, code, room, msg);
  }
  scheduleDuelWake(io, code, room, effects.wakeAt);
};

const dispatchDuelAction = (io, code, room, action, now = Date.now()) => {
  if (!room || !room.match) return;
  const result = act(room.match, action, now);
  applyDuelResult(io, code, room, result);
};

const duelScores = (room) => {
  if (!room.match) return { p1: 0, p2: 0 };
  const p1 = room.match.players.find((p) => p.key === room.p1Key);
  const p2 = room.match.players.find((p) => p.key === room.p2Key);
  return { p1: p1 ? p1.score : 0, p2: p2 ? p2.score : 0 };
};

const startPreGame = (io, code, room) => {
  if (!room || room.matchOver || room.mode !== MODES.ROYALE) return;
  clearAllTimers(room);

  room.pickingActive = false;
  room.roundActive = false;
  room.resultActive = false;

  room.preActive = true;
  room.preEndsAt = Date.now() + room.settings.countdownMs;

  io.to(code).emit("pre_game", {
    endsAt: room.preEndsAt,
    settings: room.settings,
  });

  room.preTimeoutId = setTimeout(() => {
    const still = rooms[code];
    if (!still) return;

    still.preActive = false;
    startRoyaleRound(io, code, still);
  }, room.settings.countdownMs);
};

// -------------------- Royale Flow --------------------

const startRoyaleGame = (io, code, room, requesterId = null, config = {}) => {
  if (!room || room.mode !== MODES.ROYALE) return;
  if (computePhase(room) !== PHASES.LOBBY) return;

  // Optional host-only gate
  if (requesterId && room.hostId && requesterId !== room.hostId) return;

  const settings = buildMatchSettings(MODES.ROYALE, {
    rounds: config?.totalRounds,
  });

  const connectedPlayers = room.players.filter((p) => p.connected);
  if (connectedPlayers.length < settings.minPlayers) return;

  room.settings = settings;

  room.matchOver = false;
  room.currentRound = 1;

  room.roundWinners = [];
  room.lastWinningWord = null;

  room.players.forEach((p) => {
    p.score = 0;
    p.ready = false;
    p.finishedRound = false;
    p.roundPoints = 0;
  });

  startPreGame(io, code, room);
  broadcastRoyaleState(io, room);
};

const startRoyaleRound = (io, code, room) => {
  if (!room || room.matchOver || room.mode !== MODES.ROYALE) return;
  clearAllTimers(room);

  room.preActive = false;
  room.resultActive = false;
  room.pickingActive = false;

  room.roundActive = true;

  room.roundWinners = [];
  room.lastWinningWord = null;

  room.activeLetters = [randomLetter(), randomLetter()];

  // Reset round stats for all players
  room.players.forEach((p) => {
    p.finishedRound = false;
    p.roundPoints = 0;
  });

  room.roundEndsAt = Date.now() + room.settings.raceMs;

  io.to(code).emit("round_start", {
    letters: room.activeLetters,
    endsAt: room.roundEndsAt,
    round: room.currentRound,
  });

  broadcastRoyaleState(io, room);

  room.roundTimeoutId = setTimeout(() => {
    const still = rooms[code];
    if (!still || still.matchOver || !still.roundActive) return;
    finishRoyaleRound(io, code, still);
  }, room.settings.raceMs);
};

const submitRoyaleWord = (io, code, room, playerKey, word) => {
  if (!room || room.mode !== MODES.ROYALE) return;
  if (!room.roundActive) return;

  const player = room.players.find((p) => p.key === playerKey);
  if (!player || !player.connected) return;

  // Already finished this round?
  if (player.finishedRound) return;

  const { isValid, reason, cleanWord } = validateMove(
    word,
    room.activeLetters[0],
    room.activeLetters[1],
    room.settings.minAnswerLength
  );

  if (!isValid) {
    io.to(player.id).emit("attempt_failed", {
      text: word,
      reason,
      playerId: player.id,
    });
    return;
  }

  // Valid move
  room.roundWinners.push(player.id);
  player.finishedRound = true;

  const rankIndex = room.roundWinners.length - 1;
  const points =
    rankIndex < room.settings.pointsTable.length
      ? room.settings.pointsTable[rankIndex]
      : room.settings.pointsAfterTable;

  player.score += points;
  player.roundPoints = points;

  if (rankIndex === 0) {
    room.lastWinningWord = cleanWord;
  }

  io.to(code).emit("royale_submission", {
    playerId: player.id,
    points,
    rank: rankIndex + 1,
    word: cleanWord,
  });

  broadcastRoyaleState(io, room);

  // End early if all connected players finished
  const activePlayers = room.players.filter((p) => p.connected);
  if (room.roundWinners.length >= activePlayers.length) {
    finishRoyaleRound(io, code, room);
  }
};

const finishRoyaleRound = (io, code, room) => {
  if (!room || room.mode !== MODES.ROYALE) return;

  clearAllTimers(room);

  const maxRounds = room.settings.rounds;
  const isLastRound = room.currentRound >= maxRounds;

  // --- FIX: IMMEDIATE GAME OVER IF LAST ROUND ---
  if (isLastRound) {
    room.matchOver = true;
    room.roundActive = false;
    room.resultActive = false; // Do not go to result phase

    // Calculate final scores/leaderboard
    io.to(code).emit("match_over", {
      leaderboard: sortLeaderboardCopy(room.players),
    });

    broadcastRoyaleState(io, room);
    return;
  }
  // ----------------------------------------------

  room.roundActive = false;
  room.resultActive = true;

  const resultMs = room.settings.roundResultMs;
  room.resultEndsAt = Date.now() + resultMs;

  const roundWinnerId =
    room.roundWinners.length > 0 ? room.roundWinners[0] : null;
  const winnerName = roundWinnerId
    ? room.players.find((p) => p.id === roundWinnerId)?.name
    : null;

  io.to(code).emit("round_result", {
    winnerName: winnerName || null,
    word: room.lastWinningWord || null,
    endsAt: room.resultEndsAt,
    round: room.currentRound,
  });

  broadcastRoyaleState(io, room);

  room.resultTimeoutId = setTimeout(() => {
    const still = rooms[code];
    if (!still) return;

    still.currentRound += 1;
    still.resultActive = false;
    startRoyaleRound(io, code, still);
  }, resultMs);
};

// -------------------- Room Creation --------------------

const createRoom = (mode = MODES?.CLASSIC ?? "classic") => {
  const code = generateRoomCode(rooms);

  const base = {
    code,
    mode,
    settings: null,

    // State
    preActive: false,
    pickingActive: false,
    roundActive: false,
    resultActive: false,
    matchOver: false,

    // Timers + EndsAt
    preEndsAt: null,
    pickEndsAt: null,
    roundEndsAt: null,
    resultEndsAt: null,

    preTimeoutId: null,
    pickTimeoutId: null,
    roundTimeoutId: null,
    resultTimeoutId: null,
  };

  if (mode === MODES.ROYALE) {
    rooms[code] = {
      ...base,
      players: [], // { id, key, name, score, connected, ready, finishedRound, roundPoints }
      hostId: null,
      currentRound: 1,
      activeLetters: [],
      roundWinners: [],
      lastWinningWord: null,
      disconnectTimeouts: Object.create(null),
    };
    return rooms[code];
  }

  // Duel (1v1)
  rooms[code] = {
    code,
    mode,
    match: null,
    wakeTimeoutId: null,
    wakeAt: null,

    // Players
    p1: null,
    p2: null,
    p1Key: "p1_" + randId(18),
    p2Key: null,
    p1Name: "Player 1",
    p2Name: "Player 2",

    // Ready / Rematch (Room-level)
    p1Ready: false,
    p2Ready: false,
    rematch: { p1: false, p2: false },

    // Disconnect grace
    p1DisconnectTimeoutId: null,
    p2DisconnectTimeoutId: null,
  };

  return rooms[code];
};

// -------------------- Duel Room Actions --------------------

const setPlayerReady = (io, code, room, role) => {
  if (!room) return;
  if (room.mode === MODES.ROYALE) return;

  if (role === "p1") room.p1Ready = true;
  else room.p2Ready = true;

  io.to(code).emit("ready_status", { p1: room.p1Ready, p2: room.p2Ready });

  if (room.p1Ready && room.p2Ready && !room.match) {
    const settings = buildMatchSettings(MODES.DUEL);
    const players = [
      { key: room.p1Key, name: room.p1Name },
      { key: room.p2Key, name: room.p2Name },
    ];
    const result = createMatch(MATCH_MODES.DUEL, settings, players, Date.now());
    applyDuelResult(io, code, room, result);
  }
};

const submitDuelLetter = (io, code, room, playerKey, letter) => {
  if (!room || room.mode === MODES.ROYALE || !room.match) return;
  dispatchDuelAction(
    io,
    code,
    room,
    { type: "Pick", playerKey, letter },
    Date.now()
  );
};

const submitDuelWord = (io, code, room, playerKey, word) => {
  if (!room || room.mode === MODES.ROYALE || !room.match) return;
  dispatchDuelAction(
    io,
    code,
    room,
    { type: "Attempt", playerKey, word },
    Date.now()
  );
};

const handleRematchRequest = (io, code, room, role) => {
  if (!room) return;
  if (room.mode === MODES.ROYALE) return;
  if (!room.p1 || !room.p2) return;

  room.rematch[role] = true;
  io.to(code).emit("rematch_status", {
    p1: room.rematch.p1,
    p2: room.rematch.p2,
  });

  if (room.rematch.p1 && room.rematch.p2) {
    clearAllTimers(room);
    room.match = null;
    room.rematch = { p1: false, p2: false };
    room.p1Ready = false;
    room.p2Ready = false;

    io.to(code).emit("rematch_started", { scores: { p1: 0, p2: 0 } });
    io.to(code).emit("ready_status", { p1: false, p2: false });
  }
};

// -------------------- Disconnect/Rejoin --------------------

const handleDisconnect = (io, code, room, socketId) => {
  if (!room) return;

  // ---------------- ROYALE ----------------
  if (room.mode === MODES.ROYALE) {
    const p = room.players.find((x) => x.id === socketId);
    if (!p) return;

    p.connected = false;

    if (room.hostId === socketId) updateRoyaleHost(io, room);

    // Lobby: remove immediately
    if (computePhase(room) === PHASES.LOBBY) {
      room.players = room.players.filter((x) => x.id !== socketId);

      if (room.players.length === 0) {
        clearAllTimers(room);
        delete rooms[code];
        return;
      }

      updateRoyaleHost(io, room);
      broadcastRoyaleState(io, room);
      return;
    }

    // In-game: keep for leaderboard, just mark disconnected
    broadcastRoyaleState(io, room);
    return;
  }

  // ---------------- CLASSIC (1v1) ----------------
  let role = null;
  if (room.p1 === socketId) {
    role = "p1";
    room.p1 = null;
    room.p1Ready = false;
  } else if (room.p2 === socketId) {
    role = "p2";
    room.p2 = null;
    room.p2Ready = false;
  } else return;

  if (computePhase(room) === PHASES.LOBBY) {
    io.to(code).emit("ready_status", { p1: room.p1Ready, p2: room.p2Ready });
  }

  if (!room.p1 && !room.p2) {
    clearAllTimers(room);
    delete rooms[code];
    return;
  }

  clearDisconnectTimerClassic(room, role);

  // Active Match -> pause via Match module instead of separate disconnect timer
  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) {
    const playerKey = role === "p1" ? room.p1Key : room.p2Key;
    dispatchDuelAction(io, code, room, { type: "Drop", playerKey }, Date.now());
    return;
  }

  const opp = opponentSocketId(room, role);
  if (opp) io.to(opp).emit("opponent_left");

  const timerId = setTimeout(() => {
    const still = rooms[code];
    if (!still) return;

    if ((role === "p1" && !still.p1) || (role === "p2" && !still.p2)) {
      clearAllTimers(still);
      delete rooms[code];
    }
  }, REJOIN_GRACE_MS);

  if (role === "p1") room.p1DisconnectTimeoutId = timerId;
  else room.p2DisconnectTimeoutId = timerId;
};

const handleRejoin = (io, socket, code, room, role) => {
  if (!room) return;
  if (room.mode === MODES.ROYALE) return;

  const m = room.match;
  const playerKey = role === "p1" ? room.p1Key : room.p2Key;
  if (m && m.players.some((p) => p.key === playerKey && p.forfeited)) {
    socket.leave(code);
    socket.emit("rejoin_failed", "You forfeited this match");
    return;
  }

  if (role === "p1") room.p1 = socket.id;
  else room.p2 = socket.id;

  clearDisconnectTimerClassic(room, role);

  socket.emit("rejoined_room", {
    code,
    role,
    playerKey,
  });

  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) {
    dispatchDuelAction(
      io,
      code,
      room,
      { type: "Rejoin", playerKey },
      Date.now()
    );
  }

  const updatedMatch = room.match;
  const phase = computePhase(room);
  const myPlayer = updatedMatch
    ? updatedMatch.players.find((p) => p.key === playerKey)
    : null;

  socket.emit("sync_state", {
    code,
    role,
    phase,
    settings: updatedMatch ? updatedMatch.settings : null,
    names: { p1: room.p1Name, p2: room.p2Name },
    scores: duelScores(room),
    matchOver: phase === PHASES.GAME_OVER,
    winnerRole:
      updatedMatch && updatedMatch.winner
        ? roleOfKey(room, updatedMatch.winner)
        : null,
    forfeit: updatedMatch
      ? updatedMatch.players.some((p) => p.forfeited)
      : false,
    winningWord: updatedMatch ? updatedMatch.winningWord || "" : "",
    ready: { p1: room.p1Ready, p2: room.p2Ready },
    preEndsAt: phase === PHASES.PRE ? updatedMatch.phaseEndsAt : null,
    pickEndsAt: phase === PHASES.PICKING ? updatedMatch.phaseEndsAt : null,
    roundEndsAt: phase === PHASES.RACING ? updatedMatch.phaseEndsAt : null,
    resultEndsAt:
      phase === PHASES.ROUND_RESULT ? updatedMatch.phaseEndsAt : null,
    paused: Boolean(updatedMatch && updatedMatch.paused),
    pausedRemainingMs: updatedMatch ? updatedMatch.pausedRemainingMs : null,
    lockedLetter: myPlayer ? myPlayer.pickedLetter : null,
    letters: updatedMatch ? updatedMatch.letterPair : [],
    rematch: { p1: room.rematch.p1, p2: room.rematch.p2 },
  });
};

// Royale rejoin (by playerKey)
const handleRoyaleRejoin = (io, socket, code, room, playerKey) => {
  if (!room || room.mode !== MODES.ROYALE) return;

  const player = room.players.find((p) => p.key === playerKey);
  if (!player) return;

  player.id = socket.id;
  player.connected = true;

  socket.join(room.code);

  if (
    !room.hostId ||
    !room.players.some((p) => p.id === room.hostId && p.connected)
  ) {
    updateRoyaleHost(io, room);
  }

  socket.emit("rejoined_room", {
    code: room.code,
    mode: MODES.ROYALE,
    playerKey: player.key,
    hostId: room.hostId,
  });

  broadcastRoyaleState(io, room);

  if (room.roundActive) {
    socket.emit("round_start", {
      letters: room.activeLetters,
      endsAt: room.roundEndsAt,
      round: room.currentRound,
    });
  } else if (room.preActive) {
    socket.emit("pre_game", {
      endsAt: room.preEndsAt,
      settings: room.settings,
    });
  } else if (room.resultActive) {
    const roundWinnerId = room.roundWinners?.[0] || null;
    const winnerName = roundWinnerId
      ? room.players.find((p) => p.id === roundWinnerId)?.name || null
      : null;

    socket.emit("round_result", {
      winnerName,
      word: room.lastWinningWord || null,
      endsAt: room.resultEndsAt,
      round: room.currentRound,
    });
  }
};

// -------------------- 1v1 Queue + Accept/Decline Match --------------------

const joinQueue = (io, socket) => {
  if (queue.find((q) => q.id === socket.id)) return;
  queue.push(socket);

  if (queue.length >= DEFAULT_MATCH_SETTINGS[MODES.DUEL].minPlayers) {
    const s1 = queue.shift();
    const s2 = queue.shift();
    createPendingMatch(io, s1, s2);
  }
};

const leaveQueue = (socketId) => {
  queue = queue.filter((s) => s.id !== socketId);
};

const createPendingMatch = (io, s1, s2) => {
  const matchId = "m_" + randId(10);
  const expiresAt = Date.now() + MATCH_OFFER_WINDOW_MS;

  pendingMatches[matchId] = {
    id: matchId,
    p1: s1,
    p2: s2,
    p1Accepted: false,
    p2Accepted: false,
    timer: setTimeout(
      () => handleMatchTimeout(io, matchId),
      MATCH_OFFER_WINDOW_MS
    ),
  };

  s1.emit("match_found", {
    matchId,
    expiresAt,
    windowMs: MATCH_OFFER_WINDOW_MS,
  });
  s2.emit("match_found", {
    matchId,
    expiresAt,
    windowMs: MATCH_OFFER_WINDOW_MS,
  });
};

const handleAcceptMatch = (io, socket, matchId) => {
  const m = pendingMatches[matchId];
  if (!m) return;

  if (m.p1.id === socket.id) m.p1Accepted = true;
  else if (m.p2.id === socket.id) m.p2Accepted = true;
  else return;

  m.p1.emit("match_accept_status", {
    p1: m.p1Accepted,
    p2: m.p2Accepted,
    matchId,
  });
  m.p2.emit("match_accept_status", {
    p1: m.p1Accepted,
    p2: m.p2Accepted,
    matchId,
  });

  if (m.p1Accepted && m.p2Accepted) {
    clearTimeout(m.timer);
    finalizeMatch(io, m);
    delete pendingMatches[matchId];
  }
};

const handleDeclineMatch = (io, socket, matchId) => {
  const m = pendingMatches[matchId];
  if (!m) return;

  clearTimeout(m.timer);

  const declinedByP1 = m.p1.id === socket.id;

  m.p1.emit("match_cancelled", {
    reason: declinedByP1 ? "You declined" : "Opponent declined",
  });
  m.p2.emit("match_cancelled", {
    reason: declinedByP1 ? "Opponent declined" : "You declined",
  });

  delete pendingMatches[matchId];
};

const handleMatchTimeout = (io, matchId) => {
  const m = pendingMatches[matchId];
  if (!m) return;

  m.p1.emit("match_cancelled", { reason: "Match timed out" });
  m.p2.emit("match_cancelled", { reason: "Match timed out" });

  delete pendingMatches[matchId];
};

const finalizeMatch = (io, m) => {
  const room = createRoom(MODES.CLASSIC);

  room.p1 = m.p1.id;
  room.p2 = m.p2.id;
  room.p2Key = "p2_" + randId(18);

  m.p1.join(room.code);
  m.p2.join(room.code);

  m.p1.emit("room_created", {
    code: room.code,
    role: "p1",
    playerKey: room.p1Key,
  });
  m.p2.emit("joined_room", {
    code: room.code,
    role: "p2",
    playerKey: room.p2Key,
  });

  io.to(room.code).emit("names_update", { p1: room.p1Name, p2: room.p2Name });
  io.to(room.code).emit("ready_status", { p1: false, p2: false });
};

// -------------------- Royale Join --------------------

const joinRoyale = (io, socket, username) => {
  const maxPlayers = DEFAULT_MATCH_SETTINGS[MODES.ROYALE].maxPlayers;

  // Find open royale lobby
  let room = Object.values(rooms).find(
    (r) =>
      r.mode === MODES.ROYALE &&
      r.players.length < maxPlayers &&
      computePhase(r) === PHASES.LOBBY
  );

  if (!room) {
    room = createRoom(MODES.ROYALE);
  }

  // FIX: Check for duplicates before adding!
  const existingPlayer = room.players.find((p) => p.id === socket.id);
  if (existingPlayer) {
    // Player already in room, just re-emit joined event so client knows it worked
    socket.emit("joined_room", {
      code: room.code,
      mode: MODES.ROYALE,
      playerKey: existingPlayer.key,
      hostId: room.hostId,
    });
    // Sync state
    broadcastRoyaleState(io, room);
    return;
  }

  const player = {
    id: socket.id,
    key: randId(18),
    name: username || `Player ${room.players.length + 1}`,
    score: 0,
    connected: true,
    ready: false,
  };

  room.players.push(player);
  socket.join(room.code);

  if (room.players.length === 1) {
    room.hostId = player.id;
  }

  socket.emit("joined_room", {
    code: room.code,
    mode: MODES.ROYALE,
    playerKey: player.key,
    hostId: room.hostId,
  });

  broadcastRoyaleState(io, room);
};

const joinRoyaleByCode = (io, socket, code, room, username) => {
  if (!room || room.mode !== MODES.ROYALE) return;

  // Check for duplicates
  const existingPlayer = room.players.find((p) => p.id === socket.id);
  if (existingPlayer) {
    socket.join(code);
    socket.emit("joined_room", {
      code: room.code,
      mode: MODES.ROYALE,
      playerKey: existingPlayer.key,
      hostId: room.hostId,
    });
    broadcastRoyaleState(io, room);
    return;
  }

  if (room.players.length >= DEFAULT_MATCH_SETTINGS[MODES.ROYALE].maxPlayers) {
    socket.emit("error_message", "Room is full");
    return;
  }

  // Create player
  const player = {
    id: socket.id,
    key: randId(18),
    name: username || `Player ${room.players.length + 1}`,
    score: 0,
    connected: true,
    ready: false,
  };

  room.players.push(player);
  socket.join(room.code);

  // If room had no host (or host left), assign this person
  if (!room.hostId) {
    room.hostId = player.id;
  }

  socket.emit("joined_room", {
    code: room.code,
    mode: MODES.ROYALE,
    playerKey: player.key,
    hostId: room.hostId,
  });

  broadcastRoyaleState(io, room);
};

// -------------------- Exports --------------------

module.exports = {
  rooms,
  pendingMatches,

  // room
  getRoom,
  createRoom,
  computePhase,

  // duel room actions
  setPlayerReady,
  submitDuelLetter,
  submitDuelWord,
  handleRematchRequest,

  // 1v1 queue/match
  joinQueue,
  leaveQueue,
  handleAcceptMatch,
  handleDeclineMatch,

  // identity helpers (duel)
  roleOfKey,
  roleOfSocket,
  opponentSocketId,

  // lifecycle
  handleDisconnect,
  handleRejoin,

  // royale
  joinRoyale,
  startRoyaleGame,
  startRoyaleRound, // optional
  submitRoyaleWord,
  handleRoyaleRejoin,
  finishRoyaleRound,
  joinRoyaleByCode,

  // NEW
  handleLeaveRoom,
  resetRoyaleToLobby,
};
