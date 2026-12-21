const { REJOIN_GRACE_MS } = require("./constants");
const { randomLetter: defaultRandomLetter, validateMove } = require("./utils");

const MATCH_MODES = Object.freeze({
  DUEL: "Duel",
  ROYALE: "Royale",
});

const MATCH_PHASES = Object.freeze({
  COUNTDOWN: "Countdown",
  PICK: "Pick",
  RACE: "Race",
  ROUND_RESULT: "Round Result",
  MATCH_OVER: "Match Over",
});

function createMatch(mode, settings, players, now) {
  if (mode !== MATCH_MODES.DUEL && mode !== MATCH_MODES.ROYALE) {
    throw new Error(`Unknown Match mode: ${mode}`);
  }

  const endsAt = now + settings.countdownMs;

  const match = {
    mode,
    settings,
    phase: MATCH_PHASES.COUNTDOWN,
    phaseEndsAt: endsAt,
    paused: false,
    pausedRemainingMs: null,
    players: players.map((p) => ({
      key: p.key,
      name: p.name,
      score: 0,
      connected: true,
      forfeited: false,
      graceEndsAt: null,
      pickedLetter: null,
      finishedRound: false,
      roundPoints: 0,
    })),
    letterPair: [],
    winner: null,
    winningWord: null,
  };

  const effects = {
    messages: [
      {
        to: "all",
        type: "Countdown",
        payload: { endsAt, settings },
      },
    ],
    wakeAt: endsAt,
  };

  return { match, effects };
}

function nextWakeAt(match) {
  if (match.phase === MATCH_PHASES.MATCH_OVER) return null;
  if (match.paused) {
    let earliest = null;
    for (const p of match.players) {
      if (p.graceEndsAt != null && (earliest === null || p.graceEndsAt < earliest)) {
        earliest = p.graceEndsAt;
      }
    }
    return earliest;
  }
  return match.phaseEndsAt;
}

function noOp(match) {
  return {
    match,
    effects: {
      messages: [],
      wakeAt: nextWakeAt(match),
    },
  };
}

function enterPick(match, now) {
  const endsAt = now + match.settings.pickMs;
  const next = {
    ...match,
    phase: MATCH_PHASES.PICK,
    phaseEndsAt: endsAt,
    letterPair: [],
    players: match.players.map((p) => ({ ...p, pickedLetter: null })),
  };
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "Pick",
          payload: { endsAt },
        },
      ],
      wakeAt: endsAt,
    },
  };
}

function enterRace(match, letterPair, now) {
  const endsAt = now + match.settings.raceMs;
  const next = {
    ...match,
    phase: MATCH_PHASES.RACE,
    phaseEndsAt: endsAt,
    letterPair,
  };
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "Race",
          payload: { letterPair, endsAt },
        },
      ],
      wakeAt: endsAt,
    },
  };
}

function handlePick(match, action, now) {
  if (match.paused || match.phase !== MATCH_PHASES.PICK) return noOp(match);

  const char = String(action.letter || "")
    .trim()
    .toUpperCase();
  if (!/^[A-Z]$/.test(char)) return noOp(match);

  if (!match.players.some((p) => p.key === action.playerKey)) {
    return noOp(match);
  }

  const players = match.players.map((p) =>
    p.key === action.playerKey ? { ...p, pickedLetter: char } : p
  );
  const next = { ...match, players };

  if (players.every((p) => p.pickedLetter !== null)) {
    const letterPair = players.map((p) => p.pickedLetter);
    return enterRace(next, letterPair, now);
  }

  return noOp(next);
}

function scoresByKey(players) {
  const scores = {};
  for (const p of players) {
    scores[p.key] = p.score;
  }
  return scores;
}

function enterRoundResult(match, winnerKey, word, now) {
  const endsAt = now + match.settings.roundResultMs;
  const next = {
    ...match,
    phase: MATCH_PHASES.ROUND_RESULT,
    phaseEndsAt: endsAt,
    letterPair: [],
  };
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "RoundResult",
          payload: {
            winnerKey,
            word,
            scores: scoresByKey(next.players),
            endsAt,
          },
        },
      ],
      wakeAt: endsAt,
    },
  };
}

function enterMatchOver(match, winnerKey, winningWord, forfeitBy = null) {
  const next = {
    ...match,
    phase: MATCH_PHASES.MATCH_OVER,
    phaseEndsAt: null,
    paused: false,
    pausedRemainingMs: null,
    letterPair: [],
    winner: winnerKey,
    winningWord,
    players: match.players.map((p) =>
      p.graceEndsAt != null ? { ...p, graceEndsAt: null } : p
    ),
  };
  const payload = {
    winnerKey,
    winningWord,
    scores: scoresByKey(next.players),
  };
  if (forfeitBy !== null) {
    payload.forfeit = true;
    payload.forfeitedBy = forfeitBy;
  }
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "MatchOver",
          payload,
        },
      ],
      wakeAt: null,
    },
  };
}

function handleLeave(match, action) {
  if (match.mode !== MATCH_MODES.DUEL) return noOp(match);
  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);
  if (!match.players.some((p) => p.key === action.playerKey)) {
    return noOp(match);
  }

  const players = match.players.map((p) =>
    p.key === action.playerKey
      ? { ...p, connected: false, forfeited: true, graceEndsAt: null }
      : p
  );
  const opponent = players.find((p) => p.key !== action.playerKey);
  const winnerKey = opponent ? opponent.key : null;

  return enterMatchOver(
    { ...match, players },
    winnerKey,
    null,
    action.playerKey
  );
}

function handleAttempt(match, action, now) {
  if (match.paused || match.phase !== MATCH_PHASES.RACE) return noOp(match);
  if (!match.players.some((p) => p.key === action.playerKey))
    return noOp(match);

  const [letter1, letter2] = match.letterPair;
  const { isValid, reason, cleanWord } = validateMove(
    action.word,
    letter1,
    letter2,
    match.settings.minAnswerLength
  );

  if (!isValid) {
    return {
      match,
      effects: {
        messages: [
          {
            to: "all",
            type: "AttemptFailed",
            payload: { playerKey: action.playerKey, text: action.word, reason },
          },
        ],
        wakeAt: match.phaseEndsAt,
      },
    };
  }

  let winnerScore = 0;
  const players = match.players.map((p) => {
    if (p.key !== action.playerKey) return p;
    winnerScore = p.score + 1;
    return { ...p, score: winnerScore };
  });

  const nextMatch = { ...match, players };
  if (winnerScore >= match.settings.scoreToWin) {
    return enterMatchOver(nextMatch, action.playerKey, cleanWord);
  }

  return enterRoundResult(nextMatch, action.playerKey, cleanWord, now);
}

function handleDrop(match, action, now) {
  if (match.mode !== MATCH_MODES.DUEL) return noOp(match);
  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);

  const player = match.players.find((p) => p.key === action.playerKey);
  if (!player || !player.connected) return noOp(match);

  const graceEndsAt = now + REJOIN_GRACE_MS;
  const remainingMs = match.paused
    ? match.pausedRemainingMs
    : match.phaseEndsAt != null
      ? Math.max(0, match.phaseEndsAt - now)
      : 0;

  const players = match.players.map((p) =>
    p.key === action.playerKey ? { ...p, connected: false, graceEndsAt } : p
  );

  const next = {
    ...match,
    paused: true,
    pausedRemainingMs: remainingMs,
    phaseEndsAt: null,
    players,
  };

  const opponent = players.find((p) => p.key !== action.playerKey && p.connected);
  const messages = opponent
    ? [
        {
          to: opponent.key,
          type: "Paused",
          payload: {
            playerKey: action.playerKey,
            graceEndsAt,
            remainingMs,
          },
        },
      ]
    : [];

  return {
    match: next,
    effects: {
      messages,
      wakeAt: nextWakeAt(next),
    },
  };
}

function handleRejoin(match, action, now) {
  if (match.mode !== MATCH_MODES.DUEL) return noOp(match);
  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);

  const player = match.players.find((p) => p.key === action.playerKey);
  if (!player || player.connected || player.forfeited) return noOp(match);

  if (player.graceEndsAt != null && now >= player.graceEndsAt) {
    const players = match.players.map((p) =>
      p.key === player.key
        ? { ...p, connected: false, forfeited: true, graceEndsAt: null }
        : { ...p, graceEndsAt: null }
    );
    const opponent = players.find((p) => p.key !== player.key);
    return enterMatchOver(
      { ...match, players, paused: false, pausedRemainingMs: null },
      opponent ? opponent.key : null,
      null,
      player.key
    );
  }

  const players = match.players.map((p) =>
    p.key === action.playerKey
      ? { ...p, connected: true, graceEndsAt: null }
      : p
  );

  if (match.paused && players.every((p) => p.connected)) {
    const endsAt = now + (match.pausedRemainingMs ?? 0);
    const next = {
      ...match,
      players,
      paused: false,
      pausedRemainingMs: null,
      phaseEndsAt: endsAt,
    };
    return {
      match: next,
      effects: {
        messages: [
          {
            to: "all",
            type: "Resumed",
            payload: {
              playerKey: action.playerKey,
              phase: next.phase,
              endsAt,
            },
          },
        ],
        wakeAt: endsAt,
      },
    };
  }

  const next = { ...match, players };
  return noOp(next);
}

function act(match, action, now, deps = {}) {
  if (!action) return noOp(match);
  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);

  const randomLetter = deps.randomLetter || defaultRandomLetter;

  if (action.type === "Leave") {
    return handleLeave(match, action);
  }

  if (action.type === "Drop") {
    return handleDrop(match, action, now);
  }

  if (action.type === "Rejoin") {
    return handleRejoin(match, action, now);
  }

  if (action.type === "Pick") {
    return handlePick(match, action, now);
  }

  if (action.type === "Attempt") {
    return handleAttempt(match, action, now);
  }

  if (action.type === "Wake") {
    if (match.paused) {
      let expired = null;
      for (const p of match.players) {
        if (p.graceEndsAt != null && now >= p.graceEndsAt) {
          if (!expired || p.graceEndsAt < expired.graceEndsAt) {
            expired = p;
          }
        }
      }
      if (!expired) return noOp(match);

      const players = match.players.map((p) =>
        p.key === expired.key
          ? { ...p, connected: false, forfeited: true, graceEndsAt: null }
          : p
      );
      const opponent = players.find((p) => p.key !== expired.key);
      return enterMatchOver(
        { ...match, players },
        opponent ? opponent.key : null,
        null,
        expired.key
      );
    }
    if (match.phaseEndsAt == null || now < match.phaseEndsAt) {
      return noOp(match);
    }
    if (match.phase === MATCH_PHASES.COUNTDOWN) {
      return enterPick(match, now);
    }
    if (match.phase === MATCH_PHASES.PICK) {
      const players = match.players.map((p) =>
        p.pickedLetter !== null ? p : { ...p, pickedLetter: randomLetter() }
      );
      const letterPair = players.map((p) => p.pickedLetter);
      return enterRace({ ...match, players }, letterPair, now);
    }
    if (match.phase === MATCH_PHASES.RACE) {
      return enterRoundResult(match, null, null, now);
    }
    if (match.phase === MATCH_PHASES.ROUND_RESULT) {
      return enterPick(match, now);
    }
  }

  return noOp(match);
}

module.exports = {
  MATCH_MODES,
  MATCH_PHASES,
  createMatch,
  act,
};
