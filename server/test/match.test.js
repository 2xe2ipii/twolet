const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES } = require("../src/constants");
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
});
