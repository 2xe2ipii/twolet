const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const { getMatchSnapshot } = require("../src/match");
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

describe("Royale sync_state contract", () => {
  it("resolves roundResult.winnerName on Rejoin during Royale ROUND_RESULT", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sAlice = makeSocket("r-alice-0");
    const sBob = makeSocket("r-bob-0");
    const sCara = makeSocket("r-cara-0");

    const room = RoomManager.createHostRoom(io, sAlice, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, sBob, room.code, "Bob");
    RoomManager.joinRoomByCode(io, sCara, room.code, "Cara");
    for (const p of room.players) {
      RoomManager.toggleReady(io, room.code, room, p.key);
    }
    RoomManager.startMatch(io, room.code, room, sAlice.id, { rounds: 2 });

    const { countdownMs, raceMs } = getMatchSnapshot(room.match).settings;
    // Force Letter Pair ["S", "E"] for deterministic Race Answer
    const seq = [18 / 26, 4 / 26];
    let idx = 0;
    const randMock = t.mock.method(
      Math,
      "random",
      () => seq[idx++ % seq.length]
    );
    t.mock.timers.tick(countdownMs);
    randMock.mock.restore();
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    assert.deepEqual(getMatchSnapshot(room.match).letterPair, ["S", "E"]);

    const aliceKey = room.players[0].key;
    const bobKey = room.players[1].key;
    RoomManager.submitRoyaleWord(io, room.code, room, aliceKey, "STONE");

    // Advance past Race timeout into ROUND_RESULT
    t.mock.timers.tick(raceMs);
    assert.equal(RoomManager.computePhase(room), PHASES.ROUND_RESULT);

    // Bob drops and rejoins during ROUND_RESULT
    sBob.leave(room.code);
    RoomManager.handleDisconnect(io, room.code, room, sBob.id);
    const sBobRejoin = makeSocket("r-bob-1");
    sBobRejoin.join(room.code);
    RoomManager.handleRejoin(io, sBobRejoin, room.code, room, bobKey);

    const sync = eventsBySocket
      .get(sBobRejoin.id)
      .find((e) => e.event === "sync_state");
    assert.ok(sync, "expected sync_state on Royale Rejoin");
    assert.equal(sync.payload.phase, PHASES.ROUND_RESULT);
    assert.equal(sync.payload.roundResult.winnerName, "Alice");
    assert.equal(sync.payload.roundResult.word, "stone");

    RoomManager.handleLeaveRoom(io, room.code, room, sAlice.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sBobRejoin.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sCara.id);
  });
});
