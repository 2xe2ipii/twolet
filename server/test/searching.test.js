const { describe, it, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, PHASES } = require("../src/constants");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

describe("Entering a Room ends Searching", () => {
  let io, makeSocket, eventsBySocket, ada, bea, cat;

  const eventsFor = (socket, event) =>
    eventsBySocket.get(socket.id).filter((e) => e.event === event);
  const hasMatchOffer = (socket) => eventsFor(socket, "match_found").length > 0;
  const search = (socket) => RoomManager.joinQueue(io, socket);
  const createRoom = (socket, mode = MODES.DUEL) =>
    RoomManager.createHostRoom(io, socket, { mode, name: socket.id });
  const joinRoom = (socket, code) =>
    RoomManager.joinRoomByCode(io, socket, code, socket.id);

  beforeEach(() => {
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
    ({ io, makeSocket, eventsBySocket } = createFakeIo());
    [ada, bea, cat] = ["Ada", "Bea", "Cat"].map(makeSocket);
  });

  // The queue, Match Offers and Rooms outlive a test, so take everyone out.
  afterEach(() => {
    for (const { id } of [ada, bea, cat]) {
      RoomManager.leaveQueue(id);
      for (const offer of Object.values(RoomManager.matchOffers)) {
        if (offer.p1.id === id) {
          RoomManager.handleDeclineMatch(io, offer.p1, offer.id);
        }
      }
      for (const room of Object.values(RoomManager.rooms)) {
        RoomManager.handleLeaveRoom(io, room.code, room, id);
      }
    }
    mock.timers.reset();
  });

  for (const mode of [MODES.DUEL, MODES.ROYALE]) {
    it(`sends no Match Offer to a player who created a ${mode} Room`, () => {
      search(ada);
      createRoom(ada, mode);
      search(bea);
      assert.equal(hasMatchOffer(ada), false);
      assert.equal(hasMatchOffer(bea), false);
    });
  }

  it("sends no Match Offer to a player who joined a Room", () => {
    const room = createRoom(cat);
    search(ada);
    joinRoom(ada, room.code);
    search(bea);
    assert.equal(hasMatchOffer(ada), false);
  });

  it("keeps Searching after failing to join a Room", () => {
    const dan = makeSocket("Dan");
    const room = createRoom(cat);
    joinRoom(dan, room.code);

    search(ada);
    assert.equal(joinRoom(ada, "NOPE"), false);
    assert.equal(joinRoom(ada, room.code), false, "the Room is full");
    for (const p of room.players) {
      RoomManager.setPlayerReady(io, room.code, room, p.key);
    }
    RoomManager.startMatch(io, room.code, room, cat.id);
    assert.equal(joinRoom(ada, room.code), false, "a Match is in progress");
    assert.deepEqual(
      eventsFor(ada, "error_message").map((e) => e.payload),
      ["Room not found!", "Room is full", "Match already in progress"]
    );

    search(bea);
    assert.equal(hasMatchOffer(ada), true);
    RoomManager.handleLeaveRoom(io, room.code, room, dan.id);
  });

  it("can start Searching after creating two Rooms and leaving the second", () => {
    const first = createRoom(ada);
    const second = createRoom(ada);
    assert.equal(RoomManager.getRoom(first.code), undefined);
    RoomManager.handleLeaveRoom(io, second.code, second, ada.id);
    search(ada);
    search(bea);
    assert.equal(hasMatchOffer(ada), true);
  });

  it("does not start Searching with a Match Offer pending", () => {
    search(ada);
    search(bea);
    // Cancel and Quick Match, pressed while the Match Offer was on its way.
    RoomManager.leaveQueue(ada.id);
    search(ada);
    const [offer] = eventsFor(ada, "match_found");
    for (const socket of [ada, bea]) {
      RoomManager.handleAcceptMatch(io, socket, offer.payload.matchId);
    }
    search(cat);
    assert.equal(eventsFor(ada, "match_found").length, 1);
    assert.equal(hasMatchOffer(cat), false);
  });

  it("does not start Searching again after leaving the Room", () => {
    search(ada);
    const room = createRoom(ada);
    RoomManager.handleLeaveRoom(io, room.code, room, ada.id);
    search(bea);
    assert.equal(hasMatchOffer(ada), false);
  });

  it("can start Searching again after leaving the Room", () => {
    const room = createRoom(ada);
    RoomManager.handleLeaveRoom(io, room.code, room, ada.id);
    search(ada);
    search(bea);
    assert.equal(hasMatchOffer(ada), true);
  });

  it("does not start Searching from inside a Room", () => {
    createRoom(ada);
    search(ada);
    search(bea);
    assert.equal(hasMatchOffer(ada), false);
  });

  it("declines a pending Match Offer, even one already accepted", () => {
    search(ada);
    search(bea);
    const [offer] = eventsFor(ada, "match_found");
    RoomManager.handleAcceptMatch(io, ada, offer.payload.matchId);

    createRoom(ada);
    RoomManager.handleAcceptMatch(io, bea, offer.payload.matchId);

    assert.deepEqual(
      eventsFor(bea, "match_cancelled").map((e) => e.payload.reason),
      ["Opponent declined"]
    );
    assert.equal(eventsFor(bea, "joined_room").length, 0);
  });

  it("sends no Match Offer to a player who Rejoined their Room", () => {
    const room = createRoom(ada);
    joinRoom(cat, room.code);
    const [{ key }] = room.players;
    for (const p of room.players) {
      RoomManager.setPlayerReady(io, room.code, room, p.key);
    }
    RoomManager.startMatch(io, room.code, room, ada.id);
    assert.equal(RoomManager.computePhase(room), PHASES.PRE);
    RoomManager.handleDisconnect(io, room.code, room, ada.id);

    const adaAgain = makeSocket("Ada again");
    search(adaAgain);
    RoomManager.handleRejoin(io, adaAgain, room.code, room, key);
    search(bea);

    assert.equal(eventsFor(adaAgain, "rejoined_room").length, 1);
    assert.equal(hasMatchOffer(adaAgain), false);
    RoomManager.handleLeaveRoom(io, room.code, room, adaAgain.id);
  });
});
