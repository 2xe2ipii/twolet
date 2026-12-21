// roomManager.js
// Unified Host-owned Room manager for Duel and Royale

const {
  PHASES,
  MODES,
  MATCH_OFFER_WINDOW_MS,
  isDuelMode,
} = require("./constants");

const {
  buildMatchSettings,
  DEFAULT_MATCH_SETTINGS,
  QUICK_MATCH_SETTINGS,
} = require("./matchSettings");

const { MATCH_MODES, MATCH_PHASES, createMatch, act } = require("./match");

const { randId, generateRoomCode } = require("./utils");

const rooms = Object.create(null);
const pendingMatches = Object.create(null); // 1v1 queue matches waiting for accept
let queue = []; // FIFO 1v1 matchmaking queue

// -------------------- Internal Helpers --------------------

const clearTimer = (id) => {
  if (id) clearTimeout(id);
};

const clearWakeTimer = (room) => {
  if (!room) return;
  clearTimer(room.wakeTimeoutId);
  room.wakeTimeoutId = null;
  room.wakeAt = null;
};

const clearAllTimers = (room) => {
  if (!room) return;
  clearWakeTimer(room);
};

const cleanPlayerName = (name) =>
  String(name || "")
    .trim()
    .slice(0, 16);

const normalizeMode = (raw) => {
  if (raw === MODES.ROYALE) return MODES.ROYALE;
  if (raw === MODES.DUEL_BLITZ) return MODES.DUEL_BLITZ;
  if (raw === MODES.DUEL) return MODES.DUEL;
  const upper = String(raw || "")
    .trim()
    .toUpperCase();
  if (upper === "ROYALE") return MODES.ROYALE;
  if (upper === "DUEL_BLITZ" || upper === "DUELBLITZ" || upper === "BLITZ") {
    return MODES.DUEL_BLITZ;
  }
  if (upper === "DUEL" || upper === "1V1" || upper === "CLASSIC") {
    return MODES.DUEL;
  }
  return null;
};

const getRoom = (code) => rooms[code];

const getConnectedPlayers = (room) =>
  room && room.players ? room.players.filter((p) => p.connected) : [];

const getPlayerById = (room, socketId) =>
  room && room.players
    ? room.players.find((p) => p.id === socketId) || null
    : null;

const getPlayerByKey = (room, key) =>
  room && room.players ? room.players.find((p) => p.key === key) || null : null;

const socketIdOfKey = (room, key) => getPlayerByKey(room, key)?.id || null;

const createPlayerEntry = (id, name, overrides = {}) => ({
  id,
  key: randId(18),
  name,
  connected: true,
  inLobby: true,
  ready: false,
  rematchRequested: false,
  ...overrides,
});

// Duel seat/role helpers derived from unified players array
const duelOrderKeys = (room) => {
  if (room.match && isDuelMode(room.mode)) {
    return [
      room.match.players[0]?.key || null,
      room.match.players[1]?.key || null,
    ];
  }
  return [room.players[0]?.key || null, room.players[1]?.key || null];
};

const roleOfKey = (room, key) => {
  if (!room || !key) return null;
  const [p1Key, p2Key] = duelOrderKeys(room);
  if (key === p1Key) return "p1";
  if (key === p2Key) return "p2";
  return null;
};

const roleOfSocket = (room, socketId) => {
  const player = getPlayerById(room, socketId);
  if (!player) return null;
  return roleOfKey(room, player.key);
};

const keyOfRole = (room, role) => {
  const [p1Key, p2Key] = duelOrderKeys(room);
  return role === "p1" ? p1Key : role === "p2" ? p2Key : null;
};

const opponentSocketId = (room, role) => {
  const oppKey = role === "p1" ? keyOfRole(room, "p2") : keyOfRole(room, "p1");
  return socketIdOfKey(room, oppKey);
};

const duelNames = (room) => {
  const [p1Key, p2Key] = duelOrderKeys(room);
  return {
    p1: getPlayerByKey(room, p1Key)?.name || "Player 1",
    p2: getPlayerByKey(room, p2Key)?.name || "Player 2",
  };
};

const duelReady = (room) => {
  const [p1Key, p2Key] = duelOrderKeys(room);
  return {
    p1: Boolean(getPlayerByKey(room, p1Key)?.ready),
    p2: Boolean(getPlayerByKey(room, p2Key)?.ready),
  };
};

const duelRematch = (room) => {
  const [p1Key, p2Key] = duelOrderKeys(room);
  return {
    p1: Boolean(getPlayerByKey(room, p1Key)?.rematchRequested),
    p2: Boolean(getPlayerByKey(room, p2Key)?.rematchRequested),
  };
};

const duelScores = (room) => {
  if (!room.match) return { p1: 0, p2: 0 };
  const [p1Key, p2Key] = duelOrderKeys(room);
  const p1 = room.match.players.find((p) => p.key === p1Key);
  const p2 = room.match.players.find((p) => p.key === p2Key);
  return { p1: p1 ? p1.score : 0, p2: p2 ? p2.score : 0 };
};

const WIRE_PHASE_BY_MATCH_PHASE = {
  [MATCH_PHASES.COUNTDOWN]: PHASES.PRE,
  [MATCH_PHASES.PICK]: PHASES.PICKING,
  [MATCH_PHASES.RACE]: PHASES.RACING,
  [MATCH_PHASES.ROUND_RESULT]: PHASES.ROUND_RESULT,
  [MATCH_PHASES.MATCH_OVER]: PHASES.GAME_OVER,
};

// Phase computation
const computePhase = (room) => {
  if (!room || !room.match) return PHASES.LOBBY;
  return WIRE_PHASE_BY_MATCH_PHASE[room.match.phase] || PHASES.LOBBY;
};

// -------------------- Host & Broadcast Helpers --------------------

const getNextHost = (room) => {
  if (!room || !room.players) return null;
  return room.players.find((p) => p.connected) || null;
};

const assignHost = (io, room, player, shouldEmit = true) => {
  room.hostKey = player ? player.key : null;
  room.hostId = player ? player.id : null;
  if (shouldEmit && room.hostId) {
    io.to(room.code).emit("host_update", {
      hostId: room.hostId,
      hostKey: room.hostKey,
    });
  }
};

const transferHostIfNeeded = (io, room) => {
  if (!room || room.isQuickMatch) return false;
  const currentHost = room.hostKey ? getPlayerByKey(room, room.hostKey) : null;
  if (currentHost && currentHost.connected && currentHost.id === room.hostId) {
    return false;
  }
  if (currentHost && currentHost.connected) {
    assignHost(io, room, currentHost, true);
    return true;
  }
  const nextHost = getNextHost(room);
  assignHost(io, room, nextHost, Boolean(nextHost));
  return Boolean(nextHost);
};

const serializePlayers = (room) => {
  const m = room.match;
  return room.players.map((p) => {
    const mp = m ? m.players.find((x) => x.key === p.key) : null;
    return {
      id: p.id,
      key: p.key,
      name: p.name,
      score: mp ? mp.score : 0,
      isHost: p.key === room.hostKey,
      connected: mp ? mp.connected : p.connected,
      inLobby: p.inLobby,
      ready: p.ready,
      rematchRequested: p.rematchRequested,
      finishedRound: mp ? mp.finishedRound : false,
      roundPoints: mp ? mp.roundPoints : 0,
      roundBasePoints: mp ? mp.roundBasePoints : 0,
      roundLengthBonus: mp ? mp.roundLengthBonus : 0,
      roundWord: mp ? mp.roundWord : null,
    };
  });
};

const serializeClaimedWords = (room, claimedWords) =>
  (claimedWords || []).map((c) => ({
    word: c.word,
    playerKey: c.playerKey,
    role: roleOfKey(room, c.playerKey),
    points: c.points,
  }));

const buildRoomStatePayload = (room) => {
  const m = room.match;
  const phase = computePhase(room);
  const activeSettings = m ? m.settings : room.settings;

  return {
    code: room.code,
    mode: room.mode,
    isQuickMatch: room.isQuickMatch,
    phase,
    hostKey: room.hostKey,
    hostId: room.hostId,
    settings: activeSettings,
    players: serializePlayers(room),
    round: m ? m.round : 0,
    totalRounds: activeSettings.rounds ?? 0,
    letters: m ? m.letterPair : [],
    ...(room.mode === MODES.DUEL_BLITZ
      ? { claimedWords: serializeClaimedWords(room, m?.claimedWords) }
      : {}),
    draw: Boolean(m && m.draw),
    roundEndsAt: phase === PHASES.RACING ? m.phaseEndsAt : null,
    resultEndsAt: phase === PHASES.ROUND_RESULT ? m.phaseEndsAt : null,
    preEndsAt: phase === PHASES.PRE ? m.phaseEndsAt : null,
    pickEndsAt: phase === PHASES.PICKING ? m.phaseEndsAt : null,
  };
};

const broadcastRoomState = (io, room) => {
  if (!room) return;
  const payload = buildRoomStatePayload(room);
  io.to(room.code).emit("room_state", payload);

  if (room.mode === MODES.ROYALE) {
    io.to(room.code).emit("royale_state_update", payload);
  } else if (!room.match) {
    io.to(room.code).emit("names_update", duelNames(room));
    io.to(room.code).emit("ready_status", duelReady(room));
  }
};

const buildSyncStatePayload = (room, player) => {
  const m = room.match;
  const rawPhase = computePhase(room);
  const phase =
    rawPhase === PHASES.GAME_OVER && !room.isQuickMatch && player.inLobby
      ? PHASES.LOBBY
      : rawPhase;
  const isDuel = isDuelMode(room.mode);
  const role = isDuel ? roleOfKey(room, player.key) : null;
  const myMatchPlayer = m ? m.players.find((p) => p.key === player.key) : null;
  const activeSettings = m ? m.settings : room.settings;

  return {
    code: room.code,
    mode: room.mode,
    isQuickMatch: room.isQuickMatch,
    hostKey: room.hostKey,
    hostId: room.hostId,
    role,
    phase,
    settings: activeSettings,
    roomPlayers: serializePlayers(room),
    round: m ? m.round : 0,
    totalRounds: activeSettings.rounds ?? 0,
    ...(isDuel
      ? {
          names: duelNames(room),
          scores: duelScores(room),
          ready: duelReady(room),
          rematch: duelRematch(room),
        }
      : {
          rematch: null,
        }),
    matchOver: phase === PHASES.GAME_OVER,
    winnerRole: isDuel && m && m.winner ? roleOfKey(room, m.winner) : null,
    forfeit: m ? m.players.some((p) => p.forfeited) : false,
    winningWord: m ? m.winningWord || "" : "",
    winningPoints: m ? m.winningPoints : null,
    draw: Boolean(m && m.draw),
    preEndsAt: phase === PHASES.PRE ? m.phaseEndsAt : null,
    pickEndsAt: phase === PHASES.PICKING ? m.phaseEndsAt : null,
    roundEndsAt: phase === PHASES.RACING ? m.phaseEndsAt : null,
    resultEndsAt: phase === PHASES.ROUND_RESULT ? m.phaseEndsAt : null,
    roundResult:
      phase === PHASES.ROUND_RESULT
        ? isDuel
          ? room.mode === MODES.DUEL_BLITZ
            ? {
                winnerRole: null,
                word: null,
                points: null,
                claimedWords: serializeClaimedWords(room, m.claimedWords),
                round: m.round,
              }
            : {
                winnerRole: m.roundWinnerKey
                  ? roleOfKey(room, m.roundWinnerKey)
                  : null,
                word: m.roundWinningWord,
                points: m.roundWinnerPoints,
              }
          : {
              winnerName: m.roundWinnerName ?? null,
              word: m.roundWinningWord ?? null,
              points: m.roundWinnerPoints ?? null,
            }
        : null,
    paused: Boolean(m && m.paused),
    pausedRemainingMs: m ? m.pausedRemainingMs : null,
    lockedLetter: myMatchPlayer ? myMatchPlayer.pickedLetter : null,
    letters: m ? m.letterPair : [],
    ...(room.mode === MODES.DUEL_BLITZ
      ? { claimedWords: serializeClaimedWords(room, m?.claimedWords) }
      : {}),
  };
};

const leaveSocketRoom = (io, code, sid) => {
  if (!sid) return;
  const sock = io.sockets?.sockets?.get(sid);
  if (sock) sock.leave(code);
};

// -------------------- Room Creation & Joining --------------------

const createRoom = (mode = MODES.DUEL) => {
  const validMode = normalizeMode(mode) || MODES.DUEL;
  const code = generateRoomCode(rooms);

  rooms[code] = {
    code,
    isQuickMatch: false,
    mode: validMode,
    settings: buildMatchSettings(validMode),
    hostKey: null,
    hostId: null,
    players: [],
    match: null,
    wakeTimeoutId: null,
    wakeAt: null,
  };

  return rooms[code];
};

const createHostRoom = (io, socket, { mode = MODES.DUEL, name } = {}) => {
  const validMode = normalizeMode(mode) || MODES.DUEL;
  const room = createRoom(validMode);
  const defaultName = validMode === MODES.ROYALE ? "Host" : "Player 1";
  const host = createPlayerEntry(
    socket.id,
    cleanPlayerName(name) || defaultName
  );

  room.players.push(host);
  room.hostKey = host.key;
  room.hostId = host.id;

  socket.join(room.code);

  const eventName = validMode === MODES.ROYALE ? "joined_room" : "room_created";
  socket.emit(eventName, {
    code: room.code,
    mode: room.mode,
    role: isDuelMode(room.mode) ? "p1" : null,
    playerKey: host.key,
    hostKey: room.hostKey,
    hostId: room.hostId,
    settings: room.settings,
    isQuickMatch: room.isQuickMatch,
  });

  broadcastRoomState(io, room);
  return room;
};

const createRoyaleRoom = (io, socket, name) =>
  createHostRoom(io, socket, { mode: MODES.ROYALE, name });

const joinRoomByCode = (io, socket, rawCode, username) => {
  const room = getRoom(rawCode);
  if (!room) {
    socket.emit("error_message", "Room not found!");
    return false;
  }

  if (room.isQuickMatch) {
    socket.emit("error_message", "Cannot join a Quick Match session");
    return false;
  }

  // Re-ack if already in room
  const existing = getPlayerById(room, socket.id);
  if (existing) {
    socket.join(room.code);
    socket.emit("joined_room", {
      code: room.code,
      mode: room.mode,
      role: isDuelMode(room.mode) ? roleOfKey(room, existing.key) : null,
      playerKey: existing.key,
      hostKey: room.hostKey,
      hostId: room.hostId,
      settings: room.settings,
      isQuickMatch: room.isQuickMatch,
    });
    broadcastRoomState(io, room);
    return true;
  }

  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) {
    socket.emit("error_message", "Match already in progress");
    return false;
  }

  const connectedPlayers = getConnectedPlayers(room);
  if (connectedPlayers.length >= room.settings.maxPlayers) {
    socket.emit("error_message", "Room is full");
    return false;
  }

  const player = createPlayerEntry(
    socket.id,
    cleanPlayerName(username) || `Player ${room.players.length + 1}`
  );

  room.players.push(player);
  socket.join(room.code);

  if (
    !room.hostKey ||
    !room.players.some((p) => p.key === room.hostKey && p.connected)
  ) {
    assignHost(io, room, player, false);
  }

  const role = isDuelMode(room.mode) ? roleOfKey(room, player.key) : null;
  socket.emit("joined_room", {
    code: room.code,
    mode: room.mode,
    role,
    playerKey: player.key,
    hostKey: room.hostKey,
    hostId: room.hostId,
    settings: room.settings,
    isQuickMatch: room.isQuickMatch,
  });

  if (isDuelMode(room.mode) && room.hostId && room.hostId !== socket.id) {
    io.to(room.hostId).emit("opponent_joined");
  }

  broadcastRoomState(io, room);
  return true;
};

const joinRoyaleByCode = (io, socket, code, _room, username) =>
  joinRoomByCode(io, socket, code, username);

// -------------------- Match Driver (Duel + Royale) --------------------

const scheduleWake = (io, code, room, wakeAt) => {
  if (
    room.wakeAt === wakeAt &&
    (wakeAt === null || room.wakeTimeoutId !== null)
  ) {
    return;
  }
  clearWakeTimer(room);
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
    dispatchMatchAction(io, code, still, { type: "Wake" }, Date.now());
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

  const [p1Key, p2Key] = duelOrderKeys(room);

  switch (msg.type) {
    case "Countdown":
      target.emit("pre_game", {
        endsAt: msg.payload.endsAt,
        settings: msg.payload.settings,
      });
      break;
    case "Pick":
      target.emit("pick_start", {
        endsAt: msg.payload.endsAt,
        ...(typeof msg.payload.round === "number"
          ? { round: msg.payload.round }
          : {}),
      });
      break;
    case "Race":
      target.emit("round_start", {
        letters: msg.payload.letterPair,
        endsAt: msg.payload.endsAt,
        ...(typeof msg.payload.round === "number"
          ? { round: msg.payload.round }
          : {}),
        ...(Array.isArray(msg.payload.claimedWords)
          ? {
              claimedWords: serializeClaimedWords(
                room,
                msg.payload.claimedWords
              ),
            }
          : {}),
      });
      break;
    case "AttemptFailed":
      target.emit("attempt_failed", {
        text: msg.payload.text,
        reason: msg.payload.reason,
        playerId: socketIdOfKey(room, msg.payload.playerKey),
      });
      break;
    case "WordClaimed":
      target.emit("word_claimed", {
        playerKey: msg.payload.playerKey,
        role: roleOfKey(room, msg.payload.playerKey),
        word: msg.payload.word,
        points: msg.payload.points,
        scores: {
          p1: msg.payload.scores[p1Key] ?? 0,
          p2: msg.payload.scores[p2Key] ?? 0,
        },
        claimedWords: serializeClaimedWords(room, msg.payload.claimedWords),
        round: msg.payload.round,
      });
      break;
    case "RoundResult":
      target.emit("round_result", {
        winnerRole: msg.payload.winnerKey
          ? roleOfKey(room, msg.payload.winnerKey)
          : null,
        word: msg.payload.word,
        points: msg.payload.points,
        scores: {
          p1: msg.payload.scores[p1Key] ?? 0,
          p2: msg.payload.scores[p2Key] ?? 0,
        },
        endsAt: msg.payload.endsAt,
        ...(Array.isArray(msg.payload.claimedWords)
          ? {
              claimedWords: serializeClaimedWords(
                room,
                msg.payload.claimedWords
              ),
            }
          : {}),
        ...(typeof msg.payload.round === "number"
          ? { round: msg.payload.round }
          : {}),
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
      room.players.forEach((p) => {
        p.rematchRequested = false;
      });
      target.emit("match_over", {
        winnerRole: msg.payload.winnerKey
          ? roleOfKey(room, msg.payload.winnerKey)
          : null,
        winningWord: msg.payload.winningWord,
        points: msg.payload.points,
        scores: {
          p1: msg.payload.scores[p1Key] ?? 0,
          p2: msg.payload.scores[p2Key] ?? 0,
        },
        draw: Boolean(msg.payload.draw),
        forfeit: Boolean(msg.payload.forfeit),
        forfeitedRole: msg.payload.forfeitedBy
          ? roleOfKey(room, msg.payload.forfeitedBy)
          : null,
        ...(Array.isArray(msg.payload.claimedWords)
          ? {
              claimedWords: serializeClaimedWords(
                room,
                msg.payload.claimedWords
              ),
            }
          : {}),
        ...(typeof msg.payload.round === "number"
          ? { round: msg.payload.round }
          : {}),
      });
      break;
  }
};

const emitRoyaleMessage = (io, code, room, msg) => {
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
    case "Race":
      target.emit("round_start", {
        letters: msg.payload.letterPair,
        endsAt: msg.payload.endsAt,
        round: msg.payload.round,
      });
      break;
    case "AttemptFailed":
      target.emit("attempt_failed", {
        text: msg.payload.text,
        reason: msg.payload.reason,
        playerId: socketIdOfKey(room, msg.payload.playerKey),
      });
      break;
    case "Finish":
      target.emit("royale_submission", {
        playerId: socketIdOfKey(room, msg.payload.playerKey),
        points: msg.payload.points,
        basePoints: msg.payload.basePoints,
        lengthBonus: msg.payload.lengthBonus,
        rank: msg.payload.rank,
        word: msg.payload.word,
      });
      break;
    case "RoundResult":
      target.emit("round_result", {
        winnerName: msg.payload.winnerName,
        word: msg.payload.word,
        endsAt: msg.payload.endsAt,
        round: msg.payload.round,
      });
      break;
    case "MatchOver": {
      const payload = {
        leaderboard: msg.payload.leaderboard.map((entry) => ({
          id: socketIdOfKey(room, entry.playerKey),
          key: entry.playerKey,
          name: entry.name,
          score: entry.score,
        })),
        draw: Boolean(msg.payload.draw),
      };
      if (msg.payload.forfeit) {
        payload.forfeit = true;
      }
      target.emit("match_over", payload);
      break;
    }
  }
};

const applyMatchResult = (
  io,
  code,
  room,
  { match, effects },
  { broadcast = true } = {}
) => {
  const prevPhase = room.match?.phase || null;
  room.match = match;
  if (
    !room.isQuickMatch &&
    prevPhase !== MATCH_PHASES.MATCH_OVER &&
    match.phase === MATCH_PHASES.MATCH_OVER
  ) {
    room.players.forEach((p) => {
      p.inLobby = false;
      p.ready = false;
    });
  }
  const isDuel = isDuelMode(room.mode);
  for (const msg of effects.messages) {
    if (isDuel) emitDuelMessage(io, code, room, msg);
    else emitRoyaleMessage(io, code, room, msg);
  }
  if (broadcast && effects.messages.some((m) => m.type !== "AttemptFailed")) {
    broadcastRoomState(io, room);
  }
  scheduleWake(io, code, room, effects.wakeAt);
};

const dispatchMatchAction = (
  io,
  code,
  room,
  action,
  now = Date.now(),
  options
) => {
  if (!room || !room.match) return;
  const result = act(room.match, action, now);
  applyMatchResult(io, code, room, result, options);
};

// -------------------- Host Room Settings & Start --------------------

const updateRoomSettings = (
  io,
  _code,
  room,
  requesterId,
  { mode, settings } = {}
) => {
  if (!room) return false;
  if (room.isQuickMatch) {
    if (requesterId) {
      io.to(requesterId).emit(
        "error_message",
        "Cannot change settings in a Quick Match"
      );
    }
    return false;
  }

  if (!requesterId || room.hostId !== requesterId) {
    if (requesterId) {
      io.to(requesterId).emit(
        "error_message",
        "Only the host can change match settings"
      );
    }
    return false;
  }

  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) {
    io.to(requesterId).emit(
      "error_message",
      "Cannot change settings during a match"
    );
    return false;
  }

  let targetMode = room.mode;
  if (mode !== undefined) {
    const normalized = normalizeMode(mode);
    if (!normalized || !DEFAULT_MATCH_SETTINGS[normalized]) {
      io.to(requesterId).emit("error_message", "Unknown mode");
      return false;
    }
    targetMode = normalized;
  }

  const connectedPlayers = getConnectedPlayers(room);
  const targetDefaults = DEFAULT_MATCH_SETTINGS[targetMode];
  if (connectedPlayers.length > targetDefaults.maxPlayers) {
    io.to(requesterId).emit("error_message", "Too many players for Duel");
    return false;
  }

  const modeChanged = targetMode !== room.mode;
  const baseOverrides = modeChanged ? {} : { ...room.settings };
  if (settings && typeof settings === "object") {
    for (const [key, value] of Object.entries(settings)) {
      if (typeof value === "number" && Number.isFinite(value)) {
        baseOverrides[key] = value;
      }
    }
  }

  room.mode = targetMode;
  room.settings = buildMatchSettings(targetMode, baseOverrides);
  broadcastRoomState(io, room);
  return true;
};

const startMatch = (io, code, room, requesterId, overrides = {}) => {
  if (!room) return false;
  if (room.isQuickMatch) {
    if (requesterId) {
      io.to(requesterId).emit(
        "error_message",
        "Cannot manually start a Quick Match"
      );
    }
    return false;
  }
  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) return false;

  if (!requesterId || room.hostId !== requesterId) {
    if (requesterId) {
      io.to(requesterId).emit(
        "error_message",
        "Only the host can start the match"
      );
    }
    return false;
  }

  let settings = room.settings;
  if (
    overrides &&
    typeof overrides === "object" &&
    Object.keys(overrides).length > 0
  ) {
    const merged = { ...room.settings };
    if ("totalRounds" in overrides && !("rounds" in overrides)) {
      if (
        typeof overrides.totalRounds === "number" &&
        Number.isFinite(overrides.totalRounds)
      ) {
        merged.rounds = overrides.totalRounds;
      }
    }
    for (const [key, value] of Object.entries(overrides)) {
      if (key === "totalRounds") continue;
      if (typeof value === "number" && Number.isFinite(value)) {
        merged[key] = value;
      }
    }
    settings = buildMatchSettings(room.mode, merged);
  }

  const connectedPlayers = getConnectedPlayers(room);
  if (connectedPlayers.length < settings.minPlayers) {
    io.to(requesterId).emit(
      "error_message",
      `Need at least ${settings.minPlayers} players!`
    );
    return false;
  }

  if (connectedPlayers.length > settings.maxPlayers) {
    io.to(requesterId).emit("error_message", "Too many players for Duel");
    return false;
  }

  if (!connectedPlayers.every((p) => p.inLobby)) {
    io.to(requesterId).emit(
      "error_message",
      "Wait for all players to return to the lobby"
    );
    return false;
  }

  if (!connectedPlayers.every((p) => p.ready)) {
    io.to(requesterId).emit("error_message", "All players must be ready");
    return false;
  }

  clearAllTimers(room);
  room.settings = settings;
  room.players = room.players.filter((p) => p.connected);
  room.players.forEach((p) => {
    p.ready = false;
    p.rematchRequested = false;
    p.inLobby = true;
  });

  const matchMode =
    room.mode === MODES.DUEL_BLITZ
      ? MATCH_MODES.DUEL_BLITZ
      : room.mode === MODES.DUEL
        ? MATCH_MODES.DUEL
        : MATCH_MODES.ROYALE;
  const players = connectedPlayers.map((p) => ({
    key: p.key,
    name: p.name,
  }));

  const result = createMatch(matchMode, settings, players, Date.now());
  applyMatchResult(io, code, room, result);
  return true;
};

const startRoyaleGame = (io, code, room, requesterId = null, config = {}) => {
  const overrides =
    config && config.totalRounds !== undefined
      ? { totalRounds: config.totalRounds }
      : {};
  return startMatch(io, code, room, requesterId, overrides);
};

// -------------------- Player Actions --------------------

const setPlayerName = (io, room, playerKey, name) => {
  if (!room || (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER)) {
    return;
  }
  const clean = cleanPlayerName(name);
  if (!clean) return;
  const p = getPlayerByKey(room, playerKey);
  if (!p) return;

  p.name = clean;
  broadcastRoomState(io, room);
};

const setRoyalePlayerName = setPlayerName;

const resolvePlayer = (room, playerKeyOrId) => {
  if (!room || !playerKeyOrId) return null;
  if (playerKeyOrId === "p1" || playerKeyOrId === "p2") {
    return getPlayerByKey(room, keyOfRole(room, playerKeyOrId));
  }
  return (
    getPlayerByKey(room, playerKeyOrId) || getPlayerById(room, playerKeyOrId)
  );
};

const returnToLobby = (
  io,
  _code,
  room,
  playerKeyOrSocketId,
  requesterId = null
) => {
  if (!room) return false;
  const me = resolvePlayer(room, playerKeyOrSocketId);
  if (room.isQuickMatch) {
    const targetId = requesterId || me?.id || playerKeyOrSocketId;
    if (targetId && io.sockets?.sockets?.has(targetId)) {
      io.to(targetId).emit(
        "error_message",
        "Return to Lobby is not available in Quick Match"
      );
    }
    return false;
  }
  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) return false;
  if (!me || !me.connected) return false;

  me.inLobby = true;
  me.ready = false;
  broadcastRoomState(io, room);
  return true;
};

const toggleReady = (
  io,
  _code,
  room,
  playerKeyOrSocketId,
  requesterId = null
) => {
  if (!room) return false;
  const me = resolvePlayer(room, playerKeyOrSocketId);
  if (room.isQuickMatch) {
    const targetId = requesterId || me?.id || playerKeyOrSocketId;
    if (targetId && io.sockets?.sockets?.has(targetId)) {
      io.to(targetId).emit(
        "error_message",
        "Ready is not available in Quick Match"
      );
    }
    return false;
  }
  if (room.match && room.match.phase !== MATCH_PHASES.MATCH_OVER) return false;
  if (!me || !me.connected || !me.inLobby) return false;

  me.ready = !me.ready;
  broadcastRoomState(io, room);
  return true;
};

const setPlayerReady = toggleReady;

const submitDuelLetter = (io, code, room, playerKey, letter) => {
  if (!room || !isDuelMode(room.mode) || !room.match) return;
  dispatchMatchAction(
    io,
    code,
    room,
    { type: "Pick", playerKey, letter },
    Date.now()
  );
};

const submitDuelWord = (io, code, room, playerKey, word) => {
  if (!room || !isDuelMode(room.mode) || !room.match) return;
  dispatchMatchAction(
    io,
    code,
    room,
    { type: "Attempt", playerKey, word },
    Date.now()
  );
};

const submitRoyaleWord = (io, code, room, playerKey, word) => {
  if (!room || room.mode !== MODES.ROYALE || !room.match) return;
  dispatchMatchAction(
    io,
    code,
    room,
    { type: "Attempt", playerKey, word },
    Date.now()
  );
};

const handleRematchRequest = (
  io,
  code,
  room,
  roleOrKey,
  requesterId = null
) => {
  if (!room) return false;

  const player =
    roleOrKey === "p1" || roleOrKey === "p2"
      ? getPlayerByKey(room, keyOfRole(room, roleOrKey))
      : getPlayerByKey(room, roleOrKey);

  if (!room.isQuickMatch) {
    const targetId = requesterId || player?.id;
    if (targetId) {
      io.to(targetId).emit(
        "error_message",
        "Rematch is only available in Quick Match"
      );
    }
    return false;
  }

  if (!isDuelMode(room.mode)) return false;
  if (!room.match || room.match.phase !== MATCH_PHASES.MATCH_OVER) return false;
  if (room.match.players.some((p) => p.forfeited)) return false;

  const connected = getConnectedPlayers(room);
  if (connected.length < room.settings.minPlayers) return false;
  if (!player || !player.connected) return false;

  player.rematchRequested = true;
  const rematch = duelRematch(room);
  io.to(code).emit("rematch_status", rematch);

  if (connected.every((p) => p.rematchRequested)) {
    clearAllTimers(room);
    room.players.forEach((p) => {
      p.rematchRequested = false;
      p.ready = false;
      p.inLobby = false;
    });

    const result = createMatch(
      MATCH_MODES.DUEL,
      QUICK_MATCH_SETTINGS,
      connected.map((p) => ({ key: p.key, name: p.name })),
      Date.now()
    );
    applyMatchResult(io, code, room, result);
  }
  return true;
};

// Reset Room to Lobby (Host only — retained for Royale until #12 replaces with return_to_lobby)
const resetRoomToLobby = (io, _code, room, socketId) => {
  if (!room) return false;
  if (room.isQuickMatch) {
    if (socketId) {
      io.to(socketId).emit(
        "error_message",
        "Return to Lobby is not available in Quick Match"
      );
    }
    return false;
  }
  if (room.hostId !== socketId) return false;

  clearAllTimers(room);
  room.match = null;
  room.players = room.players.filter((p) => p.connected);
  room.players.forEach((p) => {
    p.ready = false;
    p.rematchRequested = false;
    p.inLobby = true;
  });

  transferHostIfNeeded(io, room);
  broadcastRoomState(io, room);
  return true;
};

const resetRoyaleToLobby = resetRoomToLobby;

// -------------------- Leave / Disconnect / Rejoin --------------------

const handleLeaveRoom = (io, code, room, socketId) => {
  if (!room) return;
  const player = getPlayerById(room, socketId);
  if (!player) return;

  // Lobby (no Match yet) -> remove immediately, keep Room alive while anyone remains
  if (!room.match) {
    room.players = room.players.filter((p) => p.id !== socketId);
    leaveSocketRoom(io, code, socketId);

    if (room.players.length === 0) {
      clearAllTimers(room);
      delete rooms[code];
      return;
    }

    transferHostIfNeeded(io, room);
    broadcastRoomState(io, room);
    return;
  }

  // Active Match -> Forfeit, send Match Over to leaver, stop sending future Match messages
  if (room.match.phase !== MATCH_PHASES.MATCH_OVER) {
    player.connected = false;

    if (isDuelMode(room.mode)) {
      dispatchMatchAction(
        io,
        code,
        room,
        { type: "Leave", playerKey: player.key },
        Date.now(),
        { broadcast: false }
      );
      clearAllTimers(room);
      player.id = null;
      leaveSocketRoom(io, code, socketId);

      if (!room.players.some((p) => p.connected)) {
        delete rooms[code];
        return;
      }

      transferHostIfNeeded(io, room);
      broadcastRoomState(io, room);
      return;
    }

    // Royale active Match leave
    leaveSocketRoom(io, code, socketId);
    transferHostIfNeeded(io, room);

    dispatchMatchAction(
      io,
      code,
      room,
      { type: "Leave", playerKey: player.key },
      Date.now()
    );

    player.id = null;

    if (!room.players.some((p) => p.connected)) {
      clearAllTimers(room);
      delete rooms[code];
    }
    return;
  }

  // Match Over -> remove leaver cleanly without disturbing remaining players
  room.players = room.players.filter((p) => p.id !== socketId);
  leaveSocketRoom(io, code, socketId);

  if (!room.players.some((p) => p.connected)) {
    clearAllTimers(room);
    delete rooms[code];
    return;
  }

  transferHostIfNeeded(io, room);
  broadcastRoomState(io, room);
};

const handleDisconnect = (io, code, room, socketId) => {
  if (!room) return;
  const player = getPlayerById(room, socketId);
  if (!player) return;

  player.connected = false;
  player.ready = false;

  // Lobby: remove immediately
  if (!room.match) {
    room.players = room.players.filter((p) => p.id !== socketId);

    if (room.players.length === 0) {
      clearAllTimers(room);
      delete rooms[code];
      return;
    }

    transferHostIfNeeded(io, room);
    broadcastRoomState(io, room);
    return;
  }

  transferHostIfNeeded(io, room);

  // Discard Room immediately if nobody is connected
  if (!room.players.some((p) => p.connected)) {
    clearAllTimers(room);
    delete rooms[code];
    return;
  }

  // Active Match: dispatch Drop (15s grace managed by Match module for both Duel & Royale)
  if (room.match.phase !== MATCH_PHASES.MATCH_OVER) {
    dispatchMatchAction(
      io,
      code,
      room,
      { type: "Drop", playerKey: player.key },
      Date.now()
    );
    return;
  }

  broadcastRoomState(io, room);
};

const handleRejoin = (io, socket, code, room, playerKeyOrRole) => {
  if (!room) return;
  const resolvedKey =
    playerKeyOrRole === "p1" || playerKeyOrRole === "p2"
      ? keyOfRole(room, playerKeyOrRole)
      : playerKeyOrRole;
  const player = getPlayerByKey(room, resolvedKey);
  if (!player) {
    socket.leave(code);
    socket.emit("rejoin_failed", "Invalid session");
    return;
  }

  if (room.match) {
    if (room.match.players.some((p) => p.key === player.key && p.forfeited)) {
      socket.leave(code);
      socket.emit("rejoin_failed", "You forfeited this match");
      return;
    }

    if (room.match.phase !== MATCH_PHASES.MATCH_OVER) {
      const result = act(
        room.match,
        { type: "Rejoin", playerKey: player.key },
        Date.now()
      );
      const updatedPlayer = result.match.players.find(
        (mp) => mp.key === player.key
      );
      if (!updatedPlayer || updatedPlayer.forfeited) {
        applyMatchResult(io, code, room, result);
        socket.leave(code);
        socket.emit("rejoin_failed", "You forfeited this match");
        return;
      }

      player.id = socket.id;
      player.connected = true;
      socket.join(room.code);
      transferHostIfNeeded(io, room);

      socket.emit("rejoined_room", {
        code: room.code,
        mode: room.mode,
        role: isDuelMode(room.mode) ? roleOfKey(room, player.key) : null,
        playerKey: player.key,
        hostKey: room.hostKey,
        hostId: room.hostId,
        settings: room.match.settings,
        isQuickMatch: room.isQuickMatch,
      });

      applyMatchResult(io, code, room, result);
      socket.emit("sync_state", buildSyncStatePayload(room, player));
      return;
    }
  }

  player.id = socket.id;
  player.connected = true;
  socket.join(room.code);
  transferHostIfNeeded(io, room);

  socket.emit("rejoined_room", {
    code: room.code,
    mode: room.mode,
    role: isDuelMode(room.mode) ? roleOfKey(room, player.key) : null,
    playerKey: player.key,
    hostKey: room.hostKey,
    hostId: room.hostId,
    settings: room.match ? room.match.settings : room.settings,
    isQuickMatch: room.isQuickMatch,
  });

  socket.emit("sync_state", buildSyncStatePayload(room, player));
  broadcastRoomState(io, room);
};

const handleRoyaleRejoin = handleRejoin;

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
  const room = createRoom(MODES.DUEL);
  room.isQuickMatch = true;
  room.settings = QUICK_MATCH_SETTINGS;
  room.hostKey = null;
  room.hostId = null;

  const p1 = createPlayerEntry(m.p1.id, "Player 1", { inLobby: false });
  const p2 = createPlayerEntry(m.p2.id, "Player 2", { inLobby: false });

  room.players.push(p1, p2);

  m.p1.join(room.code);
  m.p2.join(room.code);

  m.p1.emit("room_created", {
    code: room.code,
    mode: room.mode,
    role: "p1",
    playerKey: p1.key,
    hostKey: null,
    hostId: null,
    settings: QUICK_MATCH_SETTINGS,
    isQuickMatch: true,
  });
  m.p2.emit("joined_room", {
    code: room.code,
    mode: room.mode,
    role: "p2",
    playerKey: p2.key,
    hostKey: null,
    hostId: null,
    settings: QUICK_MATCH_SETTINGS,
    isQuickMatch: true,
  });

  const result = createMatch(
    MATCH_MODES.DUEL,
    QUICK_MATCH_SETTINGS,
    [
      { key: p1.key, name: p1.name },
      { key: p2.key, name: p2.name },
    ],
    Date.now()
  );
  applyMatchResult(io, room.code, room, result);
};

// -------------------- Exports --------------------

module.exports = {
  rooms,
  pendingMatches,

  // room
  getRoom,
  createRoom,
  createHostRoom,
  joinRoomByCode,
  computePhase,
  updateRoomSettings,
  startMatch,

  // player actions
  setPlayerName,
  returnToLobby,
  toggleReady,
  setPlayerReady,
  submitDuelLetter,
  submitDuelWord,
  submitRoyaleWord,
  handleRematchRequest,

  // 1v1 queue/match
  joinQueue,
  leaveQueue,
  handleAcceptMatch,
  handleDeclineMatch,

  // identity helpers
  roleOfKey,
  roleOfSocket,
  opponentSocketId,
  keyOfRole,

  // lifecycle
  handleDisconnect,
  handleRejoin,
  handleLeaveRoom,
  resetRoomToLobby,

  // Royale compatibility aliases
  createRoyaleRoom,
  setRoyalePlayerName,
  startRoyaleGame,
  handleRoyaleRejoin,
  joinRoyaleByCode,
  resetRoyaleToLobby,
};
