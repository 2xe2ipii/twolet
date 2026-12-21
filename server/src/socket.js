// socket.js (combined)
// Keeps ALL 1v1 events/behavior from "Before" and adds Royale events/behavior from "After".
// Assumes RoomManager is the combined one you asked for earlier (supports MODES.CLASSIC + MODES.ROYALE).

const { normalizeCode, randId } = require("./utils");
const { MODES, PHASES } = require("./constants");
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

    // Create a room (supports Classic + Royale)
    // Backward-compatible:
    //   create_room() => Classic
    //   create_room({ mode }) => Classic/Royale
    socket.on("create_room", (payload = {}) => {
      const modeRaw = payload?.mode;

      // Accept a few common spellings:
      // "ROYALE", "royale", MODES.ROYALE => Royale
      // otherwise => Classic
      const wantsRoyale =
        modeRaw === MODES?.ROYALE ||
        String(modeRaw || "")
          .trim()
          .toUpperCase() === "ROYALE";

      const finalMode = wantsRoyale ? MODES.ROYALE : MODES.CLASSIC;

      if (finalMode === MODES.ROYALE) {
        RoomManager.createRoyaleRoom(io, socket);
        return;
      }

      // Classic 1v1 create (same as Before)
      const room = RoomManager.createRoom(MODES.CLASSIC);
      room.p1 = socket.id;
      socket.join(room.code);

      socket.emit("room_created", {
        code: room.code,
        role: "p1",
        playerKey: room.p1Key,
      });
      io.to(room.code).emit("names_update", {
        p1: room.p1Name,
        p2: room.p2Name,
      });
      io.to(room.code).emit("ready_status", { p1: false, p2: false });
    });

    // Join existing Classic room (unchanged)
    socket.on("join_room", (payload) => {
      // Allow payload to be object { code, name } or just string code
      let rawCode = "";
      let playerName = "";

      if (typeof payload === "object") {
        rawCode = payload.code;
        playerName = payload.name;
      } else {
        rawCode = payload;
      }

      const code = normalizeCode(rawCode);
      const room = RoomManager.getRoom(code);

      if (!room) return socket.emit("error_message", "Room not found!");

      // 1. ROUTE TO ROYALE
      if (room.mode === MODES.ROYALE) {
        RoomManager.joinRoyaleByCode(io, socket, code, room, playerName);
        return;
      }

      // 2. ROUTE TO CLASSIC 1v1
      if (room.p2 && room.p2 !== socket.id)
        return socket.emit("error_message", "Room is full!");
      if (room.p1 === socket.id)
        return socket.emit("error_message", "Already in room!");

      if (!room.p2) {
        room.p2 = socket.id;
        if (!room.p2Key) room.p2Key = "p2_" + randId(18);
        if (playerName) room.p2Name = playerName; // Update name immediately if provided

        socket.join(code);
        socket.emit("joined_room", {
          code,
          role: "p2",
          playerKey: room.p2Key,
          mode: MODES.CLASSIC,
        });

        if (room.p1) io.to(room.p1).emit("opponent_joined");
        io.to(code).emit("names_update", { p1: room.p1Name, p2: room.p2Name });
        io.to(code).emit("ready_status", {
          p1: room.p1Ready,
          p2: room.p2Ready,
        });
        return;
      }

      // Re-ack if already p2
      socket.join(code);
      socket.emit("joined_room", {
        code,
        role: "p2",
        playerKey: room.p2Key,
        mode: MODES.CLASSIC,
      });
    });

    // Rejoin (Classic or Royale) by playerKey
    socket.on("rejoin_room", ({ roomCode, playerKey } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return socket.emit("rejoin_failed", "Room no longer exists");

      // Royale uses a different key scheme (player.key)
      if (room.mode === MODES.ROYALE) {
        // Requires RoomManager.handleRoyaleRejoin in the combined manager
        if (typeof RoomManager.handleRoyaleRejoin !== "function") {
          return socket.emit(
            "rejoin_failed",
            "Royale rejoin not supported by server"
          );
        }
        socket.join(code);
        RoomManager.handleRoyaleRejoin(io, socket, code, room, playerKey);
        return;
      }

      const role = RoomManager.roleOfKey(room, playerKey);
      if (!role) return socket.emit("rejoin_failed", "Invalid session");

      socket.join(code);
      RoomManager.handleRejoin(io, socket, code, room, role);
    });

    // 1v1 queue matchmaking (unchanged)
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

    // Royale "join lobby" matchmaking (new)
    socket.on("join_royale", ({ username } = {}) => {
      if (typeof RoomManager.joinRoyale !== "function") {
        return socket.emit("error_message", "Royale not supported by server");
      }
      RoomManager.joinRoyale(io, socket, username);
    });

    // Start Royale game (host only)
    socket.on("start_royale", ({ roomCode, config } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room || room.mode !== MODES.ROYALE) return;

      RoomManager.startRoyaleGame(io, room.code, room, socket.id, config);
    });

    // Ready (Classic only; Royale uses host start)
    socket.on("player_ready", ({ roomCode, playerKey } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room || room.mode === MODES.ROYALE) return;

      const role = RoomManager.roleOfKey(room, playerKey);
      if (role) RoomManager.setPlayerReady(io, code, room, role);
    });

    // -------------------------
    // GAMEPLAY
    // -------------------------

    // Set name (Classic + Royale)
    socket.on("set_name", ({ roomCode, playerKey, name } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      const clean = String(name || "")
        .trim()
        .slice(0, 16);
      if (!clean.length) return;

      if (room.mode === MODES.ROYALE) {
        RoomManager.setRoyalePlayerName(io, room, playerKey, clean);
        return;
      }

      const role = RoomManager.roleOfKey(room, playerKey);
      if (!role) return;

      if (role === "p1") room.p1Name = clean;
      else room.p2Name = clean;

      io.to(room.code).emit("names_update", {
        p1: room.p1Name,
        p2: room.p2Name,
      });
    });

    // Letter picking (Duel only)
    socket.on("submit_letter", ({ roomCode, playerKey, letter } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room || room.mode === MODES.ROYALE) return;

      RoomManager.submitDuelLetter(io, code, room, playerKey, letter);
    });

    // Submit word (Duel + Royale)
    socket.on("submit_word", ({ roomCode, playerKey, word } = {}) => {
      const code = normalizeCode(roomCode);
      const room = RoomManager.getRoom(code);
      if (!room) return;

      // Royale path
      if (room.mode === MODES.ROYALE) {
        if (typeof RoomManager.submitRoyaleWord !== "function") return;
        RoomManager.submitRoyaleWord(io, code, room, playerKey, word);
        return;
      }

      // Duel path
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
      if (!room || room.mode === MODES.ROYALE) return;

      const role = RoomManager.roleOfKey(room, playerKey);
      if (!role || RoomManager.computePhase(room) !== PHASES.RACING) return;

      const oppId = RoomManager.opponentSocketId(room, role);
      if (oppId) io.to(oppId).emit("opponent_typing", { typing: true });
    });

    socket.on("typing_stop", ({ roomCode, playerKey } = {}) => {
      const room = RoomManager.getRoom(normalizeCode(roomCode));
      if (!room || room.mode === MODES.ROYALE) return;

      const role = RoomManager.roleOfKey(room, playerKey);
      if (!role) return;

      const oppId = RoomManager.opponentSocketId(room, role);
      if (oppId) io.to(oppId).emit("opponent_typing", { typing: false });
    });

    // UPDATED: Rematch / Return to Lobby
    socket.on("request_rematch", ({ roomCode, playerKey } = {}) => {
      const room = RoomManager.getRoom(normalizeCode(roomCode));
      if (!room) return;

      if (room.mode === MODES.ROYALE) {
        // Royale: host resets back to LOBBY after GAME_OVER
        if (typeof RoomManager.resetRoyaleToLobby === "function") {
          RoomManager.resetRoyaleToLobby(io, room.code, room, socket.id);
        }
        return;
      }

      // Classic 1v1: original rematch flow
      const role = RoomManager.roleOfKey(room, playerKey);
      if (role) RoomManager.handleRematchRequest(io, room.code, room, role);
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

        if (room?.mode === MODES.ROYALE) {
          // Check players array
          if (room.players && room.players.some((p) => p.id === socket.id)) {
            RoomManager.handleDisconnect(io, code, room, socket.id);
            // do NOT break; a socket should only be in one room, but safe to exit
            break;
          }
        } else {
          // Classic
          if (room.p1 === socket.id || room.p2 === socket.id) {
            RoomManager.handleDisconnect(io, code, room, socket.id);
            break;
          }
        }
      }
    });
  });
};
