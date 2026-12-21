const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, REJOIN_GRACE_MS } = require("../src/constants");
const { buildMatchSettings } = require("../src/matchSettings");
const { MATCH_MODES, MATCH_PHASES, createMatch, act } = require("../src/match");

const duelSettings = () => buildMatchSettings(MODES.DUEL);

const twoPlayers = () => [
  { key: "alice", name: "Alice" },
  { key: "bob", name: "Bob" },
];

function startDuelRace(letter1, letter2, settings = duelSettings()) {
  const { match: m0 } = createMatch(
    MATCH_MODES.DUEL,
    settings,
    twoPlayers(),
    0
  );
  const { match: mPick } = act(m0, { type: "Wake" }, settings.countdownMs);
  const { match: m1 } = act(
    mPick,
    { type: "Pick", playerKey: "alice", letter: letter1 },
    settings.countdownMs + 100
  );
  return act(
    m1,
    { type: "Pick", playerKey: "bob", letter: letter2 },
    settings.countdownMs + 200
  );
}

describe("Match (Duel)", () => {
  it("starts in Countdown and requests a wake at now + countdownMs", () => {
    const settings = duelSettings();
    const { match, effects } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      1000
    );

    assert.equal(match.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(effects.wakeAt, 4000);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "Countdown",
        payload: { endsAt: 4000, settings },
      },
    ]);
  });

  it("moves from Countdown to Pick when Wake arrives at the deadline, and ignores early Wake", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      1000
    );

    const early = act(m0, { type: "Wake" }, 3999);
    assert.equal(early.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(early.effects.messages, []);
    assert.equal(early.effects.wakeAt, 4000);

    const { match: m1, effects } = act(early.match, { type: "Wake" }, 4000);
    assert.equal(m1.phase, MATCH_PHASES.PICK);
    assert.equal(effects.wakeAt, 9000);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "Pick",
        payload: { endsAt: 9000 },
      },
    ]);
  });

  it("starts Race as soon as both players Pick an End Letter", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      0
    );
    const { match: mPick } = act(m0, { type: "Wake" }, 3000);

    const first = act(
      mPick,
      { type: "Pick", playerKey: "alice", letter: "s" },
      4000
    );
    assert.equal(first.match.phase, MATCH_PHASES.PICK);
    assert.deepEqual(first.effects.messages, []);
    assert.equal(first.effects.wakeAt, 8000);

    const second = act(
      first.match,
      { type: "Pick", playerKey: "bob", letter: "E" },
      5000
    );
    assert.equal(second.match.phase, MATCH_PHASES.RACE);
    assert.equal(second.effects.wakeAt, 25000);
    assert.deepEqual(second.effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["S", "E"], endsAt: 25000 },
      },
    ]);
  });

  it("auto-picks missing End Letters at Pick timeout while keeping chosen ones", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      0
    );
    const { match: mPick } = act(m0, { type: "Wake" }, 3000);
    const { match: mOnePicked } = act(
      mPick,
      { type: "Pick", playerKey: "alice", letter: "A" },
      4000
    );

    const { match: mRace, effects } = act(mOnePicked, { type: "Wake" }, 8000, {
      randomLetter: () => "Z",
    });

    assert.equal(mRace.phase, MATCH_PHASES.RACE);
    assert.equal(effects.wakeAt, 28000);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["A", "Z"], endsAt: 28000 },
      },
    ]);
  });

  it("ignores a Pick outside the Pick phase", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      0
    );

    const duringCountdown = act(
      m0,
      { type: "Pick", playerKey: "alice", letter: "A" },
      1000
    );
    assert.equal(duringCountdown.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(duringCountdown.effects.messages, []);
    assert.equal(duringCountdown.effects.wakeAt, 3000);

    // Moving to Pick and only bob picking must NOT start Race using alice's ignored Countdown pick
    const { match: mPick } = act(duringCountdown.match, { type: "Wake" }, 3000);
    const bobOnly = act(
      mPick,
      { type: "Pick", playerKey: "bob", letter: "B" },
      4000
    );
    assert.equal(bobOnly.match.phase, MATCH_PHASES.PICK);

    // Once in Race, another Pick is ignored
    const { match: mRace } = act(
      bobOnly.match,
      { type: "Pick", playerKey: "alice", letter: "C" },
      5000
    );
    const duringRace = act(
      mRace,
      { type: "Pick", playerKey: "alice", letter: "X" },
      6000
    );
    assert.equal(duringRace.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(duringRace.effects.messages, []);
    assert.equal(duringRace.effects.wakeAt, 25000);
  });

  it("rejects invalid Attempts (too short, not a word, wrong letters) and keeps Racing", () => {
    const { match: mRace, effects: raceEffects } = startDuelRace("S", "E");

    const tooShort = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    assert.equal(tooShort.match.phase, MATCH_PHASES.RACE);
    assert.equal(tooShort.effects.wakeAt, raceEffects.wakeAt);
    assert.deepEqual(tooShort.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: { playerKey: "alice", text: "sale", reason: "Min 5 chars" },
      },
    ]);

    const notAWord = act(
      tooShort.match,
      { type: "Attempt", playerKey: "bob", word: "szzzzze" },
      5000
    );
    assert.equal(notAWord.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(notAWord.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: { playerKey: "bob", text: "szzzzze", reason: "Not a word" },
      },
    ]);

    const wrongLetters = act(
      notAWord.match,
      { type: "Attempt", playerKey: "alice", word: "apple" },
      6000
    );
    assert.equal(wrongLetters.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(wrongLetters.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: { playerKey: "alice", text: "apple", reason: "Wrong letters" },
      },
    ]);
  });

  it("accepts a valid Answer with the Letter Pair in either order and awards +1 Score", () => {
    // Order 1: S -> E ("scale")
    const { match: mRace1 } = startDuelRace("S", "E");
    const won1 = act(
      mRace1,
      { type: "Attempt", playerKey: "alice", word: "SCALE" },
      5000
    );

    assert.equal(won1.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(won1.effects.wakeAt, 8000);
    assert.deepEqual(
      won1.match.players.map((p) => ({ key: p.key, score: p.score })),
      [
        { key: "alice", score: 1 },
        { key: "bob", score: 0 },
      ]
    );
    assert.deepEqual(won1.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          word: "scale",
          scores: { alice: 1, bob: 0 },
          endsAt: 8000,
        },
      },
    ]);

    // Order 2: E -> S ("eagles")
    const { match: mRace2 } = startDuelRace("S", "E");
    const won2 = act(
      mRace2,
      { type: "Attempt", playerKey: "bob", word: "eagles" },
      5000
    );

    assert.equal(won2.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.deepEqual(won2.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "bob",
          word: "eagles",
          scores: { alice: 0, bob: 1 },
          endsAt: 8000,
        },
      },
    ]);
  });

  it("awards the Round only to the first Answer and ignores later Attempts", () => {
    const { match: mRace } = startDuelRace("S", "E");
    const first = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    );
    const second = act(
      first.match,
      { type: "Attempt", playerKey: "bob", word: "eagles" },
      5010
    );

    assert.equal(second.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.deepEqual(second.effects.messages, []);
    assert.deepEqual(
      second.match.players.map((p) => ({ key: p.key, score: p.score })),
      [
        { key: "alice", score: 1 },
        { key: "bob", score: 0 },
      ]
    );
  });

  it("moves to Round Result with no winner when Race times out", () => {
    const { match: mRace, effects: raceEffects } = startDuelRace("S", "E");
    const timedOut = act(mRace, { type: "Wake" }, raceEffects.wakeAt);

    assert.equal(timedOut.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(timedOut.effects.wakeAt, raceEffects.wakeAt + 3000);
    assert.deepEqual(timedOut.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: null,
          word: null,
          scores: { alice: 0, bob: 0 },
          endsAt: raceEffects.wakeAt + 3000,
        },
      },
    ]);
  });

  it("moves from Round Result to the next Pick with fresh picks", () => {
    const { match: mRace } = startDuelRace("S", "E");
    const { match: mResult, effects: resEffects } = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    );

    const nextPick = act(mResult, { type: "Wake" }, resEffects.wakeAt);
    assert.equal(nextPick.match.phase, MATCH_PHASES.PICK);
    assert.equal(nextPick.effects.wakeAt, resEffects.wakeAt + 5000);
    assert.deepEqual(nextPick.effects.messages, [
      {
        to: "all",
        type: "Pick",
        payload: { endsAt: resEffects.wakeAt + 5000 },
      },
    ]);

    // Picking one letter should stay in Pick (previous Round's letters were cleared)
    const afterOne = act(
      nextPick.match,
      { type: "Pick", playerKey: "alice", letter: "M" },
      resEffects.wakeAt + 100
    );
    assert.equal(afterOne.match.phase, MATCH_PHASES.PICK);
  });

  it("ends the Match when a player reaches scoreToWin and clears wakeAt", () => {
    const settings = Object.freeze({ ...duelSettings(), scoreToWin: 2 });
    const { match: r1Race } = startDuelRace("S", "E", settings);

    // Round 1: alice scores 1
    const r1 = act(
      r1Race,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    );
    assert.equal(r1.match.phase, MATCH_PHASES.ROUND_RESULT);

    // Round 2: Pick -> Race -> alice scores 2 -> Match Over
    const r2Pick = act(r1.match, { type: "Wake" }, r1.effects.wakeAt);
    const p1 = act(
      r2Pick.match,
      { type: "Pick", playerKey: "alice", letter: "S" },
      9000
    );
    const r2Race = act(
      p1.match,
      { type: "Pick", playerKey: "bob", letter: "E" },
      9100
    );
    const over = act(
      r2Race.match,
      { type: "Attempt", playerKey: "alice", word: "stone" },
      10000
    );

    assert.equal(over.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.match.winner, "alice");
    assert.equal(over.match.winningWord, "stone");
    assert.equal(over.effects.wakeAt, null);
    assert.deepEqual(over.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "alice",
          winningWord: "stone",
          scores: { alice: 2, bob: 0 },
        },
      },
    ]);

    // Subsequent actions after Match Over are ignored
    const afterOver = act(over.match, { type: "Wake" }, 99999);
    assert.equal(afterOver.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(afterOver.effects.wakeAt, null);
    assert.deepEqual(afterOver.effects.messages, []);
  });

  it("forfeits the Match and awards the win to the opponent when a player Leaves in Countdown", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      1000
    );

    const { match: over, effects } = act(
      m0,
      { type: "Leave", playerKey: "alice" },
      1500
    );

    assert.equal(over.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.winner, "bob");
    assert.equal(over.winningWord, null);
    assert.equal(effects.wakeAt, null);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "bob",
          winningWord: null,
          scores: { alice: 0, bob: 0 },
          forfeit: true,
          forfeitedBy: "alice",
        },
      },
    ]);
  });

  it("forfeits the Match when a player Leaves in Pick", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      0
    );
    const { match: mPick } = act(m0, { type: "Wake" }, settings.countdownMs);

    const { match: over, effects } = act(
      mPick,
      { type: "Leave", playerKey: "bob" },
      settings.countdownMs + 500
    );

    assert.equal(over.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.winner, "alice");
    assert.equal(over.winningWord, null);
    assert.equal(effects.wakeAt, null);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "alice",
          winningWord: null,
          scores: { alice: 0, bob: 0 },
          forfeit: true,
          forfeitedBy: "bob",
        },
      },
    ]);
  });

  it("forfeits the Match when a player Leaves in Race, even if ahead on Score", () => {
    const { match: r1Race } = startDuelRace("S", "E");
    const { match: r1Result, effects: r1Effects } = act(
      r1Race,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    );
    const { match: r2Pick } = act(r1Result, { type: "Wake" }, r1Effects.wakeAt);
    const { match: r2Picked } = act(
      r2Pick,
      { type: "Pick", playerKey: "alice", letter: "S" },
      r1Effects.wakeAt + 100
    );
    const { match: r2Race } = act(
      r2Picked,
      { type: "Pick", playerKey: "bob", letter: "E" },
      r1Effects.wakeAt + 200
    );

    // Alice is ahead 1-0, but Leaves -> Bob wins by Forfeit
    const { match: over, effects } = act(
      r2Race,
      { type: "Leave", playerKey: "alice" },
      r1Effects.wakeAt + 500
    );

    assert.equal(over.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.winner, "bob");
    assert.equal(over.winningWord, null);
    assert.equal(effects.wakeAt, null);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "bob",
          winningWord: null,
          scores: { alice: 1, bob: 0 },
          forfeit: true,
          forfeitedBy: "alice",
        },
      },
    ]);
  });

  it("forfeits the Match when a player Leaves in Round Result", () => {
    const { match: mRace } = startDuelRace("S", "E");
    const { match: mResult } = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    );

    const { match: over, effects } = act(
      mResult,
      { type: "Leave", playerKey: "bob" },
      5500
    );

    assert.equal(over.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.winner, "alice");
    assert.equal(over.winningWord, null);
    assert.equal(effects.wakeAt, null);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "alice",
          winningWord: null,
          scores: { alice: 1, bob: 0 },
          forfeit: true,
          forfeitedBy: "bob",
        },
      },
    ]);
  });

  it("ignores unknown players on Leave and ignores all actions after Match Over", () => {
    const { match: mRace, effects: raceEffects } = startDuelRace("S", "E");

    const unknown = act(
      mRace,
      { type: "Leave", playerKey: "stranger" },
      5000
    );
    assert.equal(unknown.match.phase, MATCH_PHASES.RACE);
    assert.equal(unknown.effects.wakeAt, raceEffects.wakeAt);
    assert.deepEqual(unknown.effects.messages, []);

    const { match: over } = act(
      unknown.match,
      { type: "Leave", playerKey: "alice" },
      5100
    );

    for (const action of [
      { type: "Wake" },
      { type: "Pick", playerKey: "bob", letter: "A" },
      { type: "Attempt", playerKey: "bob", word: "scale" },
      { type: "Leave", playerKey: "bob" },
    ]) {
      const res = act(over, action, 99999);
      assert.equal(res.match.phase, MATCH_PHASES.MATCH_OVER);
      assert.equal(res.match.winner, "bob");
      assert.equal(res.effects.wakeAt, null);
      assert.deepEqual(res.effects.messages, []);
    }
  });

  it("pauses Countdown on Drop, tells the opponent, and sets wakeAt to the grace deadline", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      1000
    );

    // Countdown ends at 4000; Alice drops at 2200 (1800 ms left)
    const dropped = act(m0, { type: "Drop", playerKey: "alice" }, 2200);

    assert.equal(dropped.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(dropped.effects.wakeAt, 2200 + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "bob",
        type: "Paused",
        payload: {
          playerKey: "alice",
          graceEndsAt: 2200 + REJOIN_GRACE_MS,
          remainingMs: 1800,
        },
      },
    ]);

    // Wake at the original Countdown deadline (4000) does not advance the paused phase
    const atOldDeadline = act(dropped.match, { type: "Wake" }, 4000);
    assert.equal(atOldDeadline.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(atOldDeadline.effects.messages, []);
    assert.equal(atOldDeadline.effects.wakeAt, 2200 + REJOIN_GRACE_MS);
  });

  it("resumes Countdown with the exact remaining time on Rejoin within the grace and tells both players", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      1000
    );

    // Countdown ends at 4000; Alice drops at 2200 (1800 ms remaining)
    const dropped = act(m0, { type: "Drop", playerKey: "alice" }, 2200);

    // Alice rejoins at 10000 (well past original 4000, within 17200 grace)
    const rejoined = act(
      dropped.match,
      { type: "Rejoin", playerKey: "alice" },
      10000
    );

    assert.equal(rejoined.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(rejoined.effects.wakeAt, 11800);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "alice",
          phase: MATCH_PHASES.COUNTDOWN,
          endsAt: 11800,
        },
      },
    ]);

    // 1 ms before resumed deadline -> still Countdown
    const before = act(rejoined.match, { type: "Wake" }, 11799);
    assert.equal(before.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(before.effects.messages, []);
    assert.equal(before.effects.wakeAt, 11800);

    // At exact resumed deadline -> moves to Pick
    const atResumed = act(before.match, { type: "Wake" }, 11800);
    assert.equal(atResumed.match.phase, MATCH_PHASES.PICK);
    assert.equal(atResumed.effects.wakeAt, 11800 + settings.pickMs);
  });

  it("pauses Pick on Drop, ignores Pick while paused, and resumes with exact remaining time on Rejoin", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      0
    );
    const { match: mPick } = act(m0, { type: "Wake" }, 3000); // Pick ends at 8000
    const { match: mOnePicked } = act(
      mPick,
      { type: "Pick", playerKey: "alice", letter: "S" },
      4000
    );

    // Bob drops at 5250 (2750 ms remaining in Pick)
    const dropped = act(mOnePicked, { type: "Drop", playerKey: "bob" }, 5250);
    assert.equal(dropped.match.phase, MATCH_PHASES.PICK);
    assert.equal(dropped.effects.wakeAt, 5250 + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "alice",
        type: "Paused",
        payload: {
          playerKey: "bob",
          graceEndsAt: 5250 + REJOIN_GRACE_MS,
          remainingMs: 2750,
        },
      },
    ]);

    // Pick while paused is ignored
    const pickWhilePaused = act(
      dropped.match,
      { type: "Pick", playerKey: "bob", letter: "E" },
      6000
    );
    assert.equal(pickWhilePaused.match.phase, MATCH_PHASES.PICK);
    assert.deepEqual(pickWhilePaused.effects.messages, []);
    assert.equal(pickWhilePaused.effects.wakeAt, 5250 + REJOIN_GRACE_MS);

    // Bob rejoins at 12000 -> Pick resumes with 2750 ms left (endsAt = 14750)
    const rejoined = act(
      pickWhilePaused.match,
      { type: "Rejoin", playerKey: "bob" },
      12000
    );
    assert.equal(rejoined.match.phase, MATCH_PHASES.PICK);
    assert.equal(rejoined.effects.wakeAt, 14750);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "bob",
          phase: MATCH_PHASES.PICK,
          endsAt: 14750,
        },
      },
    ]);

    // Auto-pick fires at exact resumed deadline (14750) and preserves Alice's pre-Drop pick "S"
    const timedOut = act(rejoined.match, { type: "Wake" }, 14750, {
      randomLetter: () => "E",
    });
    assert.equal(timedOut.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(timedOut.effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["S", "E"], endsAt: 14750 + settings.raceMs },
      },
    ]);
  });

  it("pauses Race on Drop, ignores Attempts while paused, and resumes with exact remaining time on Rejoin", () => {
    const { match: mRace, effects: raceEffects } = startDuelRace("S", "E");
    const raceEndsAt = raceEffects.wakeAt; // 23200

    // Alice drops at 10000 (13200 ms remaining in Race)
    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, 10000);
    assert.equal(dropped.match.phase, MATCH_PHASES.RACE);
    assert.equal(dropped.effects.wakeAt, 10000 + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "bob",
        type: "Paused",
        payload: {
          playerKey: "alice",
          graceEndsAt: 10000 + REJOIN_GRACE_MS,
          remainingMs: raceEndsAt - 10000,
        },
      },
    ]);

    // Attempt while paused is ignored (neither scores nor fails)
    const attemptWhilePaused = act(
      dropped.match,
      { type: "Attempt", playerKey: "bob", word: "scale" },
      11000
    );
    assert.equal(attemptWhilePaused.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(attemptWhilePaused.effects.messages, []);
    assert.equal(attemptWhilePaused.effects.wakeAt, 10000 + REJOIN_GRACE_MS);

    // Alice rejoins at 20000 -> Race resumes with exact 13200 ms left (endsAt = 33200)
    const rejoined = act(
      attemptWhilePaused.match,
      { type: "Rejoin", playerKey: "alice" },
      20000
    );
    assert.equal(rejoined.match.phase, MATCH_PHASES.RACE);
    assert.equal(rejoined.effects.wakeAt, 33200);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "alice",
          phase: MATCH_PHASES.RACE,
          endsAt: 33200,
        },
      },
    ]);

    // After resume, valid Answer works against the preserved Letter Pair
    const answered = act(
      rejoined.match,
      { type: "Attempt", playerKey: "bob", word: "scale" },
      21000
    );
    assert.equal(answered.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(answered.effects.messages[0].payload.winnerKey, "bob");
  });

  it("pauses Round Result on Drop and resumes with exact remaining time on Rejoin", () => {
    const settings = duelSettings();
    const { match: mRace } = startDuelRace("S", "E", settings);
    const { match: mResult } = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    ); // Round Result ends at 8000

    // Bob drops at 6100 (1900 ms remaining)
    const dropped = act(mResult, { type: "Drop", playerKey: "bob" }, 6100);
    assert.equal(dropped.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(dropped.effects.wakeAt, 6100 + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "alice",
        type: "Paused",
        payload: {
          playerKey: "bob",
          graceEndsAt: 6100 + REJOIN_GRACE_MS,
          remainingMs: 1900,
        },
      },
    ]);

    // Bob rejoins at 15000 -> Round Result resumes with 1900 ms left (endsAt = 16900)
    const rejoined = act(
      dropped.match,
      { type: "Rejoin", playerKey: "bob" },
      15000
    );
    assert.equal(rejoined.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(rejoined.effects.wakeAt, 16900);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "bob",
          phase: MATCH_PHASES.ROUND_RESULT,
          endsAt: 16900,
        },
      },
    ]);

    // Wake at exact resumed deadline advances to Pick
    const nextPick = act(rejoined.match, { type: "Wake" }, 16900);
    assert.equal(nextPick.match.phase, MATCH_PHASES.PICK);
    assert.equal(nextPick.effects.wakeAt, 16900 + settings.pickMs);
  });

  it("forfeits the dropped player when the 15 s grace expires without pausing the grace", () => {
    const { match: mRace } = startDuelRace("S", "E");
    const dropAt = 6000;
    const graceDeadline = dropAt + REJOIN_GRACE_MS;

    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, dropAt);
    assert.equal(dropped.effects.wakeAt, graceDeadline);

    // 1 ms before grace expires -> still paused, no forfeit yet
    const beforeExpiry = act(
      dropped.match,
      { type: "Wake" },
      graceDeadline - 1
    );
    assert.equal(beforeExpiry.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(beforeExpiry.effects.messages, []);
    assert.equal(beforeExpiry.effects.wakeAt, graceDeadline);

    // At exact grace deadline -> dropped player forfeits, opponent wins Match Over
    const expired = act(beforeExpiry.match, { type: "Wake" }, graceDeadline);
    assert.equal(expired.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(expired.match.winner, "bob");
    assert.equal(expired.match.winningWord, null);
    assert.equal(expired.effects.wakeAt, null);
    assert.deepEqual(expired.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "bob",
          winningWord: null,
          scores: { alice: 0, bob: 0 },
          forfeit: true,
          forfeitedBy: "alice",
        },
      },
    ]);

    // Late Rejoin after Match Over is ignored
    const lateRejoin = act(
      expired.match,
      { type: "Rejoin", playerKey: "alice" },
      graceDeadline + 500
    );
    assert.equal(lateRejoin.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.deepEqual(lateRejoin.effects.messages, []);
    assert.equal(lateRejoin.effects.wakeAt, null);
  });

  it("forfeits the waiting player when they Leave while paused for a dropped opponent", () => {
    const { match: mRace } = startDuelRace("S", "E");
    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, 6000);

    // Waiting player (Bob) presses Leave while Alice is reconnecting -> Bob forfeits, Alice wins
    const left = act(dropped.match, { type: "Leave", playerKey: "bob" }, 8000);
    assert.equal(left.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(left.match.winner, "alice");
    assert.equal(left.match.winningWord, null);
    assert.equal(left.effects.wakeAt, null);
    assert.deepEqual(left.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "alice",
          winningWord: null,
          scores: { alice: 0, bob: 0 },
          forfeit: true,
          forfeitedBy: "bob",
        },
      },
    ]);

    // Original grace Wake no longer fires anything
    const afterGrace = act(
      left.match,
      { type: "Wake" },
      6000 + REJOIN_GRACE_MS + 1000
    );
    assert.equal(afterGrace.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(afterGrace.effects.wakeAt, null);
    assert.deepEqual(afterGrace.effects.messages, []);
  });

  it("ignores duplicate Drop for an already-dropped player and preserves their original grace deadline", () => {
    const { match: mRace } = startDuelRace("S", "E");
    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, 6000);
    const duplicate = act(
      dropped.match,
      { type: "Drop", playerKey: "alice" },
      10000
    );

    assert.equal(duplicate.effects.wakeAt, 6000 + REJOIN_GRACE_MS);
    assert.deepEqual(duplicate.effects.messages, []);
  });
});
