const MODES = {
  DUEL: "1v1",
  CLASSIC: "1v1",
  ROYALE: "ROYALE",
};

function isDuelMode(mode) {
  return mode === MODES.DUEL;
}

module.exports = {
  REJOIN_GRACE_MS: 15_000,
  MATCH_OFFER_WINDOW_MS: 10_000,

  PHASES: {
    LOBBY: "LOBBY",
    PRE: "PRE",
    PICKING: "PICKING",
    RACING: "RACING",
    ROUND_RESULT: "ROUND_RESULT",
    GAME_OVER: "GAME_OVER",
  },

  MODES,
  isDuelMode,
};
