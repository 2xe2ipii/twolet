const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

describe("Duel Leave and Ghost-Match fix (RoomManager)", () => {
  it("ends the Match on Leave mid-Race, tells both players Match Over, stops sending to the leaver, and runs no timers after Match Over", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });

    const { io, makeSocket, eventsBySocket, roomMembers } = createFakeIo();
    const s1 = makeSocket("sock-1");
    const s2 = makeSocket("sock-2");

    const room = RoomManager.createRoom(MODES.DUEL);
    room.p1 = s1.id;
    room.p2 = s2.id;
    room.p2Key = "p2_test";
    s1.join(room.code);
    s2.join(room.code);

    // Start Duel -> Countdown -> Pick -> Race
    RoomManager.setPlayerReady(io, room.code, room, "p1");
    RoomManager.setPlayerReady(io, room.code, room, "p2");
    t.mock.timers.tick(room.match.settings.countdownMs);
    RoomManager.submitDuelLetter(io, room.code, room, room.p1Key, "S");
    RoomManager.submitDuelLetter(io, room.code, room, room.p2Key, "E");
    assert.equal(RoomManager.computePhase(room), PHASES.RACING);

    // Clear prior setup events so we only inspect Leave and afterwards
    eventsBySocket.get(s1.id).length = 0;
    eventsBySocket.get(s2.id).length = 0;

    // Player 1 Leaves mid-Race
    RoomManager.handleLeaveRoom(io, room.code, room, s1.id);

    // Both players immediately receive Match Over with p2 as winner
    assert.deepEqual(eventsBySocket.get(s1.id), [
      {
        event: "match_over",
        payload: {
          winnerRole: "p2",
          winningWord: null,
          points: null,
          scores: { p1: 0, p2: 0 },
          draw: false,
          forfeit: true,
          forfeitedRole: "p1",
        },
      },
    ]);
    assert.deepEqual(eventsBySocket.get(s2.id), [
      {
        event: "match_over",
        payload: {
          winnerRole: "p2",
          winningWord: null,
          points: null,
          scores: { p1: 0, p2: 0 },
          draw: false,
          forfeit: true,
          forfeitedRole: "p1",
        },
      },
    ]);

    // Player 1 is removed from the Socket.IO room so no further Match messages reach them
    assert.equal(roomMembers.get(room.code).has(s1.id), false);

    // Advance well past Race + Round Result durations: NO ghost Round Result or Pick fires
    eventsBySocket.get(s1.id).length = 0;
    eventsBySocket.get(s2.id).length = 0;
    t.mock.timers.tick(60_000);

    assert.deepEqual(eventsBySocket.get(s1.id), []);
    assert.deepEqual(eventsBySocket.get(s2.id), []);

    // Forfeited player cannot rejoin the Match
    const s1Retry = makeSocket("sock-1-retry");
    s1Retry.join(room.code);
    RoomManager.handleRejoin(io, s1Retry, room.code, room, "p1");
    assert.equal(eventsBySocket.get(s1Retry.id)[0].event, "rejoin_failed");
    assert.equal(roomMembers.get(room.code).has(s1Retry.id), false);

    // Player 2 leaves from Match Over -> room is cleaned up
    RoomManager.handleLeaveRoom(io, room.code, room, s2.id);
    assert.equal(RoomManager.getRoom(room.code), undefined);
  });
});
