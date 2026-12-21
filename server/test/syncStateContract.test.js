const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

function startDuelRoom(io, s1, s2) {
  const room = RoomManager.createHostRoom(io, s1, {
    mode: MODES.DUEL,
    name: "Player 1",
  });
  RoomManager.joinRoomByCode(io, s2, room.code, "Player 2");
  for (const p of room.players) {
    RoomManager.toggleReady(io, room.code, room, p.key);
  }
  RoomManager.startMatch(io, room.code, room, s1.id);
  return room;
}

function disconnectAndRejoinP1(
  io,
  makeSocket,
  eventsBySocket,
  room,
  oldSocket,
  newId
) {
  oldSocket.leave(room.code);
  RoomManager.handleDisconnect(io, room.code, room, oldSocket.id);
  const rejoining = makeSocket(newId);
  rejoining.join(room.code);
  RoomManager.handleRejoin(io, rejoining, room.code, room, "p1");
  const sync = eventsBySocket
    .get(rejoining.id)
    .find((e) => e.event === "sync_state");
  assert.ok(sync, "expected sync_state payload on Rejoin");
  return { socket: rejoining, payload: sync.payload };
}

describe("Duel sync_state per-phase contract", () => {
  it("emits every required field for Countdown, Pick, Race, and Round Result on Rejoin", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    let s1 = makeSocket("s1-0");
    const s2 = makeSocket("s2-0");
    const room = startDuelRoom(io, s1, s2);
    const { countdownMs } = room.match.settings;

    const p1Key = room.players[0].key;
    const p2Key = room.players[1].key;

    // 1. Countdown (PRE)
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);
    let res = disconnectAndRejoinP1(
      io,
      makeSocket,
      eventsBySocket,
      room,
      s1,
      "s1-pre"
    );
    s1 = res.socket;
    assert.equal(res.payload.phase, PHASES.PRE);
    assert.equal(res.payload.mode, MODES.DUEL);
    assert.equal(res.payload.isQuickMatch, false);
    assert.equal(res.payload.hostKey, room.hostKey);
    assert.equal(res.payload.hostId, room.hostId);
    assert.ok(Array.isArray(res.payload.roomPlayers));
    assert.ok(res.payload.settings, "settings required in PRE");
    assert.equal(
      typeof res.payload.preEndsAt,
      "number",
      "preEndsAt required in PRE"
    );
    assert.equal(res.payload.paused, false);
    assert.equal(res.payload.roundResult, null);

    // 2. Pick (PICKING)
    t.mock.timers.tick(countdownMs);
    assert.equal(RoomManager.computePhase(room), PHASES.PICKING);
    RoomManager.submitDuelLetter(io, room.code, room, p1Key, "S");
    res = disconnectAndRejoinP1(
      io,
      makeSocket,
      eventsBySocket,
      room,
      s1,
      "s1-pick"
    );
    s1 = res.socket;
    assert.equal(res.payload.phase, PHASES.PICKING);
    assert.equal(
      typeof res.payload.pickEndsAt,
      "number",
      "pickEndsAt required in PICKING"
    );
    assert.equal(
      res.payload.lockedLetter,
      "S",
      "lockedLetter preserved in PICKING"
    );
    assert.equal(res.payload.roundResult, null);

    // 3. Race (RACING)
    RoomManager.submitDuelLetter(io, room.code, room, p2Key, "E");
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    res = disconnectAndRejoinP1(
      io,
      makeSocket,
      eventsBySocket,
      room,
      s1,
      "s1-race"
    );
    s1 = res.socket;
    assert.equal(res.payload.phase, PHASES.RACING);
    assert.equal(
      typeof res.payload.roundEndsAt,
      "number",
      "roundEndsAt required in RACING"
    );
    assert.deepEqual(
      res.payload.letters,
      ["S", "E"],
      "letters required in RACING"
    );
    assert.equal(res.payload.roundResult, null);

    // 4. Round Result (ROUND_RESULT)
    RoomManager.submitDuelWord(io, room.code, room, p1Key, "STONE");
    assert.equal(RoomManager.computePhase(room), PHASES.ROUND_RESULT);
    res = disconnectAndRejoinP1(
      io,
      makeSocket,
      eventsBySocket,
      room,
      s1,
      "s1-result"
    );
    s1 = res.socket;
    assert.equal(res.payload.phase, PHASES.ROUND_RESULT);
    assert.equal(
      typeof res.payload.resultEndsAt,
      "number",
      "resultEndsAt required in ROUND_RESULT"
    );
    assert.deepEqual(res.payload.roundResult, {
      winnerRole: "p1",
      word: "stone",
      points: 3,
    });

    RoomManager.handleLeaveRoom(io, room.code, room, s1.id);
    RoomManager.handleLeaveRoom(io, room.code, room, s2.id);
  });
});
