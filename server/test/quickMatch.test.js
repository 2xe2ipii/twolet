const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES, MATCH_OFFER_WINDOW_MS } = require("../src/constants");
const {
  DEFAULT_MATCH_SETTINGS,
  QUICK_MATCH_SETTINGS,
} = require("../src/matchSettings");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

function setupQuickMatch(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const { io, makeSocket, eventsBySocket } = createFakeIo();
  const s1 = makeSocket("qm-p1");
  const s2 = makeSocket("qm-p2");

  RoomManager.joinQueue(io, s1);
  RoomManager.joinQueue(io, s2);

  const offer1 = eventsBySocket
    .get(s1.id)
    .find((e) => e.event === "match_found");
  assert.ok(offer1, "expected match_found offer for player 1");
  const { matchId } = offer1.payload;

  RoomManager.handleAcceptMatch(io, s1, matchId);
  RoomManager.handleAcceptMatch(io, s2, matchId);

  const created = eventsBySocket
    .get(s1.id)
    .find((e) => e.event === "room_created");
  const joined = eventsBySocket
    .get(s2.id)
    .find((e) => e.event === "joined_room");
  assert.ok(created, "expected room_created for player 1");
  assert.ok(joined, "expected joined_room for player 2");

  const code = created.payload.code;
  const room = RoomManager.getRoom(code);
  assert.ok(room, "expected Quick Match room to exist");

  return {
    io,
    makeSocket,
    eventsBySocket,
    s1,
    s2,
    code,
    room,
    created: created.payload,
    joined: joined.payload,
    p1Key: created.payload.playerKey,
    p2Key: joined.payload.playerKey,
  };
}

describe("Quick Match (Duel Sprint only)", () => {
  it("exports frozen QUICK_MATCH_SETTINGS matching Duel Sprint defaults", () => {
    assert.ok(QUICK_MATCH_SETTINGS, "QUICK_MATCH_SETTINGS should be exported");
    assert.equal(Object.isFrozen(QUICK_MATCH_SETTINGS), true);
    assert.deepEqual(QUICK_MATCH_SETTINGS, DEFAULT_MATCH_SETTINGS[MODES.DUEL]);
  });

  it("removes joinRoyale from RoomManager exports", () => {
    assert.equal("joinRoyale" in RoomManager, false);
    assert.equal(RoomManager.joinRoyale, undefined);
  });

  it("launches straight into Countdown with isQuickMatch, no Host, and QUICK_MATCH_SETTINGS after both accept Match Offer", (t) => {
    const { io, eventsBySocket, s1, s2, code, room, created, joined } =
      setupQuickMatch(t);

    assert.equal(room.isQuickMatch, true);
    assert.equal(room.mode, MODES.DUEL);
    assert.equal(room.hostKey, null);
    assert.equal(room.hostId, null);
    assert.deepEqual(room.settings, QUICK_MATCH_SETTINGS);
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);
    assert.equal(
      room.players.every((p) => p.inLobby === false),
      true
    );

    assert.equal(created.isQuickMatch, true);
    assert.equal(created.hostKey, null);
    assert.equal(created.hostId, null);
    assert.deepEqual(created.settings, QUICK_MATCH_SETTINGS);

    assert.equal(joined.isQuickMatch, true);
    assert.equal(joined.hostKey, null);
    assert.equal(joined.hostId, null);
    assert.deepEqual(joined.settings, QUICK_MATCH_SETTINGS);

    for (const s of [s1, s2]) {
      const evts = eventsBySocket.get(s.id);
      const preGame = evts.find((e) => e.event === "pre_game");
      assert.ok(preGame, `expected pre_game event for ${s.id}`);
      assert.equal(
        preGame.payload.endsAt,
        1_000_000 + QUICK_MATCH_SETTINGS.countdownMs
      );
      assert.deepEqual(preGame.payload.settings, QUICK_MATCH_SETTINGS);

      const roomStates = evts.filter((e) => e.event === "room_state");
      assert.ok(roomStates.length > 0, `expected room_state for ${s.id}`);
      assert.equal(
        roomStates.some((e) => e.payload.phase === PHASES.LOBBY),
        false,
        "Quick Match must never emit a LOBBY room_state"
      );
      const lastState = roomStates[roomStates.length - 1].payload;
      assert.equal(lastState.phase, PHASES.PRE);
      assert.equal(lastState.isQuickMatch, true);
      assert.equal(lastState.hostKey, null);
      assert.equal(lastState.hostId, null);
      assert.deepEqual(lastState.settings, QUICK_MATCH_SETTINGS);
    }

    RoomManager.handleLeaveRoom(io, code, room, s1.id);
    RoomManager.handleLeaveRoom(io, code, room, s2.id);
  });

  it("cancels Match Offer cleanly on decline or timeout without creating a Room", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 2_000_000 });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const roomCountBefore = Object.keys(RoomManager.rooms).length;

    // Decline path
    const s1 = makeSocket("decl-p1");
    const s2 = makeSocket("decl-p2");
    RoomManager.joinQueue(io, s1);
    RoomManager.joinQueue(io, s2);
    const declOffer = eventsBySocket
      .get(s1.id)
      .find((e) => e.event === "match_found");
    assert.ok(declOffer);

    RoomManager.handleDeclineMatch(io, s1, declOffer.payload.matchId);
    assert.equal(RoomManager.matchOffers[declOffer.payload.matchId], undefined);
    assert.equal(
      eventsBySocket.get(s1.id).find((e) => e.event === "match_cancelled")
        ?.payload.reason,
      "You declined"
    );
    assert.equal(
      eventsBySocket.get(s2.id).find((e) => e.event === "match_cancelled")
        ?.payload.reason,
      "Opponent declined"
    );
    assert.equal(Object.keys(RoomManager.rooms).length, roomCountBefore);

    // Timeout path
    const s3 = makeSocket("to-p1");
    const s4 = makeSocket("to-p2");
    RoomManager.joinQueue(io, s3);
    RoomManager.joinQueue(io, s4);
    const toOffer = eventsBySocket
      .get(s3.id)
      .find((e) => e.event === "match_found");
    assert.ok(toOffer);

    t.mock.timers.tick(MATCH_OFFER_WINDOW_MS);
    assert.equal(RoomManager.matchOffers[toOffer.payload.matchId], undefined);
    for (const s of [s3, s4]) {
      assert.equal(
        eventsBySocket.get(s.id).find((e) => e.event === "match_cancelled")
          ?.payload.reason,
        "Match timed out"
      );
    }
    assert.equal(Object.keys(RoomManager.rooms).length, roomCountBefore);
  });

  it("rejects join_room, update_room_settings, start_match, start_royale, player_ready, and return_to_lobby on a Quick Match session", (t) => {
    const { io, makeSocket, eventsBySocket, s1, s2, code, room, p1Key } =
      setupQuickMatch(t);
    const outsider = makeSocket("qm-outsider");

    eventsBySocket.get(s1.id).length = 0;
    eventsBySocket.get(outsider.id).length = 0;

    // join_room by code rejected
    assert.equal(
      RoomManager.joinRoomByCode(io, outsider, code, "Charlie"),
      false
    );
    assert.ok(
      eventsBySocket.get(outsider.id).some((e) => e.event === "error_message"),
      "expected error_message on join_room into Quick Match"
    );
    assert.equal(room.players.length, 2);

    // update_room_settings rejected
    assert.equal(
      RoomManager.updateRoomSettings(io, code, room, s1.id, {
        mode: MODES.ROYALE,
        settings: { scoreToWin: 5, minAnswerLength: 5 },
      }),
      false
    );
    assert.ok(
      eventsBySocket.get(s1.id).some((e) => e.event === "error_message"),
      "expected error_message on update_room_settings in Quick Match"
    );
    assert.equal(room.mode, MODES.DUEL);
    assert.deepEqual(room.settings, QUICK_MATCH_SETTINGS);
    assert.equal(room.hostId, null);
    assert.equal(room.hostKey, null);

    // start_match rejected
    eventsBySocket.get(s1.id).length = 0;
    assert.equal(
      RoomManager.startMatch(io, code, room, s1.id, { scoreToWin: 5 }),
      false
    );
    assert.ok(
      eventsBySocket.get(s1.id).some((e) => e.event === "error_message"),
      "expected error_message on start_match in Quick Match"
    );
    assert.deepEqual(room.settings, QUICK_MATCH_SETTINGS);

    // start_royale rejected
    eventsBySocket.get(s1.id).length = 0;
    assert.equal(
      RoomManager.startRoyaleGame(io, code, room, s1.id, { totalRounds: 3 }),
      false
    );
    assert.ok(
      eventsBySocket.get(s1.id).some((e) => e.event === "error_message"),
      "expected error_message on start_royale in Quick Match"
    );

    // player_ready rejected
    eventsBySocket.get(s1.id).length = 0;
    assert.equal(
      RoomManager.setPlayerReady(io, code, room, p1Key, s1.id),
      false
    );
    assert.ok(
      eventsBySocket.get(s1.id).some((e) => e.event === "error_message"),
      "expected error_message on player_ready in Quick Match"
    );
    assert.equal(room.players[0].ready, false);

    // return_to_lobby rejected
    eventsBySocket.get(s1.id).length = 0;
    assert.equal(
      RoomManager.returnToLobby(io, code, room, p1Key, s1.id),
      false
    );
    assert.ok(
      eventsBySocket.get(s1.id).some((e) => e.event === "error_message"),
      "expected error_message on return_to_lobby in Quick Match"
    );
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);
    assert.equal(room.players[0].inLobby, false);

    RoomManager.handleLeaveRoom(io, code, room, s1.id);
    RoomManager.handleLeaveRoom(io, code, room, s2.id);
  });

  it("rejects request_rematch on code-based Rooms (Duel and Royale)", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 3_000_000 });
    const { io, makeSocket, eventsBySocket } = createFakeIo();

    // Code-based Duel Room
    const sHost = makeSocket("room-host");
    const sGuest = makeSocket("room-guest");
    const duelRoom = RoomManager.createHostRoom(io, sHost, {
      mode: MODES.DUEL,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, sGuest, duelRoom.code, "Bob");
    eventsBySocket.get(sHost.id).length = 0;

    assert.equal(
      RoomManager.handleRematchRequest(
        io,
        duelRoom.code,
        duelRoom,
        duelRoom.players[0].key,
        sHost.id
      ),
      false
    );
    assert.ok(
      eventsBySocket.get(sHost.id).some((e) => e.event === "error_message"),
      "expected error_message when requesting rematch in a code-based Duel Room"
    );
    assert.equal(duelRoom.players[0].rematchRequested, false);
    assert.equal(
      eventsBySocket.get(sHost.id).some((e) => e.event === "rematch_status"),
      false
    );

    // Code-based Royale Room
    const rHost = makeSocket("royale-host");
    const rGuest = makeSocket("royale-guest");
    const royaleRoom = RoomManager.createHostRoom(io, rHost, {
      mode: MODES.ROYALE,
      name: "Carol",
    });
    RoomManager.joinRoomByCode(io, rGuest, royaleRoom.code, "Dave");
    eventsBySocket.get(rHost.id).length = 0;

    assert.equal(
      RoomManager.handleRematchRequest(
        io,
        royaleRoom.code,
        royaleRoom,
        royaleRoom.players[0].key,
        rHost.id
      ),
      false
    );
    assert.ok(
      eventsBySocket.get(rHost.id).some((e) => e.event === "error_message"),
      "expected error_message when requesting rematch in a code-based Royale Room"
    );
    assert.equal(royaleRoom.players[0].rematchRequested, false);

    RoomManager.handleLeaveRoom(io, duelRoom.code, duelRoom, sHost.id);
    RoomManager.handleLeaveRoom(io, duelRoom.code, duelRoom, sGuest.id);
    RoomManager.handleLeaveRoom(io, royaleRoom.code, royaleRoom, rHost.id);
    RoomManager.handleLeaveRoom(io, royaleRoom.code, royaleRoom, rGuest.id);
  });

  it("supports direct Rematch from MATCH_OVER in Quick Match straight into Countdown with QUICK_MATCH_SETTINGS", (t) => {
    const { io, eventsBySocket, s1, s2, code, room, p1Key, p2Key } =
      setupQuickMatch(t);

    // Rematch before MATCH_OVER is rejected
    assert.equal(
      RoomManager.handleRematchRequest(io, code, room, p1Key, s1.id),
      false
    );
    assert.equal(room.players[0].rematchRequested, false);

    // Win Duel Sprint in 2 Rounds: ACCELERATE (10 letters -> 8 pts each -> 16 >= 15)
    t.mock.timers.tick(QUICK_MATCH_SETTINGS.countdownMs);
    assert.equal(RoomManager.computePhase(room), PHASES.PICKING);

    RoomManager.submitDuelLetter(io, code, room, p1Key, "A");
    RoomManager.submitDuelLetter(io, code, room, p2Key, "E");
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    RoomManager.submitDuelWord(io, code, room, p1Key, "ACCELERATE");
    assert.equal(RoomManager.computePhase(room), PHASES.ROUND_RESULT);

    t.mock.timers.tick(QUICK_MATCH_SETTINGS.roundResultMs);
    assert.equal(RoomManager.computePhase(room), PHASES.PICKING);

    RoomManager.submitDuelLetter(io, code, room, p1Key, "A");
    RoomManager.submitDuelLetter(io, code, room, p2Key, "E");
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    RoomManager.submitDuelWord(io, code, room, p1Key, "ACCELERATE");
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    // Clear logs before Rematch sequence
    eventsBySocket.get(s1.id).length = 0;
    eventsBySocket.get(s2.id).length = 0;

    // First player requests Rematch -> emits rematch_status, stays in GAME_OVER
    assert.equal(
      RoomManager.handleRematchRequest(io, code, room, p1Key, s1.id),
      true
    );
    for (const s of [s1, s2]) {
      const rs = eventsBySocket
        .get(s.id)
        .find((e) => e.event === "rematch_status");
      assert.ok(rs, `expected rematch_status for ${s.id}`);
      assert.deepEqual(rs.payload, { p1: true, p2: false });
    }
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    // Second player requests Rematch -> immediately starts new Countdown (no Lobby, no rematch_started)
    eventsBySocket.get(s1.id).length = 0;
    eventsBySocket.get(s2.id).length = 0;

    assert.equal(
      RoomManager.handleRematchRequest(io, code, room, p2Key, s2.id),
      true
    );

    assert.equal(RoomManager.computePhase(room), PHASES.PRE);
    assert.equal(room.isQuickMatch, true);
    assert.equal(room.hostKey, null);
    assert.equal(room.hostId, null);
    assert.deepEqual(room.settings, QUICK_MATCH_SETTINGS);
    assert.equal(
      room.players.every((p) => p.rematchRequested === false),
      true
    );
    assert.equal(
      room.match.players.every((p) => p.score === 0),
      true
    );

    for (const s of [s1, s2]) {
      const evts = eventsBySocket.get(s.id);
      assert.equal(
        evts.some((e) => e.event === "rematch_started"),
        false,
        "Quick Match rematch must not emit legacy rematch_started"
      );
      const rs = evts.find((e) => e.event === "rematch_status");
      assert.deepEqual(rs?.payload, { p1: true, p2: true });
      const preGame = evts.find((e) => e.event === "pre_game");
      assert.ok(preGame, `expected pre_game for ${s.id} on direct Rematch`);
      assert.deepEqual(preGame.payload.settings, QUICK_MATCH_SETTINGS);
      const roomStates = evts.filter((e) => e.event === "room_state");
      assert.equal(
        roomStates.some((e) => e.payload.phase === PHASES.LOBBY),
        false,
        "Quick Match rematch must never pass through LOBBY"
      );
      assert.equal(
        roomStates[roomStates.length - 1]?.payload.phase,
        PHASES.PRE
      );
    }

    RoomManager.handleLeaveRoom(io, code, room, s1.id);
    RoomManager.handleLeaveRoom(io, code, room, s2.id);
  });

  it("applies player names sent during Countdown to the Room and the Match", (t) => {
    const { io, eventsBySocket, s1, s2, code, room, p1Key, p2Key } =
      setupQuickMatch(t);
    eventsBySocket.get(s1.id).length = 0;

    RoomManager.setPlayerName(io, room, p1Key, "Alice");
    RoomManager.setPlayerName(io, room, p2Key, "Bob");

    assert.deepEqual(
      room.players.map((p) => p.name),
      ["Alice", "Bob"]
    );
    assert.deepEqual(
      room.match.players.map((p) => p.name),
      ["Alice", "Bob"]
    );

    const evts = eventsBySocket.get(s1.id);
    const namesUpdates = evts.filter((e) => e.event === "names_update");
    assert.deepEqual(namesUpdates[namesUpdates.length - 1]?.payload, {
      p1: "Alice",
      p2: "Bob",
    });
    const roomStates = evts.filter((e) => e.event === "room_state");
    assert.deepEqual(
      roomStates[roomStates.length - 1]?.payload.players.map((p) => p.name),
      ["Alice", "Bob"]
    );

    // Names lock once the Match moves past Countdown
    t.mock.timers.tick(QUICK_MATCH_SETTINGS.countdownMs);
    assert.equal(RoomManager.computePhase(room), PHASES.PICKING);
    RoomManager.setPlayerName(io, room, p1Key, "Mallory");
    assert.equal(room.players[0].name, "Alice");
    assert.equal(room.match.players[0].name, "Alice");

    RoomManager.handleLeaveRoom(io, code, room, s1.id);
    RoomManager.handleLeaveRoom(io, code, room, s2.id);
  });

  it("leaves the remaining player alone in the Room and blocks Rematch after the opponent leaves at Match Over", (t) => {
    const { io, eventsBySocket, s1, s2, code, room, p1Key, p2Key } =
      setupQuickMatch(t);

    t.mock.timers.tick(QUICK_MATCH_SETTINGS.countdownMs);
    RoomManager.submitDuelLetter(io, code, room, p1Key, "A");
    RoomManager.submitDuelLetter(io, code, room, p2Key, "E");
    RoomManager.submitDuelWord(io, code, room, p1Key, "ACCELERATE");
    t.mock.timers.tick(QUICK_MATCH_SETTINGS.roundResultMs);
    RoomManager.submitDuelLetter(io, code, room, p1Key, "A");
    RoomManager.submitDuelLetter(io, code, room, p2Key, "E");
    RoomManager.submitDuelWord(io, code, room, p1Key, "ACCELERATE");
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    eventsBySocket.get(s1.id).length = 0;
    RoomManager.handleLeaveRoom(io, code, room, s2.id);

    const roomStates = eventsBySocket
      .get(s1.id)
      .filter((e) => e.event === "room_state");
    const lastState = roomStates[roomStates.length - 1]?.payload;
    assert.ok(lastState, "expected room_state for the remaining player");
    assert.equal(lastState.phase, PHASES.GAME_OVER);
    assert.deepEqual(
      lastState.players.map((p) => p.key),
      [p1Key]
    );

    assert.equal(
      RoomManager.handleRematchRequest(io, code, room, p1Key, s1.id),
      false
    );
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    assert.equal(
      eventsBySocket.get(s1.id).some((e) => e.event === "pre_game"),
      false
    );

    RoomManager.handleLeaveRoom(io, code, room, s1.id);
  });

  it("rejects Rematch after forfeit in Quick Match", (t) => {
    const { io, s1, s2, code, room, p1Key } = setupQuickMatch(t);

    RoomManager.handleLeaveRoom(io, code, room, s2.id);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    assert.equal(
      RoomManager.handleRematchRequest(io, code, room, p1Key, s1.id),
      false
    );
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    RoomManager.handleLeaveRoom(io, code, room, s1.id);
  });

  it("includes isQuickMatch, null host, and QUICK_MATCH_SETTINGS in sync_state on rejoin", (t) => {
    const { io, makeSocket, eventsBySocket, s1, s2, code, room, p1Key } =
      setupQuickMatch(t);

    RoomManager.handleDisconnect(io, code, room, s1.id);
    const s1Re = makeSocket("qm-p1-re");
    RoomManager.handleRejoin(io, s1Re, code, room, p1Key);

    const sync = eventsBySocket
      .get(s1Re.id)
      .find((e) => e.event === "sync_state");
    assert.ok(sync, "expected sync_state on Quick Match rejoin");
    assert.equal(sync.payload.isQuickMatch, true);
    assert.equal(sync.payload.hostKey, null);
    assert.equal(sync.payload.hostId, null);
    assert.deepEqual(sync.payload.settings, QUICK_MATCH_SETTINGS);
    assert.equal(sync.payload.phase, PHASES.PRE);

    RoomManager.handleLeaveRoom(io, code, room, s1Re.id);
    RoomManager.handleLeaveRoom(io, code, room, s2.id);
  });
});
