const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES, REJOIN_GRACE_MS } = require("../src/constants");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

function setupDuelInRace(t, io, s1, s2) {
  const room = RoomManager.createHostRoom(io, s1, {
    mode: MODES.DUEL,
    name: "Player 1",
  });
  RoomManager.joinRoomByCode(io, s2, room.code, "Player 2");

  const p1Key = room.players[0].key;
  const p2Key = room.players[1].key;

  RoomManager.toggleReady(io, room.code, room, p1Key);
  RoomManager.toggleReady(io, room.code, room, p2Key);
  RoomManager.startMatch(io, room.code, room, s1.id);
  t.mock.timers.tick(room.match.settings.countdownMs);
  RoomManager.submitDuelLetter(io, room.code, room, p1Key, "S");
  RoomManager.submitDuelLetter(io, room.code, room, p2Key, "E");
  assert.equal(RoomManager.computePhase(room), PHASES.RACING);

  return room;
}

describe("Duel Drop and Rejoin pause (RoomManager)", () => {
  it("pauses mid-Race on disconnect, notifies opponent, and resumes with exact remaining time on Rejoin", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");
    const room = setupDuelInRace(t, io, s1, s2);
    const raceMs = room.match.settings.raceMs;

    eventsBySocket.get(s1.id).length = 0;
    eventsBySocket.get(s2.id).length = 0;

    // 5s into Race -> 15s left
    t.mock.timers.tick(5_000);
    s1.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s1.id);

    // Waiting player gets match_paused, NOT opponent_left
    const s2Events = eventsBySocket.get(s2.id);
    assert.equal(
      s2Events.some((e) => e.event === "opponent_left"),
      false
    );
    const pausedEvt = s2Events.find((e) => e.event === "match_paused");
    assert.ok(pausedEvt, "expected match_paused event");
    assert.equal(pausedEvt.payload.remainingMs, raceMs - 5_000);

    // Advance 10s while paused -> still in RACING (phase timer is frozen)
    eventsBySocket.get(s2.id).length = 0;
    t.mock.timers.tick(10_000);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    assert.deepEqual(eventsBySocket.get(s2.id), []);

    // Player 1 reconnects with a new socket within 15s grace
    const s1New = makeSocket("sock-1-new");
    s1New.join(room.code);
    const rejoinNow = Date.now();
    RoomManager.handleRejoin(io, s1New, room.code, room, "p1");

    const expectedResumedEndsAt = rejoinNow + (raceMs - 5_000);
    const s2Resumed = eventsBySocket
      .get(s2.id)
      .find((e) => e.event === "match_resumed");
    assert.ok(s2Resumed, "expected match_resumed for waiting player");
    assert.equal(s2Resumed.payload.phase, PHASES.RACING);
    assert.equal(s2Resumed.payload.endsAt, expectedResumedEndsAt);

    const s1Sync = eventsBySocket
      .get(s1New.id)
      .find((e) => e.event === "sync_state");
    assert.ok(s1Sync, "expected sync_state for rejoining player");
    assert.equal(s1Sync.payload.phase, PHASES.RACING);
    assert.equal(s1Sync.payload.roundEndsAt, expectedResumedEndsAt);
    assert.equal(s1Sync.payload.paused, false);

    // 1ms before resumed deadline -> still RACING
    t.mock.timers.tick(raceMs - 5_000 - 1);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    // At exact resumed deadline -> Race ends -> ROUND_RESULT
    t.mock.timers.tick(1);
    assert.equal(RoomManager.computePhase(room), PHASES.ROUND_RESULT);

    // Cleanup room
    RoomManager.handleLeaveRoom(io, room.code, room, s1New.id);
    RoomManager.handleLeaveRoom(io, room.code, room, s2.id);
  });

  it("forfeits the dropped player at 15 s grace expiry and gives waiting player Match Over", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");
    const room = setupDuelInRace(t, io, s1, s2);

    eventsBySocket.get(s2.id).length = 0;

    s1.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s1.id);

    // 1ms before grace expiry -> still paused in RACING
    t.mock.timers.tick(REJOIN_GRACE_MS - 1);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    // At 15s grace expiry -> p1 forfeits, p2 wins Match Over
    t.mock.timers.tick(1);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    const overEvt = eventsBySocket
      .get(s2.id)
      .find((e) => e.event === "match_over");
    assert.ok(overEvt, "expected match_over on grace expiry");
    assert.deepEqual(overEvt.payload, {
      winnerRole: "p2",
      winningWord: null,
      points: null,
      scores: { p1: 0, p2: 0 },
      draw: false,
      forfeit: true,
      forfeitedRole: "p1",
    });

    // No further timers fire
    eventsBySocket.get(s2.id).length = 0;
    t.mock.timers.tick(60_000);
    assert.deepEqual(eventsBySocket.get(s2.id), []);

    RoomManager.handleLeaveRoom(io, room.code, room, s2.id);
  });

  it("forfeits the waiting player if they Leave while paused", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");
    const room = setupDuelInRace(t, io, s1, s2);

    eventsBySocket.get(s2.id).length = 0;

    // p1 drops -> paused
    s1.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s1.id);

    // Waiting player (p2) leaves -> p2 forfeits, p1 wins
    RoomManager.handleLeaveRoom(io, room.code, room, s2.id);

    const overEvt = eventsBySocket
      .get(s2.id)
      .find((e) => e.event === "match_over");
    assert.ok(overEvt, "expected match_over for leaving player");
    assert.deepEqual(overEvt.payload, {
      winnerRole: "p1",
      winningWord: null,
      points: null,
      scores: { p1: 0, p2: 0 },
      draw: false,
      forfeit: true,
      forfeitedRole: "p2",
    });

    // Room is cleaned up since both players are gone
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });

  it("preserves Round Result details in sync_state when a Duel player drops and rejoins during Round Result", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");
    const room = setupDuelInRace(t, io, s1, s2);
    const roundResultMs = room.match.settings.roundResultMs;

    // Player 1 scores -> enters ROUND_RESULT
    RoomManager.submitDuelWord(
      io,
      room.code,
      room,
      room.players[0].key,
      "scale"
    );
    assert.equal(RoomManager.computePhase(room), PHASES.ROUND_RESULT);

    eventsBySocket.get(s1.id).length = 0;
    eventsBySocket.get(s2.id).length = 0;

    // 1s into Round Result, p2 drops -> paused
    t.mock.timers.tick(1_000);
    s2.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s2.id);

    // p2 rejoins 4s later within grace -> sync_state must carry roundResult
    t.mock.timers.tick(4_000);
    const s2New = makeSocket("sock-2-new");
    s2New.join(room.code);
    const rejoinNow = Date.now();
    RoomManager.handleRejoin(io, s2New, room.code, room, "p2");

    const s2Sync = eventsBySocket
      .get(s2New.id)
      .find((e) => e.event === "sync_state");
    assert.ok(s2Sync, "expected sync_state for rejoining player");
    assert.equal(s2Sync.payload.phase, PHASES.ROUND_RESULT);
    assert.equal(
      s2Sync.payload.resultEndsAt,
      rejoinNow + (roundResultMs - 1_000)
    );
    assert.deepEqual(s2Sync.payload.roundResult, {
      winnerRole: "p1",
      word: "scale",
      points: 3,
    });

    // Advance past remaining Round Result -> transitions to PICK and clears roundResult
    t.mock.timers.tick(roundResultMs - 1_000);
    assert.equal(RoomManager.computePhase(room), PHASES.PICKING);
    assert.equal(room.match.roundWinnerKey, null);
    assert.equal(room.match.roundWinningWord, null);

    // Cleanup
    RoomManager.handleLeaveRoom(io, room.code, room, s1.id);
    RoomManager.handleLeaveRoom(io, room.code, room, s2New.id);
  });

  it("discards the Room immediately if both players drop", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");
    const room = setupDuelInRace(t, io, s1, s2);

    s1.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s1.id);
    assert.ok(RoomManager.getRoom(room.code));

    s2.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s2.id);
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });
});
