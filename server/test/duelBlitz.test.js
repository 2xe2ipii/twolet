const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES, REJOIN_GRACE_MS } = require("../src/constants");
const { DEFAULT_MATCH_SETTINGS } = require("../src/matchSettings");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

const lastEvent = (eventsBySocket, socketId, eventName) => {
  const list = eventsBySocket.get(socketId) || [];
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].event === eventName) return list[i].payload;
  }
  return null;
};

describe("Duel Blitz (RoomManager + FakeIO)", () => {
  it("supports selecting Duel Blitz within 2-player cap, claiming words, rejecting duplicates, Rejoin sync_state, Round Result, and Draw", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    let s1 = makeSocket("b-s1");
    const s2 = makeSocket("b-s2");
    const s3 = makeSocket("b-s3");

    // Create Royale room with 3 players -> switching to Duel Blitz must be rejected
    const room = RoomManager.createHostRoom(io, s1, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, s2, room.code, "Bob");
    RoomManager.joinRoomByCode(io, s3, room.code, "Cara");

    const blocked = RoomManager.updateRoomSettings(io, room.code, room, s1.id, {
      mode: MODES.DUEL_BLITZ,
    });
    assert.equal(blocked, false);
    assert.equal(room.mode, MODES.ROYALE);
    assert.equal(
      lastEvent(eventsBySocket, s1.id, "error_message"),
      "Too many players for Duel"
    );

    // Cara leaves -> Host switches to Duel Blitz and configures 2 rounds
    RoomManager.handleLeaveRoom(io, room.code, room, s3.id);
    const updated = RoomManager.updateRoomSettings(io, room.code, room, s1.id, {
      mode: MODES.DUEL_BLITZ,
      settings: { rounds: 2 },
    });
    assert.equal(updated, true);
    assert.equal(room.mode, MODES.DUEL_BLITZ);
    assert.equal(room.settings.rounds, 2);
    assert.equal(
      room.settings.raceMs,
      DEFAULT_MATCH_SETTINGS[MODES.DUEL_BLITZ].raceMs
    );

    const p1Key = room.players[0].key;
    const p2Key = room.players[1].key;

    // Start Blitz Match
    RoomManager.toggleReady(io, room.code, room, p1Key);
    RoomManager.toggleReady(io, room.code, room, p2Key);
    const started = RoomManager.startMatch(io, room.code, room, s1.id);
    assert.equal(started, true);
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);

    // Advance Countdown -> Pick (round 1)
    t.mock.timers.tick(room.match.settings.countdownMs);
    assert.equal(RoomManager.computePhase(room), PHASES.PICKING);
    const pickPayload = lastEvent(eventsBySocket, s1.id, "pick_start");
    assert.equal(pickPayload.round, 1);

    // Pick S and E -> Race (round 1)
    RoomManager.submitDuelLetter(io, room.code, room, p1Key, "S");
    RoomManager.submitDuelLetter(io, room.code, room, p2Key, "E");
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    const startPayload = lastEvent(eventsBySocket, s1.id, "round_start");
    assert.deepEqual(startPayload.letters, ["S", "E"]);
    assert.equal(startPayload.round, 1);
    assert.deepEqual(startPayload.claimedWords, []);

    // Alice claims "stone" (+3), Race continues
    RoomManager.submitDuelWord(io, room.code, room, p1Key, "STONE");
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    const claimed1 = lastEvent(eventsBySocket, s2.id, "word_claimed");
    assert.deepEqual(claimed1, {
      playerKey: p1Key,
      role: "p1",
      word: "stone",
      points: 3,
      scores: { p1: 3, p2: 0 },
      claimedWords: [
        { word: "stone", playerKey: p1Key, role: "p1", points: 3 },
      ],
      round: 1,
    });

    // Bob tries duplicate "stone" -> rejected with "Already claimed"
    RoomManager.submitDuelWord(io, room.code, room, p2Key, "stone");
    const dup = lastEvent(eventsBySocket, s2.id, "attempt_failed");
    assert.equal(dup.text, "stone");
    assert.equal(dup.reason, "Already claimed");
    assert.equal(dup.playerId, s2.id);

    // Alice drops mid-Race -> pauses; Rejoin restores claimedWords, scores, round, totalRounds, letters, timers
    t.mock.timers.tick(2000);
    const remainingBeforeDrop = room.match.phaseEndsAt - Date.now();
    s1.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s1.id);
    assert.equal(room.match.paused, true);

    t.mock.timers.tick(3000);
    const s1Rejoin = makeSocket("b-s1-r2");
    s1Rejoin.join(room.code);
    RoomManager.handleRejoin(io, s1Rejoin, room.code, room, p1Key);
    s1 = s1Rejoin;

    const raceSync = lastEvent(eventsBySocket, s1.id, "sync_state");
    assert.equal(raceSync.mode, MODES.DUEL_BLITZ);
    assert.equal(raceSync.phase, PHASES.RACING);
    assert.equal(raceSync.round, 1);
    assert.equal(raceSync.totalRounds, 2);
    assert.deepEqual(raceSync.letters, ["S", "E"]);
    assert.deepEqual(raceSync.scores, { p1: 3, p2: 0 });
    assert.deepEqual(raceSync.claimedWords, [
      { word: "stone", playerKey: p1Key, role: "p1", points: 3 },
    ]);
    assert.equal(raceSync.paused, false);
    assert.equal(raceSync.roundEndsAt, Date.now() + remainingBeforeDrop);
    assert.equal(raceSync.draw, false);

    // Let Round 1 Race expire -> Round Result carries claimedWords & round
    t.mock.timers.tick(remainingBeforeDrop);
    assert.equal(RoomManager.computePhase(room), PHASES.ROUND_RESULT);
    const rr = lastEvent(eventsBySocket, s2.id, "round_result");
    assert.equal(rr.round, 1);
    assert.deepEqual(rr.scores, { p1: 3, p2: 0 });
    assert.deepEqual(rr.claimedWords, [
      { word: "stone", playerKey: p1Key, role: "p1", points: 3 },
    ]);

    // Advance Round Result -> Round 2 Pick -> Race
    t.mock.timers.tick(room.match.settings.roundResultMs);
    assert.equal(RoomManager.computePhase(room), PHASES.PICKING);
    RoomManager.submitDuelLetter(io, room.code, room, p1Key, "S");
    RoomManager.submitDuelLetter(io, room.code, room, p2Key, "E");
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    // Bob claims "stone" in Round 2 (pool reset) -> ties 3-3
    RoomManager.submitDuelWord(io, room.code, room, p2Key, "STONE");
    t.mock.timers.tick(room.match.settings.raceMs);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    const mo = lastEvent(eventsBySocket, s1.id, "match_over");
    assert.equal(mo.draw, true);
    assert.equal(mo.winnerRole, null);
    assert.equal(mo.round, 2);
    assert.deepEqual(mo.scores, { p1: 3, p2: 3 });
    assert.deepEqual(mo.claimedWords, [
      { word: "stone", playerKey: p2Key, role: "p2", points: 3 },
    ]);

    // Clean up
    RoomManager.handleLeaveRoom(io, room.code, room, s1.id);
    RoomManager.handleLeaveRoom(io, room.code, room, s2.id);
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });

  it("forfeits the dropped player after 15s grace in Duel Blitz", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const s1 = makeSocket("f-s1");
    const s2 = makeSocket("f-s2");
    const room = RoomManager.createHostRoom(io, s1, {
      mode: MODES.DUEL_BLITZ,
      name: "Alice",
    });
    assert.equal(room.mode, MODES.DUEL_BLITZ);
    RoomManager.joinRoomByCode(io, s2, room.code, "Bob");
    for (const p of room.players) {
      RoomManager.toggleReady(io, room.code, room, p.key);
    }
    RoomManager.startMatch(io, room.code, room, s1.id);

    t.mock.timers.tick(room.match.settings.countdownMs);
    s2.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, s2.id);
    assert.equal(room.match.paused, true);

    t.mock.timers.tick(REJOIN_GRACE_MS);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    const mo = lastEvent(eventsBySocket, s1.id, "match_over");
    assert.equal(mo.forfeit, true);
    assert.equal(mo.draw, false);
    assert.equal(mo.winnerRole, "p1");
    assert.equal(mo.forfeitedRole, "p2");

    RoomManager.handleLeaveRoom(io, room.code, room, s1.id);
  });
});
