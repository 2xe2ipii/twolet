import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canRequestRematch,
  canReturnToLobby,
  getRoomStartEligibility,
  isOpponentConnected,
} from "../src/utils/gamePredicates.ts";
import type { RoomPlayer } from "../src/types.ts";

function makePlayer(overrides: Partial<RoomPlayer> = {}): RoomPlayer {
  return {
    id: "sock-1",
    key: "p1",
    name: "Alice",
    score: 0,
    isHost: false,
    connected: true,
    inLobby: true,
    ready: false,
    ...overrides,
  };
}

describe("client game predicates", () => {
  it("hides Return to Lobby for Quick Match and for the player who forfeited", () => {
    assert.equal(
      canReturnToLobby({ isQuickMatch: false, selfForfeited: false }),
      true
    );
    assert.equal(
      canReturnToLobby({ isQuickMatch: false, selfForfeited: true }),
      false
    );
    assert.equal(
      canReturnToLobby({ isQuickMatch: true, selfForfeited: false }),
      false
    );
  });

  it("treats a missing opponent after Leave as disconnected and disables Quick Match Rematch", () => {
    const me = makePlayer({ id: "sock-1", key: "k1", connected: true });
    const opp = makePlayer({ id: "sock-2", key: "k2", connected: true });

    assert.equal(
      isOpponentConnected(
        { roomPlayers: [me, opp], playerKey: "k1" },
        "sock-1"
      ),
      true
    );
    assert.equal(
      canRequestRematch(
        {
          isQuickMatch: true,
          matchForfeit: false,
          roomPlayers: [me, opp],
          playerKey: "k1",
        },
        false,
        "sock-1"
      ),
      true
    );

    // Opponent clicked Leave at Match Over -> removed from roomPlayers
    assert.equal(
      isOpponentConnected({ roomPlayers: [me], playerKey: "k1" }, "sock-1"),
      false
    );
    assert.equal(
      canRequestRematch(
        {
          isQuickMatch: true,
          matchForfeit: false,
          roomPlayers: [me],
          playerKey: "k1",
        },
        false,
        "sock-1"
      ),
      false
    );

    // Already requested rematch or forfeited
    assert.equal(
      canRequestRematch(
        {
          isQuickMatch: true,
          matchForfeit: false,
          roomPlayers: [me, opp],
          playerKey: "k1",
        },
        true,
        "sock-1"
      ),
      false
    );
    assert.equal(
      canRequestRematch(
        {
          isQuickMatch: true,
          matchForfeit: true,
          roomPlayers: [me, opp],
          playerKey: "k1",
        },
        false,
        "sock-1"
      ),
      false
    );
  });

  it("gates Host start on min/max players, everyone in Lobby, and everyone Ready", () => {
    assert.deepEqual(
      getRoomStartEligibility([{ inLobby: true, ready: true }], 2, 2),
      { canStart: false, disabledReason: "Need at least 2 players (1/2)" }
    );
    assert.deepEqual(
      getRoomStartEligibility(
        [
          { inLobby: true, ready: true },
          { inLobby: false, ready: false },
        ],
        2,
        2
      ),
      {
        canStart: false,
        disabledReason: "Waiting for 1 player to return to Lobby",
      }
    );
    assert.deepEqual(
      getRoomStartEligibility(
        [
          { inLobby: true, ready: true },
          { inLobby: true, ready: false },
        ],
        2,
        2
      ),
      { canStart: false, disabledReason: "Waiting for 1 player to ready up" }
    );
    assert.deepEqual(
      getRoomStartEligibility(
        [
          { inLobby: true, ready: true },
          { inLobby: true, ready: true },
        ],
        2,
        2
      ),
      { canStart: true, disabledReason: "" }
    );
  });
});
