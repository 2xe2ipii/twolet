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

const royaleSettings = (overrides = {}) =>
  buildMatchSettings(MODES.ROYALE, overrides);

const threePlayers = () => [
  { key: "alice", name: "Alice" },
  { key: "bob", name: "Bob" },
  { key: "cara", name: "Cara" },
];

function makeLetters(seq) {
  let i = 0;
  return () => seq[i++ % seq.length];
}

function startRoyaleRace(
  letter1,
  letter2,
  players = threePlayers(),
  settings = royaleSettings({ rounds: 3 })
) {
  const { match: m0 } = createMatch(MATCH_MODES.ROYALE, settings, players, 0);
  return act(m0, { type: "Wake" }, settings.countdownMs, {
    randomLetter: makeLetters([letter1, letter2]),
  });
}

describe("Match (Royale)", () => {
  it("moves from Countdown straight to Race with a random Letter Pair (no Pick)", () => {
    const settings = royaleSettings({ rounds: 3 });
    const { match: m0, effects: e0 } = createMatch(
      MATCH_MODES.ROYALE,
      settings,
      threePlayers(),
      1000
    );

    assert.equal(m0.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(e0.wakeAt, 4000);
    assert.deepEqual(e0.messages, [
      {
        to: "all",
        type: "Countdown",
        payload: { endsAt: 4000, settings },
      },
    ]);

    const { match: mRace, effects: eRace } = act(m0, { type: "Wake" }, 4000, {
      randomLetter: makeLetters(["S", "E"]),
    });

    assert.equal(mRace.phase, MATCH_PHASES.RACE);
    assert.equal(eRace.wakeAt, 24000);
    assert.deepEqual(eRace.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["S", "E"], endsAt: 24000, round: 1 },
      },
    ]);
  });

  it("awards Points by Finish order from pointsTable, then pointsAfterTable, and sends invalid Attempts only to the player", () => {
    const players = [
      { key: "p1", name: "P1" },
      { key: "p2", name: "P2" },
      { key: "p3", name: "P3" },
      { key: "p4", name: "P4" },
      { key: "p5", name: "P5" },
      { key: "p6", name: "P6" },
      { key: "p7", name: "P7" },
      { key: "p8", name: "P8" },
    ];
    let { match } = startRoyaleRace("S", "E", players);

    // Invalid attempt (3 chars < 4) goes only to submitting player
    const failed = act(
      match,
      { type: "Attempt", playerKey: "p1", word: "see" },
      4000
    );
    assert.equal(failed.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(failed.effects.messages, [
      {
        to: "p1",
        type: "AttemptFailed",
        payload: { playerKey: "p1", text: "see", reason: "Min 4 chars" },
      },
    ]);
    match = failed.match;

    const finishes = [
      { key: "p1", word: "sale", expectedPoints: 10, expectedRank: 1 },
      { key: "p2", word: "same", expectedPoints: 8, expectedRank: 2 },
      { key: "p3", word: "safe", expectedPoints: 6, expectedRank: 3 },
      { key: "p4", word: "save", expectedPoints: 4, expectedRank: 4 },
      { key: "p5", word: "sore", expectedPoints: 2, expectedRank: 5 },
      { key: "p6", word: "some", expectedPoints: 1, expectedRank: 6 },
      { key: "p7", word: "ears", expectedPoints: 1, expectedRank: 7 },
    ];

    for (const f of finishes) {
      const res = act(
        match,
        { type: "Attempt", playerKey: f.key, word: f.word },
        5000 + f.expectedRank * 100
      );
      assert.equal(res.match.phase, MATCH_PHASES.RACE);
      assert.deepEqual(res.effects.messages, [
        {
          to: "all",
          type: "Finish",
          payload: {
            playerKey: f.key,
            points: f.expectedPoints,
            rank: f.expectedRank,
            word: f.word,
          },
        },
      ]);
      match = res.match;
    }

    assert.deepEqual(
      match.players.map((p) => ({
        key: p.key,
        score: p.score,
        roundPoints: p.roundPoints,
        finishedRound: p.finishedRound,
      })),
      [
        { key: "p1", score: 10, roundPoints: 10, finishedRound: true },
        { key: "p2", score: 8, roundPoints: 8, finishedRound: true },
        { key: "p3", score: 6, roundPoints: 6, finishedRound: true },
        { key: "p4", score: 4, roundPoints: 4, finishedRound: true },
        { key: "p5", score: 2, roundPoints: 2, finishedRound: true },
        { key: "p6", score: 1, roundPoints: 1, finishedRound: true },
        { key: "p7", score: 1, roundPoints: 1, finishedRound: true },
        { key: "p8", score: 0, roundPoints: 0, finishedRound: false },
      ]
    );
  });

  it("allows only one Finish per player per Round", () => {
    const { match: mRace } = startRoyaleRace("S", "E");
    const first = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const repeat = act(
      first.match,
      { type: "Attempt", playerKey: "alice", word: "same" },
      4500
    );

    assert.equal(repeat.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(repeat.effects.messages, []);

    // Bob's Finish should still be rank 2 (8 points), not rank 3
    const bob = act(
      repeat.match,
      { type: "Attempt", playerKey: "bob", word: "safe" },
      5000
    );
    assert.deepEqual(bob.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: { playerKey: "bob", points: 8, rank: 2, word: "safe" },
      },
    ]);
  });

  it("ends the Round early once every connected player has Finished, and advances to the next Race after Round Result", () => {
    const { match: mRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 3 })
    );

    const f1 = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const f2 = act(
      f1.match,
      { type: "Attempt", playerKey: "bob", word: "same" },
      4500
    );
    assert.equal(f2.match.phase, MATCH_PHASES.RACE);

    const f3 = act(
      f2.match,
      { type: "Attempt", playerKey: "cara", word: "safe" },
      5000
    );

    assert.equal(f3.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(f3.effects.wakeAt, 12000); // 5000 + 7000 roundResultMs
    assert.deepEqual(f3.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: { playerKey: "cara", points: 6, rank: 3, word: "safe" },
      },
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          winnerName: "Alice",
          word: "sale",
          endsAt: 12000,
          round: 1,
        },
      },
    ]);

    // Wake after Round Result starts Round 2 with a fresh Letter Pair
    const nextRace = act(f3.match, { type: "Wake" }, 12000, {
      randomLetter: makeLetters(["C", "T"]),
    });
    assert.equal(nextRace.match.phase, MATCH_PHASES.RACE);
    assert.equal(nextRace.effects.wakeAt, 32000);
    assert.deepEqual(nextRace.effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["C", "T"], endsAt: 32000, round: 2 },
      },
    ]);

    // Players can Finish again in Round 2 (previous Round's finishes were cleared)
    const r2Finish = act(
      nextRace.match,
      { type: "Attempt", playerKey: "alice", word: "coat" },
      13000
    );
    assert.deepEqual(r2Finish.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: { playerKey: "alice", points: 10, rank: 1, word: "coat" },
      },
    ]);
  });

  it("moves to Round Result on Race timeout when not everyone finishes", () => {
    const { match: mRace, effects: eRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 3 })
    );

    const timedOut = act(mRace, { type: "Wake" }, eRace.wakeAt);
    assert.equal(timedOut.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(timedOut.effects.wakeAt, eRace.wakeAt + 7000);
    assert.deepEqual(timedOut.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: null,
          winnerName: null,
          word: null,
          endsAt: eRace.wakeAt + 7000,
          round: 1,
        },
      },
    ]);
  });

  it("goes straight to Match Over with the sorted leaderboard on the last Round", () => {
    const { match: r1Race } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 2 })
    );

    // Round 1: Bob wins (10), Alice 2nd (8), Cara doesn't finish -> timeout
    const r1b = act(
      r1Race,
      { type: "Attempt", playerKey: "bob", word: "sale" },
      4000
    );
    const r1a = act(
      r1b.match,
      { type: "Attempt", playerKey: "alice", word: "same" },
      4500
    );
    const r1Res = act(r1a.match, { type: "Wake" }, r1a.effects.wakeAt);
    assert.equal(r1Res.match.phase, MATCH_PHASES.ROUND_RESULT);

    // Round 2 (last Round): Alice wins (10 -> 18), Cara 2nd (8 -> 8), Bob 3rd (6 -> 16) -> early end straight to Match Over
    const r2Race = act(r1Res.match, { type: "Wake" }, r1Res.effects.wakeAt, {
      randomLetter: makeLetters(["C", "T"]),
    });
    const r2a = act(
      r2Race.match,
      { type: "Attempt", playerKey: "alice", word: "coat" },
      31000
    );
    const r2c = act(
      r2a.match,
      { type: "Attempt", playerKey: "cara", word: "cast" },
      31500
    );
    const over = act(
      r2c.match,
      { type: "Attempt", playerKey: "bob", word: "cart" },
      32000
    );

    assert.equal(over.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.effects.wakeAt, null);
    assert.deepEqual(over.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: { playerKey: "bob", points: 6, rank: 3, word: "cart" },
      },
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "alice", name: "Alice", score: 18 },
            { playerKey: "bob", name: "Bob", score: 16 },
            { playerKey: "cara", name: "Cara", score: 8 },
          ],
        },
      },
    ]);

    // Also works when the last Round ends by Race timeout
    const { match: oneRoundRace, effects: e1 } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 1 })
    );
    const timeoutOver = act(oneRoundRace, { type: "Wake" }, e1.wakeAt);
    assert.equal(timeoutOver.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(timeoutOver.effects.wakeAt, null);
    assert.equal(timeoutOver.effects.messages[0].type, "MatchOver");
  });

  it("keeps Score, Finishes, and Round winner name across Rejoin for both winner and viewer", () => {
    const { match: r1Race } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 2 })
    );

    // Alice finishes 1st (+10), then drops and rejoins during the same Race
    const aFinish = act(
      r1Race,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const aDrop = act(
      aFinish.match,
      { type: "Drop", playerKey: "alice" },
      4500
    );
    const aRejoin = act(
      aDrop.match,
      { type: "Rejoin", playerKey: "alice" },
      5000
    );

    assert.deepEqual(aRejoin.effects.messages, [
      {
        to: "alice",
        type: "Race",
        payload: { letterPair: ["S", "E"], endsAt: 23000, round: 1 },
      },
    ]);

    // Alice's Finish was preserved: she cannot Finish a second time in Round 1
    const aRepeat = act(
      aRejoin.match,
      { type: "Attempt", playerKey: "alice", word: "same" },
      5500
    );
    assert.deepEqual(aRepeat.effects.messages, []);

    // Bob finishes 2nd (+8); Cara drops -> remaining connected players (Alice, Bob) have all finished?
    // Wait: let's have Bob finish, then Round times out (or Cara finishes) -> Round Result shows winnerName "Alice"
    const bFinish = act(
      aRepeat.match,
      { type: "Attempt", playerKey: "bob", word: "same" },
      6000
    );
    const r1Res = act(bFinish.match, { type: "Wake" }, bFinish.effects.wakeAt);
    assert.equal(r1Res.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.deepEqual(r1Res.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          winnerName: "Alice",
          word: "sale",
          endsAt: bFinish.effects.wakeAt + 7000,
          round: 1,
        },
      },
    ]);

    // Viewer (Bob) drops and rejoins during Round Result -> still sees winnerName "Alice"
    const bDrop = act(
      r1Res.match,
      { type: "Drop", playerKey: "bob" },
      bFinish.effects.wakeAt + 1000
    );
    const bRejoin = act(
      bDrop.match,
      { type: "Rejoin", playerKey: "bob" },
      bFinish.effects.wakeAt + 2000
    );
    assert.deepEqual(bRejoin.effects.messages, [
      {
        to: "bob",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          winnerName: "Alice",
          word: "sale",
          endsAt: bFinish.effects.wakeAt + 7000,
          round: 1,
        },
      },
    ]);

    // Winner (Alice) also drops and rejoins during Round Result -> still sees winnerName "Alice"
    const aDropRes = act(
      bRejoin.match,
      { type: "Drop", playerKey: "alice" },
      bFinish.effects.wakeAt + 3000
    );
    const aRejoinRes = act(
      aDropRes.match,
      { type: "Rejoin", playerKey: "alice" },
      bFinish.effects.wakeAt + 4000
    );
    assert.deepEqual(aRejoinRes.effects.messages, [
      {
        to: "alice",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          winnerName: "Alice",
          word: "sale",
          endsAt: bFinish.effects.wakeAt + 7000,
          round: 1,
        },
      },
    ]);

    // Scores preserved into Round 2 and final Match Over leaderboard
    const r2Race = act(
      aRejoinRes.match,
      { type: "Wake" },
      aRejoinRes.effects.wakeAt,
      { randomLetter: makeLetters(["C", "T"]) }
    );
    const over = act(r2Race.match, { type: "Wake" }, r2Race.effects.wakeAt);
    assert.deepEqual(over.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "alice", name: "Alice", score: 10 },
            { playerKey: "bob", name: "Bob", score: 8 },
            { playerKey: "cara", name: "Cara", score: 0 },
          ],
        },
      },
    ]);
  });

  it("updates a player's name via SetName so RoundResult and MatchOver reflect it", () => {
    const { match: mRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 1 })
    );

    const renamed = act(
      mRace,
      { type: "SetName", playerKey: "alice", name: "Alicia" },
      3500
    );
    const f1 = act(
      renamed.match,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const over = act(f1.match, { type: "Wake" }, f1.effects.wakeAt);

    assert.equal(over.effects.messages[0].payload.leaderboard[0].name, "Alicia");
  });

  it("does not pause on Drop, schedules wake at the grace deadline, and ignores Attempts while dropped", () => {
    const settings = royaleSettings({ rounds: 3 });
    const { match: mRace, effects: eRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
    );
    // Race started at t = 3000, ends at t = 23000
    assert.equal(eRace.wakeAt, 23000);

    // Alice drops at t = 5000 -> grace expires at 5000 + 15000 = 20000 (< 23000)
    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, 5000);
    assert.equal(dropped.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(dropped.effects.messages, []);
    assert.equal(dropped.effects.wakeAt, 5000 + REJOIN_GRACE_MS);

    // Alice cannot Finish while dropped
    const blockedAttempt = act(
      dropped.match,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      6000
    );
    assert.equal(blockedAttempt.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(blockedAttempt.effects.messages, []);
    assert.equal(blockedAttempt.effects.wakeAt, 5000 + REJOIN_GRACE_MS);

    // Other players can still Finish and the Match keeps running (not paused)
    const bobFinish = act(
      blockedAttempt.match,
      { type: "Attempt", playerKey: "bob", word: "sale" },
      7000
    );
    assert.equal(bobFinish.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(bobFinish.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: { playerKey: "bob", points: 10, rank: 1, word: "sale" },
      },
    ]);
    // wakeAt must still be Alice's earlier grace deadline (20000), not pushed back to 23000
    assert.equal(bobFinish.effects.wakeAt, 5000 + REJOIN_GRACE_MS);
  });

  it("forfeits a dropped player when their grace expires, keeps their Score on the leaderboard, and blocks Rejoin", () => {
    const settings = royaleSettings({ rounds: 1 });
    const { match: mRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
    );
    // Race ends at 23000. Alice finishes (+10) at 4000, then drops at 5000 (grace -> 20000).
    const aFinish = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const aDrop = act(
      aFinish.match,
      { type: "Drop", playerKey: "alice" },
      5000
    );
    assert.equal(aDrop.effects.wakeAt, 20000);

    // Early Wake at 19999 does nothing
    const earlyWake = act(aDrop.match, { type: "Wake" }, 19999);
    assert.equal(earlyWake.match.phase, MATCH_PHASES.RACE);
    assert.equal(earlyWake.effects.wakeAt, 20000);

    // Wake at 20000 expires Alice's grace -> Alice forfeits, Match continues (2 players left: bob & cara), wakeAt returns to 23000
    const expired = act(earlyWake.match, { type: "Wake" }, 20000);
    assert.equal(expired.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(expired.effects.messages, []);
    assert.equal(expired.effects.wakeAt, 23000);

    // Forfeited Alice cannot Rejoin
    const lateRejoin = act(
      expired.match,
      { type: "Rejoin", playerKey: "alice" },
      20500
    );
    assert.deepEqual(lateRejoin.effects.messages, []);
    assert.equal(lateRejoin.effects.wakeAt, 23000);

    // Race ends at 23000 -> Match Over (1 Round) includes Alice's Score of 10 on the leaderboard
    const over = act(lateRejoin.match, { type: "Wake" }, 23000);
    assert.equal(over.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.effects.wakeAt, null);
    assert.deepEqual(over.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "alice", name: "Alice", score: 10 },
            { playerKey: "bob", name: "Bob", score: 0 },
            { playerKey: "cara", name: "Cara", score: 0 },
          ],
        },
      },
    ]);
  });

  it("forfeits a Royale player on Leave while the Match carries on, keeping their Score on the leaderboard", () => {
    const settings = royaleSettings({ rounds: 2 });
    const { match: mRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
    );

    // Alice finishes (+10), then Leaves -> Match carries on for Bob & Cara; Alice gets MatchOver with leaderboard
    const aFinish = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const left = act(
      aFinish.match,
      { type: "Leave", playerKey: "alice" },
      5000
    );
    assert.equal(left.match.phase, MATCH_PHASES.RACE);
    assert.equal(left.effects.wakeAt, 23000);
    assert.deepEqual(left.effects.messages, [
      {
        to: "alice",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "alice", name: "Alice", score: 10 },
            { playerKey: "bob", name: "Bob", score: 0 },
            { playerKey: "cara", name: "Cara", score: 0 },
          ],
          forfeit: true,
        },
      },
    ]);

    // Alice cannot Rejoin or Attempt after leaving
    const rejoin = act(left.match, { type: "Rejoin", playerKey: "alice" }, 5500);
    assert.deepEqual(rejoin.effects.messages, []);
    const attempt = act(
      rejoin.match,
      { type: "Attempt", playerKey: "alice", word: "same" },
      5600
    );
    assert.deepEqual(attempt.effects.messages, []);
  });

  it("ends the Round early ignoring Forfeited and dropped players, including when Drop or Leave leaves everyone else Finished", () => {
    const fourPlayers = [
      { key: "alice", name: "Alice" },
      { key: "bob", name: "Bob" },
      { key: "cara", name: "Cara" },
      { key: "dan", name: "Dan" },
    ];
    const settings = royaleSettings({ rounds: 3 });

    // Case 1: Alice & Bob finish, Cara Leaves (forfeited), Dan Drops -> all remaining connected players (Alice, Bob) have finished -> Round ends early
    const { match: m1 } = startRoyaleRace("S", "E", fourPlayers, settings);
    const a1 = act(m1, { type: "Attempt", playerKey: "alice", word: "sale" }, 4000);
    const b1 = act(a1.match, { type: "Attempt", playerKey: "bob", word: "same" }, 4500);
    const cLeft = act(b1.match, { type: "Leave", playerKey: "cara" }, 5000);
    assert.equal(cLeft.match.phase, MATCH_PHASES.RACE); // Dan still connected & unfinished

    const dDrop = act(cLeft.match, { type: "Drop", playerKey: "dan" }, 6000);
    assert.equal(dDrop.match.phase, MATCH_PHASES.ROUND_RESULT);
    // RoundResult ends at 6000 + 7000 = 13000 (< Dan's grace at 6000 + 15000 = 21000)
    assert.equal(dDrop.effects.wakeAt, 13000);
    assert.deepEqual(dDrop.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          winnerName: "Alice",
          word: "sale",
          endsAt: 13000,
          round: 1,
        },
      },
    ]);

    // Case 2: Alice & Bob finish, Cara Leaves (still 2 left: Alice & Bob) -> Round ends early on Leave
    const { match: m2 } = startRoyaleRace("S", "E", threePlayers(), settings);
    const a2 = act(m2, { type: "Attempt", playerKey: "alice", word: "sale" }, 4000);
    const b2 = act(a2.match, { type: "Attempt", playerKey: "bob", word: "same" }, 4500);
    const cLeave = act(b2.match, { type: "Leave", playerKey: "cara" }, 5000);
    assert.equal(cLeave.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(cLeave.effects.wakeAt, 12000);
    assert.equal(cLeave.effects.messages[0].type, "MatchOver");
    assert.equal(cLeave.effects.messages[0].to, "cara");
    assert.equal(cLeave.effects.messages[1].type, "RoundResult");
    assert.equal(cLeave.effects.messages[1].to, "all");
  });

  it("goes to Match Over when at most one player remains, waiting out any active grace before deciding", () => {
    const settings = royaleSettings({ rounds: 3 });

    // Scenario A: 3 players -> Alice scores 10 and Leaves (carries on) -> Bob Leaves -> Match Over with Scores as they stand
    const { match: m1 } = startRoyaleRace("S", "E", threePlayers(), settings);
    const a1 = act(m1, { type: "Attempt", playerKey: "alice", word: "sale" }, 4000);
    const aLeft = act(a1.match, { type: "Leave", playerKey: "alice" }, 5000);
    assert.equal(aLeft.match.phase, MATCH_PHASES.RACE);

    const bLeft = act(aLeft.match, { type: "Leave", playerKey: "bob" }, 6000);
    assert.equal(bLeft.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(bLeft.effects.wakeAt, null);
    assert.deepEqual(bLeft.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "alice", name: "Alice", score: 10 },
            { playerKey: "bob", name: "Bob", score: 0 },
            { playerKey: "cara", name: "Cara", score: 0 },
          ],
        },
      },
    ]);

    // Scenario B: Alice Leaves (2 left), Bob Drops -> Match waits out Bob's grace before deciding
    const bDrop = act(aLeft.match, { type: "Drop", playerKey: "bob" }, 6000);
    assert.equal(bDrop.match.phase, MATCH_PHASES.RACE);
    assert.equal(bDrop.effects.wakeAt, 6000 + REJOIN_GRACE_MS);

    // Subcase B1: Bob rejoins within grace -> Match continues
    const bRejoin = act(bDrop.match, { type: "Rejoin", playerKey: "bob" }, 10000);
    assert.equal(bRejoin.match.phase, MATCH_PHASES.RACE);
    assert.equal(bRejoin.effects.wakeAt, 23000);

    // Subcase B2: Bob's grace expires -> only Cara left -> Match Over with Scores as they stand
    const bExpired = act(
      bDrop.match,
      { type: "Wake" },
      6000 + REJOIN_GRACE_MS
    );
    assert.equal(bExpired.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(bExpired.effects.wakeAt, null);
    assert.deepEqual(bExpired.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "alice", name: "Alice", score: 10 },
            { playerKey: "bob", name: "Bob", score: 0 },
            { playerKey: "cara", name: "Cara", score: 0 },
          ],
        },
      },
    ]);

    // Subcase B3: Cara Leaves while Bob is in grace -> at most 1 non-forfeited left -> Match Over immediately
    const cLeftWhileGrace = act(
      bDrop.match,
      { type: "Leave", playerKey: "cara" },
      7000
    );
    assert.equal(cLeftWhileGrace.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(cLeftWhileGrace.effects.wakeAt, null);
    assert.equal(cLeftWhileGrace.effects.messages[0].type, "MatchOver");
    assert.equal(cLeftWhileGrace.effects.messages[0].to, "all");
  });
});
