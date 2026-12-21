import { useEffect, useState } from "react";
import { getDuelPerspective } from "../../types";
import type { GameState } from "../../types";
import { FloatingFeedback } from "./FloatingFeedback";

interface CloudLog {
  id: number;
  text: string;
  isMe: boolean;
  isError: boolean;
  isDuplicate: boolean;
  top: number;
}

export function Racing({
  state,
  currentInput,
}: {
  state: GameState;
  currentInput: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(i);
  }, []);

  const isBlitz = state.mode === "DUEL_BLITZ";
  const { oppName } = getDuelPerspective(state);

  const clouds: CloudLog[] =
    state.mode === "ROYALE"
      ? []
      : state.battleLog
          .filter((entry) => now - entry.id < 4000)
          .map((entry) => ({
            id: entry.id,
            text: entry.text,
            isMe: entry.by === "me" || entry.by === state.myRole,
            isError: entry.isError,
            isDuplicate: entry.reason === "Already claimed",
            top: 20 + (((Math.floor(entry.id * 997) % 40) + 40) % 40),
          }));

  const latestDuplicate = isBlitz
    ? [...state.battleLog]
        .reverse()
        .find(
          (entry) =>
            entry.isError &&
            entry.reason === "Already claimed" &&
            now - entry.id < 2500
        )
    : undefined;

  const raceMs = state.matchSettings?.raceMs;
  const remaining = state.matchPaused
    ? (state.pausedRemainingMs ?? 0)
    : state.roundEndsAt
      ? state.roundEndsAt - now
      : 0;
  const ratio = raceMs ? Math.max(0, Math.min(1, remaining / raceMs)) : 0;

  const minAnswerLength = state.matchSettings?.minAnswerLength;
  const typedLength = currentInput.trim().length;
  const meetsMinLength =
    minAnswerLength != null && typedLength >= minAnswerLength;
  const potentialDuelPoints =
    minAnswerLength != null && meetsMinLength
      ? 1 + (typedLength - minAnswerLength)
      : 0;
  const potentialLengthBonus =
    minAnswerLength != null && meetsMinLength
      ? typedLength - minAnswerLength
      : 0;

  const activePlayers =
    state.mode === "ROYALE" ? state.roomPlayers.filter((p) => p.connected) : [];

  const recentRoyaleFinishes =
    state.mode === "ROYALE"
      ? state.battleLog.filter((entry) => !entry.isError).slice(-3)
      : [];

  return (
    <div className="h-full w-full relative overflow-hidden flex flex-col transition-colors">
      {/* --- ROYALE PLAYER GRID --- */}
      {state.mode === "ROYALE" && (
        <div className="w-full shrink-0 pt-2 px-2 z-20 flex justify-center">
          <div className="flex flex-wrap justify-center gap-2 max-w-5xl">
            {activePlayers.map((p) => {
              const isFinished = p.finishedRound;
              const pts = p.roundPoints ?? 0;
              const hasBonus =
                typeof p.roundBasePoints === "number" &&
                typeof p.roundLengthBonus === "number" &&
                p.roundLengthBonus > 0;
              return (
                <div
                  key={p.id}
                  className={`
                        min-w-20 md:min-w-28 px-2 h-12 md:h-14 flex flex-col items-center justify-center rounded-lg border transition-colors duration-300
                        ${
                          isFinished
                            ? "bg-emerald-500 border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.4)]"
                            : "bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                        }
                    `}
                >
                  <div
                    className={`text-[10px] md:text-xs font-black truncate max-w-[96px] uppercase tracking-tight ${isFinished ? "text-white" : "text-slate-500 dark:text-slate-400"}`}
                  >
                    {p.name}
                  </div>
                  {isFinished && (
                    <div className="text-[10px] font-black text-emerald-50 leading-tight tabular-nums">
                      +{pts}
                      {hasBonus && (
                        <span className="ml-1 font-bold opacity-85">
                          ({p.roundBasePoints}+{p.roundLengthBonus})
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* --- MAIN GAMEPLAY --- */}
      {/* Changed justify-center to justify-start and added top padding to keep elements high up */}
      <div className="flex-1 relative w-full h-full flex flex-col justify-start items-center pt-8 md:pt-12 px-4 gap-6 md:gap-8">
        {state.mode !== "ROYALE" && (
          <FloatingFeedback battleLog={state.battleLog} now={now} />
        )}

        <div className="absolute inset-0 z-0 pointer-events-none">
          {clouds.map((cloud) => (
            <div
              key={cloud.id}
              className={`absolute whitespace-nowrap text-2xl font-black uppercase px-4 py-2 rounded-xl backdrop-blur-sm border shadow-xl animate-[slideRight_4s_linear_forwards] ${
                cloud.isDuplicate
                  ? "bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/50 text-amber-700 dark:text-amber-200"
                  : cloud.isError
                    ? "bg-red-100 dark:bg-red-500/20 border-red-300 dark:border-red-500/50 text-red-600 dark:text-red-200"
                    : "bg-emerald-100 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/50 text-emerald-600 dark:text-emerald-200"
              }`}
              style={{ top: `${cloud.top}%`, left: "-20%" }}
            >
              {cloud.text}
            </div>
          ))}
        </div>

        {/* Letters Display */}
        <div className="shrink-0 flex justify-center gap-3 md:gap-8 z-10">
          {state.activeLetters.map((l, i) => (
            <div
              key={i}
              className="w-20 h-20 md:w-36 md:h-36 flex items-center justify-center bg-white dark:bg-slate-900 border-4 md:border-[6px] border-slate-200 dark:border-slate-700 rounded-2xl md:rounded-[2rem] text-5xl md:text-8xl font-black text-slate-800 dark:text-white shadow-xl"
            >
              {l}
            </div>
          ))}
        </div>

        {/* Timer Bar */}
        <div className="w-full max-w-xs md:max-w-lg shrink-0 h-2 md:h-3 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden z-10">
          <div
            className={`h-full transition-[width] duration-75 ease-linear ${ratio < 0.2 ? "bg-red-500" : "bg-emerald-500"}`}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>

        {/* INPUT FIELD */}
        <div className="shrink-0 w-full max-w-2xl z-10 flex flex-col items-center gap-2">
          <div className="min-h-[80px] w-full flex items-center justify-center">
            <div
              className={`
                text-4xl md:text-7xl font-black uppercase tracking-wider text-center w-full bg-transparent border-b-4 outline-none pb-2 transition-colors
                ${currentInput ? "border-emerald-500 text-slate-900 dark:text-white" : "border-slate-300 dark:border-slate-700 text-slate-300 dark:text-slate-600"}
            `}
            >
              {currentInput || "TYPE WORD"}
            </div>
          </div>

          <div className="h-6 flex items-center justify-center gap-2">
            {latestDuplicate ? (
              <span className="text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40">
                Already claimed:{" "}
                {latestDuplicate.text
                  .replace(/\s*\(Already claimed\)$/i, "")
                  .toUpperCase()}
              </span>
            ) : minAnswerLength != null && meetsMinLength ? (
              <span className="text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 tabular-nums">
                {state.mode === "ROYALE"
                  ? `Length bonus: +${potentialLengthBonus}`
                  : `+${potentialDuelPoints} ${potentialDuelPoints === 1 ? "PT" : "PTS"}`}
              </span>
            ) : minAnswerLength != null ? (
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                Min {minAnswerLength} letters
              </span>
            ) : null}
          </div>
        </div>

        {/* Live Shared Claimed-Word Feed (Duel Blitz) */}
        {isBlitz && (
          <div className="shrink-0 w-full max-w-2xl z-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur px-4 py-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
              <span>Claimed Words</span>
              <span className="tabular-nums">{state.claimedWords.length}</span>
            </div>
            {state.claimedWords.length === 0 ? (
              <div className="text-xs font-bold text-slate-400 dark:text-slate-500 text-center py-1">
                Be the first to claim a word!
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar">
                {[...state.claimedWords].reverse().map((claim, idx) => {
                  const claimedByMe = claim.role
                    ? claim.role === state.myRole
                    : claim.playerKey === state.playerKey;
                  return (
                    <span
                      key={`${claim.word}-${idx}`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-black tracking-wide ${
                        claimedByMe
                          ? "bg-emerald-100 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                          : "bg-red-100 dark:bg-red-500/20 border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300"
                      }`}
                    >
                      <span className="uppercase">{claim.word}</span>
                      <span className="text-[10px] font-bold opacity-75">
                        {claimedByMe ? "YOU" : oppName}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums">
                        +{claim.points}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Recent Royale Finishes */}
        {state.mode === "ROYALE" && recentRoyaleFinishes.length > 0 && (
          <div className="shrink-0 w-full max-w-md z-10 flex flex-col gap-1.5 items-center">
            {recentRoyaleFinishes.map((entry) => (
              <div
                key={entry.id}
                className="text-xs font-black tracking-wide px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 shadow-sm tabular-nums"
              >
                {entry.text}
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`
        @keyframes slideRight {
          0% { transform: translateX(0); opacity: 0; }
          10% { opacity: 1; }
          80% { opacity: 1; }
          100% { transform: translateX(120vw); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
