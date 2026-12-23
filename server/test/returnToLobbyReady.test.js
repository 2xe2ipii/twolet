const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

function readyAll(io, room) {
  for (const p of room.players) {
    if (p.connected && p.inLobby && !p.ready) {
      RoomManager.toggleReady(io, room.code, room, p.key);
    }
  }
}

describe("Per-player Return to Lobby and Ready toggle gating Host start (#12)", () => {
  it("marks all players inLobby:false and ready:false on Match Over, and returnToLobby only returns the caller without yanking others", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHost = makeSocket("sock-host");
    const sGuest = makeSocket("sock-guest");

    const room = RoomManager.createHostRoom(io, sHost, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");
    RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
      settings: { rounds: 1 },
    });

    // Newly joined players start inLobby:true, ready:false
    assert.equal(room.players[0].inLobby, true);
    assert.equal(room.players[0].ready, false);
    assert.equal(room.players[1].inLobby, true);
    assert.equal(room.players[1].ready, false);

    readyAll(io, room);
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), true);

    // Run sole Royale Round to completion -> Match Over
    t.mock.timers.tick(room.match.settings.countdownMs);
    eventsBySocket.get(sHost.id).length = 0;
    eventsBySocket.get(sGuest.id).length = 0;
    t.mock.timers.tick(room.match.settings.raceMs);

    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
    assert.equal(room.players[0].inLobby, false);
    assert.equal(room.players[0].ready, false);
    assert.equal(room.players[1].inLobby, false);
    assert.equal(room.players[1].ready, false);

    const hostOverState = eventsBySocket
      .get(sHost.id)
      .findLast((e) => e.event === "room_state");
    assert.ok(hostOverState, "expected room_state broadcast on Match Over");
    assert.equal(hostOverState.payload.players[0].inLobby, false);
    assert.equal(hostOverState.payload.players[1].inLobby, false);

    // Host returns to Lobby -> Guest MUST remain inLobby:false (not yanked)
    eventsBySocket.get(sHost.id).length = 0;
    eventsBySocket.get(sGuest.id).length = 0;

    const ok = RoomManager.returnToLobby(io, room.code, room, sHost.id);
    assert.equal(ok, true);
    assert.equal(room.players[0].inLobby, true);
    assert.equal(room.players[0].ready, false);
    assert.equal(room.players[1].inLobby, false);
    assert.equal(room.players[1].ready, false);

    const guestState = eventsBySocket
      .get(sGuest.id)
      .findLast((e) => e.event === "room_state");
    assert.ok(guestState, "expected room_state broadcast when Host returns");
    assert.equal(guestState.payload.phase, PHASES.GAME_OVER);
    assert.equal(
      guestState.payload.players.find((p) => p.key === room.players[0].key)
        .inLobby,
      true
    );
    assert.equal(
      guestState.payload.players.find((p) => p.key === room.players[1].key)
        .inLobby,
      false
    );

    RoomManager.handleLeaveRoom(io, room.code, room, sHost.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sGuest.id);
  });

  it("gates Host start on minPlayers, every connected player in Lobby, and every connected player Ready; allows Cancel Ready and starting a second Match after Match Over", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHost = makeSocket("sock-host");
    const sGuest = makeSocket("sock-guest");

    const room = RoomManager.createHostRoom(io, sHost, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
      settings: { rounds: 1 },
    });

    // Only 1 player -> rejected even if Ready
    assert.equal(RoomManager.toggleReady(io, room.code, room, sHost.id), true);
    assert.equal(room.players[0].ready, true);
    eventsBySocket.get(sHost.id).length = 0;
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), false);
    assert.ok(
      eventsBySocket.get(sHost.id).some((e) => e.event === "error_message")
    );

    // Toggle Ready -> Cancel Ready
    assert.equal(RoomManager.toggleReady(io, room.code, room, sHost.id), true);
    assert.equal(room.players[0].ready, false);

    // Second player joins -> both in Lobby, neither Ready -> rejected
    RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");
    eventsBySocket.get(sHost.id).length = 0;
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), false);
    assert.ok(
      eventsBySocket.get(sHost.id).some((e) => e.event === "error_message")
    );

    // Host Ready, Guest Not Ready -> rejected
    RoomManager.toggleReady(io, room.code, room, sHost.id);
    eventsBySocket.get(sHost.id).length = 0;
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), false);
    assert.ok(
      eventsBySocket.get(sHost.id).some((e) => e.event === "error_message")
    );

    // Guest Ready via player_ready alias -> start succeeds!
    RoomManager.setPlayerReady(io, room.code, room, room.players[1].key);
    assert.equal(room.players[1].ready, true);
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), true);
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);

    // Toggle Ready during active Match is ignored
    assert.equal(RoomManager.toggleReady(io, room.code, room, sHost.id), false);

    // Run Match to Match Over
    t.mock.timers.tick(room.match.settings.countdownMs);
    t.mock.timers.tick(room.match.settings.raceMs);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    // Toggle Ready while still on Match Over is rejected
    assert.equal(RoomManager.toggleReady(io, room.code, room, sHost.id), false);
    assert.equal(room.players[0].ready, false);

    // Host returns to Lobby and readies up; Guest is still on Match Over -> start rejected
    RoomManager.returnToLobby(io, room.code, room, sHost.id);
    assert.equal(
      RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
        settings: { minAnswerLength: 4 },
      }),
      true
    );
    RoomManager.toggleReady(io, room.code, room, sHost.id);
    eventsBySocket.get(sHost.id).length = 0;
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), false);
    const errNotInLobby = eventsBySocket
      .get(sHost.id)
      .find((e) => e.event === "error_message");
    assert.ok(
      errNotInLobby,
      "expected error_message when player on Match Over"
    );

    // Guest returns to Lobby -> still Not Ready -> start rejected
    RoomManager.returnToLobby(io, room.code, room, sGuest.id);
    eventsBySocket.get(sHost.id).length = 0;
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), false);
    assert.ok(
      eventsBySocket.get(sHost.id).some((e) => e.event === "error_message")
    );

    // Guest readies up -> Host can start Match #2 with updated settings!
    RoomManager.toggleReady(io, room.code, room, sGuest.id);
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), true);
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);
    assert.equal(room.match.settings.minAnswerLength, 4);

    RoomManager.handleLeaveRoom(io, room.code, room, sHost.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sGuest.id);
  });

  it("re-evaluates start eligibility immediately when a player on Match Over or Not Ready leaves or disconnects", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHost = makeSocket("sock-host");
    const sBob = makeSocket("sock-bob");
    const sCara = makeSocket("sock-cara");

    const room = RoomManager.createHostRoom(io, sHost, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, sBob, room.code, "Bob");
    RoomManager.joinRoomByCode(io, sCara, room.code, "Cara");
    RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
      settings: { rounds: 1 },
    });

    // Alice and Bob ready, Cara Not Ready -> start blocked
    RoomManager.toggleReady(io, room.code, room, sHost.id);
    RoomManager.toggleReady(io, room.code, room, sBob.id);
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), false);

    // Cara disconnects in Lobby -> Alice & Bob get room_state and can start immediately
    eventsBySocket.get(sHost.id).length = 0;
    RoomManager.handleDisconnect(io, room.code, room, sCara.id);
    assert.ok(
      eventsBySocket.get(sHost.id).some((e) => e.event === "room_state")
    );
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), true);

    // Run Match to Match Over, then Dan joins while Alice & Bob are still on Match Over
    t.mock.timers.tick(room.match.settings.countdownMs);
    t.mock.timers.tick(room.match.settings.raceMs);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    const sDan = makeSocket("sock-dan");
    RoomManager.joinRoomByCode(io, sDan, room.code, "Dan");
    // Alice returns & readies, Dan is already inLobby & readies, Bob is still on Match Over
    RoomManager.returnToLobby(io, room.code, room, sHost.id);
    RoomManager.toggleReady(io, room.code, room, sHost.id);
    RoomManager.toggleReady(io, room.code, room, sDan.id);
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), false);

    // Bob leaves from Match Over -> removed from room.players, room_state broadcast, start allowed immediately!
    eventsBySocket.get(sHost.id).length = 0;
    RoomManager.handleLeaveRoom(io, room.code, room, sBob.id);
    assert.equal(
      room.players.some((p) => p.id === sBob.id),
      false
    );
    const afterLeaveState = eventsBySocket
      .get(sHost.id)
      .findLast((e) => e.event === "room_state");
    assert.ok(afterLeaveState, "expected room_state after Match Over leave");
    assert.equal(afterLeaveState.payload.players.length, 2);
    assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), true);

    RoomManager.handleLeaveRoom(io, room.code, room, sHost.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sDan.id);
  });

  it("reports per-player phase respecting inLobby on Rejoin sync_state during Match Over", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHost = makeSocket("sock-host");
    const sGuest = makeSocket("sock-guest");

    const room = RoomManager.createHostRoom(io, sHost, {
      mode: MODES.ROYALE,
      name: "Alice",
    });
    RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");
    RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
      settings: { rounds: 1 },
    });
    const hostKey = room.players[0].key;
    const guestKey = room.players[1].key;

    readyAll(io, room);
    RoomManager.startMatch(io, room.code, room, sHost.id);
    t.mock.timers.tick(room.match.settings.countdownMs);
    t.mock.timers.tick(room.match.settings.raceMs);
    assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);

    // Host returns to Lobby; Guest stays on Match Over
    RoomManager.returnToLobby(io, room.code, room, hostKey);

    // Host disconnects and rejoins -> sync_state.phase MUST be LOBBY
    RoomManager.handleDisconnect(io, room.code, room, sHost.id);
    const sHostNew = makeSocket("sock-host-new");
    RoomManager.handleRejoin(io, sHostNew, room.code, room, hostKey);
    const hostSync = eventsBySocket
      .get(sHostNew.id)
      .find((e) => e.event === "sync_state");
    assert.ok(hostSync, "expected sync_state for Host");
    assert.equal(hostSync.payload.phase, PHASES.LOBBY);
    assert.equal(hostSync.payload.matchOver, false);
    assert.equal(
      hostSync.payload.roomPlayers.find((p) => p.key === hostKey).inLobby,
      true
    );
    assert.equal(
      hostSync.payload.roomPlayers.find((p) => p.key === guestKey).inLobby,
      false
    );

    // Guest disconnects and rejoins -> sync_state.phase MUST be GAME_OVER
    RoomManager.handleDisconnect(io, room.code, room, sGuest.id);
    const sGuestNew = makeSocket("sock-guest-new");
    RoomManager.handleRejoin(io, sGuestNew, room.code, room, guestKey);
    const guestSync = eventsBySocket
      .get(sGuestNew.id)
      .find((e) => e.event === "sync_state");
    assert.ok(guestSync, "expected sync_state for Guest");
    assert.equal(guestSync.payload.phase, PHASES.GAME_OVER);
    assert.equal(guestSync.payload.matchOver, true);
    assert.equal(
      guestSync.payload.roomPlayers.find((p) => p.key === guestKey).connected,
      true
    );

    RoomManager.handleLeaveRoom(io, room.code, room, sHostNew.id);
    RoomManager.handleLeaveRoom(io, room.code, room, sGuestNew.id);
  });

  for (const mode of [MODES.DUEL, MODES.DUEL_BLITZ, MODES.ROYALE]) {
    it(`broadcasts the Host's new Match Settings after Match Over (${mode})`, (t) => {
      t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
      const { io, makeSocket, eventsBySocket } = createFakeIo();
      const sHost = makeSocket("sock-host");
      const sGuest = makeSocket("sock-guest");
      const sThird = makeSocket("sock-third");

      const room = RoomManager.createHostRoom(io, sHost, {
        mode,
        name: "Alice",
      });
      RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");
      const hostKey = room.players[0].key;
      readyAll(io, room);
      assert.equal(RoomManager.startMatch(io, room.code, room, sHost.id), true);

      // End the Match early by Forfeit, then fill the seat again
      RoomManager.handleLeaveRoom(io, room.code, room, sGuest.id);
      assert.equal(RoomManager.computePhase(room), PHASES.GAME_OVER);
      RoomManager.returnToLobby(io, room.code, room, sHost.id);
      RoomManager.joinRoomByCode(io, sThird, room.code, "Cara");

      const raceMs = room.settings.raceMs + 5000;
      const minAnswerLength = room.settings.minAnswerLength + 1;
      for (const settings of [{ raceMs }, { minAnswerLength }]) {
        assert.equal(
          RoomManager.updateRoomSettings(io, room.code, room, sHost.id, {
            settings,
          }),
          true
        );
      }

      for (const s of [sHost, sThird]) {
        const { payload } = eventsBySocket
          .get(s.id)
          .findLast((e) => e.event === "room_state");
        assert.equal(payload.settings.raceMs, raceMs);
        assert.equal(payload.settings.minAnswerLength, minAnswerLength);
      }

      // Rejoin from the Lobby reports the new settings too
      RoomManager.handleDisconnect(io, room.code, room, sHost.id);
      const sHost2 = makeSocket("sock-host-2");
      RoomManager.handleRejoin(io, sHost2, room.code, room, hostKey);
      for (const name of ["rejoined_room", "sync_state"]) {
        const { payload } = eventsBySocket
          .get(sHost2.id)
          .find((e) => e.event === name);
        assert.equal(payload.settings.raceMs, raceMs, name);
      }

      RoomManager.handleLeaveRoom(io, room.code, room, sHost2.id);
      RoomManager.handleLeaveRoom(io, room.code, room, sThird.id);
    });
  }

  // The Host goes back to the Lobby and sets up something different while the
  // guest is still on Match Over, then the guest reconnects.
  function rejoinMatchOver(t, mode, settings, nextSetup) {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { io, makeSocket, eventsBySocket } = createFakeIo();
    const sHost = makeSocket("sock-host");
    const sGuest = makeSocket("sock-guest");
    const room = RoomManager.createHostRoom(io, sHost, { mode, name: "Alice" });
    RoomManager.joinRoomByCode(io, sGuest, room.code, "Bob");
    RoomManager.updateRoomSettings(io, room.code, room, sHost.id, { settings });
    readyAll(io, room);
    RoomManager.startMatch(io, room.code, room, sHost.id);
    const guestKey = room.players[1].key;
    const played = room.match.settings;
    while (RoomManager.computePhase(room) !== PHASES.GAME_OVER) {
      t.mock.timers.tick(room.wakeAt - Date.now());
    }

    RoomManager.returnToLobby(io, room.code, room, room.players[0].key);
    assert.equal(
      RoomManager.updateRoomSettings(
        io,
        room.code,
        room,
        sHost.id,
        nextSetup(played)
      ),
      true
    );
    RoomManager.handleDisconnect(io, room.code, room, sGuest.id);
    // Cara keeps the Room open while Alice, who was in the Match, leaves it
    const nextUp = makeSocket("sock-cara");
    RoomManager.joinRoomByCode(io, nextUp, room.code, "Cara");
    RoomManager.handleLeaveRoom(io, room.code, room, sHost.id);
    const sGuest2 = makeSocket("sock-guest-2");
    RoomManager.handleRejoin(io, sGuest2, room.code, room, guestKey);
    const sync = eventsBySocket
      .get(sGuest2.id)
      .find((e) => e.event === "sync_state").payload;
    RoomManager.handleLeaveRoom(io, room.code, room, sGuest2.id);
    RoomManager.handleLeaveRoom(io, room.code, room, nextUp.id);
    return { sync, played };
  }

  it("shows a player reconnecting at Match Over the finished Royale's own settings and leaderboard", (t) => {
    const { sync, played } = rejoinMatchOver(
      t,
      MODES.ROYALE,
      { rounds: 2 },
      ({ rounds }) => ({ settings: { rounds: rounds + 5 } })
    );
    assert.equal(sync.phase, PHASES.GAME_OVER);
    assert.deepEqual(sync.settings, played);
    assert.equal(sync.totalRounds, played.rounds);
    assert.deepEqual(
      sync.leaderboard.map((e) => e.name),
      ["Alice", "Bob"]
    );
  });

  it("shows a player reconnecting at Match Over the finished Duel after the Host switches to Royale", (t) => {
    const { sync, played } = rejoinMatchOver(
      t,
      MODES.DUEL_BLITZ,
      { rounds: 1 },
      () => ({ mode: MODES.ROYALE })
    );
    assert.equal(sync.phase, PHASES.GAME_OVER);
    assert.equal(sync.mode, MODES.DUEL_BLITZ);
    assert.equal(sync.role, "p2");
    assert.deepEqual(sync.settings, played);
    assert.deepEqual(sync.names, { p1: "Alice", p2: "Bob" });
  });
});
