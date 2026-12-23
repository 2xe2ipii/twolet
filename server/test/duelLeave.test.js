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

    const room = RoomManager.createHostRoom(io, s1, {
      mode: MODES.DUEL,
      name: "Player 1",
    });
    RoomManager.joinRoomByCode(io, s2, room.code, "Player 2");
    const p1Key = room.players[0].key;
    const p2Key = room.players[1].key;

    // Start Duel -> Countdown -> Pick -> Race
    RoomManager.toggleReady(io, room.code, room, p1Key);
    RoomManager.toggleReady(io, room.code, room, p2Key);
    RoomManager.startMatch(io, room.code, room, s1.id);
    t.mock.timers.tick(room.match.settings.countdownMs);
    RoomManager.submitDuelLetter(io, room.code, room, p1Key, "S");
    RoomManager.submitDuelLetter(io, room.code, room, p2Key, "E");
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
    const s2MatchOver = eventsBySocket
      .get(s2.id)
      .find((e) => e.event === "match_over");
    assert.deepEqual(s2MatchOver, {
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
    });
    // Host transferred to player 2
    assert.equal(room.hostId, s2.id);
    assert.equal(room.hostKey, p2Key);
    assert.ok(eventsBySocket.get(s2.id).some((e) => e.event === "host_update"));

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

  for (const leaverIsHost of [false, true]) {
    it(`gives the seat of a player who left mid-Match to the next player who joins (${leaverIsHost ? "Host" : "guest"} left)`, (t) => {
      t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
      const { io, makeSocket, eventsBySocket } = createFakeIo();
      const sHost = makeSocket("sock-host");
      const sGuest = makeSocket("sock-guest");
      const sNew = makeSocket("sock-new");
      const room = RoomManager.createHostRoom(io, sHost, { name: "Alice" });
      RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");
      for (const p of room.players) {
        RoomManager.toggleReady(io, room.code, room, p.key);
      }
      RoomManager.startMatch(io, room.code, room, sHost.id);

      const [leaver, stayer] = leaverIsHost ? [sHost, sGuest] : [sGuest, sHost];
      const stayerName = leaverIsHost ? "Bob" : "Alice";
      RoomManager.handleLeaveRoom(io, room.code, room, leaver.id);
      RoomManager.returnToLobby(io, room.code, room, stayer.id);
      assert.equal(
        RoomManager.joinRoomByCode(io, sNew, room.code, "Cara"),
        true
      );

      for (const s of [stayer, sNew]) {
        const { payload } = eventsBySocket
          .get(s.id)
          .findLast((e) => e.event === "room_state");
        assert.deepEqual(
          payload.players.map((p) => [p.name, p.connected]),
          [
            [stayerName, true],
            ["Cara", true],
          ]
        );
      }

      // The new pair can play the next Match
      for (const p of room.players) {
        RoomManager.toggleReady(io, room.code, room, p.key);
      }
      assert.equal(room.hostId, stayer.id);
      assert.equal(
        RoomManager.startMatch(io, room.code, room, stayer.id),
        true
      );

      RoomManager.handleLeaveRoom(io, room.code, room, stayer.id);
      RoomManager.handleLeaveRoom(io, room.code, room, sNew.id);
    });
  }
});
