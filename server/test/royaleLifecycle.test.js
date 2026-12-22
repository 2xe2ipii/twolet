const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES, REJOIN_GRACE_MS } = require("../src/constants");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

function setupRoyaleMatch(io, makeSocket, names, totalRounds = 3) {
  const sockets = names.map((n, i) => makeSocket(`sock-${i + 1}-${n}`));
  const room = RoomManager.createRoyaleRoom(io, sockets[0]);
  RoomManager.setRoyalePlayerName(io, room, room.players[0].key, names[0]);
  for (let i = 1; i < sockets.length; i++) {
    RoomManager.joinRoyaleByCode(io, sockets[i], room.code, room, names[i]);
  }
  for (const p of room.players) {
    RoomManager.toggleReady(io, room.code, room, p.key);
  }
  RoomManager.startRoyaleGame(io, room.code, room, sockets[0].id, {
    totalRounds,
  });
  return { room, sockets };
}

describe("Royale Leave, Drop, and Rejoin (RoomManager)", () => {
  it("carries on when 1 of 3 leaves (sending Match Over to the leaver and stopping future messages), then ends when 2nd leaves", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket, roomMembers } = createFakeIo();
    const { room, sockets } = setupRoyaleMatch(
      io,
      makeSocket,
      ["Alice", "Bob", "Cara"],
      3
    );
    const [sAlice, sBob, sCara] = sockets;
    const aliceKey = room.players[0].key;

    // Advance past Countdown into Race
    t.mock.timers.tick(room.match.settings.countdownMs);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    for (const s of sockets) eventsBySocket.get(s.id).length = 0;

    // Alice (Host) Leaves mid-Race
    RoomManager.handleLeaveRoom(io, room.code, room, sAlice.id);

    // Alice receives Match Over with leaderboard + forfeit:true, and leaves the Socket.IO room
    assert.equal(roomMembers.get(room.code).has(sAlice.id), false);
    const aliceEvents = eventsBySocket.get(sAlice.id);
    assert.equal(aliceEvents.length, 1);
    assert.equal(aliceEvents[0].event, "match_over");
    assert.equal(aliceEvents[0].payload.forfeit, true);
    assert.equal(aliceEvents[0].payload.leaderboard.length, 3);

    // Host transfers to Bob, Match carries on in RACING for Bob & Cara
    assert.equal(room.hostId, sBob.id);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    assert.equal(
      eventsBySocket.get(sBob.id).some((e) => e.event === "match_over"),
      false
    );

    // Forfeited Alice cannot rejoin
    const sAliceRetry = makeSocket("sock-alice-retry");
    sAliceRetry.join(room.code);
    RoomManager.handleRoyaleRejoin(io, sAliceRetry, room.code, room, aliceKey);
    assert.equal(eventsBySocket.get(sAliceRetry.id)[0].event, "rejoin_failed");
    assert.equal(roomMembers.get(room.code).has(sAliceRetry.id), false);

    // Clear events, then Bob Leaves -> down to 1 player (Cara) -> Match Over for both Bob and Cara, nothing to Alice
    for (const s of sockets) eventsBySocket.get(s.id).length = 0;
    RoomManager.handleLeaveRoom(io, room.code, room, sBob.id);

    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    assert.equal(roomMembers.get(room.code).has(sBob.id), false);
    assert.deepEqual(eventsBySocket.get(sAlice.id), []);

    const bobMatchOver = eventsBySocket
      .get(sBob.id)
      .find((e) => e.event === "match_over");
    assert.ok(bobMatchOver);
    assert.equal(bobMatchOver.payload.forfeit, true);
    assert.equal(bobMatchOver.payload.leaderboard.length, 3);

    const caraMatchOver = eventsBySocket
      .get(sCara.id)
      .find((e) => e.event === "match_over");
    assert.ok(caraMatchOver);
    assert.equal(caraMatchOver.payload.leaderboard.length, 3);

    // Advance well past Race + Round Result: NO ghost timers fire
    for (const s of sockets) eventsBySocket.get(s.id).length = 0;
    t.mock.timers.tick(60_000);
    assert.deepEqual(eventsBySocket.get(sAlice.id), []);
    assert.deepEqual(eventsBySocket.get(sBob.id), []);
    assert.deepEqual(eventsBySocket.get(sCara.id), []);

    // Cara leaves from Match Over -> room is cleaned up
    RoomManager.handleLeaveRoom(io, room.code, room, sCara.id);
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });

  it("gives a dropped Royale player 15s grace to Rejoin, and forfeits + ends Match when grace expires", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket, roomMembers } = createFakeIo();
    const { room, sockets } = setupRoyaleMatch(
      io,
      makeSocket,
      ["Alice", "Bob"],
      3
    );
    const [sAlice, sBob] = sockets;
    const aliceKey = room.players[0].key;

    t.mock.timers.tick(room.match.settings.countdownMs);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    for (const s of sockets) eventsBySocket.get(s.id).length = 0;

    // Alice drops -> Host transfers to Bob, Match stays RACING while waiting out grace
    RoomManager.handleDisconnect(io, room.code, room, sAlice.id);
    assert.equal(room.hostId, sBob.id);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    // Alice rejoins after 5s (within 15s grace)
    t.mock.timers.tick(5_000);
    const sAlice2 = makeSocket("sock-alice-2");
    sAlice2.join(room.code);
    RoomManager.handleRoyaleRejoin(io, sAlice2, room.code, room, aliceKey);

    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    assert.ok(
      eventsBySocket.get(sAlice2.id).some((e) => e.event === "rejoined_room")
    );
    assert.ok(
      eventsBySocket.get(sAlice2.id).some((e) => e.event === "round_start")
    );

    // Alice drops again and does NOT rejoin within 15s -> grace expires -> Match Over for Bob
    eventsBySocket.get(sBob.id).length = 0;
    RoomManager.handleDisconnect(io, room.code, room, sAlice2.id);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    t.mock.timers.tick(REJOIN_GRACE_MS);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    assert.ok(
      eventsBySocket.get(sBob.id).some((e) => e.event === "match_over")
    );

    // Alice cannot rejoin after grace expiry
    const sAlice3 = makeSocket("sock-alice-3");
    sAlice3.join(room.code);
    RoomManager.handleRoyaleRejoin(io, sAlice3, room.code, room, aliceKey);
    assert.equal(eventsBySocket.get(sAlice3.id)[0].event, "rejoin_failed");
    assert.equal(roomMembers.get(room.code).has(sAlice3.id), false);

    // Cleanup
    RoomManager.handleLeaveRoom(io, room.code, room, sBob.id);
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });

  it("discards the Royale Room immediately when nobody is connected", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket } = createFakeIo();
    const { room, sockets } = setupRoyaleMatch(
      io,
      makeSocket,
      ["Alice", "Bob"],
      3
    );

    t.mock.timers.tick(room.match.settings.countdownMs);
    RoomManager.handleDisconnect(io, room.code, room, sockets[0].id);
    assert.ok(RoomManager.getRoom(room.code));

    RoomManager.handleDisconnect(io, room.code, room, sockets[1].id);
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });

  it("emits Royale basePoints, lengthBonus, and draw flag on the wire", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const { room, sockets } = setupRoyaleMatch(
      io,
      makeSocket,
      ["Alice", "Bob"],
      1
    );
    const [sAlice] = sockets;
    const aliceKey = room.players[0].key;

    t.mock.timers.tick(room.match.settings.countdownMs);
    // Fix Letter Pair to S/E so we can submit a deterministic 5-letter word ("scale")
    room.match.letterPair = ["S", "E"];

    for (const s of sockets) eventsBySocket.get(s.id).length = 0;

    RoomManager.submitRoyaleWord(io, room.code, room, aliceKey, "scale");

    const subEvt = eventsBySocket
      .get(sAlice.id)
      .find((e) => e.event === "royale_submission");
    assert.ok(subEvt, "expected royale_submission event");
    assert.deepEqual(subEvt.payload, {
      playerId: sAlice.id,
      points: 12,
      basePoints: 10,
      lengthBonus: 2,
      rank: 1,
      word: "scale",
    });

    const stateEvt = eventsBySocket
      .get(sAlice.id)
      .find((e) => e.event === "royale_state_update");
    assert.ok(stateEvt, "expected royale_state_update event");
    const aliceState = stateEvt.payload.players.find((p) => p.id === sAlice.id);
    assert.equal(aliceState.roundPoints, 12);
    assert.equal(aliceState.roundBasePoints, 10);
    assert.equal(aliceState.roundLengthBonus, 2);
    assert.equal(aliceState.roundWord, null);

    // Race expires on the sole Round -> Alice wins outright (draw: false)
    eventsBySocket.get(sAlice.id).length = 0;
    t.mock.timers.tick(room.match.settings.raceMs);
    const overEvt = eventsBySocket
      .get(sAlice.id)
      .find((e) => e.event === "match_over");
    assert.ok(overEvt, "expected match_over event");
    assert.equal(overEvt.payload.draw, false);

    // A 1-round Royale where nobody answers ends as a Draw (draw: true)
    const { room: tieRoom, sockets: tieSockets } = setupRoyaleMatch(
      io,
      makeSocket,
      ["Cara", "Dan"],
      1
    );
    t.mock.timers.tick(tieRoom.match.settings.countdownMs);
    eventsBySocket.get(tieSockets[0].id).length = 0;
    t.mock.timers.tick(tieRoom.match.settings.raceMs);
    const tieOver = eventsBySocket
      .get(tieSockets[0].id)
      .find((e) => e.event === "match_over");
    assert.ok(tieOver, "expected match_over event for tied Royale");
    assert.equal(tieOver.payload.draw, true);
    const tieState = eventsBySocket
      .get(tieSockets[0].id)
      .find((e) => e.event === "royale_state_update");
    assert.equal(tieState.payload.draw, true);

    RoomManager.handleLeaveRoom(io, room.code, room, sockets[0].id);
    RoomManager.handleLeaveRoom(io, room.code, room, sockets[1].id);
    RoomManager.handleLeaveRoom(io, tieRoom.code, tieRoom, tieSockets[0].id);
    RoomManager.handleLeaveRoom(io, tieRoom.code, tieRoom, tieSockets[1].id);
  });

  it("hides a finisher's word from every other player until Round Result", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const { room, sockets } = setupRoyaleMatch(
      io,
      makeSocket,
      ["Alice", "Bob", "Cara"],
      2
    );
    const [sAlice, sBob, sCara] = sockets;
    const [aliceKey, bobKey] = room.players.map((p) => p.key);

    t.mock.timers.tick(room.match.settings.countdownMs);
    room.match.letterPair = ["S", "E"];
    for (const s of sockets) eventsBySocket.get(s.id).length = 0;

    RoomManager.submitRoyaleWord(io, room.code, room, aliceKey, "scale");

    const submissionFor = (s) =>
      eventsBySocket.get(s.id).filter((e) => e.event === "royale_submission");
    assert.equal(submissionFor(sAlice).length, 1);
    assert.equal(submissionFor(sAlice)[0].payload.word, "scale");
    for (const s of [sBob, sCara]) {
      assert.equal(submissionFor(s).length, 1);
      assert.equal(submissionFor(s)[0].payload.playerId, sAlice.id);
    }

    // A mid-Race Rejoin must not reveal it either
    RoomManager.handleDisconnect(io, room.code, room, sBob.id);
    const sBob2 = makeSocket("sock-bob-2");
    RoomManager.handleRejoin(io, sBob2, room.code, room, bobKey);
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);
    assert.ok(
      eventsBySocket.get(sBob2.id).some((e) => e.event === "sync_state")
    );

    // No event of any kind may carry the word to another player
    for (const s of [sBob, sBob2, sCara]) {
      assert.doesNotMatch(JSON.stringify(eventsBySocket.get(s.id)), /scale/i);
    }

    // Race ends -> Round Result reveals it to everyone
    t.mock.timers.tick(room.match.settings.raceMs);
    assert.equal(RoomManager.computePhase(room), PHASES.ROUND_RESULT);
    const resultState = eventsBySocket
      .get(sCara.id)
      .findLast((e) => e.event === "room_state");
    assert.equal(
      resultState.payload.players.find((p) => p.key === aliceKey).roundWord,
      "scale"
    );

    for (const s of [sAlice, sBob2, sCara]) {
      RoomManager.handleLeaveRoom(io, room.code, room, s.id);
    }
  });

  const lastPlayers = (eventsBySocket, s) =>
    eventsBySocket.get(s.id).findLast((e) => e.event === "room_state").payload
      .players;

  it("reports current connection status for drops and Rejoins after Match Over", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const { room, sockets } = setupRoyaleMatch(
      io,
      makeSocket,
      ["Alice", "Bob", "Cara"],
      1
    );
    const [sAlice, sBob, sCara] = sockets;
    const [, bobKey, caraKey] = room.players.map((p) => p.key);
    const connected = (key) =>
      lastPlayers(eventsBySocket, sAlice).find((p) => p.key === key).connected;

    // Bob drops just before the Match ends, within his grace period
    t.mock.timers.tick(room.match.settings.countdownMs);
    t.mock.timers.tick(room.match.settings.raceMs - 1000);
    RoomManager.handleDisconnect(io, room.code, room, sBob.id);
    t.mock.timers.tick(1000);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    assert.equal(connected(bobKey), false);
    assert.equal(connected(caraKey), true);

    // Cara drops on Match Over; Bob Rejoins
    RoomManager.handleDisconnect(io, room.code, room, sCara.id);
    assert.equal(connected(caraKey), false);
    const sBob2 = makeSocket("sock-bob-2");
    RoomManager.handleRejoin(io, sBob2, room.code, room, bobKey);
    assert.equal(connected(bobKey), true);

    RoomManager.handleLeaveRoom(io, room.code, room, sAlice.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sBob2.id);
  });

  it("lists only two players when a newcomer joins after two left and the Host switched to Duel", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const { room, sockets } = setupRoyaleMatch(io, makeSocket, [
      "Alice",
      "Bob",
      "Cara",
    ]);
    const [sAlice, sBob, sCara] = sockets;
    RoomManager.handleLeaveRoom(io, room.code, room, sBob.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sCara.id);
    RoomManager.returnToLobby(io, room.code, room, sAlice.id);
    assert.equal(
      RoomManager.updateRoomSettings(io, room.code, room, sAlice.id, {
        mode: MODES.DUEL,
      }),
      true
    );

    const sDan = makeSocket("sock-dan");
    assert.equal(RoomManager.joinRoomByCode(io, sDan, room.code, "Dan"), true);
    assert.deepEqual(
      lastPlayers(eventsBySocket, sAlice).map((p) => p.name),
      ["Alice", "Dan"]
    );

    RoomManager.handleLeaveRoom(io, room.code, room, sAlice.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sDan.id);
  });
});
