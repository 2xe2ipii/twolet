const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, isDuelMode } = require("../src/constants");
const { buildMatchSettings } = require("../src/matchSettings");

describe("buildMatchSettings", () => {
  it("returns Duel defaults", () => {
    const settings = buildMatchSettings(MODES.DUEL);

    assert.deepEqual(settings, {
      scoreToWin: 15,
      minAnswerLength: 3,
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
      minAnswerLength: 3,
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

  it("clamps all Host Match Settings overrides within safe server-side bounds", () => {
    const duelLow = buildMatchSettings(MODES.DUEL, {
      minAnswerLength: 1,
      scoreToWin: 0,
      rounds: 15,
      countdownMs: 200,
      pickMs: 500,
      raceMs: 1000,
      roundResultMs: 100,
    });
    assert.equal(duelLow.minAnswerLength, 3);
    assert.equal(duelLow.scoreToWin, 1);
    assert.equal(duelLow.rounds, null);
    assert.equal(duelLow.countdownMs, 1000);
    assert.equal(duelLow.pickMs, 2000);
    assert.equal(duelLow.raceMs, 5000);
    assert.equal(duelLow.roundResultMs, 1000);

    const duelHigh = buildMatchSettings(MODES.DUEL, {
      minAnswerLength: 99,
      scoreToWin: 500,
      countdownMs: 99999,
      pickMs: 99999,
      raceMs: 999999,
      roundResultMs: 99999,
    });
    assert.equal(duelHigh.minAnswerLength, 10);
    assert.equal(duelHigh.scoreToWin, 100);
    assert.equal(duelHigh.countdownMs, 10000);
    assert.equal(duelHigh.pickMs, 30000);
    assert.equal(duelHigh.raceMs, 120000);
    assert.equal(duelHigh.roundResultMs, 15000);

    const royaleClamped = buildMatchSettings(MODES.ROYALE, {
      scoreToWin: 50,
      pickMs: 8000,
      rounds: 20,
      minAnswerLength: 5.9,
      raceMs: 45000.8,
      countdownMs: 4000,
      roundResultMs: 5000,
    });
    assert.equal(royaleClamped.scoreToWin, null);
    assert.equal(royaleClamped.pickMs, null);
    assert.equal(royaleClamped.rounds, 20);
    assert.equal(royaleClamped.minAnswerLength, 5);
    assert.equal(royaleClamped.raceMs, 45000);
    assert.equal(royaleClamped.countdownMs, 4000);
    assert.equal(royaleClamped.roundResultMs, 5000);
  });

  it("ignores non-finite and non-numeric override values", () => {
    const duel = buildMatchSettings(MODES.DUEL, {
      minAnswerLength: "5",
      scoreToWin: NaN,
      countdownMs: Infinity,
      pickMs: -Infinity,
      raceMs: null,
      roundResultMs: undefined,
    });
    assert.equal(duel.minAnswerLength, 3);
    assert.equal(duel.scoreToWin, 15);
    assert.equal(duel.countdownMs, 3000);
    assert.equal(duel.pickMs, 5000);
    assert.equal(duel.raceMs, 20000);
    assert.equal(duel.roundResultMs, 3000);
  });

  it("returns Duel Blitz defaults with 5 Rounds and 25s Race", () => {
    const settings = buildMatchSettings(MODES.DUEL_BLITZ);

    assert.deepEqual(settings, {
      scoreToWin: null,
      minAnswerLength: 3,
      rounds: 5,
      minPlayers: 2,
      maxPlayers: 2,
      pointsTable: null,
      pointsAfterTable: null,
      countdownMs: 3000,
      pickMs: 5000,
      raceMs: 25000,
      roundResultMs: 5000,
    });
    assert.equal(Object.isFrozen(settings), true);

    const clamped = buildMatchSettings(MODES.DUEL_BLITZ, {
      scoreToWin: 20,
      rounds: 8,
      raceMs: 40000,
      minAnswerLength: 2,
    });
    assert.equal(clamped.scoreToWin, null);
    assert.equal(clamped.rounds, 8);
    assert.equal(clamped.raceMs, 40000);
    assert.equal(clamped.minAnswerLength, 3);
  });

  it("identifies Duel modes with isDuelMode", () => {
    assert.equal(isDuelMode(MODES.DUEL), true);
    assert.equal(isDuelMode(MODES.DUEL_BLITZ), true);
    assert.equal(isDuelMode(MODES.ROYALE), false);
    assert.equal(isDuelMode("UNKNOWN"), false);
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
