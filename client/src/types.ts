export type GamePhase =
  "LOBBY" | "PRE" | "PICKING" | "RACING" | "ROUND_RESULT" | "GAME_OVER";
export type GameMode = "1v1" | "DUEL_BLITZ" | "ROYALE";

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

export interface RoyalePlayer {
  id: string | null;
  key?: string;
  name: string;
  score: number;
  isHost: boolean;
  connected: boolean;
  inLobby?: boolean;
  ready: boolean;
  rematchRequested?: boolean;
  finishedRound?: boolean;
  roundPoints?: number;
  roundBasePoints?: number;
  roundLengthBonus?: number;
  roundWord?: string | null;
}

export type RoomPlayer = RoyalePlayer;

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
  pointsTable: number[] | null;
  pointsAfterTable: number | null;
  countdownMs: number;
  pickMs: number | null;
  raceMs: number;
  roundResultMs: number;
}

export interface PendingMatch {
  matchId: string;
  expiresAt: number;
  windowMs: number;
}

export interface LogEntry {
  id: number;
  text: string;
  by: "me" | "opp" | "p1" | "p2";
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

export interface GameState {
  phase: GamePhase;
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
  pendingMatch: PendingMatch | null;

  // Royale Specific
  royalePlayers: RoyalePlayer[];
  currentRound: number;
  totalRounds: number;

  // Shared / Game Logic
  matchSettings: MatchSettings | null;
  preEndsAt: number | null;
  pickEndsAt: number | null;
  roundEndsAt: number | null;
  resultEndsAt: number | null;
  activeLetters: string[];
  lockedLetter: string | null;
  claimedWords: ClaimedWord[];
  battleLog: LogEntry[];
  matchWord: string;
  matchPoints: number | null;
  matchWinnerRole: "p1" | "p2" | null;
  matchDraw: boolean;
  matchForfeit: boolean;
  matchPaused: boolean;
  pausedRemainingMs: number | null;
  roundResult: RoundResultData | null;
}
