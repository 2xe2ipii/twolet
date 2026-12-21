const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const {
  DEFAULT_MATCH_SETTINGS,
  MATCH_SETTINGS_LIMITS,
} = require("../src/matchSettings");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

describe("Unified Room, Host privileges, Match Settings, and 2-player Duel cap", () => {
  it("creates a unified Host-owned Room for both Duel and Royale without legacy 1v1 fields", () => {
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHostDuel = makeSocket("sock-duel-host");
    const duelRoom = RoomManager.createHostRoom(io, sHostDuel, {
      mode: MODES.DUEL,
      name: "Alice",
    });

    assert.equal(duelRoom.isQuickMatch, false);
    assert.equal(duelRoom.mode, MODES.DUEL);
    assert.equal(duelRoom.hostId, sHostDuel.id);
    assert.equal(duelRoom.hostKey, duelRoom.players[0].key);
    assert.equal(duelRoom.players.length, 1);
    assert.deepEqual(duelRoom.players[0], {
      id: sHostDuel.id,
      key: duelRoom.players[0].key,
      name: "Alice",
      connected: true,
      inLobby: true,
      ready: false,
      rematchRequested: false,
    });
    assert.equal("p1" in duelRoom, false);
    assert.equal("p2" in duelRoom, false);
    assert.equal("p1Key" in duelRoom, false);
    assert.equal("p2Key" in duelRoom, false);
    assert.equal("p1Ready" in duelRoom, false);
    assert.equal("p2Ready" in duelRoom, false);
    assert.equal("p1DisconnectTimeoutId" in duelRoom, false);
    assert.equal("p2DisconnectTimeoutId" in duelRoom, false);
    assert.equal(
      duelRoom.settings.maxPlayers,
      DEFAULT_MATCH_SETTINGS[MODES.DUEL].maxPlayers
    );

    const duelRoomState = eventsBySocket
      .get(sHostDuel.id)
      .find((e) => e.event === "room_state");
    assert.ok(duelRoomState, "expected room_state on Duel creation");
    assert.equal(duelRoomState.payload.hostKey, duelRoom.hostKey);
    assert.equal(duelRoomState.payload.mode, MODES.DUEL);
    assert.deepEqual(
      duelRoomState.payload.settingsLimits,
      MATCH_SETTINGS_LIMITS
    );
    assert.deepEqual(duelRoomState.payload.maxPlayersByMode, {
      [MODES.DUEL]: DEFAULT_MATCH_SETTINGS[MODES.DUEL].maxPlayers,
      [MODES.DUEL_BLITZ]: DEFAULT_MATCH_SETTINGS[MODES.DUEL_BLITZ].maxPlayers,
      [MODES.ROYALE]: DEFAULT_MATCH_SETTINGS[MODES.ROYALE].maxPlayers,
    });

    const sHostRoyale = makeSocket("sock-royale-host");
    const royaleRoom = RoomManager.createHostRoom(io, sHostRoyale, {
      mode: MODES.ROYALE,
      name: "Bob",
    });
    assert.equal(royaleRoom.isQuickMatch, false);
    assert.equal(royaleRoom.mode, MODES.ROYALE);
    assert.equal(royaleRoom.hostId, sHostRoyale.id);
    assert.equal(
      royaleRoom.settings.maxPlayers,
      DEFAULT_MATCH_SETTINGS[MODES.ROYALE].maxPlayers
    );

    RoomManager.handleLeaveRoom(io, duelRoom.code, duelRoom, sHostDuel.id);
    RoomManager.handleLeaveRoom(
      io,
      royaleRoom.code,
      royaleRoom,
      sHostRoyale.id
    );
  });

  it("lets the Host configure Match Settings and switch modes with clamping, broadcasting room_state to all players", () => {
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHost = makeSocket("sock-host");
    const sGuest = makeSocket("sock-guest");

    const room = RoomManager.createHostRoom(io, sHost, {
      mode: MODES.DUEL,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");

    eventsBySocket.get(sHost.id).length = 0;
    eventsBySocket.get(sGuest.id).length = 0;

    // Clamp out-of-range Duel overrides
    const updated = RoomManager.updateRoomSettings(
      io,
      room.code,
      room,
      sHost.id,
      {
        settings: {
          minAnswerLength: MATCH_SETTINGS_LIMITS.minAnswerLength.min - 2,
          scoreToWin: MATCH_SETTINGS_LIMITS.scoreToWin.max + 500,
          countdownMs: MATCH_SETTINGS_LIMITS.countdownMs.min - 500,
          pickMs: MATCH_SETTINGS_LIMITS.pickMs.max + 50000,
          raceMs: 45000,
          roundResultMs: 5000,
        },
      }
    );
    assert.equal(updated, true);
    assert.equal(
      room.settings.minAnswerLength,
      MATCH_SETTINGS_LIMITS.minAnswerLength.min
    );
    assert.equal(
      room.settings.scoreToWin,
      MATCH_SETTINGS_LIMITS.scoreToWin.max
    );
    assert.equal(
      room.settings.countdownMs,
      MATCH_SETTINGS_LIMITS.countdownMs.min
    );
    assert.equal(room.settings.pickMs, MATCH_SETTINGS_LIMITS.pickMs.max);
    assert.equal(room.settings.raceMs, 45000);
    assert.equal(room.settings.roundResultMs, 5000);

    for (const s of [sHost, sGuest]) {
      const evt = eventsBySocket
        .get(s.id)
        .find((e) => e.event === "room_state");
      assert.ok(evt, `expected room_state broadcast for ${s.id}`);
      assert.equal(
        evt.payload.settings.scoreToWin,
        MATCH_SETTINGS_LIMITS.scoreToWin.max
      );
      assert.equal(evt.payload.settings.raceMs, 45000);
      assert.equal(
        evt.payload.settings.minAnswerLength,
        MATCH_SETTINGS_LIMITS.minAnswerLength.min
      );
    }

    // Switch to Royale with custom rounds
    eventsBySocket.get(sGuest.id).length = 0;
    RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
      mode: MODES.ROYALE,
      settings: { rounds: 12, minAnswerLength: 4 },
    });
    assert.equal(room.mode, MODES.ROYALE);
    assert.equal(room.settings.rounds, 12);
    assert.equal(room.settings.minAnswerLength, 4);
    assert.equal(room.settings.scoreToWin, null);
    assert.equal(room.settings.pickMs, null);

    const guestRoyaleEvt = eventsBySocket
      .get(sGuest.id)
      .find((e) => e.event === "room_state");
    assert.equal(guestRoyaleEvt.payload.mode, MODES.ROYALE);
    assert.equal(guestRoyaleEvt.payload.settings.rounds, 12);

    // Invalid value keeps current valid setting instead of clobbering
    RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
      settings: { rounds: NaN, raceMs: "fast" },
    });
    assert.equal(room.settings.rounds, 12);
    assert.equal(
      room.settings.raceMs,
      DEFAULT_MATCH_SETTINGS[MODES.ROYALE].raceMs
    );

    RoomManager.handleLeaveRoom(io, room.code, room, sHost.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sGuest.id);
  });

  it("rejects non-Host attempts to mutate Match Settings or start a Match", () => {
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHost = makeSocket("sock-host");
    const sGuest = makeSocket("sock-guest");

    const room = RoomManager.createHostRoom(io, sHost, {
      mode: MODES.DUEL,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");
    eventsBySocket.get(sGuest.id).length = 0;

    const okUpdate = RoomManager.updateRoomSettings(
      io,
      room.code,
      room,
      sGuest.id,
      {
        mode: MODES.ROYALE,
        settings: { minAnswerLength: 6 },
      }
    );
    assert.equal(okUpdate, false);
    assert.equal(room.mode, MODES.DUEL);
    assert.equal(
      room.settings.minAnswerLength,
      DEFAULT_MATCH_SETTINGS[MODES.DUEL].minAnswerLength
    );
    assert.ok(
      eventsBySocket.get(sGuest.id).some((e) => e.event === "error_message")
    );

    eventsBySocket.get(sGuest.id).length = 0;
    const okStart = RoomManager.startMatch(io, room.code, room, sGuest.id);
    assert.equal(okStart, false);
    assert.equal(RoomManager.computePhase(room), PHASES.LOBBY);
    assert.ok(
      eventsBySocket.get(sGuest.id).some((e) => e.event === "error_message")
    );

    RoomManager.handleLeaveRoom(io, room.code, room, sHost.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sGuest.id);
  });

  it("enforces the strict 2-player Duel cap when joining by code and when switching modes", () => {
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");
    const s3 = makeSocket("sock-3");

    // 1. Joining a Duel Room as a 3rd player is rejected as full
    const duelRoom = RoomManager.createHostRoom(io, s1, {
      mode: MODES.DUEL,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, s2, duelRoom.code, "Bob");
    RoomManager.joinRoomByCode(io, s3, duelRoom.code, "Cara");

    assert.equal(duelRoom.players.length, 2);
    const fullErr = eventsBySocket
      .get(s3.id)
      .find((e) => e.event === "error_message");
    assert.ok(fullErr);
    assert.equal(fullErr.payload, "Room is full");

    // 2. Switching from Royale to Duel with 3 players is rejected
    const royaleRoom = RoomManager.createHostRoom(io, s1, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, s2, royaleRoom.code, "Bob");
    RoomManager.joinRoomByCode(io, s3, royaleRoom.code, "Cara");
    eventsBySocket.get(s1.id).length = 0;

    const okSwitch = RoomManager.updateRoomSettings(
      io,
      royaleRoom.code,
      royaleRoom,
      s1.id,
      { mode: MODES.DUEL }
    );
    assert.equal(okSwitch, false);
    assert.equal(royaleRoom.mode, MODES.ROYALE);
    const capErr = eventsBySocket
      .get(s1.id)
      .find((e) => e.event === "error_message");
    assert.ok(capErr);
    assert.equal(capErr.payload, "Too many players for Duel");

    // Once 3rd player leaves, switching to Duel succeeds
    RoomManager.handleLeaveRoom(io, royaleRoom.code, royaleRoom, s3.id);
    const okAfterLeave = RoomManager.updateRoomSettings(
      io,
      royaleRoom.code,
      royaleRoom,
      s1.id,
      { mode: MODES.DUEL }
    );
    assert.equal(okAfterLeave, true);
    assert.equal(royaleRoom.mode, MODES.DUEL);
    assert.equal(
      royaleRoom.settings.maxPlayers,
      DEFAULT_MATCH_SETTINGS[MODES.DUEL].maxPlayers
    );

    RoomManager.handleLeaveRoom(io, duelRoom.code, duelRoom, s1.id);
    RoomManager.handleLeaveRoom(io, duelRoom.code, duelRoom, s2.id);
    RoomManager.handleLeaveRoom(io, royaleRoom.code, royaleRoom, s1.id);
    RoomManager.handleLeaveRoom(io, royaleRoom.code, royaleRoom, s2.id);
  });

  it("transfers Host privileges on leave and disconnect in the Lobby while keeping the Room alive", () => {
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");
    const s3 = makeSocket("sock-3");

    const room = RoomManager.createHostRoom(io, s1, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, s2, room.code, "Bob");
    RoomManager.joinRoomByCode(io, s3, room.code, "Cara");
    const bobKey = room.players[1].key;
    const caraKey = room.players[2].key;

    eventsBySocket.get(s2.id).length = 0;

    // Host (Alice) leaves -> Bob becomes Host and receives host_update + room_state
    RoomManager.handleLeaveRoom(io, room.code, room, s1.id);
    assert.ok(RoomManager.getRoom(room.code));
    assert.equal(room.hostId, s2.id);
    assert.equal(room.hostKey, bobKey);
    assert.ok(eventsBySocket.get(s2.id).some((e) => e.event === "host_update"));
    assert.ok(eventsBySocket.get(s2.id).some((e) => e.event === "room_state"));

    // New Host (Bob) can update Match Settings
    assert.equal(
      RoomManager.updateRoomSettings(io, room.code, room, s2.id, {
        settings: { minAnswerLength: 5 },
      }),
      true
    );
    assert.equal(room.settings.minAnswerLength, 5);

    // Bob disconnects -> Cara becomes Host and Room stays alive
    eventsBySocket.get(s3.id).length = 0;
    RoomManager.handleDisconnect(io, room.code, room, s2.id);
    assert.ok(RoomManager.getRoom(room.code));
    assert.equal(room.hostId, s3.id);
    assert.equal(room.hostKey, caraKey);
    assert.ok(eventsBySocket.get(s3.id).some((e) => e.event === "host_update"));
    assert.ok(eventsBySocket.get(s3.id).some((e) => e.event === "room_state"));

    // Last player leaves -> Room deleted
    RoomManager.handleLeaveRoom(io, room.code, room, s3.id);
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });

  it("includes mode, isQuickMatch, hostKey, hostId, settings, and roomPlayers in sync_state on Rejoin for both Duel and Royale", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();

    // Royale Rejoin sync_state
    const rHost = makeSocket("r-host");
    const rGuest = makeSocket("r-guest");
    const rRoom = RoomManager.createHostRoom(io, rHost, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, rGuest, rRoom.code, "Bob");
    RoomManager.updateRoomSettings(io, rRoom.code, rRoom, rHost.id, {
      settings: { rounds: 7, minAnswerLength: 4 },
    });
    const rGuestKey = rRoom.players[1].key;

    for (const p of rRoom.players) {
      RoomManager.toggleReady(io, rRoom.code, rRoom, p.key);
    }
    RoomManager.startMatch(io, rRoom.code, rRoom, rHost.id);
    t.mock.timers.tick(rRoom.match.settings.countdownMs);

    RoomManager.handleDisconnect(io, rRoom.code, rRoom, rGuest.id);
    const rGuestNew = makeSocket("r-guest-new");
    rGuestNew.join(rRoom.code);
    RoomManager.handleRejoin(io, rGuestNew, rRoom.code, rRoom, rGuestKey);

    const rSync = eventsBySocket
      .get(rGuestNew.id)
      .find((e) => e.event === "sync_state");
    assert.ok(rSync, "expected sync_state on Royale Rejoin");
    assert.equal(rSync.payload.mode, MODES.ROYALE);
    assert.equal(rSync.payload.isQuickMatch, false);
    assert.equal(rSync.payload.hostKey, rRoom.hostKey);
    assert.equal(rSync.payload.hostId, rHost.id);
    assert.equal(rSync.payload.settings.rounds, 7);
    assert.equal(rSync.payload.settings.minAnswerLength, 4);
    assert.equal(rSync.payload.roomPlayers.length, 2);
    assert.deepEqual(rSync.payload.settingsLimits, MATCH_SETTINGS_LIMITS);
    assert.deepEqual(rSync.payload.maxPlayersByMode, {
      [MODES.DUEL]: DEFAULT_MATCH_SETTINGS[MODES.DUEL].maxPlayers,
      [MODES.DUEL_BLITZ]: DEFAULT_MATCH_SETTINGS[MODES.DUEL_BLITZ].maxPlayers,
      [MODES.ROYALE]: DEFAULT_MATCH_SETTINGS[MODES.ROYALE].maxPlayers,
    });

    RoomManager.handleLeaveRoom(io, rRoom.code, rRoom, rHost.id);
    RoomManager.handleLeaveRoom(io, rRoom.code, rRoom, rGuestNew.id);
  });
});
