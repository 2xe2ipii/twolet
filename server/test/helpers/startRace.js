const assert = require("node:assert/strict");
const { MODES } = require("../../src/constants");
const { buildMatchSettings } = require("../../src/matchSettings");
const {
  MATCH_MODES,
  MATCH_PHASES,
  createMatch,
  act,
} = require("../../src/match");

/** A Match between Alice and Bob, just into its first Race on `letterPair`. */
function startRace(mode, letterPair) {
  const settings = buildMatchSettings(MODES[mode]);
  const letters = [...letterPair];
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
  assert.deepEqual(match.letterPair, letterPair);
  return { match, now: now + 1 };
}

module.exports = { startRace };
