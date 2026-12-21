const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const RoomManager = require("../src/roomManager");

function createFakeIo() {
  const roomMembers = new Map(); // code -> Set<socketId>
  const eventsBySocket = new Map(); // socketId -> Array<{ event, payload }>
  const sockets = new Map(); // socketId -> fakeSocket

  const record = (socketId, event, payload) => {
    if (!eventsBySocket.has(socketId)) eventsBySocket.set(socketId, []);
    eventsBySocket.get(socketId).push({ event, payload });
  };

  const makeSocket = (id) => {
    const sock = {
      id,
      join(code) {
        if (!roomMembers.has(code)) roomMembers.set(code, new Set());
        roomMembers.get(code).add(id);
      },
      leave(code) {
        roomMembers.get(code)?.delete(id);
      },
      emit(event, payload) {
        record(id, event, payload);
      },
    };
    sockets.set(id, sock);
    eventsBySocket.set(id, []);
    return sock;
  };

  const io = {
    sockets: { sockets },
    to(target) {
      return {
        emit(event, payload) {
          if (sockets.has(target)) {
            record(target, event, payload);
            return;
          }
          const members = roomMembers.get(target);
          if (!members) return;
          for (const sid of [...members]) {
            record(sid, event, payload);
          }
        },
      };
    },
  };

  return { io, makeSocket, eventsBySocket, roomMembers };
}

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
          scores: { p1: 0, p2: 0 },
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
          scores: { p1: 0, p2: 0 },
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
