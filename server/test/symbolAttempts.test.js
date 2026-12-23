const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MATCH_PHASES, act } = require("../src/match");
const { startRace } = require("./helpers/startRace");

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

describe("Attempts containing symbols", () => {
  for (const mode of ["DUEL", "DUEL_BLITZ", "ROYALE"]) {
    it(`are rejected as not a word in ${mode}, and the Race goes on`, () => {
      const { match, now } = startRace(mode, ["C", "T"]);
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
