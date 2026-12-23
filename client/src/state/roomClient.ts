import {
  GAME_MODES,
  getDuelPerspective,
  isActiveMatchPhase,
  isDuelMode,
} from "../types.ts";
import type {
  ClaimedWord,
  GameMode,
  GamePhase,
  GameState,
  LeaderboardEntry,
  LogEntry,
  MatchSettings,
  MatchSettingsLimits,
  MaxPlayersByMode,
  Names,
  PendingMatch,
  ReadyStatus,
  RematchStatus,
  RoomPlayer,
  Scores,
  WayIn,
} from "../types.ts";

export type SoundKey =
  | "click"
  | "type"
  | "tick"
  | "point" // you scored
  | "rival" // someone else scored
  | "wrong"
  | "round" // a Round ended with no winner to announce
  | "match" // Quick Match found an opponent
  | "win"
  | "lose";

export type RoomClientEffect =
  | { type: "emit"; event: string; payload?: unknown }
  | { type: "playSfx"; sound: SoundKey }
  | { type: "toast"; message: string }
  | { type: "confetti" }
  | { type: "saveSession"; roomCode: string; playerKey: string }
  | { type: "clearSession" }
  | { type: "scheduleTypingClear"; delayMs: number }
  | { type: "cancelTypingClear" };

export interface RoomTransition {
  state: GameState;
  effects: RoomClientEffect[];
}

export interface TransitionContext {
  now?: number;
  entryId?: number;
  playerName?: string;
  savedSession?: { roomCode: string; playerKey: string } | null;
}

export interface JoinRoomPayload {
  code: string;
  role?: "p1" | "p2" | null;
  playerKey: string;
  mode?: string;
  hostKey?: string | null;
  hostId?: string | null;
  settings?: MatchSettings | null;
  isQuickMatch?: boolean;
}

export interface RoomStatePayload {
  mode?: GameMode;
  isQuickMatch?: boolean;
  hostKey?: string | null;
  hostId?: string | null;
  phase?: GamePhase;
  settings?: MatchSettings | null;
  settingsLimits?: MatchSettingsLimits | null;
  maxPlayersByMode?: MaxPlayersByMode | null;
  players?: RoomPlayer[];
  round?: number;
  totalRounds?: number;
  letters?: string[];
  claimedWords?: ClaimedWord[];
  draw?: boolean;
  roundEndsAt?: number | null;
  resultEndsAt?: number | null;
  preEndsAt?: number | null;
  pickEndsAt?: number | null;
}

export interface SyncStatePayload {
  mode?: GameMode;
  isQuickMatch?: boolean;
  hostKey?: string | null;
  hostId?: string | null;
  role?: "p1" | "p2" | null;
  phase: GamePhase;
  settings?: MatchSettings | null;
  settingsLimits?: MatchSettingsLimits | null;
  maxPlayersByMode?: MaxPlayersByMode | null;
  roomPlayers?: RoomPlayer[];
  round?: number;
  totalRounds?: number;
  names?: Names;
  scores?: Scores;
  winningWord?: string | null;
  winningPoints?: number | null;
  winnerRole?: "p1" | "p2" | null;
  draw?: boolean;
  leaderboard?: LeaderboardEntry[];
  forfeit?: boolean;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  ready?: ReadyStatus;
  preEndsAt: number | null;
  pickEndsAt: number | null;
  roundEndsAt: number | null;
  resultEndsAt: number | null;
  roundResult?: GameState["roundResult"];
  letters?: string[];
  claimedWords?: ClaimedWord[];
  lockedLetter?: string | null;
  rematch: RematchStatus | null;
}

export interface RoundResultPayload {
  endsAt?: number | null;
  winnerName?: string | null;
  winnerRole?: "p1" | "p2" | null;
  word?: string | null;
  points?: number | null;
  scores?: Scores;
  claimedWords?: ClaimedWord[];
  round?: number;
}

export interface MatchOverPayload {
  leaderboard?: LeaderboardEntry[];
  forfeit?: boolean;
  forfeitedRole?: "p1" | "p2" | null;
  draw?: boolean;
  winnerRole?: "p1" | "p2" | null;
  winningWord?: string | null;
  points?: number | null;
  scores?: Scores;
  claimedWords?: ClaimedWord[];
  round?: number;
}

export type ServerWireEvent =
  | { type: "connect"; socketId: string | null }
  | { type: "disconnect" }
  | { type: "online_count"; count: number }
  | { type: "room_created"; payload: JoinRoomPayload }
  | { type: "joined_room"; payload: JoinRoomPayload }
  | { type: "rejoined_room"; payload: JoinRoomPayload }
  | { type: "rejoin_failed" }
  | { type: "name_checked"; payload: { name: string; allowed: boolean } }
  | { type: "names_update"; payload: Names }
  | { type: "ready_status"; payload: ReadyStatus }
  | { type: "match_found"; payload: PendingMatch }
  | { type: "match_cancelled"; payload: { reason: string; searching: boolean } }
  | {
      type: "host_update";
      payload: { hostId?: string | null; hostKey?: string | null };
    }
  | { type: "room_state"; payload: RoomStatePayload }
  | { type: "royale_state_update"; payload: RoomStatePayload }
  | { type: "sync_state"; payload: SyncStatePayload }
  | { type: "match_paused"; payload?: { remainingMs?: number | null } }
  | {
      type: "match_resumed";
      payload?: { phase?: GamePhase; endsAt?: number | null };
    }
  | {
      type: "pre_game";
      payload: { endsAt: number | null; settings?: MatchSettings | null };
    }
  | {
      type: "pick_start";
      payload: {
        endsAt: number | null;
        round?: number;
        impossiblePair?: string[];
      };
    }
  | {
      type: "round_start";
      payload: {
        letters?: string[];
        endsAt: number | null;
        round?: number;
        claimedWords?: ClaimedWord[];
      };
    }
  | { type: "round_result"; payload?: RoundResultPayload }
  | { type: "match_over"; payload?: MatchOverPayload }
  | {
      type: "word_claimed";
      payload: {
        playerKey?: string;
        role?: "p1" | "p2" | null;
        word: string;
        points: number;
        scores: Scores;
        claimedWords: ClaimedWord[];
        round?: number;
      };
    }
  | {
      type: "attempt_failed";
      payload: { playerId?: string; text?: string; reason?: string };
    }
  | { type: "opponent_typing"; payload: { typing: boolean } }
  | { type: "opponent_typing_timeout" }
  | { type: "rematch_status"; payload: RematchStatus }
  | { type: "opponent_joined" }
  | { type: "opponent_left" }
  | { type: "error_message"; message: string }
  | {
      type: "royale_submission";
      payload: {
        playerId: string;
        /** Present only for the player who submitted it. */
        word?: string;
        points: number;
        basePoints?: number;
        lengthBonus?: number;
      };
    };

export type PlayerAction =
  | WayIn
  | {
      type: "updateRoomSettings";
      mode?: GameMode;
      settings?: Partial<MatchSettings>;
    }
  | { type: "startMatch"; settings?: Partial<MatchSettings> }
  | { type: "startRoyale"; totalRounds: number }
  | { type: "leaveRoom" }
  | { type: "leaveMatch" }
  | { type: "leaveQueue" }
  | { type: "acceptMatch" }
  | { type: "declineMatch" }
  | { type: "checkName"; playerName: string }
  | { type: "setName"; playerName: string }
  | { type: "toggleReady" }
  | { type: "returnToLobby" }
  | { type: "submitLetter"; letter: string }
  | { type: "submitWord"; word: string }
  | { type: "sendTyping"; isTyping: boolean }
  | { type: "requestRematch" };

const OPPONENT_TYPING_CLEAR_MS = 850;

export function cleanPlayerName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, 16);
}

/** Whether the server has refused this name, so the player must pick another. */
export function isNameBlocked(
  state: Pick<GameState, "nameCheck">,
  playerName: string
): boolean {
  return (
    state.nameCheck?.name === cleanPlayerName(playerName) &&
    !state.nameCheck.allowed
  );
}

function askAboutName(playerName: string): RoomClientEffect[] {
  const name = cleanPlayerName(playerName);
  return name ? [{ type: "emit", event: "check_name", payload: { name } }] : [];
}

/** Gets the player in, once the server has allowed their name. */
function takeWayIn(state: GameState, wayIn: WayIn): RoomTransition {
  const name = cleanPlayerName(wayIn.playerName);
  if (state.nameCheck?.name !== name) {
    return {
      state: { ...state, afterNameCheck: wayIn },
      effects: askAboutName(name),
    };
  }
  const next = { ...state, afterNameCheck: null };
  if (!state.nameCheck.allowed) {
    return {
      state: next,
      effects: [{ type: "toast", message: "Pick another name!" }],
    };
  }
  switch (wayIn.type) {
    case "createRoom":
      return {
        state: next,
        effects: [
          {
            type: "emit",
            event: "create_room",
            payload: { mode: wayIn.mode, name },
          },
        ],
      };
    case "joinRoom":
      return {
        state: next,
        effects: [
          {
            type: "emit",
            event: "join_room",
            payload: { code: wayIn.code, name },
          },
        ],
      };
    case "joinQueue":
      return {
        state: { ...next, inQueue: true, lostOffline: null },
        effects: [{ type: "emit", event: "join_queue" }],
      };
  }
}

export function normalizeWireMode(mode?: string): GameMode {
  const upper = String(mode || "")
    .trim()
    .toUpperCase();
  if (upper === "ROYALE") return GAME_MODES.ROYALE;
  if (upper === "DUEL_BLITZ" || upper === "DUELBLITZ" || upper === "BLITZ") {
    return GAME_MODES.DUEL_BLITZ;
  }
  return GAME_MODES.DUEL_SPRINT;
}

export function createInitialRoomState(): GameState {
  return {
    phase: "LOBBY",
    mySocketId: null,
    onlineCount: 0,
    roomCode: "",
    playerKey: "",
    myRole: null,
    names: { p1: "Player 1", p2: "Player 2" },
    scores: { p1: 0, p2: 0 },
    matchWins: { me: 0, opp: 0 },
    readyStatus: { p1: false, p2: false },
    preEndsAt: null,
    pickEndsAt: null,
    roundEndsAt: null,
    resultEndsAt: null,
    activeLetters: [],
    lockedLetter: null,
    impossiblePair: null,
    claimedWords: [],
    battleLog: [],
    opponentTyping: false,
    roundResult: null,
    matchWord: "",
    matchPoints: null,
    matchWinnerRole: null,
    matchDraw: false,
    matchLeaderboard: [],
    matchForfeit: false,
    selfForfeited: false,
    matchPaused: false,
    pausedRemainingMs: null,
    rematchStatus: null,
    inQueue: false,
    lostOffline: null,
    pendingMatch: null,
    nameCheck: null,
    afterNameCheck: null,
    matchSettings: null,
    settingsLimits: null,
    maxPlayersByMode: null,

    // Unified Room State
    mode: GAME_MODES.DUEL_SPRINT,
    isQuickMatch: false,
    hostKey: null,
    hostId: null,
    roomPlayers: [],
    currentRound: 0,
    totalRounds: 0,
  };
}

function resetRoomSession(state: GameState): GameState {
  return {
    ...createInitialRoomState(),
    mySocketId: state.mySocketId,
    onlineCount: state.onlineCount,
    // Entering a Room already ended both of these. This keeps a search started
    // while an old Room was failing to Rejoin, and any Match Offer it led to.
    inQueue: state.inQueue,
    pendingMatch: state.pendingMatch,
    nameCheck: state.nameCheck,
    afterNameCheck: state.afterNameCheck,
    matchWins: state.matchWins,
  };
}

function makeEntryId(ctx?: TransitionContext): number {
  if (typeof ctx?.entryId === "number") return ctx.entryId;
  const base = typeof ctx?.now === "number" ? ctx.now : Date.now();
  return base + Math.random();
}

/** In a Room, each player stays on Match Over until they Return to Lobby. */
function nextRoomPhase(state: GameState, data: RoomStatePayload): GamePhase {
  const phase = data.phase ?? state.phase;
  if (data.isQuickMatch ?? state.isQuickMatch) return phase;
  const players = data.players ?? state.roomPlayers;
  const inLobby =
    players.find((p) => p.key === state.playerKey)?.inLobby === true;
  if (phase === "GAME_OVER") return inLobby ? "LOBBY" : "GAME_OVER";
  if (phase === "LOBBY" && state.phase === "GAME_OVER" && !inLobby) {
    return "GAME_OVER";
  }
  return phase;
}

/**
 * The Room's own news (who is here, who is Host) without the finished Match's
 * mode, settings and result, which stay as they were when it ended.
 */
function withoutMatchFields(data: RoomStatePayload): RoomStatePayload {
  const { phase, players, isQuickMatch, hostKey, hostId } = data;
  return { phase, players, isQuickMatch, hostKey, hostId };
}

function applyRoomStateUpdate(
  state: GameState,
  update: RoomStatePayload
): GameState {
  const nextPhase = nextRoomPhase(state, update);
  const staysOnMatchOver =
    state.phase === "GAME_OVER" && nextPhase === "GAME_OVER";
  const data = staysOnMatchOver ? withoutMatchFields(update) : update;
  const nextMode = data.mode ? normalizeWireMode(data.mode) : state.mode;
  const nextPlayers = data.players ?? state.roomPlayers;
  const myIndex = nextPlayers.findIndex((p) => p.key === state.playerKey);
  const isDuel = isDuelMode(nextMode);

  // Seats follow the player order, except at Match Over: there the list may have
  // changed while the finished Match's roles and names are still on screen.
  const seatsFollowPlayers =
    data.phase !== undefined && data.phase !== "GAME_OVER";

  return {
    ...state,
    mode: nextMode,
    phase: nextPhase,
    ...(typeof data.isQuickMatch === "boolean"
      ? { isQuickMatch: data.isQuickMatch }
      : {}),
    ...(data.hostKey !== undefined ? { hostKey: data.hostKey } : {}),
    ...(data.hostId !== undefined ? { hostId: data.hostId } : {}),
    ...(nextPhase === "LOBBY"
      ? {
          matchForfeit: false,
          selfForfeited: false,
          matchDraw: false,
          matchLeaderboard: [],
          matchWord: "",
          matchPoints: null,
          matchWinnerRole: null,
          matchPaused: false,
          pausedRemainingMs: null,
          roundResult: null,
          activeLetters: [],
          lockedLetter: null,
          rematchStatus: null,
          claimedWords: [],
        }
      : {
          ...(Array.isArray(data.claimedWords)
            ? { claimedWords: data.claimedWords }
            : {}),
          ...(typeof data.draw === "boolean" ? { matchDraw: data.draw } : {}),
        }),
    ...(data.settings !== undefined ? { matchSettings: data.settings } : {}),
    ...(data.settingsLimits !== undefined
      ? { settingsLimits: data.settingsLimits }
      : {}),
    ...(data.maxPlayersByMode !== undefined
      ? { maxPlayersByMode: data.maxPlayersByMode }
      : {}),
    roomPlayers: nextPlayers,
    ...(isDuel
      ? {
          ...(seatsFollowPlayers
            ? {
                myRole:
                  myIndex === 0 ? "p1" : myIndex === 1 ? "p2" : state.myRole,
                names: {
                  p1: nextPlayers[0]?.name ?? "Player 1",
                  p2: nextPlayers[1]?.name ?? "Player 2",
                },
              }
            : {}),
          readyStatus: {
            p1: Boolean(nextPlayers[0]?.ready),
            p2: Boolean(nextPlayers[1]?.ready),
          },
        }
      : {}),
    currentRound:
      typeof data.round === "number" ? data.round : state.currentRound,
    totalRounds:
      typeof data.totalRounds === "number"
        ? data.totalRounds
        : typeof data.settings?.rounds === "number"
          ? data.settings.rounds
          : state.totalRounds,
    ...(nextPhase !== "LOBBY" && data.letters !== undefined
      ? { activeLetters: data.letters }
      : {}),
    ...(data.roundEndsAt !== undefined
      ? { roundEndsAt: data.roundEndsAt }
      : {}),
    ...(data.resultEndsAt !== undefined
      ? { resultEndsAt: data.resultEndsAt }
      : {}),
    ...(data.preEndsAt !== undefined ? { preEndsAt: data.preEndsAt } : {}),
    ...(data.pickEndsAt !== undefined ? { pickEndsAt: data.pickEndsAt } : {}),
  };
}

export function applyServerEvent(
  state: GameState,
  event: ServerWireEvent,
  ctx?: TransitionContext
): RoomTransition {
  const inRoom = Boolean(state.roomCode);

  switch (event.type) {
    case "connect": {
      const effects: RoomClientEffect[] = [
        { type: "emit", event: "request_online_count" },
      ];
      if (ctx?.savedSession?.roomCode && ctx.savedSession.playerKey) {
        effects.push({
          type: "emit",
          event: "rejoin_room",
          payload: ctx.savedSession,
        });
      }
      if (state.lostOffline) {
        const whatEnded =
          state.lostOffline === "search"
            ? "your search ended"
            : "the Match Offer was cancelled";
        effects.push({
          type: "toast",
          message: `You lost connection, so ${whatEnded}.`,
        });
      }
      return {
        // If inQueue is set here, Quick Match was pressed while offline, and
        // the socket sends that request now.
        state: { ...state, mySocketId: event.socketId, lostOffline: null },
        effects,
      };
    }

    case "disconnect":
      // The queue and Match Offers hold connections, so losing this one ends
      // both.
      return {
        state: {
          ...state,
          inQueue: false,
          pendingMatch: null,
          afterNameCheck: null,
          lostOffline: state.pendingMatch
            ? "matchOffer"
            : state.inQueue
              ? "search"
              : state.lostOffline,
        },
        effects: [],
      };

    case "online_count":
      return {
        state: { ...state, onlineCount: event.count },
        effects: [],
      };

    case "room_created":
    case "joined_room":
    case "rejoined_room": {
      const p = event.payload;
      const nextState: GameState = {
        ...state,
        roomCode: p.code,
        myRole: p.role ?? null,
        playerKey: p.playerKey,
        inQueue: false,
        pendingMatch: null,
        mode: normalizeWireMode(p.mode),
        ...(p.hostKey !== undefined ? { hostKey: p.hostKey } : {}),
        ...(p.hostId !== undefined ? { hostId: p.hostId } : {}),
        ...(p.settings !== undefined ? { matchSettings: p.settings } : {}),
        ...(typeof p.isQuickMatch === "boolean"
          ? { isQuickMatch: p.isQuickMatch }
          : {}),
      };
      const effects: RoomClientEffect[] = [
        { type: "saveSession", roomCode: p.code, playerKey: p.playerKey },
      ];
      const cleaned = cleanPlayerName(ctx?.playerName ?? "");
      if (cleaned) {
        effects.push({
          type: "emit",
          event: "set_name",
          payload: { roomCode: p.code, playerKey: p.playerKey, name: cleaned },
        });
      }
      return { state: nextState, effects };
    }

    case "rejoin_failed":
      return {
        state: resetRoomSession(state),
        effects: [{ type: "clearSession" }],
      };

    case "name_checked": {
      const next = { ...state, nameCheck: event.payload };
      const wayIn = state.afterNameCheck;
      return wayIn && cleanPlayerName(wayIn.playerName) === event.payload.name
        ? takeWayIn(next, wayIn)
        : { state: next, effects: [] };
    }

    case "names_update":
      if (!inRoom) return { state, effects: [] };
      return { state: { ...state, names: event.payload }, effects: [] };

    case "ready_status":
      if (!inRoom) return { state, effects: [] };
      return { state: { ...state, readyStatus: event.payload }, effects: [] };

    case "match_found":
      return {
        state: { ...state, pendingMatch: event.payload, inQueue: false },
        effects: [{ type: "playSfx", sound: "match" }],
      };

    case "match_cancelled":
      // This player's own Decline crossed with the other player's.
      if (!state.pendingMatch) return { state, effects: [] };
      return {
        state: {
          ...state,
          pendingMatch: null,
          inQueue: event.payload.searching,
        },
        effects: [{ type: "toast", message: event.payload.reason }],
      };

    case "host_update": {
      if (!inRoom) return { state, effects: [] };
      const { hostId, hostKey } = event.payload;
      const nextPlayers = state.roomPlayers.map((p) => ({
        ...p,
        isHost: hostKey != null ? p.key === hostKey : p.id === (hostId ?? null),
      }));
      return {
        state: {
          ...state,
          ...(hostId !== undefined ? { hostId } : {}),
          ...(hostKey !== undefined ? { hostKey } : {}),
          roomPlayers: nextPlayers,
        },
        effects: [],
      };
    }

    case "room_state":
      if (!inRoom) return { state, effects: [] };
      return {
        state: applyRoomStateUpdate(state, event.payload),
        effects: [],
      };

    case "royale_state_update":
      if (!inRoom) return { state, effects: [] };
      return {
        state: applyRoomStateUpdate(state, {
          ...event.payload,
          mode: GAME_MODES.ROYALE,
        }),
        effects: [],
      };

    case "sync_state": {
      if (!inRoom) return { state, effects: [] };
      const s = event.payload;
      return {
        state: {
          ...state,
          ...(s.mode ? { mode: normalizeWireMode(s.mode) } : {}),
          ...(typeof s.isQuickMatch === "boolean"
            ? { isQuickMatch: s.isQuickMatch }
            : {}),
          ...(s.hostKey !== undefined ? { hostKey: s.hostKey } : {}),
          ...(s.hostId !== undefined ? { hostId: s.hostId } : {}),
          ...(s.role !== undefined ? { myRole: s.role } : {}),
          phase: s.phase,
          ...(s.settings !== undefined ? { matchSettings: s.settings } : {}),
          ...(s.settingsLimits !== undefined
            ? { settingsLimits: s.settingsLimits }
            : {}),
          ...(s.maxPlayersByMode !== undefined
            ? { maxPlayersByMode: s.maxPlayersByMode }
            : {}),
          ...(s.roomPlayers ? { roomPlayers: s.roomPlayers } : {}),
          ...(typeof s.round === "number" ? { currentRound: s.round } : {}),
          ...(typeof s.totalRounds === "number"
            ? { totalRounds: s.totalRounds }
            : {}),
          ...(s.names ? { names: s.names } : {}),
          ...(s.scores ? { scores: s.scores } : {}),
          matchWord: s.winningWord || "",
          matchPoints:
            typeof s.winningPoints === "number" ? s.winningPoints : null,
          matchWinnerRole: s.winnerRole ?? null,
          matchDraw: Boolean(s.draw),
          matchLeaderboard: s.leaderboard ?? [],
          matchForfeit: Boolean(s.forfeit),
          matchPaused: Boolean(s.paused),
          pausedRemainingMs:
            typeof s.pausedRemainingMs === "number"
              ? s.pausedRemainingMs
              : null,
          ...(s.ready ? { readyStatus: s.ready } : {}),
          preEndsAt: s.preEndsAt,
          pickEndsAt: s.pickEndsAt,
          roundEndsAt: s.roundEndsAt,
          resultEndsAt: s.resultEndsAt,
          roundResult:
            s.phase === "ROUND_RESULT" ? (s.roundResult ?? null) : null,
          activeLetters: s.letters || [],
          ...(Array.isArray(s.claimedWords)
            ? { claimedWords: s.claimedWords }
            : {}),
          ...(s.lockedLetter !== undefined
            ? { lockedLetter: s.lockedLetter }
            : {}),
          rematchStatus: s.rematch,
        },
        effects: [],
      };
    }

    case "match_paused": {
      if (!inRoom) return { state, effects: [] };
      const remainingMs = event.payload?.remainingMs;
      return {
        state: {
          ...state,
          matchPaused: true,
          pausedRemainingMs:
            typeof remainingMs === "number" ? remainingMs : null,
          opponentTyping: false,
        },
        effects: [],
      };
    }

    case "match_resumed": {
      if (!inRoom) return { state, effects: [] };
      const resumedPhase = event.payload?.phase ?? state.phase;
      const deadline =
        typeof event.payload?.endsAt === "number" ? event.payload.endsAt : null;
      const updates: Partial<GameState> = {
        matchPaused: false,
        pausedRemainingMs: null,
      };
      if (resumedPhase === "PRE") updates.preEndsAt = deadline;
      else if (resumedPhase === "PICKING") updates.pickEndsAt = deadline;
      else if (resumedPhase === "RACING") updates.roundEndsAt = deadline;
      else if (resumedPhase === "ROUND_RESULT") updates.resultEndsAt = deadline;
      return { state: { ...state, ...updates }, effects: [] };
    }

    case "pre_game": {
      if (!inRoom) return { state, effects: [] };
      const { endsAt, settings } = event.payload;
      const effects: RoomClientEffect[] = [];
      const cleaned = cleanPlayerName(ctx?.playerName ?? "");
      if (state.roomCode && state.playerKey && cleaned) {
        effects.push({
          type: "emit",
          event: "set_name",
          payload: {
            roomCode: state.roomCode,
            playerKey: state.playerKey,
            name: cleaned,
          },
        });
      }
      return {
        state: {
          ...state,
          phase: "PRE",
          scores: { p1: 0, p2: 0 },
          matchSettings: settings ?? state.matchSettings,
          ...(typeof settings?.rounds === "number"
            ? { totalRounds: settings.rounds }
            : {}),
          preEndsAt: endsAt,
          pickEndsAt: null,
          roundEndsAt: null,
          resultEndsAt: null,
          rematchStatus: null,
          roundResult: null,
          matchWord: "",
          matchPoints: null,
          matchWinnerRole: null,
          matchDraw: false,
          matchLeaderboard: [],
          matchForfeit: false,
          selfForfeited: false,
          matchPaused: false,
          pausedRemainingMs: null,
          activeLetters: [],
          lockedLetter: null,
          claimedWords: [],
          battleLog: [],
          currentRound: 0,
        },
        effects,
      };
    }

    case "pick_start": {
      if (!inRoom) return { state, effects: [] };
      const { endsAt, round, impossiblePair } = event.payload;
      return {
        state: {
          ...state,
          phase: "PICKING",
          impossiblePair: impossiblePair ?? null,
          pickEndsAt: endsAt,
          preEndsAt: null,
          roundEndsAt: null,
          resultEndsAt: null,
          activeLetters: [],
          lockedLetter: null,
          claimedWords: [],
          battleLog: [],
          opponentTyping: false,
          ...(typeof round === "number" ? { currentRound: round } : {}),
        },
        effects: [],
      };
    }

    case "round_start": {
      if (!inRoom) return { state, effects: [] };
      const { letters, endsAt, round, claimedWords } = event.payload;
      return {
        state: {
          ...state,
          phase: "RACING",
          roundEndsAt: endsAt,
          pickEndsAt: null,
          resultEndsAt: null,
          activeLetters: letters || [],
          claimedWords: Array.isArray(claimedWords) ? claimedWords : [],
          roundResult: null,
          battleLog: [],
          opponentTyping: false,
          ...(typeof round === "number" ? { currentRound: round } : {}),
        },
        effects: [],
      };
    }

    case "round_result": {
      if (!inRoom) return { state, effects: [] };
      const payload = event.payload;
      const endsAt = payload?.endsAt ?? null;

      // Royale Round Result
      if (
        payload &&
        typeof payload.winnerName !== "undefined" &&
        !payload.scores
      ) {
        return {
          state: {
            ...state,
            mode: GAME_MODES.ROYALE,
            phase: "ROUND_RESULT",
            resultEndsAt: endsAt,
            roundEndsAt: null,
            lockedLetter: null,
            roundResult: {
              winnerRole: null,
              winnerName: payload.winnerName,
              word: payload.word || null,
            },
            currentRound:
              typeof payload.round === "number"
                ? payload.round
                : state.currentRound,
          },
          effects: [{ type: "playSfx", sound: "round" }],
        };
      }

      // Duel Sprint / Blitz Round Result
      const { winnerRole, word, scores, points, claimedWords, round } =
        payload || {};
      const effects: RoomClientEffect[] = [];
      const won = winnerRole === state.myRole;
      if (winnerRole) {
        effects.push({ type: "playSfx", sound: won ? "point" : "rival" });
      } else {
        effects.push({ type: "playSfx", sound: "round" });
      }

      return {
        state: {
          ...state,
          phase: "ROUND_RESULT",
          resultEndsAt: endsAt,
          roundEndsAt: null,
          ...(scores ? { scores } : {}),
          ...(Array.isArray(claimedWords) ? { claimedWords } : {}),
          ...(typeof round === "number" ? { currentRound: round } : {}),
          roundResult: {
            winnerRole,
            word,
            points: typeof points === "number" ? points : null,
            ...(Array.isArray(claimedWords) ? { claimedWords } : {}),
            ...(typeof round === "number" ? { round } : {}),
          },
          lockedLetter: null,
        },
        effects,
      };
    }

    case "match_over": {
      if (!inRoom) return { state, effects: [] };
      const payload = event.payload;

      // Royale Match Over
      if (payload && Array.isArray(payload.leaderboard)) {
        const next: GameState = {
          ...state,
          mode: GAME_MODES.ROYALE,
          phase: "GAME_OVER",
          matchLeaderboard: payload.leaderboard,
          matchDraw: Boolean(payload.draw),
          matchForfeit: Boolean(payload.forfeit),
          selfForfeited: Boolean(payload.forfeit),
          preEndsAt: null,
          pickEndsAt: null,
          roundEndsAt: null,
          resultEndsAt: null,
          roundResult: null,
        };
        return {
          state: next,
          effects: [
            { type: "playSfx", sound: RESULT_SOUND[getMatchResult(next)] },
          ],
        };
      }

      // Duel Sprint / Blitz Match Over
      const {
        winnerRole,
        winningWord,
        scores,
        forfeit,
        forfeitedRole,
        points,
        draw,
        claimedWords,
        round,
      } = payload || {};
      const next: GameState = {
        ...state,
        phase: "GAME_OVER",
        ...(scores ? { scores } : {}),
        ...(Array.isArray(claimedWords) ? { claimedWords } : {}),
        ...(typeof round === "number" ? { currentRound: round } : {}),
        matchWord: winningWord || "",
        matchPoints: typeof points === "number" ? points : null,
        matchWinnerRole: winnerRole ?? null,
        matchDraw: Boolean(draw),
        matchForfeit: Boolean(forfeit),
        selfForfeited: Boolean(forfeit) && forfeitedRole === state.myRole,
        matchPaused: false,
        pausedRemainingMs: null,
        preEndsAt: null,
        pickEndsAt: null,
        roundEndsAt: null,
        resultEndsAt: null,
        roundResult: null,
      };
      const result = getMatchResult(next);
      const effects: RoomClientEffect[] = [
        { type: "playSfx", sound: RESULT_SOUND[result] },
      ];
      if (result === "win") effects.push({ type: "confetti" });

      return {
        state: {
          ...next,
          matchWins: {
            me: state.matchWins.me + (result === "win" ? 1 : 0),
            opp: state.matchWins.opp + (result === "lose" ? 1 : 0),
          },
        },
        effects,
      };
    }

    case "word_claimed": {
      if (!inRoom) return { state, effects: [] };
      const { role, word, points, scores, claimedWords, round } = event.payload;
      const isMe = role === state.myRole;
      const entry: LogEntry = {
        id: makeEntryId(ctx),
        text: `${word.toUpperCase()} +${points}`,
        by: isMe ? "me" : "opp",
        isError: false,
      };
      return {
        state: {
          ...state,
          scores,
          claimedWords,
          ...(typeof round === "number" ? { currentRound: round } : {}),
          battleLog: [...state.battleLog.slice(-6), entry],
        },
        effects: [{ type: "playSfx", sound: isMe ? "point" : "rival" }],
      };
    }

    case "attempt_failed": {
      if (!inRoom) return { state, effects: [] };
      const { playerId, text, reason } = event.payload;
      const by: LogEntry["by"] =
        playerId != null && playerId === state.mySocketId ? "me" : "opp";
      const rawText = String(text || "");
      const entry: LogEntry = {
        id: makeEntryId(ctx),
        text: reason ? `${rawText} (${reason})` : rawText,
        rawText,
        by,
        isError: true,
        reason,
      };
      return {
        state: {
          ...state,
          battleLog: [...state.battleLog.slice(-6), entry],
        },
        effects: by === "me" ? [{ type: "playSfx", sound: "wrong" }] : [],
      };
    }

    case "opponent_typing": {
      if (!inRoom) return { state, effects: [] };
      const { typing } = event.payload;
      const effects: RoomClientEffect[] = [{ type: "cancelTypingClear" }];
      if (typing) {
        effects.push({
          type: "scheduleTypingClear",
          delayMs: OPPONENT_TYPING_CLEAR_MS,
        });
      }
      return {
        state: { ...state, opponentTyping: typing },
        effects,
      };
    }

    case "opponent_typing_timeout":
      return {
        state: { ...state, opponentTyping: false },
        effects: [],
      };

    case "rematch_status":
      if (!inRoom) return { state, effects: [] };
      return {
        state: { ...state, rematchStatus: event.payload },
        effects: [],
      };

    case "opponent_joined":
      if (!inRoom) return { state, effects: [] };
      return {
        state,
        effects: [{ type: "toast", message: "Opponent Joined" }],
      };

    case "opponent_left":
      if (!inRoom) return { state, effects: [] };
      return {
        state: resetRoomSession(state),
        effects: [
          { type: "toast", message: "Opponent Left" },
          { type: "clearSession" },
        ],
      };

    case "error_message":
      return {
        state,
        effects: [{ type: "toast", message: event.message }],
      };

    case "royale_submission": {
      if (!inRoom) return { state, effects: [] };
      const data = event.payload;
      const isMe = data.playerId === state.mySocketId;
      const player = state.roomPlayers.find((p) => p.id === data.playerId);
      const name = player ? player.name : "Unknown";
      const breakdown =
        typeof data.basePoints === "number" &&
        typeof data.lengthBonus === "number" &&
        data.lengthBonus > 0
          ? ` (+${data.points}: ${data.basePoints}+${data.lengthBonus})`
          : ` (+${data.points})`;
      const entry: LogEntry = {
        id: makeEntryId(ctx),
        text: `${name}: ${data.word?.toUpperCase() ?? "Finished"}${breakdown}`,
        by: isMe ? "me" : "opp",
        isError: false,
      };
      return {
        state: {
          ...state,
          battleLog: [...state.battleLog.slice(-6), entry],
        },
        effects: [{ type: "playSfx", sound: isMe ? "point" : "rival" }],
      };
    }
  }
}

export function applyPlayerAction(
  state: GameState,
  action: PlayerAction
): RoomTransition {
  switch (action.type) {
    case "createRoom":
    case "joinRoom":
    case "joinQueue":
      return takeWayIn(state, action);

    case "updateRoomSettings":
      if (!state.roomCode) return { state, effects: [] };
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "update_room_settings",
            payload: {
              roomCode: state.roomCode,
              ...(action.mode !== undefined ? { mode: action.mode } : {}),
              ...(action.settings !== undefined
                ? { settings: action.settings }
                : {}),
            },
          },
        ],
      };

    case "startMatch":
      if (!state.roomCode) return { state, effects: [] };
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "start_match",
            payload: { roomCode: state.roomCode, settings: action.settings },
          },
        ],
      };

    case "startRoyale":
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "start_royale",
            payload: {
              roomCode: state.roomCode,
              config: { totalRounds: action.totalRounds },
            },
          },
        ],
      };

    case "leaveRoom": {
      const effects: RoomClientEffect[] = [];
      if (state.roomCode) {
        effects.push({
          type: "emit",
          event: "leave_room",
          payload: { roomCode: state.roomCode },
        });
      }
      effects.push({ type: "clearSession" });
      return {
        state: resetRoomSession(state),
        effects,
      };
    }

    case "leaveMatch": {
      if (!state.roomCode) return { state, effects: [] };
      if (isActiveMatchPhase(state.phase)) {
        return {
          state,
          effects: [
            { type: "clearSession" },
            {
              type: "emit",
              event: "leave_room",
              payload: { roomCode: state.roomCode },
            },
          ],
        };
      }
      return applyPlayerAction(state, { type: "leaveRoom" });
    }

    case "leaveQueue":
      return {
        state: { ...state, inQueue: false },
        effects: [{ type: "emit", event: "leave_queue" }],
      };

    case "acceptMatch":
      if (!state.pendingMatch) return { state, effects: [] };
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "accept_match",
            payload: { matchId: state.pendingMatch.matchId },
          },
        ],
      };

    case "declineMatch":
      if (!state.pendingMatch) return { state, effects: [] };
      return {
        state: { ...state, pendingMatch: null },
        effects: [
          {
            type: "emit",
            event: "decline_match",
            payload: { matchId: state.pendingMatch.matchId },
          },
        ],
      };

    case "checkName":
      return { state, effects: askAboutName(action.playerName) };

    case "setName": {
      const name = cleanPlayerName(action.playerName);
      if (!state.roomCode || !state.playerKey || !name) {
        return { state, effects: [] };
      }
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "set_name",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
              name,
            },
          },
        ],
      };
    }

    case "toggleReady":
      if (!state.roomCode) return { state, effects: [] };
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "toggle_ready",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
            },
          },
        ],
      };

    case "returnToLobby":
      if (!state.roomCode) return { state, effects: [] };
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "return_to_lobby",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
            },
          },
        ],
      };

    case "submitLetter":
      if (state.matchPaused) return { state, effects: [] };
      return {
        state: { ...state, lockedLetter: action.letter },
        effects: [
          {
            type: "emit",
            event: "submit_letter",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
              letter: action.letter,
            },
          },
        ],
      };

    case "submitWord":
      if (state.matchPaused) return { state, effects: [] };
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "submit_word",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
              word: action.word,
            },
          },
          {
            type: "emit",
            event: "typing_stop",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
            },
          },
        ],
      };

    case "sendTyping":
      return {
        state,
        effects: [
          {
            type: "emit",
            event: action.isTyping ? "typing" : "typing_stop",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
            },
          },
        ],
      };

    case "requestRematch":
      return {
        state,
        effects: [
          {
            type: "emit",
            event: "request_rematch",
            payload: {
              roomCode: state.roomCode,
              playerKey: state.playerKey,
            },
          },
        ],
      };
  }
}

// -------------------------
// Selectors (absorbed from gamePredicates.ts + identity helpers)
// -------------------------

/**
 * Royale players from first to last, tied players sharing a rank. Players who
 * Forfeited keep their Score but rank below everyone who stayed.
 */
export function rankRoyalePlayers<T extends LeaderboardEntry>(
  players: T[]
): Array<T & { rank: number }> {
  const hasForfeited = (p: T) => Boolean(p.forfeited);
  const ordered = [...players].sort(
    (a, b) =>
      Number(hasForfeited(a)) - Number(hasForfeited(b)) || b.score - a.score
  );
  return ordered.map((p) => ({
    ...p,
    rank:
      ordered.findIndex(
        (o) => o.score === p.score && hasForfeited(o) === hasForfeited(p)
      ) + 1,
  }));
}

/** A Royale's current or final ranking, and who shares the top Score. */
export function getRoyaleStandings(
  state: Pick<
    GameState,
    "phase" | "roomPlayers" | "matchLeaderboard" | "matchDraw"
  >
) {
  const sorted = rankRoyalePlayers<LeaderboardEntry>(
    state.phase === "GAME_OVER" ? state.matchLeaderboard : state.roomPlayers
  );
  const winners = sorted.filter((p) => p.rank === 1 && !p.forfeited);
  const topScore = winners[0]?.score ?? 0;
  const isDraw = state.matchDraw || winners.length > 1;
  return { sorted, topScore, winners, isDraw };
}

export type MatchResult = "win" | "lose" | "draw";

const RESULT_SOUND: Record<MatchResult, SoundKey> = {
  win: "win",
  lose: "lose",
  draw: "round",
};

/** How a finished Match went for this player. The only place this is decided. */
export function getMatchResult(state: GameState): MatchResult {
  if (state.selfForfeited) return "lose";
  if (state.mode === GAME_MODES.ROYALE) {
    const { winners, isDraw } = getRoyaleStandings(state);
    if (isDraw) return "draw";
    return winners.some((p) => isSelfPlayer(state, p)) ? "win" : "lose";
  }
  if (state.matchDraw && !state.matchForfeit) return "draw";
  const { myScore, oppScore } = getDuelPerspective(state);
  const won = state.matchWinnerRole
    ? state.matchWinnerRole === state.myRole
    : myScore > oppScore;
  return won ? "win" : "lose";
}

export function isSelfPlayer(
  state: Pick<GameState, "playerKey" | "mySocketId">,
  player: Pick<RoomPlayer, "key" | "id">
): boolean {
  if (state.playerKey && player.key && player.key === state.playerKey) {
    return true;
  }
  if (state.mySocketId && player.id && player.id === state.mySocketId) {
    return true;
  }
  return false;
}

export function isHostPlayer(
  state: Pick<GameState, "hostKey" | "hostId" | "playerKey" | "mySocketId">
): boolean {
  return (
    Boolean(state.hostKey && state.hostKey === state.playerKey) ||
    Boolean(state.hostId && state.hostId === state.mySocketId)
  );
}

export function isOpponentConnected(
  state: Pick<GameState, "roomPlayers" | "playerKey" | "mySocketId">
): boolean {
  const oppPlayer = state.roomPlayers.find((p) => !isSelfPlayer(state, p));
  return Boolean(oppPlayer?.connected);
}

export function canReturnToLobby(
  state: Pick<GameState, "isQuickMatch" | "selfForfeited">
): boolean {
  return !state.isQuickMatch && !state.selfForfeited;
}

export function canRequestRematch(
  state: Pick<
    GameState,
    "isQuickMatch" | "matchForfeit" | "roomPlayers" | "playerKey" | "mySocketId"
  >,
  meReady: boolean
): boolean {
  if (!state.isQuickMatch || state.matchForfeit || meReady) return false;
  return isOpponentConnected(state);
}

export function getRoomStartEligibility(
  connectedPlayers: Pick<RoomPlayer, "inLobby" | "ready">[],
  minPlayers: number | undefined,
  maxPlayers: number | undefined
): { canStart: boolean; disabledReason: string } {
  const hasEnoughPlayers =
    minPlayers != null && connectedPlayers.length >= minPlayers;
  const underMaxPlayers =
    maxPlayers != null && connectedPlayers.length <= maxPlayers;
  const allInLobby = connectedPlayers.every((p) => p.inLobby !== false);
  const allReady = connectedPlayers.every((p) => p.ready);
  const canStart =
    hasEnoughPlayers && underMaxPlayers && allInLobby && allReady;

  let disabledReason = "";
  if (minPlayers != null && !hasEnoughPlayers) {
    disabledReason = `Need at least ${minPlayers} players (${connectedPlayers.length}/${minPlayers})`;
  } else if (maxPlayers != null && !underMaxPlayers) {
    disabledReason = `Too many players (${connectedPlayers.length}/${maxPlayers})`;
  } else if (!allInLobby) {
    const count = connectedPlayers.filter((p) => p.inLobby === false).length;
    disabledReason = `Waiting for ${count} ${count === 1 ? "player" : "players"} to return to Lobby`;
  } else if (!allReady) {
    const count = connectedPlayers.filter((p) => !p.ready).length;
    disabledReason = `Waiting for ${count} ${count === 1 ? "player" : "players"} to ready up`;
  }

  return { canStart, disabledReason };
}
