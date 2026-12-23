const { MODES } = require("./constants");

const DEFAULT_MATCH_SETTINGS = Object.freeze({
  [MODES.DUEL]: Object.freeze({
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
  }),
  [MODES.DUEL_BLITZ]: Object.freeze({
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
  }),
  [MODES.ROYALE]: Object.freeze({
    scoreToWin: null,
    minAnswerLength: 3,
    rounds: 10,
    minPlayers: 2,
    maxPlayers: 10,
    pointsTable: Object.freeze([10, 8, 6, 4, 2]),
    pointsAfterTable: 1,
    countdownMs: 3000,
    pickMs: null,
    raceMs: 20000,
    roundResultMs: 7000,
  }),
});

const MATCH_SETTINGS_LIMITS = Object.freeze({
  minAnswerLength: Object.freeze({ min: 3, max: 10 }),
  scoreToWin: Object.freeze({ min: 1, max: 100 }),
  rounds: Object.freeze({ min: 1, max: 30 }),
  countdownMs: Object.freeze({ min: 1000, max: 10000 }),
  pickMs: Object.freeze({ min: 2000, max: 30000 }),
  raceMs: Object.freeze({ min: 5000, max: 120000 }),
  roundResultMs: Object.freeze({ min: 1000, max: 15000 }),
});

/** A Royale only deals Letter Pairs with at least this many everyday Answers. */
const FAIR_PAIR_EVERYDAY_ANSWERS = 5;

const ROUNDS_LIMITS = MATCH_SETTINGS_LIMITS.rounds;

function clampInteger(value, limits, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const truncated = Math.trunc(value);
  return Math.min(limits.max, Math.max(limits.min, truncated));
}

function buildMatchSettings(mode, overrides = {}) {
  const defaults = DEFAULT_MATCH_SETTINGS[mode];
  if (!defaults) {
    throw new Error(`Unknown mode: ${mode}`);
  }

  const next = { ...defaults };

  if (overrides && typeof overrides === "object") {
    for (const [key, limits] of Object.entries(MATCH_SETTINGS_LIMITS)) {
      if (defaults[key] === null) continue;
      if (key in overrides) {
        next[key] = clampInteger(overrides[key], limits, defaults[key]);
      }
    }
  }

  return Object.freeze(next);
}

const QUICK_MATCH_SETTINGS = buildMatchSettings(MODES.DUEL);

module.exports = {
  DEFAULT_MATCH_SETTINGS,
  MATCH_SETTINGS_LIMITS,
  ROUNDS_LIMITS,
  FAIR_PAIR_EVERYDAY_ANSWERS,
  QUICK_MATCH_SETTINGS,
  buildMatchSettings,
};
