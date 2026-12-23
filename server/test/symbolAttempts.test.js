const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES } = require("../src/constants");
const { buildMatchSettings } = require("../src/matchSettings");
const { MATCH_MODES, MATCH_PHASES, createMatch, act } = require("../src/match");

const SYMBOL_ATTEMPTS = [
  "c.t",
  "c.*t",
  "c|t",
  `c${"|".repeat(98)}t`,
  "c(t",
  "c;[;;;';';';][][;;[][;t",
  "c(\\",
  "cat\ncat",
];

function startRace(mode) {
  const settings = buildMatchSettings(MODES[mode]);
  const letters = ["C", "T"];
  const deps = { randomLetter: () => letters.shift() };
  const players = [
    { key: "alice", name: "Alice" },
    { key: "bob", name: "Bob" },
  ];
  let { match } = createMatch(MATCH_MODES[mode], settings, players, 0);
  let now = settings.countdownMs;
  ({ match } = act(match, { type: "Wake" }, now, deps));
  if (match.phase === MATCH_PHASES.PICK) {
    now += settings.pickMs;
    ({ match } = act(match, { type: "Wake" }, now, deps));
  }
  assert.equal(match.phase, MATCH_PHASES.RACE);
  assert.deepEqual(match.letterPair, ["C", "T"]);
  return { match, now: now + 1 };
}

describe("Attempts containing symbols", () => {
  for (const mode of ["DUEL", "DUEL_BLITZ", "ROYALE"]) {
    it(`are rejected as not a word in ${mode}, and the Race goes on`, () => {
      const { match, now } = startRace(mode);
      for (const word of SYMBOL_ATTEMPTS) {
        const result = act(
          match,
          { type: "Attempt", playerKey: "alice", word },
          now
        );
        const [message] = result.effects.messages;
        assert.equal(message.type, "AttemptFailed", word);
        assert.equal(message.payload.reason, "Not a word", word);
        assert.equal(result.match.phase, MATCH_PHASES.RACE);
      }

      const real = act(
        match,
        { type: "Attempt", playerKey: "alice", word: "cat" },
        now
      );
      assert.notEqual(real.effects.messages[0].type, "AttemptFailed");
    });
  }
});
