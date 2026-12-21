const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES } = require("../src/constants");
const { buildMatchSettings } = require("../src/matchSettings");

describe("buildMatchSettings", () => {
  it("returns Duel defaults", () => {
    const settings = buildMatchSettings(MODES.DUEL);

    assert.deepEqual(settings, {
      scoreToWin: 10,
      minAnswerLength: 5,
      rounds: null,
      minPlayers: 2,
      maxPlayers: 2,
      pointsTable: null,
      pointsAfterTable: null,
      countdownMs: 3000,
      pickMs: 5000,
      raceMs: 20000,
      roundResultMs: 3000,
    });
  });

  it("returns Royale defaults with 10 Rounds", () => {
    const settings = buildMatchSettings(MODES.ROYALE);

    assert.deepEqual(settings, {
      scoreToWin: null,
      minAnswerLength: 4,
      rounds: 10,
      minPlayers: 2,
      maxPlayers: 10,
      pointsTable: [10, 8, 6, 4, 2],
      pointsAfterTable: 1,
      countdownMs: 3000,
      pickMs: null,
      raceMs: 20000,
      roundResultMs: 7000,
    });
  });

  it("applies the Royale Rounds override within limits", () => {
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: 15 }).rounds, 15);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: 1 }).rounds, 1);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: 30 }).rounds, 30);
  });

  it("clamps Royale Rounds override to its limits", () => {
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: 0 }).rounds, 1);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: -5 }).rounds, 1);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: 99 }).rounds, 30);
  });

  it("falls back to default Royale Rounds for invalid override values", () => {
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: undefined }).rounds,
      10
    );
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: null }).rounds, 10);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: NaN }).rounds, 10);
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: "abc" }).rounds,
      10
    );
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: Infinity }).rounds,
      10
    );
  });

  it("ignores non-Rounds overrides and ignores Rounds override in Duel", () => {
    const duel = buildMatchSettings(MODES.DUEL, {
      rounds: 15,
      scoreToWin: 99,
      raceMs: 1000,
    });
    assert.equal(duel.rounds, null);
    assert.equal(duel.scoreToWin, 10);
    assert.equal(duel.raceMs, 20000);

    const royale = buildMatchSettings(MODES.ROYALE, {
      rounds: 20,
      raceMs: 1000,
      minAnswerLength: 99,
    });
    assert.equal(royale.rounds, 20);
    assert.equal(royale.raceMs, 20000);
    assert.equal(royale.minAnswerLength, 4);
  });

  it("freezes the returned settings so they cannot change mid-Match", () => {
    const royale = buildMatchSettings(MODES.ROYALE);
    assert.equal(Object.isFrozen(royale), true);
    assert.equal(Object.isFrozen(royale.pointsTable), true);
  });

  it("throws on an unknown mode", () => {
    assert.throws(() => buildMatchSettings("UNKNOWN"), /Unknown mode/);
  });
});
