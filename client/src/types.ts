export type GamePhase =
  "LOBBY" | "PRE" | "PICKING" | "RACING" | "ROUND_RESULT" | "GAME_OVER";
export type GameMode = "1v1" | "DUEL_BLITZ" | "ROYALE";

export const GAME_MODES = {
  DUEL_SPRINT: "1v1",
  DUEL_BLITZ: "DUEL_BLITZ",
  ROYALE: "ROYALE",
} as const satisfies Record<string, GameMode>;

export function isDuelMode(mode: GameMode): boolean {
  return mode !== GAME_MODES.ROYALE;
}

export interface ClaimedWord {
  word: string;
  playerKey?: string;
  role?: "p1" | "p2" | null;
  points: number;
}

export function isActiveMatchPhase(phase: GamePhase): boolean {
  return (
    phase === "PRE" ||
    phase === "PICKING" ||
    phase === "RACING" ||
    phase === "ROUND_RESULT"
  );
}

export interface RoomPlayer {
  id: string | null;
  key?: string;
  name: string;
  score: number;
  isHost: boolean;
  connected: boolean;
  forfeited?: boolean;
  inLobby?: boolean;
  ready: boolean;
  rematchRequested?: boolean;
  finishedRound?: boolean;
  roundPoints?: number;
  roundBasePoints?: number;
  roundLengthBonus?: number;
  roundWord?: string | null;
}

export type RoyalePlayer = RoomPlayer;

export type LeaderboardEntry = Pick<
  RoomPlayer,
  "id" | "key" | "name" | "score" | "forfeited"
>;

export interface Toast {
  id: number;
  msg: string;
}

export interface Names {
  p1: string;
  p2: string;
}

export interface Scores {
  p1: number;
  p2: number;
}

export interface ReadyStatus {
  p1: boolean;
  p2: boolean;
}

export interface RematchStatus {
  p1: boolean;
  p2: boolean;
}

export interface MatchSettings {
  scoreToWin: number | null;
  minAnswerLength: number;
  rounds: number | null;
  minPlayers: number;
  maxPlayers: number;
  pointsTable: readonly number[] | null;
  pointsAfterTable: number | null;
  countdownMs: number;
  pickMs: number | null;
  raceMs: number;
  roundResultMs: number;
}

export interface SettingRange {
  min: number;
  max: number;
}

export interface MatchSettingsLimits {
  minAnswerLength: SettingRange;
  scoreToWin: SettingRange;
  rounds: SettingRange;
  countdownMs: SettingRange;
  pickMs: SettingRange;
  raceMs: SettingRange;
  roundResultMs: SettingRange;
}

export type MaxPlayersByMode = Partial<Record<GameMode, number>>;

export interface PendingMatch {
  matchId: string;
  expiresAt: number;
  windowMs: number;
}

export interface LogEntry {
  id: number;
  text: string;
  rawText?: string;
  by: "me" | "opp";
  isError: boolean;
  reason?: string;
}

export interface RoundResultData {
  winnerRole?: "p1" | "p2" | null;
  winnerName?: string | null;
  word?: string | null;
  points?: number | null;
  claimedWords?: ClaimedWord[];
  round?: number;
}

/** A player's ways into a Room or the queue, which all need an allowed name. */
export type WayIn =
  | { type: "createRoom"; mode: GameMode; playerName: string }
  | { type: "joinRoom"; code: string; playerName: string }
  | { type: "joinQueue"; playerName: string };

export interface GameState {
  phase: GamePhase;
  mySocketId: string | null;
  onlineCount: number;
  roomCode: string;
  playerKey: string;
  myRole: "p1" | "p2" | null;
  mode: GameMode;
  isQuickMatch: boolean;
  hostKey: string | null;
  hostId: string | null;
  roomPlayers: RoomPlayer[];

  // Duel Specific
  names: Names;
  scores: Scores;
  matchWins: { me: number; opp: number };
  readyStatus: ReadyStatus;
  opponentTyping: boolean;
  rematchStatus: RematchStatus | null;
  /**
   * Waiting in the Quick Match queue. A Match Offer takes both players out,
   * and the server says who goes back in if it falls through.
   */
  inQueue: boolean;
  /** What losing the connection ended, until the player has been told. */
  lostOffline: "search" | "matchOffer" | null;
  pendingMatch: PendingMatch | null;
  /** The last name the server checked, and whether players may use it. */
  nameCheck: { name: string; allowed: boolean } | null;
  /** What to do once the server allows the player's name. */
  afterNameCheck: WayIn | null;

  // Round Progress (Royale & Duel Blitz)
  currentRound: number;
  totalRounds: number;

  // Shared / Game Logic
  matchSettings: MatchSettings | null;
  settingsLimits: MatchSettingsLimits | null;
  maxPlayersByMode: MaxPlayersByMode | null;
  preEndsAt: number | null;
  pickEndsAt: number | null;
  roundEndsAt: number | null;
  resultEndsAt: number | null;
  activeLetters: string[];
  lockedLetter: string | null;
  /** The picked letters no word fits, while both players pick again. */
  impossiblePair: string[] | null;
  claimedWords: ClaimedWord[];
  battleLog: LogEntry[];
  matchWord: string;
  matchPoints: number | null;
  matchWinnerRole: "p1" | "p2" | null;
  matchDraw: boolean;
  /** A Royale's final leaderboard. Fixed at Match Over, unlike `roomPlayers`. */
  matchLeaderboard: LeaderboardEntry[];
  matchForfeit: boolean;
  selfForfeited: boolean;
  matchPaused: boolean;
  pausedRemainingMs: number | null;
  roundResult: RoundResultData | null;
}

export function getDuelPerspective(
  state: Pick<GameState, "myRole" | "scores" | "names">
) {
  const isP1 = state.myRole === "p1";
  return {
    isP1,
    myScore: isP1 ? state.scores.p1 : state.scores.p2,
    oppScore: isP1 ? state.scores.p2 : state.scores.p1,
    oppName: isP1 ? state.names.p2 : state.names.p1,
  };
}
