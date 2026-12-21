const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES, isDuelMode } = require("../src/constants");
const {
  DEFAULT_MATCH_SETTINGS,
  MATCH_SETTINGS_LIMITS,
  buildMatchSettings,
} = require("../src/matchSettings");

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
    const { min, max } = MATCH_SETTINGS_LIMITS.rounds;
    const mid = Math.floor((min + max) / 2);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: mid }).rounds, mid);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: min }).rounds, min);
    assert.equal(buildMatchSettings(MODES.ROYALE, { rounds: max }).rounds, max);
  });

  it("clamps Royale Rounds override to its limits", () => {
    const { min, max } = MATCH_SETTINGS_LIMITS.rounds;
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: min - 1 }).rounds,
      min
    );
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: min - 6 }).rounds,
      min
    );
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: max + 69 }).rounds,
      max
    );
  });

  it("falls back to default Royale Rounds for invalid override values", () => {
    const defaultRounds = DEFAULT_MATCH_SETTINGS[MODES.ROYALE].rounds;
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: undefined }).rounds,
      defaultRounds
    );
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: null }).rounds,
      defaultRounds
    );
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: NaN }).rounds,
      defaultRounds
    );
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: "abc" }).rounds,
      defaultRounds
    );
    assert.equal(
      buildMatchSettings(MODES.ROYALE, { rounds: Infinity }).rounds,
      defaultRounds
    );
  });

  it("clamps all Host Match Settings overrides within safe server-side bounds", () => {
    const duelLow = buildMatchSettings(MODES.DUEL, {
      minAnswerLength: MATCH_SETTINGS_LIMITS.minAnswerLength.min - 2,
      scoreToWin: MATCH_SETTINGS_LIMITS.scoreToWin.min - 1,
      rounds: 15,
      countdownMs: MATCH_SETTINGS_LIMITS.countdownMs.min - 800,
      pickMs: MATCH_SETTINGS_LIMITS.pickMs.min - 1500,
      raceMs: MATCH_SETTINGS_LIMITS.raceMs.min - 4000,
      roundResultMs: MATCH_SETTINGS_LIMITS.roundResultMs.min - 900,
    });
    assert.equal(
      duelLow.minAnswerLength,
      MATCH_SETTINGS_LIMITS.minAnswerLength.min
    );
    assert.equal(duelLow.scoreToWin, MATCH_SETTINGS_LIMITS.scoreToWin.min);
    assert.equal(duelLow.rounds, null);
    assert.equal(duelLow.countdownMs, MATCH_SETTINGS_LIMITS.countdownMs.min);
    assert.equal(duelLow.pickMs, MATCH_SETTINGS_LIMITS.pickMs.min);
    assert.equal(duelLow.raceMs, MATCH_SETTINGS_LIMITS.raceMs.min);
    assert.equal(
      duelLow.roundResultMs,
      MATCH_SETTINGS_LIMITS.roundResultMs.min
    );

    const duelHigh = buildMatchSettings(MODES.DUEL, {
      minAnswerLength: MATCH_SETTINGS_LIMITS.minAnswerLength.max + 89,
      scoreToWin: MATCH_SETTINGS_LIMITS.scoreToWin.max + 400,
      countdownMs: MATCH_SETTINGS_LIMITS.countdownMs.max + 89999,
      pickMs: MATCH_SETTINGS_LIMITS.pickMs.max + 69999,
      raceMs: MATCH_SETTINGS_LIMITS.raceMs.max + 879999,
      roundResultMs: MATCH_SETTINGS_LIMITS.roundResultMs.max + 84999,
    });
    assert.equal(
      duelHigh.minAnswerLength,
      MATCH_SETTINGS_LIMITS.minAnswerLength.max
    );
    assert.equal(duelHigh.scoreToWin, MATCH_SETTINGS_LIMITS.scoreToWin.max);
    assert.equal(duelHigh.countdownMs, MATCH_SETTINGS_LIMITS.countdownMs.max);
    assert.equal(duelHigh.pickMs, MATCH_SETTINGS_LIMITS.pickMs.max);
    assert.equal(duelHigh.raceMs, MATCH_SETTINGS_LIMITS.raceMs.max);
    assert.equal(
      duelHigh.roundResultMs,
      MATCH_SETTINGS_LIMITS.roundResultMs.max
    );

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
    const duelDefaults = DEFAULT_MATCH_SETTINGS[MODES.DUEL];
    const duel = buildMatchSettings(MODES.DUEL, {
      minAnswerLength: "5",
      scoreToWin: NaN,
      countdownMs: Infinity,
      pickMs: -Infinity,
      raceMs: null,
      roundResultMs: undefined,
    });
    assert.equal(duel.minAnswerLength, duelDefaults.minAnswerLength);
    assert.equal(duel.scoreToWin, duelDefaults.scoreToWin);
    assert.equal(duel.countdownMs, duelDefaults.countdownMs);
    assert.equal(duel.pickMs, duelDefaults.pickMs);
    assert.equal(duel.raceMs, duelDefaults.raceMs);
    assert.equal(duel.roundResultMs, duelDefaults.roundResultMs);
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
      minAnswerLength: MATCH_SETTINGS_LIMITS.minAnswerLength.min - 1,
    });
    assert.equal(clamped.scoreToWin, null);
    assert.equal(clamped.rounds, 8);
    assert.equal(clamped.raceMs, 40000);
    assert.equal(
      clamped.minAnswerLength,
      MATCH_SETTINGS_LIMITS.minAnswerLength.min
    );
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
