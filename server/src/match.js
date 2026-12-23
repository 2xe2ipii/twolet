const { REJOIN_GRACE_MS } = require("./constants");
const { randomLetter: defaultRandomLetter, validateMove } = require("./utils");
const { hasAnswer, isFairPair } = require("./dictionary");
const { MATCH_SETTINGS_LIMITS } = require("./matchSettings");

const MIN_ANSWER_LENGTH_FLOOR = MATCH_SETTINGS_LIMITS.minAnswerLength.min;

function effectiveMinAnswerLength(minAnswerLength) {
  return Math.max(
    MIN_ANSWER_LENGTH_FLOOR,
    minAnswerLength || MIN_ANSWER_LENGTH_FLOOR
  );
}

function calculateDuelPoints(wordLength, minAnswerLength) {
  return 1 + (wordLength - effectiveMinAnswerLength(minAnswerLength));
}

function hasMatchForfeit(match) {
  return match.players.some((p) => p.forfeited);
}

function renameMatchPlayer(match, playerKey, name) {
  return {
    ...match,
    players: match.players.map((p) =>
      p.key === playerKey ? { ...p, name } : p
    ),
  };
}

const MATCH_MODES = Object.freeze({
  DUEL: "Duel",
  DUEL_BLITZ: "Duel Blitz",
  ROYALE: "Royale",
});

function isDuelMatch(match) {
  return (
    match.mode === MATCH_MODES.DUEL || match.mode === MATCH_MODES.DUEL_BLITZ
  );
}

const MATCH_PHASES = Object.freeze({
  COUNTDOWN: "Countdown",
  PICK: "Pick",
  RACE: "Race",
  ROUND_RESULT: "Round Result",
  MATCH_OVER: "Match Over",
});

function createMatch(mode, settings, players, now) {
  if (
    mode !== MATCH_MODES.DUEL &&
    mode !== MATCH_MODES.DUEL_BLITZ &&
    mode !== MATCH_MODES.ROYALE
  ) {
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
      roundBasePoints: 0,
      roundLengthBonus: 0,
      roundWord: null,
    })),
    letterPair: [],
    claimedWords: [],
    round: mode === MATCH_MODES.ROYALE ? 1 : 0,
    roundFinishes: [],
    roundWinnerKey: null,
    roundWinningWord: null,
    roundWinnerPoints: null,
    winner: null,
    winningWord: null,
    winningPoints: null,
    draw: false,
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

function computeWakeAt(match) {
  if (match.phase === MATCH_PHASES.MATCH_OVER) return null;
  let earliest = match.paused ? null : match.phaseEndsAt;
  for (const p of match.players) {
    if (!p.forfeited && p.graceEndsAt != null) {
      if (earliest == null || p.graceEndsAt < earliest) {
        earliest = p.graceEndsAt;
      }
    }
  }
  return earliest;
}

function noOp(match) {
  return {
    match,
    effects: {
      messages: [],
      wakeAt: computeWakeAt(match),
    },
  };
}

function nextPickRound(match) {
  return match.mode === MATCH_MODES.DUEL_BLITZ ? match.round + 1 : match.round;
}

function enterPick(match, now, round = nextPickRound(match)) {
  const endsAt = now + match.settings.pickMs;
  const isBlitz = match.mode === MATCH_MODES.DUEL_BLITZ;
  const next = {
    ...match,
    phase: MATCH_PHASES.PICK,
    phaseEndsAt: endsAt,
    letterPair: [],
    round,
    claimedWords: isBlitz ? [] : match.claimedWords,
    roundWinnerKey: null,
    roundWinningWord: null,
    roundWinnerPoints: null,
    players: match.players.map((p) => ({
      ...p,
      pickedLetter: null,
      ...(isBlitz ? { roundPoints: 0 } : {}),
    })),
  };
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "Pick",
          payload: isBlitz ? { endsAt, round } : { endsAt },
        },
      ],
      wakeAt: endsAt,
    },
  };
}

/** Both letters are in, but no word fits them: the same Round picks again. */
function retryPick(match, impossiblePair, now) {
  const { match: next, effects } = enterPick(match, now, match.round);
  const [message] = effects.messages;
  return {
    match: next,
    effects: {
      ...effects,
      messages: [
        { ...message, payload: { ...message.payload, impossiblePair } },
      ],
    },
  };
}

function enterRace(match, letterPair, now) {
  const endsAt = now + match.settings.raceMs;
  const isBlitz = match.mode === MATCH_MODES.DUEL_BLITZ;
  const next = {
    ...match,
    phase: MATCH_PHASES.RACE,
    phaseEndsAt: endsAt,
    letterPair,
    roundWinnerKey: null,
    roundWinningWord: null,
    roundWinnerPoints: null,
  };
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "Race",
          payload: isBlitz
            ? {
                letterPair,
                endsAt,
                round: next.round,
                claimedWords: next.claimedWords,
              }
            : { letterPair, endsAt },
        },
      ],
      wakeAt: endsAt,
    },
  };
}

function enterRoyaleRace(match, round, randomLetter, now) {
  const endsAt = now + match.settings.raceMs;
  const minAnswerLength = effectiveMinAnswerLength(
    match.settings.minAnswerLength
  );
  let letterPair;
  do {
    letterPair = [randomLetter(), randomLetter()];
  } while (!isFairPair(letterPair, minAnswerLength));
  const next = {
    ...match,
    phase: MATCH_PHASES.RACE,
    phaseEndsAt: endsAt,
    round,
    letterPair,
    roundFinishes: [],
    roundWinnerKey: null,
    roundWinningWord: null,
    players: match.players.map((p) => ({
      ...p,
      finishedRound: false,
      roundPoints: 0,
      roundBasePoints: 0,
      roundLengthBonus: 0,
      roundWord: null,
    })),
  };
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "Race",
          payload: { letterPair, endsAt, round },
        },
      ],
      wakeAt: computeWakeAt(next),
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
    const minAnswerLength = effectiveMinAnswerLength(
      match.settings.minAnswerLength
    );
    if (!hasAnswer(letterPair, minAnswerLength)) {
      return retryPick(next, letterPair, now);
    }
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

function enterRoundResult(match, winnerKey, word, points, now) {
  const endsAt = now + match.settings.roundResultMs;
  const next = {
    ...match,
    phase: MATCH_PHASES.ROUND_RESULT,
    phaseEndsAt: endsAt,
    letterPair: [],
    roundWinnerKey: winnerKey,
    roundWinningWord: word,
    roundWinnerPoints: points,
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
            points,
            scores: scoresByKey(next.players),
            endsAt,
          },
        },
      ],
      wakeAt: endsAt,
    },
  };
}

function enterMatchOver(
  match,
  winnerKey,
  winningWord,
  forfeitBy = null,
  points = null,
  { draw = false, extraPayload = {} } = {}
) {
  const next = {
    ...match,
    phase: MATCH_PHASES.MATCH_OVER,
    phaseEndsAt: null,
    paused: false,
    pausedRemainingMs: null,
    letterPair: [],
    roundWinnerKey: null,
    roundWinningWord: null,
    roundWinnerPoints: null,
    winner: winnerKey,
    winningWord,
    winningPoints: points,
    draw,
    players: match.players.map((p) =>
      p.graceEndsAt != null ? { ...p, graceEndsAt: null } : p
    ),
  };
  const payload = {
    winnerKey,
    winningWord,
    points,
    scores: scoresByKey(next.players),
    draw,
    ...extraPayload,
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

function resolveWinnerName(match) {
  if (!match.roundWinnerKey) return null;
  const winner = match.players.find((p) => p.key === match.roundWinnerKey);
  return winner ? winner.name : null;
}

// Players who Forfeited keep their Score but rank below everyone who stayed.
function buildLeaderboard(players) {
  return [...players]
    .sort((a, b) => a.forfeited - b.forfeited || b.score - a.score)
    .map((p) => ({
      playerKey: p.key,
      name: p.name,
      score: p.score,
      forfeited: p.forfeited,
    }));
}

function enterRoyaleMatchOver(match, precedingMessages = []) {
  const leaderboard = buildLeaderboard(match.players);
  const [first, second] = leaderboard.filter((p) => !p.forfeited);
  const draw = Boolean(second) && first.score === second.score;
  const next = {
    ...match,
    phase: MATCH_PHASES.MATCH_OVER,
    phaseEndsAt: null,
    letterPair: [],
    draw,
    players: match.players.map((p) => ({ ...p, graceEndsAt: null })),
  };
  return {
    match: next,
    effects: {
      messages: [
        ...precedingMessages,
        {
          to: "all",
          type: "MatchOver",
          payload: { leaderboard, draw },
        },
      ],
      wakeAt: null,
    },
  };
}

function hasAtMostOneContender(players) {
  return players.filter((p) => !p.forfeited).length <= 1;
}

function finishRoyaleRound(match, now, precedingMessages = []) {
  if (match.round >= match.settings.rounds) {
    return enterRoyaleMatchOver(match, precedingMessages);
  }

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
        ...precedingMessages,
        {
          to: "all",
          type: "RoundResult",
          payload: {
            winnerKey: next.roundWinnerKey,
            winnerName: resolveWinnerName(next),
            word: next.roundWinningWord,
            endsAt,
            round: next.round,
          },
        },
      ],
      wakeAt: computeWakeAt(next),
    },
  };
}

function allActiveFinished(players) {
  const activePlayers = players.filter((p) => p.connected && !p.forfeited);
  return (
    activePlayers.length > 0 && activePlayers.every((p) => p.finishedRound)
  );
}

function handleRoyaleAttempt(match, action, now) {
  if (match.phase !== MATCH_PHASES.RACE) return noOp(match);
  const player = match.players.find((p) => p.key === action.playerKey);
  if (
    !player ||
    !player.connected ||
    player.forfeited ||
    player.finishedRound
  ) {
    return noOp(match);
  }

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
            to: action.playerKey,
            type: "AttemptFailed",
            payload: { playerKey: action.playerKey, text: action.word, reason },
          },
        ],
        wakeAt: computeWakeAt(match),
      },
    };
  }

  const rankIndex = match.roundFinishes.length;
  const { pointsTable, pointsAfterTable } = match.settings;
  const minAnswerLength = effectiveMinAnswerLength(
    match.settings.minAnswerLength
  );
  const basePoints =
    rankIndex < pointsTable.length ? pointsTable[rankIndex] : pointsAfterTable;
  const lengthBonus = cleanWord.length - minAnswerLength;
  const points = basePoints + lengthBonus;
  const rank = rankIndex + 1;

  const players = match.players.map((p) =>
    p.key === player.key
      ? {
          ...p,
          score: p.score + points,
          finishedRound: true,
          roundPoints: points,
          roundBasePoints: basePoints,
          roundLengthBonus: lengthBonus,
          roundWord: cleanWord,
        }
      : p
  );

  const nextMatch = {
    ...match,
    players,
    roundFinishes: [...match.roundFinishes, player.key],
    roundWinnerKey: rankIndex === 0 ? player.key : match.roundWinnerKey,
    roundWinningWord: rankIndex === 0 ? cleanWord : match.roundWinningWord,
  };

  const finishMsg = {
    to: "all",
    type: "Finish",
    payload: {
      playerKey: player.key,
      points,
      basePoints,
      lengthBonus,
      rank,
      word: cleanWord,
    },
  };

  if (allActiveFinished(players)) {
    return finishRoyaleRound(nextMatch, now, [finishMsg]);
  }

  return {
    match: nextMatch,
    effects: {
      messages: [finishMsg],
      wakeAt: computeWakeAt(nextMatch),
    },
  };
}

function handleLeave(match, action, now) {
  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);
  const player = match.players.find((p) => p.key === action.playerKey);
  if (!player) return noOp(match);

  if (match.mode === MATCH_MODES.ROYALE) {
    if (player.forfeited) return noOp(match);
    const players = match.players.map((p) =>
      p.key === action.playerKey
        ? { ...p, connected: false, forfeited: true, graceEndsAt: null }
        : p
    );
    const next = { ...match, players };
    const leaverMsg = {
      to: action.playerKey,
      type: "MatchOver",
      payload: {
        leaderboard: buildLeaderboard(next.players),
        forfeit: true,
      },
    };
    if (hasAtMostOneContender(players)) {
      return enterRoyaleMatchOver(next, [leaverMsg]);
    }
    if (next.phase === MATCH_PHASES.RACE && allActiveFinished(players)) {
      return finishRoyaleRound(next, now, [leaverMsg]);
    }
    return {
      match: next,
      effects: {
        messages: [leaverMsg],
        wakeAt: computeWakeAt(next),
      },
    };
  }

  if (!isDuelMatch(match)) return noOp(match);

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

function finishBlitzRound(match, now) {
  const scores = scoresByKey(match.players);
  if (match.round >= match.settings.rounds) {
    const [p1, p2] = match.players;
    const draw = p1 && p2 ? p1.score === p2.score : false;
    const winnerKey =
      draw || !p1 || !p2 ? null : p1.score > p2.score ? p1.key : p2.key;
    return enterMatchOver(match, winnerKey, null, null, null, {
      draw,
      extraPayload: { claimedWords: match.claimedWords, round: match.round },
    });
  }

  const endsAt = now + match.settings.roundResultMs;
  const next = {
    ...match,
    phase: MATCH_PHASES.ROUND_RESULT,
    phaseEndsAt: endsAt,
    letterPair: [],
    roundWinnerKey: null,
    roundWinningWord: null,
    roundWinnerPoints: null,
  };
  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "RoundResult",
          payload: {
            winnerKey: null,
            word: null,
            points: null,
            scores,
            claimedWords: next.claimedWords,
            round: next.round,
            endsAt,
          },
        },
      ],
      wakeAt: endsAt,
    },
  };
}

function handleBlitzAttempt(match, action) {
  if (match.paused || match.phase !== MATCH_PHASES.RACE) return noOp(match);
  if (!match.players.some((p) => p.key === action.playerKey)) {
    return noOp(match);
  }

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

  if (match.claimedWords.some((c) => c.word === cleanWord)) {
    return {
      match,
      effects: {
        messages: [
          {
            to: "all",
            type: "AttemptFailed",
            payload: {
              playerKey: action.playerKey,
              text: action.word,
              reason: "Already claimed",
            },
          },
        ],
        wakeAt: match.phaseEndsAt,
      },
    };
  }

  const points = calculateDuelPoints(
    cleanWord.length,
    match.settings.minAnswerLength
  );
  const claimedWords = [
    ...match.claimedWords,
    { word: cleanWord, playerKey: action.playerKey, points },
  ];
  const players = match.players.map((p) =>
    p.key === action.playerKey
      ? {
          ...p,
          score: p.score + points,
          roundPoints: (p.roundPoints || 0) + points,
        }
      : p
  );
  const next = { ...match, players, claimedWords };

  return {
    match: next,
    effects: {
      messages: [
        {
          to: "all",
          type: "WordClaimed",
          payload: {
            playerKey: action.playerKey,
            word: cleanWord,
            points,
            scores: scoresByKey(players),
            claimedWords,
            round: next.round,
          },
        },
      ],
      wakeAt: match.phaseEndsAt,
    },
  };
}

function handleAttempt(match, action, now) {
  if (match.mode === MATCH_MODES.ROYALE) {
    return handleRoyaleAttempt(match, action, now);
  }
  if (match.mode === MATCH_MODES.DUEL_BLITZ) {
    return handleBlitzAttempt(match, action);
  }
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

  const points = calculateDuelPoints(
    cleanWord.length,
    match.settings.minAnswerLength
  );

  let winnerScore = 0;
  const players = match.players.map((p) => {
    if (p.key !== action.playerKey) return p;
    winnerScore = p.score + points;
    return { ...p, score: winnerScore };
  });

  const nextMatch = { ...match, players };
  if (winnerScore >= match.settings.scoreToWin) {
    return enterMatchOver(nextMatch, action.playerKey, cleanWord, null, points);
  }

  return enterRoundResult(nextMatch, action.playerKey, cleanWord, points, now);
}

function handleDrop(match, action, now) {
  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);

  const player = match.players.find((p) => p.key === action.playerKey);
  if (!player) return noOp(match);

  if (match.mode === MATCH_MODES.ROYALE) {
    if (player.forfeited || !player.connected) return noOp(match);
    const players = match.players.map((p) =>
      p.key === action.playerKey
        ? { ...p, connected: false, graceEndsAt: now + REJOIN_GRACE_MS }
        : p
    );
    const next = { ...match, players };
    if (next.phase === MATCH_PHASES.RACE && allActiveFinished(players)) {
      return finishRoyaleRound(next, now);
    }
    return noOp(next);
  }

  if (!isDuelMatch(match)) return noOp(match);
  if (!player.connected) return noOp(match);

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

  const opponent = players.find(
    (p) => p.key !== action.playerKey && p.connected
  );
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
      wakeAt: computeWakeAt(next),
    },
  };
}

function handleRejoin(match, action, now) {
  const player = match.players.find((p) => p.key === action.playerKey);
  if (!player) return noOp(match);

  if (match.mode === MATCH_MODES.ROYALE) {
    if (player.forfeited) return noOp(match);
    if (player.graceEndsAt != null && now >= player.graceEndsAt) {
      const players = match.players.map((p) =>
        p.key === action.playerKey
          ? { ...p, connected: false, forfeited: true, graceEndsAt: null }
          : p
      );
      const next = { ...match, players };
      if (hasAtMostOneContender(players)) {
        return enterRoyaleMatchOver(next);
      }
      return noOp(next);
    }

    const players = match.players.map((p) =>
      p.key === action.playerKey
        ? { ...p, connected: true, graceEndsAt: null }
        : p
    );
    const next = { ...match, players };

    const messages = [];
    if (next.phase === MATCH_PHASES.COUNTDOWN) {
      messages.push({
        to: action.playerKey,
        type: "Countdown",
        payload: { endsAt: next.phaseEndsAt, settings: next.settings },
      });
    } else if (next.phase === MATCH_PHASES.RACE) {
      messages.push({
        to: action.playerKey,
        type: "Race",
        payload: {
          letterPair: next.letterPair,
          endsAt: next.phaseEndsAt,
          round: next.round,
        },
      });
    } else if (next.phase === MATCH_PHASES.ROUND_RESULT) {
      messages.push({
        to: action.playerKey,
        type: "RoundResult",
        payload: {
          winnerKey: next.roundWinnerKey,
          winnerName: resolveWinnerName(next),
          word: next.roundWinningWord,
          endsAt: next.phaseEndsAt,
          round: next.round,
        },
      });
    } else if (next.phase === MATCH_PHASES.MATCH_OVER) {
      messages.push({
        to: action.playerKey,
        type: "MatchOver",
        payload: {
          leaderboard: buildLeaderboard(next.players),
          draw: Boolean(next.draw),
        },
      });
    }

    return {
      match: next,
      effects: {
        messages,
        wakeAt: computeWakeAt(next),
      },
    };
  }

  if (!isDuelMatch(match)) return noOp(match);
  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);
  if (player.connected || player.forfeited) return noOp(match);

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

  if (action.type === "Rejoin") {
    return handleRejoin(match, action, now);
  }

  if (match.phase === MATCH_PHASES.MATCH_OVER) return noOp(match);

  const randomLetter = deps.randomLetter || defaultRandomLetter;

  if (action.type === "Leave") {
    return handleLeave(match, action, now);
  }

  if (action.type === "Drop") {
    return handleDrop(match, action, now);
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

    let current = match;
    if (current.mode === MATCH_MODES.ROYALE) {
      const expired = current.players.some(
        (p) => !p.forfeited && p.graceEndsAt != null && now >= p.graceEndsAt
      );
      if (expired) {
        const players = current.players.map((p) =>
          !p.forfeited && p.graceEndsAt != null && now >= p.graceEndsAt
            ? { ...p, forfeited: true, graceEndsAt: null }
            : p
        );
        current = { ...current, players };
        if (hasAtMostOneContender(players)) {
          return enterRoyaleMatchOver(current);
        }
      }
    }

    if (current.phaseEndsAt == null || now < current.phaseEndsAt) {
      return noOp(current);
    }
    if (current.phase === MATCH_PHASES.COUNTDOWN) {
      if (current.mode === MATCH_MODES.ROYALE) {
        return enterRoyaleRace(current, 1, randomLetter, now);
      }
      return enterPick(current, now);
    }
    if (current.phase === MATCH_PHASES.PICK) {
      const minAnswerLength = effectiveMinAnswerLength(
        current.settings.minAnswerLength
      );
      let players;
      let letterPair;
      do {
        players = current.players.map((p) =>
          p.pickedLetter !== null ? p : { ...p, pickedLetter: randomLetter() }
        );
        letterPair = players.map((p) => p.pickedLetter);
      } while (!hasAnswer(letterPair, minAnswerLength));
      return enterRace({ ...current, players }, letterPair, now);
    }
    if (current.phase === MATCH_PHASES.RACE) {
      if (current.mode === MATCH_MODES.ROYALE) {
        return finishRoyaleRound(current, now);
      }
      if (current.mode === MATCH_MODES.DUEL_BLITZ) {
        return finishBlitzRound(current, now);
      }
      return enterRoundResult(current, null, null, 0, now);
    }
    if (current.phase === MATCH_PHASES.ROUND_RESULT) {
      if (current.mode === MATCH_MODES.ROYALE) {
        return enterRoyaleRace(current, current.round + 1, randomLetter, now);
      }
      return enterPick(current, now);
    }
  }

  return noOp(match);
}

function isPlayerForfeited(match, playerKey) {
  if (!match || !playerKey) return false;
  return match.players.some((p) => p.key === playerKey && Boolean(p.forfeited));
}

function getMatchSnapshot(match) {
  if (!match) return null;
  const phase = match.phase;
  // Royale Answers stay secret until the Race ends, so nobody can copy one.
  const hideRoundWords =
    match.mode === MATCH_MODES.ROYALE && phase === MATCH_PHASES.RACE;
  return {
    mode: match.mode,
    phase,
    isActive: phase !== MATCH_PHASES.MATCH_OVER,
    settings: match.settings,
    round: match.round,
    letterPair: match.letterPair,
    claimedWords: match.claimedWords,
    phaseEndsAt: match.phaseEndsAt,
    paused: Boolean(match.paused),
    pausedRemainingMs: match.pausedRemainingMs ?? null,
    winnerKey: match.winner ?? null,
    winningWord: match.winningWord || "",
    winningPoints: match.winningPoints ?? null,
    draw: Boolean(match.draw),
    forfeit: hasMatchForfeit(match),
    leaderboard:
      match.mode === MATCH_MODES.ROYALE && phase === MATCH_PHASES.MATCH_OVER
        ? buildLeaderboard(match.players)
        : null,
    roundResult:
      phase === MATCH_PHASES.ROUND_RESULT
        ? {
            winnerKey: match.roundWinnerKey ?? null,
            winnerName: resolveWinnerName(match),
            word: match.roundWinningWord ?? null,
            points: match.roundWinnerPoints ?? null,
          }
        : null,
    players: match.players.map((p) => ({
      key: p.key,
      name: p.name,
      score: p.score,
      connected: Boolean(p.connected),
      forfeited: Boolean(p.forfeited),
      pickedLetter: p.pickedLetter ?? null,
      finishedRound: Boolean(p.finishedRound),
      roundPoints: p.roundPoints ?? 0,
      roundBasePoints: p.roundBasePoints ?? 0,
      roundLengthBonus: p.roundLengthBonus ?? 0,
      roundWord: hideRoundWords ? null : (p.roundWord ?? null),
    })),
  };
}

module.exports = {
  MATCH_MODES,
  MATCH_PHASES,
  createMatch,
  act,
  calculateDuelPoints,
  getMatchSnapshot,
  hasMatchForfeit,
  isPlayerForfeited,
  renameMatchPlayer,
};
