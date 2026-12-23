const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES } = require("../src/constants");
const { buildMatchSettings } = require("../src/matchSettings");
const { MATCH_MODES, MATCH_PHASES, createMatch, act } = require("../src/match");

const dealing = (letters) => {
  const rest = [...letters];
  return {
    randomLetter: () => {
      assert.ok(rest.length > 0, "asked for more letters than expected");
      return rest.shift();
    },
  };
};

function start(mode, overrides) {
  const settings = buildMatchSettings(MODES[mode], overrides);
  const players = [
    { key: "alice", name: "Alice" },
    { key: "bob", name: "Bob" },
  ];
  const { match } = createMatch(MATCH_MODES[mode], settings, players, 0);
  return { match, settings, now: settings.countdownMs };
}

function startPick(mode, overrides) {
  const { match, settings, now } = start(mode, overrides);
  return { match: act(match, { type: "Wake" }, now).match, settings, now };
}

function pickBoth(match, [aliceLetter, bobLetter], now) {
  const picked = act(
    match,
    { type: "Pick", playerKey: "alice", letter: aliceLetter },
    now
  );
  return act(
    picked.match,
    { type: "Pick", playerKey: "bob", letter: bobLetter },
    now
  );
}

describe("Letter Pairs dealt in a Royale", () => {
  it("skip pairs with no Answer, and pairs with only obscure ones", () => {
    const { match, now } = start("ROYALE");
    // Nothing fits B + Q; only "quadruplex" and "quincunx" fit Q + X.
    const race = act(match, { type: "Wake" }, now, dealing("BQQXCT"));
    assert.deepEqual(race.match.letterPair, ["C", "T"]);
  });

  it("are fair in later Rounds too", () => {
    const { match, settings, now } = start("ROYALE");
    let next = act(match, { type: "Wake" }, now, dealing("CT")).match;
    next = act(next, { type: "Wake" }, next.phaseEndsAt).match;
    assert.equal(next.phase, MATCH_PHASES.ROUND_RESULT);
    next = act(next, { type: "Wake" }, next.phaseEndsAt, dealing("QQSE")).match;
    assert.equal(next.round, 2);
    assert.deepEqual(next.letterPair, ["S", "E"]);
    assert.ok(settings.rounds >= 2);
  });

  it("are fair for the Match's own minimum Answer length", () => {
    // Everyday words like "blow" fit B + W, but none are ten letters long.
    const short = start("ROYALE", { minAnswerLength: 3 });
    const shortRace = act(
      short.match,
      { type: "Wake" },
      short.now,
      dealing("BWSE")
    );
    assert.deepEqual(shortRace.match.letterPair, ["B", "W"]);

    const long = start("ROYALE", { minAnswerLength: 10 });
    const longRace = act(
      long.match,
      { type: "Wake" },
      long.now,
      dealing("BWSE")
    );
    assert.deepEqual(longRace.match.letterPair, ["S", "E"]);
  });
});

describe("Letter Pairs picked in a Duel", () => {
  for (const mode of ["DUEL", "DUEL_BLITZ"]) {
    it(`go back to Pick when no Answer exists (${mode})`, () => {
      const { match, settings, now } = startPick(mode);
      const pickedAt = now + 1000;
      const retry = pickBoth(match, "BQ", pickedAt);

      assert.equal(retry.match.phase, MATCH_PHASES.PICK);
      assert.equal(retry.match.round, match.round);
      assert.ok(retry.match.players.every((p) => p.pickedLetter === null));
      const [message] = retry.effects.messages;
      assert.equal(message.type, "Pick");
      assert.deepEqual(message.payload.impossiblePair, ["B", "Q"]);
      assert.equal(message.payload.endsAt, pickedAt + settings.pickMs);
      assert.equal(retry.effects.wakeAt, pickedAt + settings.pickMs);

      const race = pickBoth(retry.match, "CT", pickedAt + 1);
      assert.equal(race.match.phase, MATCH_PHASES.RACE);
    });
  }

  it("may be nasty, as long as one Answer exists", () => {
    const { match, now } = startPick("DUEL");
    assert.equal(pickBoth(match, "QX", now).match.phase, MATCH_PHASES.RACE);
  });

  it("must have an Answer of the Match's own minimum length", () => {
    // "quiz" and "quartz" are the only Answers to Q + Z.
    const short = startPick("DUEL", { minAnswerLength: 6 });
    const long = startPick("DUEL", { minAnswerLength: 7 });
    assert.equal(
      pickBoth(short.match, "QZ", short.now).match.phase,
      MATCH_PHASES.RACE
    );
    assert.equal(
      pickBoth(long.match, "QZ", long.now).match.phase,
      MATCH_PHASES.PICK
    );
  });

  it("get a random letter that works when a player runs out of time", () => {
    const { match, settings, now } = startPick("DUEL");
    const picked = act(
      match,
      { type: "Pick", playerKey: "bob", letter: "Q" },
      now
    ).match;
    const race = act(
      picked,
      { type: "Wake" },
      now + settings.pickMs,
      dealing("BJT")
    );
    assert.equal(race.match.phase, MATCH_PHASES.RACE);
    assert.deepEqual(race.match.letterPair, ["T", "Q"]);
  });
});
