const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, REJOIN_GRACE_MS } = require("../src/constants");
const { buildMatchSettings } = require("../src/matchSettings");
const {
  MATCH_MODES,
  MATCH_PHASES,
  createMatch,
  act,
  getMatchSnapshot,
  isPlayerForfeited,
} = require("../src/match");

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
    const startAt = 1000;
    const countdownEndsAt = startAt + settings.countdownMs;
    const { match, effects } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      startAt
    );

    assert.equal(match.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(effects.wakeAt, countdownEndsAt);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "Countdown",
        payload: { endsAt: countdownEndsAt, settings },
      },
    ]);
  });

  it("moves from Countdown to Pick when Wake arrives at the deadline, and ignores early Wake", () => {
    const settings = duelSettings();
    const startAt = 1000;
    const countdownEndsAt = startAt + settings.countdownMs;
    const pickEndsAt = countdownEndsAt + settings.pickMs;
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      startAt
    );

    const early = act(m0, { type: "Wake" }, countdownEndsAt - 1);
    assert.equal(early.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(early.effects.messages, []);
    assert.equal(early.effects.wakeAt, countdownEndsAt);

    const { match: m1, effects } = act(
      early.match,
      { type: "Wake" },
      countdownEndsAt
    );
    assert.equal(m1.phase, MATCH_PHASES.PICK);
    assert.equal(effects.wakeAt, pickEndsAt);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "Pick",
        payload: { endsAt: pickEndsAt },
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
    const pickStart = settings.countdownMs;
    const pickEndsAt = pickStart + settings.pickMs;
    const { match: mPick } = act(m0, { type: "Wake" }, pickStart);

    const first = act(
      mPick,
      { type: "Pick", playerKey: "alice", letter: "s" },
      pickStart + 1000
    );
    assert.equal(first.match.phase, MATCH_PHASES.PICK);
    assert.deepEqual(first.effects.messages, []);
    assert.equal(first.effects.wakeAt, pickEndsAt);

    const secondPickAt = pickStart + 2000;
    const raceEndsAt = secondPickAt + settings.raceMs;
    const second = act(
      first.match,
      { type: "Pick", playerKey: "bob", letter: "E" },
      secondPickAt
    );
    assert.equal(second.match.phase, MATCH_PHASES.RACE);
    assert.equal(second.effects.wakeAt, raceEndsAt);
    assert.deepEqual(second.effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["S", "E"], endsAt: raceEndsAt },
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
    const pickStart = settings.countdownMs;
    const pickEndsAt = pickStart + settings.pickMs;
    const { match: mPick } = act(m0, { type: "Wake" }, pickStart);
    const { match: mOnePicked } = act(
      mPick,
      { type: "Pick", playerKey: "alice", letter: "A" },
      pickStart + 1000
    );

    const { match: mRace, effects } = act(
      mOnePicked,
      { type: "Wake" },
      pickEndsAt,
      {
        randomLetter: () => "Z",
      }
    );

    const raceEndsAt = pickEndsAt + settings.raceMs;
    assert.equal(mRace.phase, MATCH_PHASES.RACE);
    assert.equal(effects.wakeAt, raceEndsAt);
    assert.deepEqual(effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["A", "Z"], endsAt: raceEndsAt },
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
    const pickStart = settings.countdownMs;

    const duringCountdown = act(
      m0,
      { type: "Pick", playerKey: "alice", letter: "A" },
      1000
    );
    assert.equal(duringCountdown.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(duringCountdown.effects.messages, []);
    assert.equal(duringCountdown.effects.wakeAt, pickStart);

    // Moving to Pick and only bob picking must NOT start Race using alice's ignored Countdown pick
    const { match: mPick } = act(
      duringCountdown.match,
      { type: "Wake" },
      pickStart
    );
    const bobOnly = act(
      mPick,
      { type: "Pick", playerKey: "bob", letter: "B" },
      pickStart + 1000
    );
    assert.equal(bobOnly.match.phase, MATCH_PHASES.PICK);

    // Once in Race, another Pick is ignored
    const raceStart = pickStart + 2000;
    const { match: mRace } = act(
      bobOnly.match,
      { type: "Pick", playerKey: "alice", letter: "C" },
      raceStart
    );
    const duringRace = act(
      mRace,
      { type: "Pick", playerKey: "alice", letter: "X" },
      raceStart + 1000
    );
    assert.equal(duringRace.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(duringRace.effects.messages, []);
    assert.equal(duringRace.effects.wakeAt, raceStart + settings.raceMs);
  });

  it("rejects invalid Attempts (too short, not a word, wrong letters) and stays in Race", () => {
    const { match: mRace, effects: raceEffects } = startDuelRace("S", "E");

    const tooShort = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "se" },
      4000
    );
    assert.equal(tooShort.match.phase, MATCH_PHASES.RACE);
    assert.equal(tooShort.effects.wakeAt, raceEffects.wakeAt);
    assert.deepEqual(tooShort.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: { playerKey: "alice", text: "se", reason: "Min 3 chars" },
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

  it("enforces a hard floor of 3 letters even if settings specify minAnswerLength below 3", () => {
    const belowFloor = Object.freeze({ ...duelSettings(), minAnswerLength: 2 });
    const { match: mRace } = startDuelRace("A", "S", belowFloor);

    const twoLetter = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "as" },
      4000
    );
    assert.equal(twoLetter.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(twoLetter.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: { playerKey: "alice", text: "as", reason: "Min 3 chars" },
      },
    ]);
  });

  it("accepts a valid Answer with the Letter Pair in either order and awards length-weighted Points", () => {
    const settings = duelSettings();
    const answerAt = 5000;
    const resultEndsAt = answerAt + settings.roundResultMs;

    // Order 1: S -> E ("scale", 5 letters at min 3 -> 1 + (5 - 3) = 3 pts)
    const { match: mRace1 } = startDuelRace("S", "E", settings);
    const won1 = act(
      mRace1,
      { type: "Attempt", playerKey: "alice", word: "SCALE" },
      answerAt
    );

    assert.equal(won1.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(won1.match.roundWinnerKey, "alice");
    assert.equal(won1.match.roundWinningWord, "scale");
    assert.equal(won1.match.roundWinnerPoints, 3);
    assert.equal(won1.effects.wakeAt, resultEndsAt);
    assert.deepEqual(
      won1.match.players.map((p) => ({ key: p.key, score: p.score })),
      [
        { key: "alice", score: 3 },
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
          points: 3,
          scores: { alice: 3, bob: 0 },
          endsAt: resultEndsAt,
        },
      },
    ]);

    // Order 2: E -> S ("eagles", 6 letters at min 3 -> 1 + (6 - 3) = 4 pts)
    const { match: mRace2 } = startDuelRace("S", "E", settings);
    const won2 = act(
      mRace2,
      { type: "Attempt", playerKey: "bob", word: "eagles" },
      answerAt
    );

    assert.equal(won2.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(won2.match.roundWinnerKey, "bob");
    assert.equal(won2.match.roundWinningWord, "eagles");
    assert.equal(won2.match.roundWinnerPoints, 4);
    assert.deepEqual(won2.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "bob",
          word: "eagles",
          points: 4,
          scores: { alice: 0, bob: 4 },
          endsAt: resultEndsAt,
        },
      },
    ]);
  });

  it("scales Duel Sprint Points using 1 + (length - minAnswerLength) across lengths and custom minAnswerLength", () => {
    const cases = [
      { word: "see", minAnswerLength: 3, expectedPoints: 1 },
      { word: "sale", minAnswerLength: 3, expectedPoints: 2 },
      { word: "scale", minAnswerLength: 3, expectedPoints: 3 },
      { word: "serene", minAnswerLength: 3, expectedPoints: 4 },
      { word: "scale", minAnswerLength: 5, expectedPoints: 1 },
      { word: "serene", minAnswerLength: 5, expectedPoints: 2 },
    ];

    for (const c of cases) {
      const settings = Object.freeze({
        ...duelSettings(),
        minAnswerLength: c.minAnswerLength,
      });
      const { match: mRace } = startDuelRace("S", "E", settings);
      const res = act(
        mRace,
        { type: "Attempt", playerKey: "alice", word: c.word },
        5000
      );
      assert.equal(res.effects.messages[0].type, "RoundResult");
      assert.equal(res.effects.messages[0].payload.points, c.expectedPoints);
      assert.equal(
        res.effects.messages[0].payload.scores.alice,
        c.expectedPoints
      );
    }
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
        { key: "alice", score: 3 },
        { key: "bob", score: 0 },
      ]
    );
  });

  it("moves to Round Result with no winner when Race times out", () => {
    const settings = duelSettings();
    const { match: mRace, effects: raceEffects } = startDuelRace(
      "S",
      "E",
      settings
    );
    const timedOut = act(mRace, { type: "Wake" }, raceEffects.wakeAt);
    const resultEndsAt = raceEffects.wakeAt + settings.roundResultMs;

    assert.equal(timedOut.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(timedOut.match.roundWinnerKey, null);
    assert.equal(timedOut.match.roundWinningWord, null);
    assert.equal(timedOut.match.roundWinnerPoints, 0);
    assert.equal(timedOut.effects.wakeAt, resultEndsAt);
    assert.deepEqual(timedOut.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: null,
          word: null,
          points: 0,
          scores: { alice: 0, bob: 0 },
          endsAt: resultEndsAt,
        },
      },
    ]);
  });

  it("moves from Round Result to the next Pick with fresh picks", () => {
    const settings = duelSettings();
    const { match: mRace } = startDuelRace("S", "E", settings);
    const { match: mResult, effects: resEffects } = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    );

    const nextPick = act(mResult, { type: "Wake" }, resEffects.wakeAt);
    const pickEndsAt = resEffects.wakeAt + settings.pickMs;
    assert.equal(nextPick.match.phase, MATCH_PHASES.PICK);
    assert.equal(nextPick.match.roundWinnerKey, null);
    assert.equal(nextPick.match.roundWinningWord, null);
    assert.equal(nextPick.match.roundWinnerPoints, null);
    assert.equal(nextPick.effects.wakeAt, pickEndsAt);
    assert.deepEqual(nextPick.effects.messages, [
      {
        to: "all",
        type: "Pick",
        payload: { endsAt: pickEndsAt },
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
    const settings = Object.freeze({ ...duelSettings(), scoreToWin: 5 });
    const { match: r1Race } = startDuelRace("S", "E", settings);

    // Round 1: alice scores 3 ("scale", 5 letters at min 3) -> 3/5
    const r1 = act(
      r1Race,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      5000
    );
    assert.equal(r1.match.phase, MATCH_PHASES.ROUND_RESULT);

    // Round 2: Pick -> Race -> alice scores 3 ("stone", 5 letters at min 3) -> 6 >= 5 -> Match Over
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
    assert.equal(over.match.winningPoints, 3);
    assert.equal(over.effects.wakeAt, null);
    assert.deepEqual(over.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "alice",
          winningWord: "stone",
          points: 3,
          scores: { alice: 6, bob: 0 },
          draw: false,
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
          points: null,
          scores: { alice: 0, bob: 0 },
          draw: false,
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
          points: null,
          scores: { alice: 0, bob: 0 },
          draw: false,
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

    // Alice is ahead 3-0, but Leaves -> Bob wins by Forfeit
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
          points: null,
          scores: { alice: 3, bob: 0 },
          draw: false,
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
          points: null,
          scores: { alice: 3, bob: 0 },
          draw: false,
          forfeit: true,
          forfeitedBy: "bob",
        },
      },
    ]);
  });

  it("ignores unknown players on Leave and ignores all actions after Match Over", () => {
    const { match: mRace, effects: raceEffects } = startDuelRace("S", "E");

    const unknown = act(mRace, { type: "Leave", playerKey: "stranger" }, 5000);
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
    const startAt = 1000;
    const countdownEndsAt = startAt + settings.countdownMs;
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      startAt
    );

    const dropAt = startAt + 1200;
    const remainingMs = countdownEndsAt - dropAt;
    const dropped = act(m0, { type: "Drop", playerKey: "alice" }, dropAt);

    assert.equal(dropped.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(dropped.effects.wakeAt, dropAt + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "bob",
        type: "Paused",
        payload: {
          playerKey: "alice",
          graceEndsAt: dropAt + REJOIN_GRACE_MS,
          remainingMs,
        },
      },
    ]);

    // Wake at the original Countdown deadline does not advance the paused phase
    const atOldDeadline = act(dropped.match, { type: "Wake" }, countdownEndsAt);
    assert.equal(atOldDeadline.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(atOldDeadline.effects.messages, []);
    assert.equal(atOldDeadline.effects.wakeAt, dropAt + REJOIN_GRACE_MS);
  });

  it("resumes Countdown with the exact remaining time on Rejoin within the grace and tells both players", () => {
    const settings = duelSettings();
    const startAt = 1000;
    const countdownEndsAt = startAt + settings.countdownMs;
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      startAt
    );

    const dropAt = startAt + 1200;
    const remainingMs = countdownEndsAt - dropAt;
    const dropped = act(m0, { type: "Drop", playerKey: "alice" }, dropAt);

    const rejoinAt = dropAt + Math.floor(REJOIN_GRACE_MS / 2);
    const resumedEndsAt = rejoinAt + remainingMs;
    const rejoined = act(
      dropped.match,
      { type: "Rejoin", playerKey: "alice" },
      rejoinAt
    );

    assert.equal(rejoined.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(rejoined.effects.wakeAt, resumedEndsAt);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "alice",
          phase: MATCH_PHASES.COUNTDOWN,
          endsAt: resumedEndsAt,
        },
      },
    ]);

    // 1 ms before resumed deadline -> still Countdown
    const before = act(rejoined.match, { type: "Wake" }, resumedEndsAt - 1);
    assert.equal(before.match.phase, MATCH_PHASES.COUNTDOWN);
    assert.deepEqual(before.effects.messages, []);
    assert.equal(before.effects.wakeAt, resumedEndsAt);

    // At exact resumed deadline -> moves to Pick
    const atResumed = act(before.match, { type: "Wake" }, resumedEndsAt);
    assert.equal(atResumed.match.phase, MATCH_PHASES.PICK);
    assert.equal(atResumed.effects.wakeAt, resumedEndsAt + settings.pickMs);
  });

  it("pauses Pick on Drop, ignores Pick while paused, and resumes with exact remaining time on Rejoin", () => {
    const settings = duelSettings();
    const { match: m0 } = createMatch(
      MATCH_MODES.DUEL,
      settings,
      twoPlayers(),
      0
    );
    const pickStart = settings.countdownMs;
    const pickEndsAt = pickStart + settings.pickMs;
    const { match: mPick } = act(m0, { type: "Wake" }, pickStart);
    const { match: mOnePicked } = act(
      mPick,
      { type: "Pick", playerKey: "alice", letter: "S" },
      pickStart + 1000
    );

    const dropAt = pickStart + 2250;
    const remainingMs = pickEndsAt - dropAt;
    const dropped = act(mOnePicked, { type: "Drop", playerKey: "bob" }, dropAt);
    assert.equal(dropped.match.phase, MATCH_PHASES.PICK);
    assert.equal(dropped.effects.wakeAt, dropAt + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "alice",
        type: "Paused",
        payload: {
          playerKey: "bob",
          graceEndsAt: dropAt + REJOIN_GRACE_MS,
          remainingMs,
        },
      },
    ]);

    // Pick while paused is ignored
    const pickWhilePaused = act(
      dropped.match,
      { type: "Pick", playerKey: "bob", letter: "E" },
      dropAt + 750
    );
    assert.equal(pickWhilePaused.match.phase, MATCH_PHASES.PICK);
    assert.deepEqual(pickWhilePaused.effects.messages, []);
    assert.equal(pickWhilePaused.effects.wakeAt, dropAt + REJOIN_GRACE_MS);

    const rejoinAt = dropAt + Math.floor(REJOIN_GRACE_MS / 2);
    const resumedEndsAt = rejoinAt + remainingMs;
    const rejoined = act(
      pickWhilePaused.match,
      { type: "Rejoin", playerKey: "bob" },
      rejoinAt
    );
    assert.equal(rejoined.match.phase, MATCH_PHASES.PICK);
    assert.equal(rejoined.effects.wakeAt, resumedEndsAt);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "bob",
          phase: MATCH_PHASES.PICK,
          endsAt: resumedEndsAt,
        },
      },
    ]);

    // Auto-pick fires at exact resumed deadline and preserves Alice's pre-Drop pick "S"
    const timedOut = act(rejoined.match, { type: "Wake" }, resumedEndsAt, {
      randomLetter: () => "E",
    });
    assert.equal(timedOut.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(timedOut.effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: {
          letterPair: ["S", "E"],
          endsAt: resumedEndsAt + settings.raceMs,
        },
      },
    ]);
  });

  it("pauses Race on Drop, ignores Attempts while paused, and resumes with exact remaining time on Rejoin", () => {
    const { match: mRace, effects: raceEffects } = startDuelRace("S", "E");
    const raceEndsAt = raceEffects.wakeAt;
    const dropAt = 10000;
    const remainingMs = raceEndsAt - dropAt;

    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, dropAt);
    assert.equal(dropped.match.phase, MATCH_PHASES.RACE);
    assert.equal(dropped.effects.wakeAt, dropAt + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "bob",
        type: "Paused",
        payload: {
          playerKey: "alice",
          graceEndsAt: dropAt + REJOIN_GRACE_MS,
          remainingMs,
        },
      },
    ]);

    // Attempt while paused is ignored (neither scores nor fails)
    const attemptWhilePaused = act(
      dropped.match,
      { type: "Attempt", playerKey: "bob", word: "scale" },
      dropAt + 1000
    );
    assert.equal(attemptWhilePaused.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(attemptWhilePaused.effects.messages, []);
    assert.equal(attemptWhilePaused.effects.wakeAt, dropAt + REJOIN_GRACE_MS);

    const rejoinAt = dropAt + Math.floor(REJOIN_GRACE_MS / 2);
    const resumedEndsAt = rejoinAt + remainingMs;
    const rejoined = act(
      attemptWhilePaused.match,
      { type: "Rejoin", playerKey: "alice" },
      rejoinAt
    );
    assert.equal(rejoined.match.phase, MATCH_PHASES.RACE);
    assert.equal(rejoined.effects.wakeAt, resumedEndsAt);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "alice",
          phase: MATCH_PHASES.RACE,
          endsAt: resumedEndsAt,
        },
      },
    ]);

    // After resume, valid Answer works against the preserved Letter Pair
    const answered = act(
      rejoined.match,
      { type: "Attempt", playerKey: "bob", word: "scale" },
      rejoinAt + 1000
    );
    assert.equal(answered.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(answered.effects.messages[0].payload.winnerKey, "bob");
  });

  it("pauses Round Result on Drop, preserves Round Result details, and resumes with exact remaining time on Rejoin", () => {
    const settings = duelSettings();
    const { match: mRace } = startDuelRace("S", "E", settings);
    const answerAt = 5000;
    const resultEndsAt = answerAt + settings.roundResultMs;
    const { match: mResult } = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      answerAt
    );

    const dropAt = answerAt + 1100;
    const remainingMs = resultEndsAt - dropAt;
    const dropped = act(mResult, { type: "Drop", playerKey: "bob" }, dropAt);
    assert.equal(dropped.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(dropped.match.roundWinnerKey, "alice");
    assert.equal(dropped.match.roundWinningWord, "scale");
    assert.equal(dropped.effects.wakeAt, dropAt + REJOIN_GRACE_MS);
    assert.deepEqual(dropped.effects.messages, [
      {
        to: "alice",
        type: "Paused",
        payload: {
          playerKey: "bob",
          graceEndsAt: dropAt + REJOIN_GRACE_MS,
          remainingMs,
        },
      },
    ]);

    const rejoinAt = dropAt + Math.floor(REJOIN_GRACE_MS / 2);
    const resumedEndsAt = rejoinAt + remainingMs;
    const rejoined = act(
      dropped.match,
      { type: "Rejoin", playerKey: "bob" },
      rejoinAt
    );
    assert.equal(rejoined.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(rejoined.match.roundWinnerKey, "alice");
    assert.equal(rejoined.match.roundWinningWord, "scale");
    assert.equal(rejoined.effects.wakeAt, resumedEndsAt);
    assert.deepEqual(rejoined.effects.messages, [
      {
        to: "all",
        type: "Resumed",
        payload: {
          playerKey: "bob",
          phase: MATCH_PHASES.ROUND_RESULT,
          endsAt: resumedEndsAt,
        },
      },
    ]);

    // Wake at exact resumed deadline advances to Pick and clears Round Result details
    const nextPick = act(rejoined.match, { type: "Wake" }, resumedEndsAt);
    assert.equal(nextPick.match.phase, MATCH_PHASES.PICK);
    assert.equal(nextPick.match.roundWinnerKey, null);
    assert.equal(nextPick.match.roundWinningWord, null);
    assert.equal(nextPick.effects.wakeAt, resumedEndsAt + settings.pickMs);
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
          points: null,
          scores: { alice: 0, bob: 0 },
          draw: false,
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
          points: null,
          scores: { alice: 0, bob: 0 },
          draw: false,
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
    const startAt = 1000;
    const countdownEndsAt = startAt + settings.countdownMs;
    const raceEndsAt = countdownEndsAt + settings.raceMs;
    const { match: m0, effects: e0 } = createMatch(
      MATCH_MODES.ROYALE,
      settings,
      threePlayers(),
      startAt
    );

    assert.equal(m0.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(e0.wakeAt, countdownEndsAt);
    assert.deepEqual(e0.messages, [
      {
        to: "all",
        type: "Countdown",
        payload: { endsAt: countdownEndsAt, settings },
      },
    ]);

    const { match: mRace, effects: eRace } = act(
      m0,
      { type: "Wake" },
      countdownEndsAt,
      {
        randomLetter: makeLetters(["S", "E"]),
      }
    );

    assert.equal(mRace.phase, MATCH_PHASES.RACE);
    assert.equal(eRace.wakeAt, raceEndsAt);
    assert.deepEqual(eRace.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["S", "E"], endsAt: raceEndsAt, round: 1 },
      },
    ]);
  });

  it("awards Points by Finish order plus length bonus above minAnswerLength, and sends invalid Attempts only to the player", () => {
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

    // Invalid attempt (2 chars < 3) goes only to submitting player
    const failed = act(
      match,
      { type: "Attempt", playerKey: "p1", word: "se" },
      4000
    );
    assert.equal(failed.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(failed.effects.messages, [
      {
        to: "p1",
        type: "AttemptFailed",
        payload: { playerKey: "p1", text: "se", reason: "Min 3 chars" },
      },
    ]);
    match = failed.match;

    const finishes = [
      {
        key: "p1",
        word: "see",
        basePoints: 10,
        lengthBonus: 0,
        points: 10,
        rank: 1,
      },
      {
        key: "p2",
        word: "sale",
        basePoints: 8,
        lengthBonus: 1,
        points: 9,
        rank: 2,
      },
      {
        key: "p3",
        word: "scale",
        basePoints: 6,
        lengthBonus: 2,
        points: 8,
        rank: 3,
      },
      {
        key: "p4",
        word: "serene",
        basePoints: 4,
        lengthBonus: 3,
        points: 7,
        rank: 4,
      },
      {
        key: "p5",
        word: "sore",
        basePoints: 2,
        lengthBonus: 1,
        points: 3,
        rank: 5,
      },
      {
        key: "p6",
        word: "sue",
        basePoints: 1,
        lengthBonus: 0,
        points: 1,
        rank: 6,
      },
      {
        key: "p7",
        word: "ears",
        basePoints: 1,
        lengthBonus: 1,
        points: 2,
        rank: 7,
      },
    ];

    for (const f of finishes) {
      const res = act(
        match,
        { type: "Attempt", playerKey: f.key, word: f.word },
        5000 + f.rank * 100
      );
      assert.equal(res.match.phase, MATCH_PHASES.RACE);
      assert.deepEqual(res.effects.messages, [
        {
          to: "all",
          type: "Finish",
          payload: {
            playerKey: f.key,
            points: f.points,
            basePoints: f.basePoints,
            lengthBonus: f.lengthBonus,
            rank: f.rank,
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
        roundBasePoints: p.roundBasePoints,
        roundLengthBonus: p.roundLengthBonus,
        roundWord: p.roundWord,
        finishedRound: p.finishedRound,
      })),
      [
        {
          key: "p1",
          score: 10,
          roundPoints: 10,
          roundBasePoints: 10,
          roundLengthBonus: 0,
          roundWord: "see",
          finishedRound: true,
        },
        {
          key: "p2",
          score: 9,
          roundPoints: 9,
          roundBasePoints: 8,
          roundLengthBonus: 1,
          roundWord: "sale",
          finishedRound: true,
        },
        {
          key: "p3",
          score: 8,
          roundPoints: 8,
          roundBasePoints: 6,
          roundLengthBonus: 2,
          roundWord: "scale",
          finishedRound: true,
        },
        {
          key: "p4",
          score: 7,
          roundPoints: 7,
          roundBasePoints: 4,
          roundLengthBonus: 3,
          roundWord: "serene",
          finishedRound: true,
        },
        {
          key: "p5",
          score: 3,
          roundPoints: 3,
          roundBasePoints: 2,
          roundLengthBonus: 1,
          roundWord: "sore",
          finishedRound: true,
        },
        {
          key: "p6",
          score: 1,
          roundPoints: 1,
          roundBasePoints: 1,
          roundLengthBonus: 0,
          roundWord: "sue",
          finishedRound: true,
        },
        {
          key: "p7",
          score: 2,
          roundPoints: 2,
          roundBasePoints: 1,
          roundLengthBonus: 1,
          roundWord: "ears",
          finishedRound: true,
        },
        {
          key: "p8",
          score: 0,
          roundPoints: 0,
          roundBasePoints: 0,
          roundLengthBonus: 0,
          roundWord: null,
          finishedRound: false,
        },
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

    // Bob's Finish should still be rank 2 (8 base + 1 length = 9 points), not rank 3
    const bob = act(
      repeat.match,
      { type: "Attempt", playerKey: "bob", word: "safe" },
      5000
    );
    assert.deepEqual(bob.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: {
          playerKey: "bob",
          points: 9,
          basePoints: 8,
          lengthBonus: 1,
          rank: 2,
          word: "safe",
        },
      },
    ]);
  });

  it("ends the Round early once every connected player has Finished, and advances to the next Race after Round Result", () => {
    const settings = royaleSettings({ rounds: 3 });
    const { match: mRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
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

    const lastFinishAt = 5000;
    const resultEndsAt = lastFinishAt + settings.roundResultMs;
    const f3 = act(
      f2.match,
      { type: "Attempt", playerKey: "cara", word: "safe" },
      lastFinishAt
    );

    assert.equal(f3.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(f3.effects.wakeAt, resultEndsAt);
    assert.deepEqual(f3.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: {
          playerKey: "cara",
          points: 7,
          basePoints: 6,
          lengthBonus: 1,
          rank: 3,
          word: "safe",
        },
      },
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          winnerName: "Alice",
          word: "sale",
          endsAt: resultEndsAt,
          round: 1,
        },
      },
    ]);

    // Wake after Round Result starts Round 2 with a fresh Letter Pair and resets per-round fields
    const r2EndsAt = resultEndsAt + settings.raceMs;
    const nextRace = act(f3.match, { type: "Wake" }, resultEndsAt, {
      randomLetter: makeLetters(["C", "T"]),
    });
    assert.equal(nextRace.match.phase, MATCH_PHASES.RACE);
    assert.equal(nextRace.effects.wakeAt, r2EndsAt);
    assert.deepEqual(
      nextRace.match.players.map((p) => ({
        roundPoints: p.roundPoints,
        roundBasePoints: p.roundBasePoints,
        roundLengthBonus: p.roundLengthBonus,
        roundWord: p.roundWord,
        finishedRound: p.finishedRound,
      })),
      [
        {
          roundPoints: 0,
          roundBasePoints: 0,
          roundLengthBonus: 0,
          roundWord: null,
          finishedRound: false,
        },
        {
          roundPoints: 0,
          roundBasePoints: 0,
          roundLengthBonus: 0,
          roundWord: null,
          finishedRound: false,
        },
        {
          roundPoints: 0,
          roundBasePoints: 0,
          roundLengthBonus: 0,
          roundWord: null,
          finishedRound: false,
        },
      ]
    );
    assert.deepEqual(nextRace.effects.messages, [
      {
        to: "all",
        type: "Race",
        payload: { letterPair: ["C", "T"], endsAt: r2EndsAt, round: 2 },
      },
    ]);

    // Players can Finish again in Round 2 (previous Round's finishes were cleared)
    const r2Finish = act(
      nextRace.match,
      { type: "Attempt", playerKey: "alice", word: "coat" },
      resultEndsAt + 1000
    );
    assert.deepEqual(r2Finish.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: {
          playerKey: "alice",
          points: 11,
          basePoints: 10,
          lengthBonus: 1,
          rank: 1,
          word: "coat",
        },
      },
    ]);
  });

  it("moves to Round Result on Race timeout when not everyone finishes", () => {
    const settings = royaleSettings({ rounds: 3 });
    const { match: mRace, effects: eRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
    );

    const timedOut = act(mRace, { type: "Wake" }, eRace.wakeAt);
    const resultEndsAt = eRace.wakeAt + settings.roundResultMs;
    assert.equal(timedOut.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(timedOut.effects.wakeAt, resultEndsAt);
    assert.deepEqual(timedOut.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: null,
          winnerName: null,
          word: null,
          endsAt: resultEndsAt,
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

    // Round 1: Bob wins ("sale" 4 chars: 10+1=11), Alice 2nd ("same" 4 chars: 8+1=9), Cara doesn't finish -> timeout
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

    // Round 2 (last Round): Alice wins ("coat": 11 -> 20), Cara 2nd ("cast": 9 -> 9), Bob 3rd ("cart": 7 -> 18) -> early end straight to Match Over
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
        payload: {
          playerKey: "bob",
          points: 7,
          basePoints: 6,
          lengthBonus: 1,
          rank: 3,
          word: "cart",
        },
      },
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "alice", name: "Alice", score: 20, forfeited: false },
            { playerKey: "bob", name: "Bob", score: 18, forfeited: false },
            { playerKey: "cara", name: "Cara", score: 9, forfeited: false },
          ],
          draw: false,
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
    assert.equal(timeoutOver.effects.messages[0].payload.draw, true);
  });

  it("ends as a Draw when two or more Royale players tie for the top Score", () => {
    // 2-way tie: Round 1 Alice wins ("sale" -> 11), Bob 2nd ("same" -> 9); Round 2 Bob wins ("coat" -> 20), Alice 2nd ("cast" -> 20)
    const { match: r1Race } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 2 })
    );
    const r1a = act(
      r1Race,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const r1b = act(
      r1a.match,
      { type: "Attempt", playerKey: "bob", word: "same" },
      4500
    );
    const r1Res = act(r1b.match, { type: "Wake" }, r1b.effects.wakeAt);
    const r2Race = act(r1Res.match, { type: "Wake" }, r1Res.effects.wakeAt, {
      randomLetter: makeLetters(["C", "T"]),
    });
    const r2b = act(
      r2Race.match,
      { type: "Attempt", playerKey: "bob", word: "coat" },
      31000
    );
    const r2a = act(
      r2b.match,
      { type: "Attempt", playerKey: "alice", word: "cast" },
      31500
    );
    const tieOver = act(r2a.match, { type: "Wake" }, r2a.effects.wakeAt);

    assert.equal(tieOver.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(tieOver.match.draw, true);
    assert.equal(tieOver.effects.messages[0].type, "MatchOver");
    assert.equal(tieOver.effects.messages[0].payload.draw, true);
    assert.deepEqual(
      tieOver.effects.messages[0].payload.leaderboard.map((e) => e.score),
      [20, 20, 0]
    );

    // Non-tie where 2nd and 3rd place tie (top player wins outright) -> draw: false
    const { match: oneRound } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      royaleSettings({ rounds: 1 })
    );
    const aOnly = act(
      oneRound,
      { type: "Attempt", playerKey: "alice", word: "see" },
      4000
    );
    const clearWin = act(aOnly.match, { type: "Wake" }, aOnly.effects.wakeAt);
    assert.equal(clearWin.match.draw, false);
    assert.equal(clearWin.effects.messages[0].payload.draw, false);
    assert.deepEqual(
      clearWin.effects.messages[0].payload.leaderboard.map((e) => e.score),
      [10, 0, 0]
    );
  });

  it("keeps Score, Finishes, and Round winner name across Rejoin for both winner and viewer", () => {
    const settings = royaleSettings({ rounds: 2 });
    const r1EndsAt = settings.countdownMs + settings.raceMs;
    const { match: r1Race } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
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
        payload: { letterPair: ["S", "E"], endsAt: r1EndsAt, round: 1 },
      },
    ]);

    // Alice's Finish was preserved: she cannot Finish a second time in Round 1
    const aRepeat = act(
      aRejoin.match,
      { type: "Attempt", playerKey: "alice", word: "same" },
      5500
    );
    assert.deepEqual(aRepeat.effects.messages, []);

    const bFinish = act(
      aRepeat.match,
      { type: "Attempt", playerKey: "bob", word: "same" },
      6000
    );
    const r1ResultEndsAt = bFinish.effects.wakeAt + settings.roundResultMs;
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
          endsAt: r1ResultEndsAt,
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
          endsAt: r1ResultEndsAt,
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
          endsAt: r1ResultEndsAt,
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
            { playerKey: "alice", name: "Alice", score: 11, forfeited: false },
            { playerKey: "bob", name: "Bob", score: 9, forfeited: false },
            { playerKey: "cara", name: "Cara", score: 0, forfeited: false },
          ],
          draw: false,
        },
      },
    ]);
  });

  it("does not pause on Drop, schedules wake at the grace deadline, and ignores Attempts while dropped", () => {
    const settings = royaleSettings({ rounds: 3 });
    const raceEndsAt = settings.countdownMs + settings.raceMs;
    const { match: mRace, effects: eRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
    );
    assert.equal(eRace.wakeAt, raceEndsAt);

    const dropAt = settings.countdownMs + 2000;
    const graceDeadline = dropAt + REJOIN_GRACE_MS;
    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, dropAt);
    assert.equal(dropped.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(dropped.effects.messages, []);
    assert.equal(dropped.effects.wakeAt, graceDeadline);

    // Alice cannot Finish while dropped
    const blockedAttempt = act(
      dropped.match,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      dropAt + 1000
    );
    assert.equal(blockedAttempt.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(blockedAttempt.effects.messages, []);
    assert.equal(blockedAttempt.effects.wakeAt, graceDeadline);

    // Other players can still Finish and the Match keeps running (not paused)
    const bobFinish = act(
      blockedAttempt.match,
      { type: "Attempt", playerKey: "bob", word: "sale" },
      dropAt + 2000
    );
    assert.equal(bobFinish.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(bobFinish.effects.messages, [
      {
        to: "all",
        type: "Finish",
        payload: {
          playerKey: "bob",
          points: 11,
          basePoints: 10,
          lengthBonus: 1,
          rank: 1,
          word: "sale",
        },
      },
    ]);
    // wakeAt must still be Alice's earlier grace deadline, not pushed back to raceEndsAt
    assert.equal(bobFinish.effects.wakeAt, graceDeadline);
  });

  it("forfeits a dropped player when their grace expires, keeps their Score on the leaderboard, and blocks Rejoin", () => {
    const settings = royaleSettings({ rounds: 1 });
    const raceEndsAt = settings.countdownMs + settings.raceMs;
    const { match: mRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
    );
    const aFinish = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      settings.countdownMs + 1000
    );
    const dropAt = settings.countdownMs + 2000;
    const graceDeadline = dropAt + REJOIN_GRACE_MS;
    const aDrop = act(
      aFinish.match,
      { type: "Drop", playerKey: "alice" },
      dropAt
    );
    assert.equal(aDrop.effects.wakeAt, graceDeadline);

    // Early Wake 1 ms before grace expires does nothing
    const earlyWake = act(aDrop.match, { type: "Wake" }, graceDeadline - 1);
    assert.equal(earlyWake.match.phase, MATCH_PHASES.RACE);
    assert.equal(earlyWake.effects.wakeAt, graceDeadline);

    // Wake at graceDeadline expires Alice's grace -> Alice forfeits, Match continues, wakeAt returns to raceEndsAt
    const expired = act(earlyWake.match, { type: "Wake" }, graceDeadline);
    assert.equal(expired.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(expired.effects.messages, []);
    assert.equal(expired.effects.wakeAt, raceEndsAt);

    // Forfeited Alice cannot Rejoin
    const lateRejoin = act(
      expired.match,
      { type: "Rejoin", playerKey: "alice" },
      graceDeadline + 500
    );
    assert.deepEqual(lateRejoin.effects.messages, []);
    assert.equal(lateRejoin.effects.wakeAt, raceEndsAt);

    // Race ends at raceEndsAt -> Match Over (1 Round): Alice keeps their Score but ranks last, so Bob and Cara Draw
    const over = act(lateRejoin.match, { type: "Wake" }, raceEndsAt);
    assert.equal(over.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(over.effects.wakeAt, null);
    assert.deepEqual(over.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "bob", name: "Bob", score: 0, forfeited: false },
            { playerKey: "cara", name: "Cara", score: 0, forfeited: false },
            { playerKey: "alice", name: "Alice", score: 11, forfeited: true },
          ],
          draw: true,
        },
      },
    ]);
  });

  it("forfeits a dropped Royale player on late Rejoin even before Wake arrives", () => {
    const settings = royaleSettings({ rounds: 2 });
    const raceEndsAt = settings.countdownMs + settings.raceMs;
    const { match: mRace } = startRoyaleRace(
      "S",
      "E",
      threePlayers(),
      settings
    );
    const dropAt = settings.countdownMs + 2000;
    const graceDeadline = dropAt + REJOIN_GRACE_MS;

    const dropped = act(mRace, { type: "Drop", playerKey: "alice" }, dropAt);
    const lateRejoin = act(
      dropped.match,
      { type: "Rejoin", playerKey: "alice" },
      graceDeadline
    );

    const alice = lateRejoin.match.players.find((p) => p.key === "alice");
    assert.equal(alice.forfeited, true);
    assert.equal(alice.connected, false);
    assert.equal(lateRejoin.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(lateRejoin.effects.messages, []);
    assert.equal(lateRejoin.effects.wakeAt, raceEndsAt);
  });

  it("forfeits a Royale player on Leave while the Match carries on, keeping their Score on the leaderboard", () => {
    const settings = royaleSettings({ rounds: 2 });
    const raceEndsAt = settings.countdownMs + settings.raceMs;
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
    assert.equal(left.effects.wakeAt, raceEndsAt);
    assert.deepEqual(left.effects.messages, [
      {
        to: "alice",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "bob", name: "Bob", score: 0, forfeited: false },
            { playerKey: "cara", name: "Cara", score: 0, forfeited: false },
            { playerKey: "alice", name: "Alice", score: 11, forfeited: true },
          ],
          forfeit: true,
        },
      },
    ]);

    // Alice cannot Rejoin or Attempt after leaving
    const rejoin = act(
      left.match,
      { type: "Rejoin", playerKey: "alice" },
      5500
    );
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
    const a1 = act(
      m1,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const b1 = act(
      a1.match,
      { type: "Attempt", playerKey: "bob", word: "same" },
      4500
    );
    const cLeft = act(b1.match, { type: "Leave", playerKey: "cara" }, 5000);
    assert.equal(cLeft.match.phase, MATCH_PHASES.RACE); // Dan still connected & unfinished

    const danDropAt = 6000;
    const dDropEndsAt = danDropAt + settings.roundResultMs;
    const dDrop = act(
      cLeft.match,
      { type: "Drop", playerKey: "dan" },
      danDropAt
    );
    assert.equal(dDrop.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(dDrop.effects.wakeAt, dDropEndsAt);
    assert.deepEqual(dDrop.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: "alice",
          winnerName: "Alice",
          word: "sale",
          endsAt: dDropEndsAt,
          round: 1,
        },
      },
    ]);

    // Case 2: Alice & Bob finish, Cara Leaves (still 2 left: Alice & Bob) -> Round ends early on Leave
    const { match: m2 } = startRoyaleRace("S", "E", threePlayers(), settings);
    const a2 = act(
      m2,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const b2 = act(
      a2.match,
      { type: "Attempt", playerKey: "bob", word: "same" },
      4500
    );
    const caraLeaveAt = 5000;
    const cLeave = act(
      b2.match,
      { type: "Leave", playerKey: "cara" },
      caraLeaveAt
    );
    assert.equal(cLeave.match.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(cLeave.effects.wakeAt, caraLeaveAt + settings.roundResultMs);
    assert.equal(cLeave.effects.messages[0].type, "MatchOver");
    assert.equal(cLeave.effects.messages[0].to, "cara");
    assert.equal(cLeave.effects.messages[1].type, "RoundResult");
    assert.equal(cLeave.effects.messages[1].to, "all");
  });

  it("goes to Match Over when at most one player remains, waiting out any active grace before deciding", () => {
    const settings = royaleSettings({ rounds: 3 });
    const raceEndsAt = settings.countdownMs + settings.raceMs;

    // Scenario A: 3 players -> Alice scores 10 and Leaves (carries on) -> Bob Leaves -> Match Over with Scores as they stand
    const { match: m1 } = startRoyaleRace("S", "E", threePlayers(), settings);
    const a1 = act(
      m1,
      { type: "Attempt", playerKey: "alice", word: "sale" },
      4000
    );
    const aLeft = act(a1.match, { type: "Leave", playerKey: "alice" }, 5000);
    assert.equal(aLeft.match.phase, MATCH_PHASES.RACE);

    const bLeft = act(aLeft.match, { type: "Leave", playerKey: "bob" }, 6000);
    assert.equal(bLeft.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(bLeft.effects.wakeAt, null);
    assert.deepEqual(bLeft.effects.messages, [
      {
        to: "bob",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "cara", name: "Cara", score: 0, forfeited: false },
            { playerKey: "alice", name: "Alice", score: 11, forfeited: true },
            { playerKey: "bob", name: "Bob", score: 0, forfeited: true },
          ],
          forfeit: true,
        },
      },
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "cara", name: "Cara", score: 0, forfeited: false },
            { playerKey: "alice", name: "Alice", score: 11, forfeited: true },
            { playerKey: "bob", name: "Bob", score: 0, forfeited: true },
          ],
          draw: false,
        },
      },
    ]);

    // Scenario B: Alice Leaves (2 left), Bob Drops -> Match waits out Bob's grace before deciding
    const bDrop = act(aLeft.match, { type: "Drop", playerKey: "bob" }, 6000);
    assert.equal(bDrop.match.phase, MATCH_PHASES.RACE);
    assert.equal(bDrop.effects.wakeAt, 6000 + REJOIN_GRACE_MS);

    // Subcase B1: Bob rejoins within grace -> Match continues
    const bRejoin = act(
      bDrop.match,
      { type: "Rejoin", playerKey: "bob" },
      10000
    );
    assert.equal(bRejoin.match.phase, MATCH_PHASES.RACE);
    assert.equal(bRejoin.effects.wakeAt, raceEndsAt);

    // Subcase B2: Bob's grace expires -> only Cara left -> Match Over with Scores as they stand
    const bExpired = act(bDrop.match, { type: "Wake" }, 6000 + REJOIN_GRACE_MS);
    assert.equal(bExpired.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(bExpired.effects.wakeAt, null);
    assert.deepEqual(bExpired.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          leaderboard: [
            { playerKey: "cara", name: "Cara", score: 0, forfeited: false },
            { playerKey: "alice", name: "Alice", score: 11, forfeited: true },
            { playerKey: "bob", name: "Bob", score: 0, forfeited: true },
          ],
          draw: false,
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
    assert.equal(cLeftWhileGrace.effects.messages[0].to, "cara");
    assert.equal(cLeftWhileGrace.effects.messages[1].type, "MatchOver");
    assert.equal(cLeftWhileGrace.effects.messages[1].to, "all");
  });
});

const blitzSettings = (overrides) =>
  buildMatchSettings(MODES.DUEL_BLITZ, overrides);

function startBlitzRace(letter1, letter2, settings = blitzSettings()) {
  const { match: m0 } = createMatch(
    MATCH_MODES.DUEL_BLITZ,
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

describe("Match (Duel Blitz)", () => {
  it("runs Countdown -> Pick (round 1) -> Race and claims distinct words with length-weighted Points without ending Race early", () => {
    const settings = blitzSettings();
    const { match: m0, effects: e0 } = createMatch(
      MATCH_MODES.DUEL_BLITZ,
      settings,
      twoPlayers(),
      0
    );
    assert.equal(m0.phase, MATCH_PHASES.COUNTDOWN);
    assert.equal(e0.wakeAt, settings.countdownMs);

    const { match: mPick, effects: ePick } = act(
      m0,
      { type: "Wake" },
      settings.countdownMs
    );
    assert.equal(mPick.phase, MATCH_PHASES.PICK);
    assert.equal(mPick.round, 1);
    assert.deepEqual(mPick.claimedWords, []);
    assert.deepEqual(ePick.messages, [
      {
        to: "all",
        type: "Pick",
        payload: { endsAt: settings.countdownMs + settings.pickMs, round: 1 },
      },
    ]);

    const { match: m1 } = act(
      mPick,
      { type: "Pick", playerKey: "alice", letter: "S" },
      settings.countdownMs + 100
    );
    const { match: mRace, effects: eRace } = act(
      m1,
      { type: "Pick", playerKey: "bob", letter: "E" },
      settings.countdownMs + 200
    );
    const raceEndsAt = settings.countdownMs + 200 + settings.raceMs;
    assert.equal(mRace.phase, MATCH_PHASES.RACE);
    assert.equal(eRace.wakeAt, raceEndsAt);
    assert.deepEqual(eRace.messages, [
      {
        to: "all",
        type: "Race",
        payload: {
          letterPair: ["S", "E"],
          endsAt: raceEndsAt,
          round: 1,
          claimedWords: [],
        },
      },
    ]);

    // "she" = 3 letters -> 1 + (3 - 3) = 1 pt
    const c1 = act(
      mRace,
      { type: "Attempt", playerKey: "alice", word: "SHE" },
      settings.countdownMs + 1000
    );
    assert.equal(c1.match.phase, MATCH_PHASES.RACE);
    assert.equal(c1.effects.wakeAt, raceEndsAt);
    assert.deepEqual(c1.effects.messages, [
      {
        to: "all",
        type: "WordClaimed",
        payload: {
          playerKey: "alice",
          word: "she",
          points: 1,
          scores: { alice: 1, bob: 0 },
          claimedWords: [{ word: "she", playerKey: "alice", points: 1 }],
          round: 1,
        },
      },
    ]);

    // Duplicate by opponent -> rejected with "Already claimed"
    const dupOpp = act(
      c1.match,
      { type: "Attempt", playerKey: "bob", word: "she" },
      settings.countdownMs + 1500
    );
    assert.equal(dupOpp.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(dupOpp.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: { playerKey: "bob", text: "she", reason: "Already claimed" },
      },
    ]);

    // Duplicate by self -> rejected with "Already claimed"
    const dupSelf = act(
      dupOpp.match,
      { type: "Attempt", playerKey: "alice", word: " SHE " },
      settings.countdownMs + 1600
    );
    assert.deepEqual(dupSelf.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: {
          playerKey: "alice",
          text: " SHE ",
          reason: "Already claimed",
        },
      },
    ]);

    // "stone" = 5 letters -> 1 + (5 - 3) = 3 pts
    const c2 = act(
      dupSelf.match,
      { type: "Attempt", playerKey: "bob", word: "stone" },
      settings.countdownMs + 2000
    );
    assert.equal(c2.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(c2.effects.messages, [
      {
        to: "all",
        type: "WordClaimed",
        payload: {
          playerKey: "bob",
          word: "stone",
          points: 3,
          scores: { alice: 1, bob: 3 },
          claimedWords: [
            { word: "she", playerKey: "alice", points: 1 },
            { word: "stone", playerKey: "bob", points: 3 },
          ],
          round: 1,
        },
      },
    ]);

    // Invalid word still rejected with validation reason
    const invalid = act(
      c2.match,
      { type: "Attempt", playerKey: "alice", word: "se" },
      settings.countdownMs + 2500
    );
    assert.deepEqual(invalid.effects.messages, [
      {
        to: "all",
        type: "AttemptFailed",
        payload: { playerKey: "alice", text: "se", reason: "Min 3 chars" },
      },
    ]);
  });

  it("summarizes Round Result between Rounds, resets shared pool next Pick, and declares winner or Draw after final Round", () => {
    const settings = blitzSettings({ rounds: 2 });
    const { match: r1Race, effects: r1Effects } = startBlitzRace(
      "S",
      "E",
      settings
    );

    const a1 = act(
      r1Race,
      { type: "Attempt", playerKey: "alice", word: "stone" },
      5000
    ); // +3
    const r1End = act(a1.match, { type: "Wake" }, r1Effects.wakeAt);
    assert.equal(r1End.match.phase, MATCH_PHASES.ROUND_RESULT);
    const resultEndsAt = r1Effects.wakeAt + settings.roundResultMs;
    assert.equal(r1End.effects.wakeAt, resultEndsAt);
    assert.deepEqual(r1End.effects.messages, [
      {
        to: "all",
        type: "RoundResult",
        payload: {
          winnerKey: null,
          word: null,
          points: null,
          scores: { alice: 3, bob: 0 },
          claimedWords: [{ word: "stone", playerKey: "alice", points: 3 }],
          round: 1,
          endsAt: resultEndsAt,
        },
      },
    ]);

    // Next Pick increments Round and clears claimedWords & roundPoints
    const r2Pick = act(r1End.match, { type: "Wake" }, resultEndsAt);
    assert.equal(r2Pick.match.phase, MATCH_PHASES.PICK);
    assert.equal(r2Pick.match.round, 2);
    assert.deepEqual(r2Pick.match.claimedWords, []);
    assert.equal(r2Pick.match.players[0].roundPoints, 0);

    const p1 = act(
      r2Pick.match,
      { type: "Pick", playerKey: "alice", letter: "S" },
      resultEndsAt + 100
    );
    const r2Race = act(
      p1.match,
      { type: "Pick", playerKey: "bob", letter: "E" },
      resultEndsAt + 200
    );

    // Bob can claim "stone" in Round 2 because the pool reset -> ties match 3-3
    const b1 = act(
      r2Race.match,
      { type: "Attempt", playerKey: "bob", word: "stone" },
      resultEndsAt + 1000
    );
    const drawEnd = act(b1.match, { type: "Wake" }, r2Race.effects.wakeAt);
    assert.equal(drawEnd.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(drawEnd.match.draw, true);
    assert.equal(drawEnd.effects.wakeAt, null);
    assert.deepEqual(drawEnd.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: null,
          winningWord: null,
          points: null,
          scores: { alice: 3, bob: 3 },
          draw: true,
          claimedWords: [{ word: "stone", playerKey: "bob", points: 3 }],
          round: 2,
        },
      },
    ]);

    // Non-tied final Round declares higher Score winner
    const a2 = act(
      b1.match,
      { type: "Attempt", playerKey: "alice", word: "she" },
      resultEndsAt + 1500
    ); // alice 4, bob 3
    const winEnd = act(a2.match, { type: "Wake" }, r2Race.effects.wakeAt);
    assert.equal(winEnd.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.equal(winEnd.match.draw, false);
    assert.equal(winEnd.effects.messages[0].payload.winnerKey, "alice");
    assert.deepEqual(winEnd.effects.messages[0].payload.scores, {
      alice: 4,
      bob: 3,
    });
  });

  it("shares Duel Drop pause (15s grace), Rejoin resume, grace-expiry Forfeit, and immediate Leave Forfeit", () => {
    const settings = blitzSettings();
    const { match: r1Race, effects: r1Effects } = startBlitzRace(
      "S",
      "E",
      settings
    );
    const claimed = act(
      r1Race,
      { type: "Attempt", playerKey: "alice", word: "stone" },
      4000
    );

    const dropAt = 6000;
    const expectedRemaining = r1Effects.wakeAt - dropAt;
    const dropped = act(
      claimed.match,
      { type: "Drop", playerKey: "bob" },
      dropAt
    );
    assert.equal(dropped.match.paused, true);
    assert.equal(dropped.match.pausedRemainingMs, expectedRemaining);
    assert.equal(dropped.effects.wakeAt, dropAt + REJOIN_GRACE_MS);
    assert.equal(dropped.effects.messages[0].type, "Paused");
    assert.equal(dropped.effects.messages[0].to, "alice");

    // Rejoin within grace resumes with claimedWords intact
    const rejoinAt = dropAt + 3000;
    const resumed = act(
      dropped.match,
      { type: "Rejoin", playerKey: "bob" },
      rejoinAt
    );
    assert.equal(resumed.match.paused, false);
    assert.equal(resumed.effects.wakeAt, rejoinAt + expectedRemaining);
    assert.deepEqual(resumed.match.claimedWords, [
      { word: "stone", playerKey: "alice", points: 3 },
    ]);
    assert.equal(resumed.effects.messages[0].type, "Resumed");

    // Grace expiry forfeits dropped player (draw: false)
    const expired = act(
      dropped.match,
      { type: "Wake" },
      dropAt + REJOIN_GRACE_MS
    );
    assert.equal(expired.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.deepEqual(expired.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "alice",
          winningWord: null,
          points: null,
          scores: { alice: 3, bob: 0 },
          draw: false,
          forfeit: true,
          forfeitedBy: "bob",
        },
      },
    ]);

    // Immediate Leave forfeits leaver (draw: false)
    const left = act(
      claimed.match,
      { type: "Leave", playerKey: "alice" },
      7000
    );
    assert.equal(left.match.phase, MATCH_PHASES.MATCH_OVER);
    assert.deepEqual(left.effects.messages, [
      {
        to: "all",
        type: "MatchOver",
        payload: {
          winnerKey: "bob",
          winningWord: null,
          points: null,
          scores: { alice: 3, bob: 0 },
          draw: false,
          forfeit: true,
          forfeitedBy: "alice",
        },
      },
    ]);
  });
});

describe("Match read projection (getMatchSnapshot & isPlayerForfeited)", () => {
  it("resolves roundResult.winnerName in Royale ROUND_RESULT and tracks forfeit status", () => {
    const settings = buildMatchSettings(MODES.ROYALE, { rounds: 2 });
    const players = [
      { key: "p1", name: "Alice" },
      { key: "p2", name: "Bob" },
      { key: "p3", name: "Cara" },
    ];
    let { match } = createMatch(MATCH_MODES.ROYALE, settings, players, 0);
    const letters = ["S", "E"];
    let i = 0;
    match = act(match, { type: "Wake" }, settings.countdownMs, {
      randomLetter: () => letters[i++ % letters.length],
    }).match;
    match = act(
      match,
      { type: "Attempt", playerKey: "p1", word: "stone" },
      settings.countdownMs + 500
    ).match;
    match = act(
      match,
      { type: "Wake" },
      settings.countdownMs + settings.raceMs
    ).match;

    const snap = getMatchSnapshot(match);
    assert.equal(snap.phase, MATCH_PHASES.ROUND_RESULT);
    assert.equal(snap.isActive, true);
    assert.deepEqual(snap.roundResult, {
      winnerKey: "p1",
      winnerName: "Alice",
      word: "stone",
      points: null,
    });
    assert.equal(isPlayerForfeited(match, "p2"), false);

    match = act(
      match,
      { type: "Leave", playerKey: "p2" },
      settings.countdownMs + settings.raceMs + 100
    ).match;
    assert.equal(isPlayerForfeited(match, "p2"), true);
    assert.equal(getMatchSnapshot(match).forfeit, true);
  });
});

describe("Royale Match Over standings after a Forfeit", () => {
  const settings = buildMatchSettings(MODES.ROYALE, { rounds: 1 });
  const seats = ["alice", "bob", "cara"].map((key) => ({ key, name: key }));

  // Alice is the only one to Finish, so leads on Score, and then leaves.
  function raceWithLeavingLeader(players) {
    const { match: countdown } = createMatch(
      MATCH_MODES.ROYALE,
      settings,
      players,
      0
    );
    const now = settings.countdownMs;
    const letters = ["S", "E"];
    const race = act(countdown, { type: "Wake" }, now, {
      randomLetter: () => letters.shift(),
    });
    const finish = act(
      race.match,
      { type: "Attempt", playerKey: "alice", word: "scale" },
      now
    );
    return act(finish.match, { type: "Leave", playerKey: "alice" }, now);
  }

  const finalPayload = (res) =>
    res.effects.messages.find((m) => m.type === "MatchOver" && m.to === "all")
      .payload;

  it("gives the win to the last player left, with the Forfeited leader last but keeping their Score", () => {
    const res = raceWithLeavingLeader(seats.slice(0, 2));
    const { leaderboard, draw } = finalPayload(res);
    assert.deepEqual(
      leaderboard.map((e) => [e.playerKey, e.forfeited]),
      [
        ["bob", false],
        ["alice", true],
      ]
    );
    assert.ok(leaderboard[1].score > leaderboard[0].score);
    assert.equal(draw, false);
    assert.deepEqual(getMatchSnapshot(res.match).leaderboard, leaderboard);
  });

  it("calls a Draw only between players who stayed", () => {
    const res = act(
      raceWithLeavingLeader(seats).match,
      { type: "Wake" },
      Number.MAX_SAFE_INTEGER
    );
    const { leaderboard, draw } = finalPayload(res);
    // Bob and Cara both scored nothing, and Alice's higher Score doesn't count
    assert.equal(draw, true);
    assert.equal(leaderboard[2].playerKey, "alice");
  });
});
