const { describe, it, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const { MATCH_OFFER_WINDOW_MS, MODES, PHASES } = require("../src/constants");
const RoomManager = require("../src/roomManager");
const { createFakeIo } = require("./helpers/fakeIo");

describe("Searching", () => {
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
      RoomManager.stopSearching(io, id, "declined");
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
      ["Opponent declined. Searching again..."]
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

  describe("when a Match Offer falls through", () => {
    const latestOffer = (socket) =>
      eventsFor(socket, "match_found").at(-1).payload.matchId;
    const accept = (socket) =>
      RoomManager.handleAcceptMatch(io, socket, latestOffer(socket));
    const decline = (socket) =>
      RoomManager.handleDeclineMatch(io, socket, latestOffer(socket));
    const disconnect = (socket) =>
      RoomManager.stopSearching(io, socket.id, "disconnected");
    const timeOut = () => mock.timers.tick(MATCH_OFFER_WINDOW_MS);
    const told = (socket) =>
      eventsFor(socket, "match_cancelled").map((e) => e.payload);
    /** A new player starts Searching: who do they get a Match Offer with? */
    const pairedWithNewcomer = () => {
      const before = [ada, bea].map((s) => eventsFor(s, "match_found").length);
      search(cat);
      return [ada, bea].filter(
        (s, i) => eventsFor(s, "match_found").length > before[i]
      );
    };

    beforeEach(() => {
      search(ada);
      search(bea);
    });

    const SEARCHING_AGAIN = {
      declined: "Opponent declined. Searching again...",
      disconnected: "Opponent disconnected. Searching again...",
    };
    for (const [why, leave] of [
      ["declined", decline],
      ["disconnected", disconnect],
    ]) {
      it(`puts the other player back to Searching when one ${why}`, () => {
        leave(bea);
        assert.deepEqual(told(ada), [
          { reason: SEARCHING_AGAIN[why], searching: true },
        ]);
        assert.deepEqual(told(bea), []);
        assert.deepEqual(pairedWithNewcomer(), [ada]);
      });

      it(`does the same when either had accepted before one ${why}`, () => {
        accept(ada);
        leave(bea);
        assert.equal(told(ada)[0].searching, true);
        search(bea);
        accept(bea);
        leave(bea);
        assert.equal(told(ada)[1].searching, true);
        assert.equal(eventsFor(ada, "room_created").length, 0);
        assert.deepEqual(pairedWithNewcomer(), [ada]);
      });
    }

    it("puts only the player who accepted back to Searching on a timeout", () => {
      accept(ada);
      timeOut();
      assert.deepEqual(told(ada), [
        {
          reason: "Opponent didn't answer. Searching again...",
          searching: true,
        },
      ]);
      assert.deepEqual(told(bea), [
        {
          reason: "Match Offer expired. Press Quick Match to search again.",
          searching: false,
        },
      ]);
      assert.deepEqual(pairedWithNewcomer(), [ada]);
    });

    it("puts nobody back to Searching when neither answered", () => {
      timeOut();
      assert.deepEqual(
        [ada, bea].map((s) => told(s)[0].searching),
        [false, false]
      );
      assert.deepEqual(pairedWithNewcomer(), []);
    });

    it("pairs a player right away with someone already waiting", () => {
      search(cat);
      decline(bea);
      assert.equal(latestOffer(ada), latestOffer(cat));
      const last = eventsBySocket.get(ada.id).at(-1);
      assert.equal(last.event, "match_found", "told before the next offer");
    });

    it("can pair the same two players again", () => {
      const first = latestOffer(ada);
      decline(bea);
      search(bea);
      assert.notEqual(latestOffer(ada), first);
      assert.equal(latestOffer(ada), latestOffer(bea));
    });

    it("stops both players when both declined at once", () => {
      const offer = latestOffer(ada);
      RoomManager.handleDeclineMatch(io, ada, offer);
      RoomManager.handleDeclineMatch(io, bea, offer);
      assert.deepEqual(pairedWithNewcomer(), []);
    });

    it("ignores a Decline from someone who isn't in the Match Offer", () => {
      RoomManager.handleDeclineMatch(io, cat, latestOffer(ada));
      assert.deepEqual(told(ada), []);
    });
  });
});
