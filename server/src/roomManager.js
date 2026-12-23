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
  MATCH_SETTINGS_LIMITS,
  QUICK_MATCH_SETTINGS,
} = require("./matchSettings");

const MAX_PLAYERS_BY_MODE = Object.freeze(
  Object.fromEntries(
    Object.entries(DEFAULT_MATCH_SETTINGS).map(([mode, defaults]) => [
      mode,
      defaults.maxPlayers,
    ])
  )
);

const {
  MATCH_MODES,
  MATCH_PHASES,
  createMatch,
  act,
  getMatchSnapshot,
  isPlayerForfeited,
  renameMatchPlayer,
} = require("./match");

const { randId, generateRoomCode } = require("./utils");

const rooms = Object.create(null);
const matchOffers = Object.create(null); // Quick Match Offers waiting for both accepts
let queue = []; // FIFO Quick Match queue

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

const WIRE_MODE_BY_MATCH_MODE = {
  [MATCH_MODES.DUEL]: MODES.DUEL,
  [MATCH_MODES.DUEL_BLITZ]: MODES.DUEL_BLITZ,
  [MATCH_MODES.ROYALE]: MODES.ROYALE,
};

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
  const snap = getMatchSnapshot(room?.match);
  if (snap && isDuelMode(WIRE_MODE_BY_MATCH_MODE[snap.mode])) {
    return [snap.players[0]?.key || null, snap.players[1]?.key || null];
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
  const snap = getMatchSnapshot(room?.match);
  if (!snap) return { p1: 0, p2: 0 };
  const [p1Key, p2Key] = duelOrderKeys(room);
  const p1 = snap.players.find((p) => p.key === p1Key);
  const p2 = snap.players.find((p) => p.key === p2Key);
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
  const snap = getMatchSnapshot(room?.match);
  if (!snap) return PHASES.LOBBY;
  return WIRE_PHASE_BY_MATCH_PHASE[snap.phase] || PHASES.LOBBY;
};

const isMatchActive = (room) =>
  Boolean(getMatchSnapshot(room?.match)?.isActive);

// Match Settings are fixed only while a Match is active. After Match Over the
// Host is configuring the next Match, so the Room's own settings apply.
const currentSettings = (room) => {
  const snap = getMatchSnapshot(room.match);
  return snap?.isActive ? snap.settings : room.settings;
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
  const snap = getMatchSnapshot(room.match);
  return room.players.map((p) => {
    const mp = snap ? snap.players.find((x) => x.key === p.key) : null;
    return {
      id: p.id,
      key: p.key,
      name: p.name,
      score: mp ? mp.score : 0,
      isHost: p.key === room.hostKey,
      connected: p.connected,
      forfeited: mp ? mp.forfeited : false,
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

const serializeLeaderboard = (room, leaderboard) =>
  leaderboard.map((entry) => ({
    id: socketIdOfKey(room, entry.playerKey),
    key: entry.playerKey,
    name: entry.name,
    score: entry.score,
    forfeited: entry.forfeited,
  }));

const serializeClaimedWords = (room, claimedWords) =>
  (claimedWords || []).map((c) => ({
    word: c.word,
    playerKey: c.playerKey,
    role: roleOfKey(room, c.playerKey),
    points: c.points,
  }));

const buildRoomStatePayload = (room) => {
  const snap = getMatchSnapshot(room.match);
  const phase = computePhase(room);
  const activeSettings = currentSettings(room);

  return {
    code: room.code,
    mode: room.mode,
    isQuickMatch: room.isQuickMatch,
    phase,
    hostKey: room.hostKey,
    hostId: room.hostId,
    settings: activeSettings,
    settingsLimits: MATCH_SETTINGS_LIMITS,
    maxPlayersByMode: MAX_PLAYERS_BY_MODE,
    players: serializePlayers(room),
    round: snap ? snap.round : 0,
    totalRounds: activeSettings.rounds ?? 0,
    letters: snap ? snap.letterPair : [],
    ...(room.mode === MODES.DUEL_BLITZ
      ? { claimedWords: serializeClaimedWords(room, snap?.claimedWords) }
      : {}),
    draw: Boolean(snap && snap.draw),
    roundEndsAt: phase === PHASES.RACING ? snap.phaseEndsAt : null,
    resultEndsAt: phase === PHASES.ROUND_RESULT ? snap.phaseEndsAt : null,
    preEndsAt: phase === PHASES.PRE ? snap.phaseEndsAt : null,
    pickEndsAt: phase === PHASES.PICKING ? snap.phaseEndsAt : null,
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
  const snap = getMatchSnapshot(room.match);
  const rawPhase = computePhase(room);
  const phase =
    rawPhase === PHASES.GAME_OVER && !room.isQuickMatch && player.inLobby
      ? PHASES.LOBBY
      : rawPhase;
  // The Host may already be setting up the next Match, so a player still on
  // Match Over gets the finished Match's own mode, settings and names.
  const finished = phase === PHASES.GAME_OVER ? snap : null;
  const mode = finished ? WIRE_MODE_BY_MATCH_MODE[finished.mode] : room.mode;
  const isDuel = isDuelMode(mode);
  const role = isDuel ? roleOfKey(room, player.key) : null;
  const myMatchPlayer = snap
    ? snap.players.find((p) => p.key === player.key)
    : null;
  const activeSettings = finished ? finished.settings : currentSettings(room);

  return {
    code: room.code,
    mode,
    isQuickMatch: room.isQuickMatch,
    hostKey: room.hostKey,
    hostId: room.hostId,
    role,
    phase,
    settings: activeSettings,
    settingsLimits: MATCH_SETTINGS_LIMITS,
    maxPlayersByMode: MAX_PLAYERS_BY_MODE,
    roomPlayers: serializePlayers(room),
    round: snap ? snap.round : 0,
    totalRounds: activeSettings.rounds ?? 0,
    ...(isDuel
      ? {
          names: finished
            ? { p1: finished.players[0].name, p2: finished.players[1].name }
            : duelNames(room),
          scores: duelScores(room),
          ready: duelReady(room),
          rematch: duelRematch(room),
        }
      : {
          rematch: null,
        }),
    matchOver: phase === PHASES.GAME_OVER,
    winnerRole:
      isDuel && snap && snap.winnerKey ? roleOfKey(room, snap.winnerKey) : null,
    forfeit: Boolean(snap && snap.forfeit),
    winningWord: snap ? snap.winningWord : "",
    winningPoints: snap ? snap.winningPoints : null,
    draw: Boolean(snap && snap.draw),
    ...(finished?.leaderboard
      ? { leaderboard: serializeLeaderboard(room, finished.leaderboard) }
      : {}),
    preEndsAt: phase === PHASES.PRE ? snap.phaseEndsAt : null,
    pickEndsAt: phase === PHASES.PICKING ? snap.phaseEndsAt : null,
    roundEndsAt: phase === PHASES.RACING ? snap.phaseEndsAt : null,
    resultEndsAt: phase === PHASES.ROUND_RESULT ? snap.phaseEndsAt : null,
    roundResult:
      phase === PHASES.ROUND_RESULT && snap?.roundResult
        ? isDuel
          ? mode === MODES.DUEL_BLITZ
            ? {
                winnerRole: null,
                word: null,
                points: null,
                claimedWords: serializeClaimedWords(room, snap.claimedWords),
                round: snap.round,
              }
            : {
                winnerRole: snap.roundResult.winnerKey
                  ? roleOfKey(room, snap.roundResult.winnerKey)
                  : null,
                word: snap.roundResult.word,
                points: snap.roundResult.points,
              }
          : {
              winnerName: snap.roundResult.winnerName,
              word: snap.roundResult.word,
              points: snap.roundResult.points,
            }
        : null,
    paused: Boolean(snap && snap.paused),
    pausedRemainingMs: snap ? snap.pausedRemainingMs : null,
    lockedLetter: myMatchPlayer ? myMatchPlayer.pickedLetter : null,
    letters: snap ? snap.letterPair : [],
    ...(mode === MODES.DUEL_BLITZ
      ? { claimedWords: serializeClaimedWords(room, snap?.claimedWords) }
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

const pendingMatchOffer = (socketId) =>
  Object.values(matchOffers).find(
    ({ p1, p2 }) => p1.id === socketId || p2.id === socketId
  );

/**
 * Puts a player who created, joined or Rejoined a Room into it, and nowhere
 * else: they stop Searching, decline any Match Offer and leave other Rooms.
 */
const enterRoom = (io, socket, room) => {
  stopSearching(io, socket.id, "declined");
  for (const other of Object.values(rooms)) {
    if (other !== room) handleLeaveRoom(io, other.code, other, socket.id);
  }
  socket.join(room.code);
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

  enterRoom(io, socket, room);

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

// Players who leave or drop stay listed after Match Over. A newcomer replaces
// just enough of them to fit under maxPlayers, starting with anyone who
// Forfeited since they can't Rejoin anyway.
const makeRoomForNewcomer = (room) => {
  const excess = room.players.length + 1 - room.settings.maxPlayers;
  if (excess <= 0) return;
  const forfeited = (p) => isPlayerForfeited(room.match, p.key);
  const removed = room.players
    .filter((p) => !p.connected)
    .sort((a, b) => forfeited(b) - forfeited(a))
    .slice(0, excess);
  room.players = room.players.filter((p) => !removed.includes(p));
};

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

  if (isMatchActive(room)) {
    socket.emit("error_message", "Match already in progress");
    return false;
  }

  const connectedPlayers = getConnectedPlayers(room);
  if (connectedPlayers.length >= room.settings.maxPlayers) {
    socket.emit("error_message", "Room is full");
    return false;
  }

  makeRoomForNewcomer(room);

  const player = createPlayerEntry(
    socket.id,
    cleanPlayerName(username) || `Player ${room.players.length + 1}`
  );

  room.players.push(player);
  enterRoom(io, socket, room);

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
        ...(msg.payload.impossiblePair
          ? { impossiblePair: msg.payload.impossiblePair }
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
    case "Finish": {
      const payload = {
        playerId: socketIdOfKey(room, msg.payload.playerKey),
        points: msg.payload.points,
        basePoints: msg.payload.basePoints,
        lengthBonus: msg.payload.lengthBonus,
        rank: msg.payload.rank,
      };
      // Only the finisher gets their word back; others see it at Round Result.
      for (const p of getConnectedPlayers(room)) {
        io.to(p.id).emit(
          "royale_submission",
          p.key === msg.payload.playerKey
            ? { ...payload, word: msg.payload.word }
            : payload
        );
      }
      break;
    }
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
        leaderboard: serializeLeaderboard(room, msg.payload.leaderboard),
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
  const prevPhase = getMatchSnapshot(room.match)?.phase || null;
  room.match = match;
  const nextSnap = getMatchSnapshot(match);
  if (
    !room.isQuickMatch &&
    prevPhase !== MATCH_PHASES.MATCH_OVER &&
    nextSnap?.phase === MATCH_PHASES.MATCH_OVER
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

  if (isMatchActive(room)) {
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
  if (isMatchActive(room)) return false;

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

// Quick Match skips the Lobby, so clients send their names during Countdown.
const isQuickMatchCountdown = (room) =>
  room.isQuickMatch &&
  getMatchSnapshot(room.match)?.phase === MATCH_PHASES.COUNTDOWN;

const setPlayerName = (io, room, playerKey, name) => {
  if (!room) return;
  const namesLocked = isMatchActive(room) && !isQuickMatchCountdown(room);
  if (namesLocked) return;
  const clean = cleanPlayerName(name);
  if (!clean) return;
  const p = getPlayerByKey(room, playerKey);
  if (!p) return;

  p.name = clean;
  if (isQuickMatchCountdown(room)) {
    room.match = renameMatchPlayer(room.match, playerKey, clean);
    io.to(room.code).emit("names_update", duelNames(room));
  }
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
  if (isMatchActive(room)) return false;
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
  if (isMatchActive(room)) return false;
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
  const snap = getMatchSnapshot(room.match);
  if (!snap || snap.isActive) return false;
  if (snap.forfeit) return false;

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
  if (isMatchActive(room)) {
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
  if (isMatchActive(room)) {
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
    if (isPlayerForfeited(room.match, player.key)) {
      socket.leave(code);
      socket.emit("rejoin_failed", "You forfeited this match");
      return;
    }

    if (isMatchActive(room)) {
      const result = act(
        room.match,
        { type: "Rejoin", playerKey: player.key },
        Date.now()
      );
      const nextSnap = getMatchSnapshot(result.match);
      const updatedPlayer = nextSnap?.players.find(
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
      enterRoom(io, socket, room);
      transferHostIfNeeded(io, room);

      socket.emit("rejoined_room", {
        code: room.code,
        mode: room.mode,
        role: isDuelMode(room.mode) ? roleOfKey(room, player.key) : null,
        playerKey: player.key,
        hostKey: room.hostKey,
        hostId: room.hostId,
        settings: nextSnap.settings,
        isQuickMatch: room.isQuickMatch,
      });

      applyMatchResult(io, code, room, result);
      socket.emit("sync_state", buildSyncStatePayload(room, player));
      return;
    }
  }

  player.id = socket.id;
  player.connected = true;
  enterRoom(io, socket, room);
  transferHostIfNeeded(io, room);

  socket.emit("rejoined_room", {
    code: room.code,
    mode: room.mode,
    role: isDuelMode(room.mode) ? roleOfKey(room, player.key) : null,
    playerKey: player.key,
    hostKey: room.hostKey,
    hostId: room.hostId,
    settings: currentSettings(room),
    isQuickMatch: room.isQuickMatch,
  });

  socket.emit("sync_state", buildSyncStatePayload(room, player));
  broadcastRoomState(io, room);
};

const handleRoyaleRejoin = handleRejoin;

// -------------------- 1v1 Queue + Accept/Decline Match --------------------

const joinQueue = (io, socket) => {
  if (queue.find((q) => q.id === socket.id)) return;
  // Pressing Quick Match can cross with a Match Offer, or with the answer to
  // Create Room or Join, on its way to the player.
  if (pendingMatchOffer(socket.id)) return;
  if (Object.values(rooms).some((room) => getPlayerById(room, socket.id))) {
    return;
  }
  queue.push(socket);
  offerNextMatch(io);
};

const offerNextMatch = (io) => {
  if (queue.length < DEFAULT_MATCH_SETTINGS[MODES.DUEL].minPlayers) return;
  const s1 = queue.shift();
  const s2 = queue.shift();
  createMatchOffer(io, s1, s2);
};

const leaveQueue = (socketId) => {
  queue = queue.filter((s) => s.id !== socketId);
};

const removeMatchOffer = (offer) => {
  clearTimeout(offer.timer);
  delete matchOffers[offer.id];
};

/** Puts a player whose Match Offer fell through back at the front. */
const searchAgain = (io, socket, whatHappened) => {
  // Tell them first: they may get their next Match Offer straight away.
  socket.emit("match_cancelled", {
    reason: `${whatHappened}. Searching again...`,
    searching: true,
  });
  queue.unshift(socket);
  offerNextMatch(io);
};

/**
 * Takes a player out of the queue and out of any Match Offer. `why` tells the
 * other player what happened: "declined" or "disconnected".
 */
const stopSearching = (io, socketId, why) => {
  leaveQueue(socketId);
  const offer = pendingMatchOffer(socketId);
  if (!offer) return;
  removeMatchOffer(offer);
  const other = offer.p1.id === socketId ? offer.p2 : offer.p1;
  searchAgain(io, other, `Opponent ${why}`);
};

const createMatchOffer = (io, s1, s2) => {
  const matchId = "m_" + randId(10);
  const expiresAt = Date.now() + MATCH_OFFER_WINDOW_MS;

  matchOffers[matchId] = {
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
  const m = matchOffers[matchId];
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
    removeMatchOffer(m);
    finalizeMatch(io, m);
  }
};

const handleDeclineMatch = (io, socket, matchId) => {
  const offer = pendingMatchOffer(socket.id);
  // A Decline can cross with the other player's, which put this player back to
  // Searching. It still means stop, unless they already have a newer offer.
  if (offer && offer.id !== matchId) return;
  stopSearching(io, socket.id, "declined");
};

const handleMatchTimeout = (io, matchId) => {
  const m = matchOffers[matchId];
  if (!m) return;
  delete matchOffers[matchId];

  for (const [socket, accepted] of [
    [m.p1, m.p1Accepted],
    [m.p2, m.p2Accepted],
  ]) {
    if (accepted) {
      searchAgain(io, socket, "Opponent didn't answer");
    } else {
      socket.emit("match_cancelled", {
        reason: "Match Offer expired. Press Quick Match to search again.",
        searching: false,
      });
    }
  }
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
  matchOffers,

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
  stopSearching,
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

  // Royale compatibility aliases
  createRoyaleRoom,
  setRoyalePlayerName,
  startRoyaleGame,
  handleRoyaleRejoin,
  joinRoyaleByCode,
};
