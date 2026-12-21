const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES, REJOIN_GRACE_MS } = require("../src/constants");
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

function setupRoyaleMatch(io, makeSocket, names, totalRounds = 3) {
  const sockets = names.map((n, i) => makeSocket(`sock-${i + 1}-${n}`));
  const room = RoomManager.createRoyaleRoom(io, sockets[0]);
  RoomManager.setRoyalePlayerName(io, room, room.players[0].key, names[0]);
  for (let i = 1; i < sockets.length; i++) {
    RoomManager.joinRoyaleByCode(io, sockets[i], room.code, room, names[i]);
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
});
