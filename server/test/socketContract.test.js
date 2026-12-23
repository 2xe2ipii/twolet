const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const registerSocketHandlers = require("../src/socket");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

function createFakeSocketServer() {
  const { io, makeSocket, eventsBySocket, roomMembers } = createFakeIo();
  const connectionHandlers = [];
  const socketHandlers = new Map();

  io.engine = {
    get clientsCount() {
      return io.sockets.sockets.size;
    },
  };
  io.emit = () => {};
  io.on = (event, handler) => {
    if (event === "connection") connectionHandlers.push(handler);
  };

  registerSocketHandlers(io);

  const connect = (id) => {
    const sock = makeSocket(id);
    const handlers = new Map();
    sock.on = (event, fn) => {
      handlers.set(event, fn);
    };
    socketHandlers.set(id, handlers);
    for (const fn of connectionHandlers) fn(sock);
    return {
      sock,
      send(event, payload) {
        const fn = handlers.get(event);
        assert.ok(fn, `expected socket handler for "${event}"`);
        fn(payload);
      },
      events() {
        return eventsBySocket.get(id);
      },
      clear() {
        eventsBySocket.get(id).length = 0;
      },
    };
  };

  return { io, connect, eventsBySocket, roomMembers };
}

describe("socket.js wire contracts", () => {
  it("applies set_name sent during Quick Match Countdown after accept_match", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { connect } = createFakeSocketServer();

    const p1 = connect("qm-s1");
    const p2 = connect("qm-s2");

    p1.send("join_queue");
    p2.send("join_queue");

    const offer = p1.events().find((e) => e.event === "match_found");
    assert.ok(offer);
    p1.send("accept_match", { matchId: offer.payload.matchId });
    p2.send("accept_match", { matchId: offer.payload.matchId });

    const created = p1.events().find((e) => e.event === "room_created");
    const joined = p2.events().find((e) => e.event === "joined_room");
    assert.ok(created && joined);

    p1.send("set_name", {
      roomCode: created.payload.code,
      playerKey: created.payload.playerKey,
      name: "Alice",
    });
    p2.send("set_name", {
      roomCode: joined.payload.code,
      playerKey: joined.payload.playerKey,
      name: "Bob",
    });

    const room = RoomManager.getRoom(created.payload.code);
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);
    assert.deepEqual(
      room.players.map((p) => p.name),
      ["Alice", "Bob"]
    );
    assert.deepEqual(
      room.match.players.map((p) => p.name),
      ["Alice", "Bob"]
    );

    p1.send("leave_room", { roomCode: room.code });
    p2.send("leave_room", { roomCode: room.code });
  });

  it("emits forfeitedRole on Duel Blitz Leave so the leaver cannot Return to Lobby while the remaining player can", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { connect } = createFakeSocketServer();

    const host = connect("blitz-host");
    const guest = connect("blitz-guest");

    host.send("create_room", { mode: MODES.DUEL_BLITZ, name: "Host" });
    const created = host.events().find((e) => e.event === "room_created");
    const roomCode = created.payload.code;

    guest.send("join_room", { code: roomCode, name: "Guest" });
    host.send("toggle_ready", { roomCode });
    guest.send("toggle_ready", { roomCode });
    host.send("start_match", { roomCode });

    host.clear();
    guest.clear();

    // Host leaves mid-Countdown -> forfeits
    host.send("leave_room", { roomCode });

    const hostOver = host.events().find((e) => e.event === "match_over");
    const guestOver = guest.events().find((e) => e.event === "match_over");
    assert.ok(hostOver && guestOver);
    assert.equal(hostOver.payload.forfeit, true);
    assert.equal(hostOver.payload.forfeitedRole, "p1");
    assert.equal(guestOver.payload.forfeitedRole, "p1");

    // Host cannot return to lobby; remaining guest can
    host.clear();
    guest.clear();
    host.send("return_to_lobby", { roomCode });
    assert.equal(host.events().length, 0);

    guest.send("return_to_lobby", { roomCode });
    const guestState = guest.events().find((e) => e.event === "room_state");
    assert.ok(guestState);
    const guestEntry = guestState.payload.players.find(
      (p) => p.id === guest.sock.id
    );
    assert.equal(guestEntry.inLobby, true);

    guest.send("leave_room", { roomCode });
  });

  it("gives players with a blocked name a default one", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { connect } = createFakeSocketServer();
    const host = connect("named-host");
    const guest = connect("named-guest");

    host.send("create_room", { mode: MODES.DUEL, name: "r3tard" });
    const { code } = host
      .events()
      .find((e) => e.event === "room_created").payload;
    guest.send("join_room", { code, name: "f a g" });
    const names = () => RoomManager.getRoom(code).players.map((p) => p.name);
    assert.deepEqual(names(), ["Player 1", "Player 2"]);

    const { playerKey } = guest
      .events()
      .find((e) => e.event === "joined_room").payload;
    guest.send("set_name", { roomCode: code, playerKey, name: "Bea" });
    guest.send("set_name", { roomCode: code, playerKey, name: "retard" });
    assert.deepEqual(names(), ["Player 1", "Bea"]);

    host.send("leave_room", { roomCode: code });
    guest.send("leave_room", { roomCode: code });
  });

  it("tells a player when the name they are typing is blocked", () => {
    const { connect } = createFakeSocketServer();
    const player = connect("name-typer");

    player.send("check_name", { name: "Ada" });
    player.send("check_name", {});
    player.send("check_name", null);
    assert.deepEqual(player.events(), []);

    player.send("check_name", { name: "retard" });
    assert.deepEqual(player.events(), [
      { event: "name_blocked", payload: { name: "retard" } },
    ]);
  });
});
