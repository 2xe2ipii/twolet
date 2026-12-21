const { MODES } = require("./constants");

const DEFAULT_MATCH_SETTINGS = Object.freeze({
  [MODES.CLASSIC]: Object.freeze({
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
  }),
  [MODES.ROYALE]: Object.freeze({
    scoreToWin: null,
    minAnswerLength: 4,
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

const ROUNDS_LIMITS = Object.freeze({ min: 1, max: 30 });

function resolveRounds(value, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const rounded = Math.trunc(value);
  return Math.min(ROUNDS_LIMITS.max, Math.max(ROUNDS_LIMITS.min, rounded));
}

function buildMatchSettings(mode, overrides = {}) {
  const defaults = DEFAULT_MATCH_SETTINGS[mode];
  if (!defaults) {
    throw new Error(`Unknown mode: ${mode}`);
  }

  const next = { ...defaults };

  if (mode === MODES.ROYALE && overrides && "rounds" in overrides) {
    next.rounds = resolveRounds(overrides.rounds, defaults.rounds);
  }

  return Object.freeze(next);
}

module.exports = {
  DEFAULT_MATCH_SETTINGS,
  ROUNDS_LIMITS,
  buildMatchSettings,
};
