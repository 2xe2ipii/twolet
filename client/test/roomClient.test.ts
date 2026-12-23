import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyPlayerAction,
  applyServerEvent,
  canRequestRematch,
  canReturnToLobby,
  createInitialRoomState,
  getMatchResult,
  getRoomStartEligibility,
  getRoyaleStandings,
  isHostPlayer,
  isNameBlocked,
  isOpponentConnected,
  isSelfPlayer,
  rankRoyalePlayers,
} from "../src/state/roomClient.ts";
import { GAME_MODES } from "../src/types.ts";
import type {
  PlayerAction,
  RoomClientEffect,
} from "../src/state/roomClient.ts";
import type { GameState, LeaderboardEntry, RoomPlayer } from "../src/types.ts";
import constants from "../../server/src/constants.js";
import { deriveRacePose } from "../src/utils/owletPose.ts";
import {
  MATCH_SETTINGS_LIMITS,
  buildMatchSettings,
} from "../../server/src/matchSettings.js";

function makePlayer(overrides: Partial<RoomPlayer> = {}): RoomPlayer {
  return {
    id: "sock-1",
    key: "k1",
    name: "Alice",
    score: 0,
    isHost: false,
    connected: true,
    inLobby: true,
    ready: false,
    ...overrides,
  };
}

function joinDuelRoom(
  role: "p1" | "p2" = "p1",
  mode: string = GAME_MODES.DUEL_SPRINT,
  isQuickMatch = false
) {
  let state = createInitialRoomState();
  state = applyServerEvent(state, {
    type: "connect",
    socketId: "sock-1",
  }).state;
  const joined = applyServerEvent(
    state,
    {
      type: "joined_room",
      payload: {
        code: "ABCD",
        role,
        playerKey: "k1",
        mode,
        hostKey: isQuickMatch ? null : "k1",
        hostId: isQuickMatch ? null : "sock-1",
        isQuickMatch,
      },
    },
    { playerName: "  Alice   Smith  " }
  );
  return joined;
}

describe("roomClient: connection, join, and session lifecycle", () => {
  it("stores mySocketId on connect, requests online_count, and auto-rejoins saved session", () => {
    const initial = createInitialRoomState();
    const { state, effects } = applyServerEvent(
      initial,
      { type: "connect", socketId: "sock-42" },
      { savedSession: { roomCode: "WXYZ", playerKey: "pk-9" } }
    );

    assert.equal(state.mySocketId, "sock-42");
    assert.deepEqual(effects, [
      { type: "emit", event: "request_online_count" },
      {
        type: "emit",
        event: "rejoin_room",
        payload: { roomCode: "WXYZ", playerKey: "pk-9" },
      },
    ]);
  });

  it("saves session and emits cleaned set_name on joined_room", () => {
    const { state, effects } = joinDuelRoom();
    assert.equal(state.roomCode, "ABCD");
    assert.equal(state.playerKey, "k1");
    assert.equal(state.myRole, "p1");
    assert.deepEqual(effects, [
      { type: "saveSession", roomCode: "ABCD", playerKey: "k1" },
      {
        type: "emit",
        event: "set_name",
        payload: { roomCode: "ABCD", playerKey: "k1", name: "Alice Smith" },
      },
    ]);
  });

  it("resets room state on rejoin_failed while preserving socket identity, onlineCount, and matchWins", () => {
    let { state } = joinDuelRoom();
    state = applyServerEvent(state, { type: "online_count", count: 12 }).state;
    state = { ...state, matchWins: { me: 2, opp: 1 } };

    const res = applyServerEvent(state, { type: "rejoin_failed" });
    assert.equal(res.state.roomCode, "");
    assert.equal(res.state.playerKey, "");
    assert.equal(res.state.mySocketId, "sock-1");
    assert.equal(res.state.onlineCount, 12);
    assert.deepEqual(res.state.matchWins, { me: 2, opp: 1 });
    assert.deepEqual(res.effects, [{ type: "clearSession" }]);
  });

  it("ignores room-scoped events when not in a Room", () => {
    const initial = createInitialRoomState();
    const res = applyServerEvent(initial, {
      type: "pre_game",
      payload: { endsAt: 5000 },
    });
    assert.equal(res.state.phase, "LOBBY");
    assert.deepEqual(res.effects, []);
  });
});

describe("roomClient: blocked player names", () => {
  const checked = (
    name: string,
    allowed: boolean,
    state = createInitialRoomState()
  ) =>
    applyServerEvent(state, {
      type: "name_checked",
      payload: { name, allowed },
    });
  const askAbout = (name: string) => ({
    type: "emit",
    event: "check_name",
    payload: { name },
  });

  it("asks the server about a name, but not about an empty one", () => {
    const check = (playerName: string) =>
      applyPlayerAction(createInitialRoomState(), {
        type: "checkName",
        playerName,
      }).effects;
    assert.deepEqual(check("  Bad   Name "), [askAbout("Bad Name")]);
    assert.deepEqual(check("   "), []);
  });

  it("blocks only the name the server refused, even if the reply is late", () => {
    const { state } = checked("Bad Name", false);
    assert.equal(isNameBlocked(state, " Bad  Name "), true);
    assert.equal(isNameBlocked(state, "Bad Names"), false);
    assert.equal(isNameBlocked(checked("Ada", true).state, "Ada"), false);
    assert.equal(isNameBlocked(createInitialRoomState(), ""), false);
  });

  it("still knows a name is blocked after leaving a Room", () => {
    const inRoom = checked("Bad Name", false, joinDuelRoom().state).state;
    const { state } = applyPlayerAction(inRoom, { type: "leaveRoom" });
    assert.equal(state.roomCode, "");
    assert.equal(isNameBlocked(state, "Bad Name"), true);
  });

  const waysIn: Array<[PlayerAction, string]> = [
    [
      { type: "createRoom", mode: GAME_MODES.ROYALE, playerName: "Ada" },
      "create_room",
    ],
    [{ type: "joinRoom", code: "ABCD", playerName: "Ada" }, "join_room"],
    [{ type: "joinQueue", playerName: "Ada" }, "join_queue"],
  ];
  for (const [action, event] of waysIn) {
    const emitted = (effects: RoomClientEffect[]) =>
      effects.flatMap((e) => (e.type === "emit" ? [e.event] : []));

    it(`waits for the server to allow the name before ${event}`, () => {
      const waiting = applyPlayerAction(createInitialRoomState(), action);
      assert.deepEqual(waiting.effects, [askAbout("Ada")]);
      assert.equal(waiting.state.inQueue, false);

      const other = checked("Ad", true, waiting.state);
      assert.deepEqual(other.effects, []);
      const allowed = checked("Ada", true, other.state);
      assert.deepEqual(emitted(allowed.effects), [event]);

      // The answer is remembered, and the action happens only once.
      assert.deepEqual(checked("Ada", true, allowed.state).effects, []);
      const again = applyPlayerAction(checked("Ada", true).state, action);
      assert.deepEqual(emitted(again.effects), [event]);
    });

    it(`never reaches ${event} with a blocked name`, () => {
      const waiting = applyPlayerAction(createInitialRoomState(), action);
      const refused = checked("Ada", false, waiting.state);
      const toast = { type: "toast", message: "Pick another name!" };
      assert.deepEqual(refused.effects, [toast]);
      const again = applyPlayerAction(refused.state, action);
      assert.deepEqual(again.effects, [toast]);
    });
  }

  it("forgets a waiting action when the connection is lost", () => {
    const [[action]] = waysIn;
    const waiting = applyPlayerAction(createInitialRoomState(), action);
    const offline = applyServerEvent(waiting.state, { type: "disconnect" });
    assert.deepEqual(checked("Ada", true, offline.state).effects, []);
  });
});

describe("roomClient: Room Lobby, Return to Lobby, and Host updates", () => {
  it("keeps player on GAME_OVER until their inLobby flag becomes true", () => {
    let { state } = joinDuelRoom();
    state = applyServerEvent(state, {
      type: "match_over",
      payload: { winnerRole: "p1", scores: { p1: 5, p2: 2 } },
    }).state;
    assert.equal(state.phase, "GAME_OVER");

    // Server broadcasts room_state with phase LOBBY while this player is still on Match Over
    state = applyServerEvent(state, {
      type: "room_state",
      payload: {
        phase: "LOBBY",
        players: [
          makePlayer({ key: "k1", inLobby: false, ready: false }),
          makePlayer({ id: "sock-2", key: "k2", name: "Bob", inLobby: true }),
        ],
      },
    }).state;
    assert.equal(state.phase, "GAME_OVER");

    // Once player returns to Lobby (inLobby: true), phase transitions and Match fields clear
    state = applyServerEvent(state, {
      type: "room_state",
      payload: {
        phase: "LOBBY",
        players: [
          makePlayer({ key: "k1", inLobby: true, ready: false }),
          makePlayer({ id: "sock-2", key: "k2", name: "Bob", inLobby: true }),
        ],
      },
    }).state;
    assert.equal(state.phase, "LOBBY");
    assert.equal(state.matchWinnerRole, null);
    assert.equal(state.matchForfeit, false);
    assert.equal(state.selfForfeited, false);
  });

  it("keeps the Host able to configure Match Settings after returning to the Lobby", () => {
    let { state } = joinDuelRoom();
    state = applyServerEvent(state, { type: "match_over", payload: {} }).state;
    const settings = buildMatchSettings(GAME_MODES.DUEL_SPRINT);
    const raceMs = MATCH_SETTINGS_LIMITS.raceMs.max;
    state = applyServerEvent(state, {
      type: "room_state",
      payload: {
        phase: "GAME_OVER",
        settings,
        players: [makePlayer({ isHost: true, inLobby: true })],
      },
    }).state;

    assert.equal(state.phase, "LOBBY");
    assert.equal(isHostPlayer(state), true);
    assert.deepEqual(state.matchSettings, settings);
    assert.deepEqual(
      applyPlayerAction(state, {
        type: "updateRoomSettings",
        settings: { raceMs },
      }).effects,
      [
        {
          type: "emit",
          event: "update_room_settings",
          payload: { roomCode: "ABCD", settings: { raceMs } },
        },
      ]
    );
  });

  it("refreshes role and names when the next Match starts with a new opponent", () => {
    // I was p2 against Bob, who left; Cara joined and I now hold the first seat
    let { state } = joinDuelRoom("p2");
    state = { ...state, names: { p1: "Bob", p2: "Alice" } };
    const players = [
      makePlayer(),
      makePlayer({ id: "sock-3", key: "k3", name: "Cara" }),
    ];

    state = applyServerEvent(state, {
      type: "room_state",
      payload: { phase: "GAME_OVER", players },
    }).state;
    assert.equal(state.myRole, "p2");
    assert.deepEqual(state.names, { p1: "Bob", p2: "Alice" });

    state = applyServerEvent(state, {
      type: "room_state",
      payload: { phase: "PRE", players },
    }).state;
    assert.equal(state.myRole, "p1");
    assert.deepEqual(state.names, { p1: "Alice", p2: "Cara" });
  });

  it("updates host flags across roomPlayers on host_update", () => {
    let { state } = joinDuelRoom();
    state = applyServerEvent(state, {
      type: "room_state",
      payload: {
        phase: "LOBBY",
        players: [
          makePlayer({ key: "k1", isHost: true }),
          makePlayer({ id: "sock-2", key: "k2", name: "Bob", isHost: false }),
        ],
      },
    }).state;
    assert.equal(isHostPlayer(state), true);

    state = applyServerEvent(state, {
      type: "host_update",
      payload: { hostKey: "k2", hostId: "sock-2" },
    }).state;
    assert.equal(isHostPlayer(state), false);
    assert.equal(state.roomPlayers[0].isHost, false);
    assert.equal(state.roomPlayers[1].isHost, true);
  });
});

describe("roomClient: Duel Sprint & Blitz Match flow and effects", () => {
  it("runs Countdown -> Pick -> Race -> Round Result -> Match Over with win SFX and confetti", () => {
    let { state } = joinDuelRoom("p1", GAME_MODES.DUEL_BLITZ);

    state = applyServerEvent(state, {
      type: "pre_game",
      payload: { endsAt: 1000 },
    }).state;
    assert.equal(state.phase, "PRE");

    state = applyServerEvent(state, {
      type: "pick_start",
      payload: { endsAt: 2000, round: 1 },
    }).state;
    assert.equal(state.phase, "PICKING");
    assert.equal(state.currentRound, 1);

    state = applyServerEvent(state, {
      type: "round_start",
      payload: { letters: ["A", "E"], endsAt: 3000, round: 1 },
    }).state;
    assert.equal(state.phase, "RACING");
    assert.deepEqual(state.activeLetters, ["A", "E"]);

    const claim = applyServerEvent(
      state,
      {
        type: "word_claimed",
        payload: {
          role: "p1",
          word: "apple",
          points: 3,
          scores: { p1: 3, p2: 0 },
          claimedWords: [{ word: "apple", role: "p1", points: 3 }],
          round: 1,
        },
      },
      { entryId: 100 }
    );
    state = claim.state;
    assert.deepEqual(claim.effects, [{ type: "playSfx", sound: "point" }]);
    assert.equal(state.battleLog[0].text, "APPLE +3");
    assert.equal(state.battleLog[0].by, "me");

    const fail = applyServerEvent(
      state,
      {
        type: "attempt_failed",
        payload: { playerId: "sock-1", text: "ax", reason: "Too short" },
      },
      { entryId: 101 }
    );
    state = fail.state;
    assert.deepEqual(fail.effects, [{ type: "playSfx", sound: "wrong" }]);
    assert.equal(state.battleLog[1].by, "me");
    assert.equal(state.battleLog[1].rawText, "ax");
    assert.equal(state.battleLog[1].text, "ax (Too short)");

    const over = applyServerEvent(state, {
      type: "match_over",
      payload: {
        winnerRole: "p1",
        winningWord: "apple",
        points: 3,
        scores: { p1: 3, p2: 0 },
      },
    });
    assert.equal(over.state.phase, "GAME_OVER");
    assert.equal(over.state.matchWins.me, 1);
    assert.deepEqual(over.effects, [
      { type: "playSfx", sound: "win" },
      { type: "confetti" },
    ]);
  });

  it("marks selfForfeited only when forfeitedRole matches myRole", () => {
    const { state } = joinDuelRoom("p1");
    const selfForfeit = applyServerEvent(state, {
      type: "match_over",
      payload: { winnerRole: "p2", forfeit: true, forfeitedRole: "p1" },
    });
    assert.equal(selfForfeit.state.selfForfeited, true);
    assert.equal(canReturnToLobby(selfForfeit.state), false);

    const oppForfeit = applyServerEvent(state, {
      type: "match_over",
      payload: { winnerRole: "p1", forfeit: true, forfeitedRole: "p2" },
    });
    assert.equal(oppForfeit.state.selfForfeited, false);
    assert.equal(canReturnToLobby(oppForfeit.state), true);
  });

  it("schedules and clears opponentTyping timeout", () => {
    const { state } = joinDuelRoom();
    const typingOn = applyServerEvent(state, {
      type: "opponent_typing",
      payload: { typing: true },
    });
    assert.equal(typingOn.state.opponentTyping, true);
    assert.deepEqual(typingOn.effects, [
      { type: "cancelTypingClear" },
      { type: "scheduleTypingClear", delayMs: 850 },
    ]);

    const timedOut = applyServerEvent(typingOn.state, {
      type: "opponent_typing_timeout",
    });
    assert.equal(timedOut.state.opponentTyping, false);
  });
});

describe("roomClient: Royale unified roomPlayers and Rejoin hydration", () => {
  it("ranks the Royale match_over leaderboard and finds me on it", () => {
    let { state } = joinDuelRoom("p1", GAME_MODES.ROYALE);
    state = applyServerEvent(state, {
      type: "royale_state_update",
      payload: {
        phase: "RACING",
        players: [
          makePlayer({ id: "sock-1", key: "k1", name: "Alice", isHost: true }),
          makePlayer({ id: "sock-2", key: "k2", name: "Bob", isHost: false }),
        ],
      },
    }).state;

    const over = applyServerEvent(state, {
      type: "match_over",
      payload: {
        leaderboard: [
          { id: "sock-2", key: "k2", name: "Bob", score: 15 },
          { id: "sock-1", key: "k1", name: "Alice", score: 10 },
        ],
      },
    });
    assert.equal(over.state.phase, "GAME_OVER");
    const { sorted } = getRoyaleStandings(over.state);
    assert.deepEqual(
      sorted.map((p) => [p.name, p.score, p.rank]),
      [
        ["Bob", 15, 1],
        ["Alice", 10, 2],
      ]
    );
    assert.equal(isSelfPlayer(over.state, sorted[1]), true);
  });

  it("ends a Royale with a sound that matches your result", () => {
    const { state } = joinDuelRoom("p1", GAME_MODES.ROYALE);
    const endSound = (mine: number, theirs: number, forfeit = false) =>
      applyServerEvent(state, {
        type: "match_over",
        payload: {
          forfeit,
          leaderboard: [
            { id: "sock-1", key: "k1", name: "Alice", score: mine },
            { id: "sock-2", key: "k2", name: "Bob", score: theirs },
          ],
        },
      }).effects;
    assert.deepEqual(endSound(9, 4), [{ type: "playSfx", sound: "win" }]);
    assert.deepEqual(endSound(4, 9), [{ type: "playSfx", sound: "lose" }]);
    assert.deepEqual(endSound(4, 4), [{ type: "playSfx", sound: "round" }]);
    assert.deepEqual(endSound(9, 4, true), [
      { type: "playSfx", sound: "lose" },
    ]);
  });

  const royaleOver = (leaderboard: LeaderboardEntry[]) =>
    applyServerEvent(joinDuelRoom("p1", GAME_MODES.ROYALE).state, {
      type: "match_over",
      payload: { leaderboard, draw: false },
    });

  it("gives the win to the player who stayed over a higher-scoring Forfeit", () => {
    const over = royaleOver([
      { id: "sock-1", key: "k1", name: "Alice", score: 5, forfeited: false },
      { id: null, key: "k2", name: "Bob", score: 20, forfeited: true },
    ]);
    const { sorted, winners } = getRoyaleStandings(over.state);
    assert.deepEqual(over.effects, [{ type: "playSfx", sound: "win" }]);
    assert.deepEqual(
      winners.map((p) => p.name),
      ["Alice"]
    );
    assert.deepEqual(
      sorted.map((p) => [p.name, p.score, p.rank]),
      [
        ["Alice", 5, 1],
        ["Bob", 20, 2],
      ]
    );
  });

  it("ranks a Forfeited leader last and gives tied players the same rank", () => {
    const ranked = rankRoyalePlayers([
      makePlayer({ name: "Alice", score: 20, forfeited: true }),
      makePlayer({ name: "Bob", score: 10 }),
      makePlayer({ name: "Cara", score: 10 }),
    ]);
    assert.deepEqual(
      ranked.map((p) => [p.name, p.rank]),
      [
        ["Bob", 1],
        ["Cara", 1],
        ["Alice", 3],
      ]
    );
  });

  it("keeps a finished Royale's result when the winner leaves and a newcomer joins", () => {
    let { state } = royaleOver([
      { id: "sock-2", key: "k2", name: "Bob", score: 20 },
      { id: "sock-1", key: "k1", name: "Alice", score: 5 },
    ]);
    const before = getRoyaleStandings(state);
    state = applyServerEvent(state, {
      type: "room_state",
      payload: {
        phase: "GAME_OVER",
        players: [
          makePlayer({ score: 5, inLobby: false }),
          makePlayer({ id: "sock-3", key: "k3", name: "Cara" }),
        ],
      },
    }).state;
    assert.deepEqual(getRoyaleStandings(state), before);
    assert.equal(getMatchResult(state), "lose");
  });

  it("restores a finished Royale's leaderboard from sync_state", () => {
    const { state } = applyServerEvent(
      joinDuelRoom("p1", GAME_MODES.ROYALE).state,
      {
        type: "sync_state",
        payload: {
          phase: "GAME_OVER",
          leaderboard: [
            { id: null, key: "k2", name: "Bob", score: 20 },
            { id: "sock-1", key: "k1", name: "Alice", score: 5 },
          ],
          roomPlayers: [makePlayer({ score: 5, inLobby: false })],
          preEndsAt: null,
          pickEndsAt: null,
          roundEndsAt: null,
          resultEndsAt: null,
          rematch: null,
        },
      }
    );
    assert.equal(getMatchResult(state), "lose");
    assert.equal(getRoyaleStandings(state).winners[0].name, "Bob");
  });

  it("keeps a finished Match's mode and Match Settings until I return to the Lobby", () => {
    const played = buildMatchSettings(GAME_MODES.DUEL_BLITZ);
    const next = buildMatchSettings(GAME_MODES.ROYALE);
    assert.notEqual(played.rounds, next.rounds);
    let { state } = joinDuelRoom("p1", GAME_MODES.DUEL_BLITZ);
    state = applyServerEvent(state, {
      type: "pre_game",
      payload: { endsAt: 1000, settings: played },
    }).state;
    state = applyServerEvent(state, {
      type: "match_over",
      payload: { winnerRole: "p1", scores: { p1: 3, p2: 1 }, round: 1 },
    }).state;

    const hostChangesSetup = (inLobby: boolean) =>
      applyServerEvent(state, {
        type: "room_state",
        payload: {
          mode: GAME_MODES.ROYALE,
          phase: "GAME_OVER",
          settings: next,
          totalRounds: next.rounds ?? undefined,
          draw: false,
          players: [makePlayer({ inLobby })],
        },
      }).state;

    const watching = hostChangesSetup(false);
    assert.equal(watching.phase, "GAME_OVER");
    assert.equal(watching.mode, GAME_MODES.DUEL_BLITZ);
    assert.deepEqual(watching.matchSettings, played);
    assert.equal(watching.totalRounds, played.rounds);

    const back = hostChangesSetup(true);
    assert.equal(back.phase, "LOBBY");
    assert.equal(back.mode, GAME_MODES.ROYALE);
    assert.deepEqual(back.matchSettings, next);
    assert.equal(back.totalRounds, next.rounds);
  });

  it("has the Owlet cheer my Royale Finish and sulk at a rival's", () => {
    const { state } = joinDuelRoom("p1", GAME_MODES.ROYALE);
    const poseAfterFinishBy = (playerId: string) =>
      deriveRacePose({
        timeLeftMs: 10_000,
        battleLog: applyServerEvent(
          state,
          { type: "royale_submission", payload: { playerId, points: 10 } },
          { entryId: 500 }
        ).state.battleLog,
        now: 600,
        iFinished: false,
      });
    assert.equal(poseAfterFinishBy("sock-1"), "cheer");
    assert.equal(poseAfterFinishBy("sock-2"), "sulk");
  });

  it("hydrates Match state on sync_state and restores phase deadline on match_resumed", () => {
    let { state } = joinDuelRoom();
    state = applyServerEvent(state, {
      type: "sync_state",
      payload: {
        phase: "RACING",
        letters: ["C", "T"],
        paused: true,
        pausedRemainingMs: 12000,
        preEndsAt: null,
        pickEndsAt: null,
        roundEndsAt: null,
        resultEndsAt: null,
        rematch: null,
      },
    }).state;
    assert.equal(state.phase, "RACING");
    assert.equal(state.matchPaused, true);
    assert.equal(state.pausedRemainingMs, 12000);

    state = applyServerEvent(state, {
      type: "match_resumed",
      payload: { phase: "RACING", endsAt: 99000 },
    }).state;
    assert.equal(state.matchPaused, false);
    assert.equal(state.pausedRemainingMs, null);
    assert.equal(state.roundEndsAt, 99000);
  });

  it("logs another player's royale_submission without a word, and my own with it", () => {
    let { state } = joinDuelRoom("p1", GAME_MODES.ROYALE);
    state = {
      ...state,
      roomPlayers: [
        makePlayer(),
        makePlayer({ id: "sock-2", key: "k2", name: "Bob" }),
      ],
    };
    const theirs = applyServerEvent(state, {
      type: "royale_submission",
      payload: { playerId: "sock-2", points: 10 },
    });
    assert.deepEqual(theirs.effects, [{ type: "playSfx", sound: "rival" }]);
    const mine = applyServerEvent(theirs.state, {
      type: "royale_submission",
      payload: { playerId: "sock-1", points: 8, word: "scale" },
    });
    assert.deepEqual(mine.effects, [{ type: "playSfx", sound: "point" }]);
    state = mine.state;
    assert.deepEqual(
      state.battleLog.map((e) => e.text),
      ["Bob: Finished (+10)", "Alice: SCALE (+8)"]
    );
  });
});

describe("roomClient: outgoing player actions", () => {
  it("keeps state on leaveMatch during active Match but resets on leaveMatch in LOBBY", () => {
    let { state } = joinDuelRoom();
    state = applyServerEvent(state, {
      type: "round_start",
      payload: { letters: ["A", "B"], endsAt: 5000 },
    }).state;

    const duringRace = applyPlayerAction(state, { type: "leaveMatch" });
    assert.equal(duringRace.state.roomCode, "ABCD");
    assert.deepEqual(duringRace.effects, [
      { type: "clearSession" },
      { type: "emit", event: "leave_room", payload: { roomCode: "ABCD" } },
    ]);

    const inLobby = applyPlayerAction(joinDuelRoom().state, {
      type: "leaveMatch",
    });
    assert.equal(inLobby.state.roomCode, "");
    assert.deepEqual(inLobby.effects, [
      { type: "emit", event: "leave_room", payload: { roomCode: "ABCD" } },
      { type: "clearSession" },
    ]);
  });

  it("blocks submitLetter and submitWord while matchPaused and optimistically locks letter when active", () => {
    let { state } = joinDuelRoom();
    state = applyServerEvent(state, {
      type: "match_paused",
      payload: { remainingMs: 5000 },
    }).state;

    assert.deepEqual(
      applyPlayerAction(state, { type: "submitLetter", letter: "S" }).effects,
      []
    );
    assert.deepEqual(
      applyPlayerAction(state, { type: "submitWord", word: "star" }).effects,
      []
    );

    const active = applyServerEvent(state, {
      type: "match_resumed",
      payload: { phase: "PICKING", endsAt: 8000 },
    }).state;
    const picked = applyPlayerAction(active, {
      type: "submitLetter",
      letter: "S",
    });
    assert.equal(picked.state.lockedLetter, "S");
    assert.deepEqual(picked.effects, [
      {
        type: "emit",
        event: "submit_letter",
        payload: { roomCode: "ABCD", playerKey: "k1", letter: "S" },
      },
    ]);

    const submitted = applyPlayerAction(active, {
      type: "submitWord",
      word: "star",
    });
    assert.deepEqual(submitted.effects, [
      {
        type: "emit",
        event: "submit_word",
        payload: { roomCode: "ABCD", playerKey: "k1", word: "star" },
      },
      {
        type: "emit",
        event: "typing_stop",
        payload: { roomCode: "ABCD", playerKey: "k1" },
      },
    ]);
  });

  it("clears pendingMatch and emits decline_match on declineMatch", () => {
    let state = createInitialRoomState();
    state = applyServerEvent(state, {
      type: "match_found",
      payload: {
        matchId: "m-1",
        expiresAt: constants.MATCH_OFFER_WINDOW_MS,
        windowMs: constants.MATCH_OFFER_WINDOW_MS,
      },
    }).state;
    const declined = applyPlayerAction(state, { type: "declineMatch" });
    assert.equal(declined.state.pendingMatch, null);
    assert.deepEqual(declined.effects, [
      { type: "emit", event: "decline_match", payload: { matchId: "m-1" } },
    ]);
  });

  const nameCheck = { name: "Ada", allowed: true };
  const search = (state = createInitialRoomState()) =>
    applyPlayerAction(
      { ...state, nameCheck },
      { type: "joinQueue", playerName: "Ada" }
    ).state;
  const loseConnection = (state: GameState) =>
    applyServerEvent(state, { type: "disconnect" }).state;
  const connect = (state: GameState) =>
    applyServerEvent(state, { type: "connect", socketId: "sock-2" });
  const toasts = ({ effects }: ReturnType<typeof connect>) =>
    effects.flatMap((e) => (e.type === "toast" ? [e.message] : []));

  const getMatchOffer = (state: GameState) =>
    applyServerEvent(state, {
      type: "match_found",
      payload: {
        matchId: "m-1",
        expiresAt: constants.MATCH_OFFER_WINDOW_MS,
        windowMs: constants.MATCH_OFFER_WINDOW_MS,
      },
    }).state;
  const fallThrough = (state: GameState, searching: boolean) =>
    applyServerEvent(state, {
      type: "match_cancelled",
      payload: { reason: "What happened", searching },
    });

  it("is Searching after a Match Offer falls through only if the server says so", () => {
    const offered = getMatchOffer(search());
    assert.equal(offered.inQueue, false);
    for (const searching of [true, false]) {
      const after = fallThrough(offered, searching);
      assert.equal(after.state.pendingMatch, null);
      assert.equal(after.state.inQueue, searching);
      assert.deepEqual(toasts(after), ["What happened"]);
    }
  });

  it("does not go back to Searching if both players declined at once", () => {
    const declined = applyPlayerAction(getMatchOffer(search()), {
      type: "declineMatch",
    }).state;
    const after = fallThrough(declined, true);
    assert.equal(after.state.inQueue, false);
    assert.deepEqual(toasts(after), []);
  });

  it("clears the Match Offer when the connection is lost, and says so once back online", () => {
    const offline = loseConnection(getMatchOffer(search()));
    assert.equal(offline.pendingMatch, null);
    const back = connect(offline);
    assert.equal(back.state.inQueue, false);
    assert.deepEqual(toasts(back), [
      "You lost connection, so the Match Offer was cancelled.",
    ]);
    assert.deepEqual(toasts(connect(loseConnection(back.state))), []);
  });

  for (const type of [
    "room_created",
    "joined_room",
    "rejoined_room",
  ] as const) {
    it(`stops Searching on ${type}, and stays stopped after leaving`, () => {
      const inRoom = applyServerEvent(search(), {
        type,
        payload: { code: "ABCD", playerKey: "k1", mode: GAME_MODES.ROYALE },
      }).state;
      assert.equal(inRoom.inQueue, false);
      const left = applyPlayerAction(inRoom, { type: "leaveRoom" }).state;
      assert.equal(left.inQueue, false);
    });
  }

  it("keeps Searching when a Room can't be joined or Rejoined", () => {
    const notFound = applyServerEvent(search(), {
      type: "error_message",
      message: "Room not found!",
    }).state;
    assert.equal(notFound.inQueue, true);
    const notRejoined = applyServerEvent(search(), {
      type: "rejoin_failed",
    }).state;
    assert.equal(notRejoined.inQueue, true);
  });

  it("keeps a Match Offer when an old Room can't be Rejoined", () => {
    const offered = getMatchOffer(search());
    const notRejoined = applyServerEvent(offered, {
      type: "rejoin_failed",
    }).state;
    assert.deepEqual(notRejoined.pendingMatch, offered.pendingMatch);
  });

  it("stops Searching on Cancel", () => {
    const cancelled = applyPlayerAction(search(), { type: "leaveQueue" });
    assert.equal(cancelled.state.inQueue, false);
  });

  it("stops Searching when the connection is lost, and says so once back online", () => {
    const offline = loseConnection(search());
    assert.equal(offline.inQueue, false);

    const back = connect(offline);
    assert.equal(back.state.inQueue, false);
    assert.deepEqual(toasts(back), [
      "You lost connection, so your search ended.",
    ]);

    const backAgain = connect(loseConnection(back.state));
    assert.deepEqual(toasts(backAgain), []);
  });

  it("is Searching once online after pressing Quick Match while offline", () => {
    for (const offline of [
      createInitialRoomState(),
      loseConnection(search()),
    ]) {
      const online = connect(search(offline));
      assert.equal(online.state.inQueue, true);
      assert.deepEqual(toasts(online), []);
    }
  });
});

describe("roomClient: absorbed selectors", () => {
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
      isOpponentConnected({
        roomPlayers: [me, opp],
        playerKey: "k1",
        mySocketId: "sock-1",
      }),
      true
    );
    assert.equal(
      canRequestRematch(
        {
          isQuickMatch: true,
          matchForfeit: false,
          roomPlayers: [me, opp],
          playerKey: "k1",
          mySocketId: "sock-1",
        },
        false
      ),
      true
    );

    // Opponent clicked Leave at Match Over -> removed from roomPlayers
    assert.equal(
      isOpponentConnected({
        roomPlayers: [me],
        playerKey: "k1",
        mySocketId: "sock-1",
      }),
      false
    );
    assert.equal(
      canRequestRematch(
        {
          isQuickMatch: true,
          matchForfeit: false,
          roomPlayers: [me],
          playerKey: "k1",
          mySocketId: "sock-1",
        },
        false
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
          mySocketId: "sock-1",
        },
        true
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
          mySocketId: "sock-1",
        },
        false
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

describe("an impossible Letter Pair", () => {
  it("is shown while both players pick again, and forgotten at the next Pick", () => {
    const pick = (state: GameState, pair?: string[]) =>
      applyServerEvent(state, {
        type: "pick_start",
        payload: { endsAt: 1, ...(pair ? { impossiblePair: pair } : {}) },
      }).state;

    const retry = pick(joinDuelRoom().state, ["B", "Q"]);
    assert.equal(retry.phase, "PICKING");
    assert.deepEqual(retry.impossiblePair, ["B", "Q"]);
    assert.equal(pick(retry).impossiblePair, null);
  });
});
