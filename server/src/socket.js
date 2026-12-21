// socket.js
// Unified Host-owned Room socket handlers for Duel and Royale

const { normalizeCode } = require("./utils");
const { MODES, PHASES, isDuelMode } = require("./constants");
const RoomManager = require("./roomManager");

module.exports = (io) => {
  io.on("connection", (socket) => {
    // --- ONLINE COUNT LOGIC ---
    io.emit("online_count", io.engine.clientsCount);

    socket.on("request_online_count", () => {
      socket.emit("online_count", io.engine.clientsCount);
    });

    // -------------------------
    // LOBBY / ROOMS / QUEUE
    // -------------------------

    // Create a unified Host-owned Room (Duel Sprint, Duel Blitz, or Royale)
    socket.on("create_room", (payload = {}) => {
      const modeRaw = String(payload?.mode || "")
        .trim()
        .toUpperCase();
      const mode =
        modeRaw === "ROYALE"
          ? MODES.ROYALE
          : modeRaw === "DUEL_BLITZ" ||
              modeRaw === "DUELBLITZ" ||
              modeRaw === "BLITZ"
            ? MODES.DUEL_BLITZ
            : MODES.DUEL;

      RoomManager.createHostRoom(io, socket, {
        mode,
        name: payload?.name,
      });
    });

    // Join existing Room by code (unified for Duel & Royale)
    socket.on("join_room", (payload) => {
      const rawCode = typeof payload === "object" ? payload?.code : payload;
      const playerName = typeof payload === "object" ? payload?.name : "";
      const code = normalizeCode(rawCode);

      RoomManager.joinRoomByCode(io, socket, code, playerName);
    });

    // Rejoin any Room by { roomCode, playerKey }
    socket.on("rejoin_room", ({ roomCode, playerKey } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return socket.emit("rejoin_failed", "Room no longer exists");

      RoomManager.handleRejoin(io, socket, code, room, playerKey);
    });

    // 1v1 queue matchmaking
    socket.on("join_queue", () => {
      RoomManager.joinQueue(io, socket);
    });

    socket.on("leave_queue", () => {
      RoomManager.leaveQueue(socket.id);
    });

    socket.on("accept_match", ({ matchId } = {}) => {
      RoomManager.handleAcceptMatch(io, socket, matchId);
    });

    socket.on("decline_match", ({ matchId } = {}) => {
      RoomManager.handleDeclineMatch(io, socket, matchId);
    });

    // Royale random lobby join (removed in #14)
    socket.on("join_royale", ({ username } = {}) => {
      RoomManager.joinRoyale(io, socket, username);
    });

    // Host configures mode & Match Settings
    socket.on("update_room_settings", ({ roomCode, mode, settings } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      RoomManager.updateRoomSettings(io, code, room, socket.id, {
        mode,
        settings,
      });
    });

    // Host starts Match (unified for Duel & Royale)
    socket.on("start_match", ({ roomCode, settings } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      RoomManager.startMatch(io, code, room, socket.id, settings);
    });

    // Legacy Royale start alias delegating to startMatch
    socket.on("start_royale", ({ roomCode, config } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      RoomManager.startRoyaleGame(io, code, room, socket.id, config);
    });

    // Return to Lobby (per-player, code-based Rooms)
    socket.on("return_to_lobby", ({ roomCode } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      RoomManager.returnToLobby(io, code, room, socket.id);
    });

    // Ready / Cancel Ready toggle (and legacy player_ready alias)
    socket.on("toggle_ready", ({ roomCode } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      RoomManager.toggleReady(io, code, room, socket.id);
    });

    socket.on("player_ready", ({ roomCode } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      RoomManager.toggleReady(io, code, room, socket.id);
    });

    // -------------------------
    // GAMEPLAY
    // -------------------------

    socket.on("set_name", ({ roomCode, playerKey, name } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      RoomManager.setPlayerName(io, room, playerKey, name);
    });

    // Letter picking (Duel only)
    socket.on("submit_letter", ({ roomCode, playerKey, letter } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room || !isDuelMode(room.mode)) return;

      RoomManager.submitDuelLetter(io, code, room, playerKey, letter);
    });

    // Submit word (Duel + Royale)
    socket.on("submit_word", ({ roomCode, playerKey, word } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      if (room.mode === MODES.ROYALE) {
        RoomManager.submitRoyaleWord(io, code, room, playerKey, word);
        return;
      }

      RoomManager.submitDuelWord(io, code, room, playerKey, word);
    });

    socket.on("leave_room", ({ roomCode } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (room) {
        RoomManager.handleLeaveRoom(io, code, room, socket.id);
      }
      socket.leave(code);
    });

    // Typing indicator (Duel only)
    socket.on("typing", ({ roomCode, playerKey } = {}) => {
      const room = RoomManager.getRoom(normalizeCode(roomCode));
      if (!room || !isDuelMode(room.mode)) return;

      const role = RoomManager.roleOfKey(room, playerKey);
      if (!role || RoomManager.computePhase(room) !== PHASES.RACING) return;

      const oppId = RoomManager.opponentSocketId(room, role);
      if (oppId) io.to(oppId).emit("opponent_typing", { typing: true });
    });

    socket.on("typing_stop", ({ roomCode, playerKey } = {}) => {
      const room = RoomManager.getRoom(normalizeCode(roomCode));
      if (!room || !isDuelMode(room.mode)) return;

      const role = RoomManager.roleOfKey(room, playerKey);
      if (!role) return;

      const oppId = RoomManager.opponentSocketId(room, role);
      if (oppId) io.to(oppId).emit("opponent_typing", { typing: false });
    });

    // Rematch (Duel) / Return to Lobby (Royale, reworked in #12/#14)
    socket.on("request_rematch", ({ roomCode, playerKey } = {}) => {
      const room = RoomManager.getRoom(normalizeCode(roomCode));
      if (!room) return;

      if (room.mode === MODES.ROYALE) {
        RoomManager.returnToLobby(io, room.code, room, socket.id);
        return;
      }

      RoomManager.handleRematchRequest(io, room.code, room, playerKey);
    });

    // -------------------------
    // DISCONNECT
    // -------------------------

    socket.on("disconnect", () => {
      io.emit("online_count", io.engine.clientsCount);

      RoomManager.leaveQueue(socket.id);

      const { rooms } = require("./roomManager");

      for (const code of Object.keys(rooms)) {
        const room = rooms[code];
        if (room?.players && room.players.some((p) => p.id === socket.id)) {
          RoomManager.handleDisconnect(io, code, room, socket.id);
          break;
        }
      }
    });
  });
};
