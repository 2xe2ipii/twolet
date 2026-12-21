import { getDuelPerspective } from "../../types";
import {
  canRequestRematch,
  canReturnToLobby,
  isOpponentConnected,
} from "../../utils/gamePredicates";
import type { GameState } from "../../types";
import { Crown, Medal, Scale } from "lucide-react";
import { socket } from "../../socketClient";

export function GameOver({
  state,
  onRematch,
  onReturnToLobby,
  onLeaveRoom,
}: {
  state: GameState;
  onRematch: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}) {
  // --- ROYALE GAME OVER ---
  if (state.mode === "ROYALE") {
    const sorted = [...state.royalePlayers].sort((a, b) => b.score - a.score);
    const topScore = sorted[0]?.score || 0;

    // Find all players who tied for first
    const winners = sorted.filter((p) => p.score === topScore);
    const isDraw = state.matchDraw || winners.length > 1;
    const winnerNames = winners.map((w) => w.name).join(" & ");

    return (
      <div className="min-h-full flex flex-col items-center pt-10 px-4 pb-20 transition-colors">
        <div className="text-center space-y-4 mb-10 animate-in zoom-in duration-500">
          <div className="relative inline-block">
            {isDraw ? (
              <Scale
                size={76}
                className="text-slate-500 dark:text-slate-300 drop-shadow-sm"
              />
            ) : (
              <Crown
                size={80}
                className="text-amber-400 dark:text-yellow-400 drop-shadow-[0_0_15px_rgba(250,204,21,0.6)] animate-bounce"
              />
            )}
          </div>

          <div className="space-y-1">
            <h1
              className={`text-4xl md:text-6xl font-black italic text-transparent bg-clip-text drop-shadow-sm ${
                isDraw
                  ? "bg-gradient-to-b from-slate-500 to-slate-700 dark:from-slate-200 dark:to-slate-400"
                  : "bg-gradient-to-b from-amber-400 to-amber-600 dark:from-yellow-300 dark:to-yellow-600"
              }`}
            >
              {isDraw ? "DRAW" : "WINNER"}
            </h1>
            <div className="text-2xl md:text-3xl text-slate-800 dark:text-white font-bold tracking-wide">
              {winnerNames}
            </div>
            {isDraw && (
              <div className="text-xs font-bold uppercase tracking-[0.25em] text-slate-400 dark:text-slate-500 tabular-nums">
                Tied at {topScore} {topScore === 1 ? "pt" : "pts"}
              </div>
            )}
          </div>
        </div>

        {/* LEADERBOARD LIST */}
        <div className="w-full max-w-2xl space-y-3">
          {sorted.map((p, idx) => {
            const isMe = p.id === socket.id;
            const displayRank =
              sorted.findIndex((s) => s.score === p.score) + 1;

            let rankColor = "text-slate-400 dark:text-slate-500";
            let borderColor = "border-slate-200 dark:border-slate-800";
            let bgColor = "bg-white dark:bg-slate-900/40";
            let icon = null;

            if (displayRank === 1) {
              rankColor = "text-amber-500 dark:text-yellow-400";
              borderColor = "border-amber-200 dark:border-yellow-500/50";
              bgColor =
                "bg-gradient-to-r from-amber-50 to-transparent dark:from-yellow-500/10 dark:to-transparent";
              icon = (
                <Crown
                  size={20}
                  className="text-amber-500 dark:text-yellow-400 fill-amber-500/20 dark:fill-yellow-400/20"
                />
              );
            } else if (displayRank === 2) {
              rankColor = "text-slate-400 dark:text-slate-300";
              borderColor = "border-slate-300 dark:border-slate-400/50";
              bgColor =
                "bg-gradient-to-r from-slate-100 to-transparent dark:from-slate-400/10 dark:to-transparent";
              icon = (
                <Medal
                  size={20}
                  className="text-slate-400 dark:text-slate-300"
                />
              );
            } else if (displayRank === 3) {
              rankColor = "text-amber-700 dark:text-amber-600";
              borderColor = "border-amber-200 dark:border-amber-700/50";
              bgColor =
                "bg-gradient-to-r from-amber-50 to-transparent dark:from-amber-700/10 dark:to-transparent";
              icon = (
                <Medal
                  size={20}
                  className="text-amber-700 dark:text-amber-600"
                />
              );
            }

            if (isMe) {
              borderColor = "border-emerald-500";
              bgColor = "bg-emerald-50 dark:bg-emerald-950/40";
            }

            return (
              <div
                key={p.id || `${p.name}-${idx}`}
                // REMOVED: scale-[1.02]
                className={`relative flex items-center justify-between p-4 rounded-2xl border-2 transition-colors duration-300 ${borderColor} ${bgColor} ${isMe ? "shadow-[0_0_20px_rgba(16,185,129,0.2)] z-10" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`font-mono font-black text-2xl w-8 text-center ${rankColor}`}
                  >
                    {displayRank}
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold text-lg ${isMe ? "text-emerald-600 dark:text-emerald-300" : "text-slate-900 dark:text-white"}`}
                      >
                        {p.name}
                      </span>
                      {icon}
                      {isMe && (
                        <span className="text-[10px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/30 uppercase tracking-wider">
                          YOU
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-black text-3xl ${isMe ? "text-emerald-600 dark:text-emerald-400" : "text-slate-300 dark:text-slate-200"}`}
                >
                  {p.score}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-12 w-full max-w-sm space-y-3">
          {canReturnToLobby(state) && (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="w-full py-5 rounded-full font-black text-xl transition shadow-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:scale-105 active:scale-95 hover:bg-slate-800 dark:hover:bg-slate-200"
            >
              Return to Lobby
            </button>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-full py-3 rounded-full font-bold text-sm border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  // --- DUEL (SPRINT & BLITZ) MATCH OVER ---
  const { isP1, myScore, oppScore, oppName } = getDuelPerspective(state);
  const oppConnected = isOpponentConnected(state, socket.id);
  const meReady = isP1 ? state.rematchStatus?.p1 : state.rematchStatus?.p2;
  const oppReady = isP1 ? state.rematchStatus?.p2 : state.rematchStatus?.p1;
  const rematchAllowed = canRequestRematch(state, Boolean(meReady), socket.id);
  const isDraw = state.matchDraw && !state.matchForfeit;
  const iWon =
    !isDraw &&
    (state.matchWinnerRole
      ? state.matchWinnerRole === state.myRole
      : myScore > oppScore);
  const winnerLabel = isDraw
    ? "DRAW"
    : state.matchWinnerRole
      ? iWon
        ? "YOU WIN"
        : `${oppName} WINS`
      : null;

  return (
    <div className="mt-12 mx-auto max-w-xl px-4 transition-colors">
      <div className="rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur px-6 py-12 shadow-2xl text-center space-y-8">
        {winnerLabel && (
          <div className="space-y-2">
            {isDraw && (
              <Scale
                size={52}
                className="mx-auto text-slate-500 dark:text-slate-300"
              />
            )}
            <div
              className={`text-3xl md:text-4xl font-black tracking-tight ${
                isDraw
                  ? "text-slate-700 dark:text-slate-200"
                  : iWon
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-500 dark:text-red-400"
              }`}
            >
              {winnerLabel}
            </div>
            {isDraw && (
              <div className="text-xs font-bold tracking-[0.25em] uppercase text-slate-400 dark:text-slate-500 tabular-nums">
                Tied at {myScore} {myScore === 1 ? "pt" : "pts"}
              </div>
            )}
            {state.matchForfeit && (
              <div className="text-xs font-bold tracking-[0.35em] uppercase text-slate-400 dark:text-slate-500">
                BY FORFEIT
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="text-[10px] font-black tracking-[0.5em] uppercase text-slate-400 dark:text-slate-400">
            FINAL SCORE
          </div>
          <div className="text-7xl md:text-8xl font-black flex justify-center items-center gap-4">
            <span className="text-emerald-500 dark:text-emerald-400">
              {myScore}
            </span>
            <span className="text-slate-300 dark:text-slate-700 text-4xl">
              —
            </span>
            <span className="text-red-500 dark:text-red-400">{oppScore}</span>
          </div>
        </div>

        {state.matchWord && (
          <div className="bg-slate-100 dark:bg-slate-950/50 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-2">
            <div className="text-[10px] font-black tracking-[0.45em] uppercase text-slate-500">
              WINNING WORD
            </div>
            <div className="font-mono font-black text-3xl md:text-4xl tracking-wider text-slate-900 dark:text-white break-all">
              {state.matchWord.toUpperCase()}
            </div>
            {typeof state.matchPoints === "number" && state.matchPoints > 0 && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <span className="text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 tabular-nums">
                  +{state.matchPoints} {state.matchPoints === 1 ? "PT" : "PTS"}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  {state.matchWord.length} letters
                </span>
              </div>
            )}
          </div>
        )}

        <div className="space-y-4 pt-4">
          {!state.isQuickMatch
            ? canReturnToLobby(state) && (
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="w-full py-5 rounded-2xl font-black text-xl transition active:scale-[0.99] shadow-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200"
                >
                  Return to Lobby
                </button>
              )
            : !state.matchForfeit && (
                <>
                  <button
                    type="button"
                    onClick={onRematch}
                    disabled={!rematchAllowed}
                    className={`w-full py-5 rounded-2xl font-black text-xl transition active:scale-[0.99] shadow-xl ${
                      !rematchAllowed
                        ? "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-default"
                        : "bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200"
                    }`}
                  >
                    {!oppConnected
                      ? "OPPONENT LEFT"
                      : meReady
                        ? "REMATCH REQUESTED"
                        : "REMATCH"}
                  </button>

                  <div className="h-6 text-sm font-bold tracking-wide">
                    {oppConnected && meReady && !oppReady && (
                      <span className="text-slate-400 dark:text-slate-500 animate-pulse">
                        Waiting for opponent...
                      </span>
                    )}
                    {oppConnected && !meReady && oppReady && (
                      <span className="text-cyan-600 dark:text-cyan-400">
                        {oppName} wants a rematch!
                      </span>
                    )}
                  </div>
                </>
              )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-full py-3 rounded-2xl font-bold text-sm border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Back to Home
          </button>
        </div>
      </div>
    </div>
  );
}
