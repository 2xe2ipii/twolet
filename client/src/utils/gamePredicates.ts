import type { GameState, RoomPlayer } from "../types.ts";

export function isOpponentConnected(
  state: Pick<GameState, "roomPlayers" | "playerKey">,
  socketId?: string | null
): boolean {
  const oppPlayer = state.roomPlayers.find(
    (p) => p.key !== state.playerKey && (socketId ? p.id !== socketId : true)
  );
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
    "isQuickMatch" | "matchForfeit" | "roomPlayers" | "playerKey"
  >,
  meReady: boolean,
  socketId?: string | null
): boolean {
  if (!state.isQuickMatch || state.matchForfeit || meReady) return false;
  return isOpponentConnected(state, socketId);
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
