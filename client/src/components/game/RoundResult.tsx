import { useEffect, useState } from "react";
import type { GameState } from "../../types";

export function RoundResult({ state }: { state: GameState }) {
  const [now, setNow] = useState(() => Date.now());

  // Update time for the countdown bar
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(i);
  }, []);

  // --- DUEL BLITZ ROUND RESULT ---
  if (state.mode === "DUEL_BLITZ") {
    const claimed = state.roundResult?.claimedWords ?? state.claimedWords;
    const isP1 = state.myRole === "p1";
    const myScore = isP1 ? state.scores.p1 : state.scores.p2;
    const oppScore = isP1 ? state.scores.p2 : state.scores.p1;
    const oppName = isP1 ? state.names.p2 : state.names.p1;
    const myRole = state.myRole;
    const roundNum = state.roundResult?.round ?? state.currentRound;

    const myClaims = claimed.filter((c) =>
      c.role ? c.role === myRole : c.playerKey === state.playerKey
    );
    const oppClaims = claimed.filter((c) =>
      c.role ? c.role !== myRole : c.playerKey !== state.playerKey
    );
    const myRoundPts = myClaims.reduce((sum, c) => sum + c.points, 0);
    const oppRoundPts = oppClaims.reduce((sum, c) => sum + c.points, 0);

    const timeLeft = state.resultEndsAt
      ? Math.max(0, state.resultEndsAt - now)
      : 0;
    const roundResultMs = state.matchSettings?.roundResultMs;
    const progressPercent = roundResultMs
      ? Math.min(100, (timeLeft / roundResultMs) * 100)
      : 0;
    const secondsLeft = Math.ceil(timeLeft / 1000);

    return (
      <div className="fixed inset-0 z-[100] bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 transition-colors">
        <div className="w-full max-w-2xl flex flex-col max-h-[90vh] space-y-6">
          <div className="shrink-0 text-center space-y-1">
            <div className="text-emerald-600 dark:text-emerald-400 font-black tracking-widest uppercase text-sm">
              ROUND {roundNum} COMPLETE
            </div>
            <h2 className="text-4xl md:text-5xl text-slate-900 dark:text-white font-black italic tracking-tighter">
              ROUND SUMMARY
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 custom-scrollbar">
            {/* YOU */}
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-500/40 bg-white/80 dark:bg-slate-900/70 p-4 space-y-3">
              <div className="flex items-end justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                    YOU
                  </div>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    +{myRoundPts} {myRoundPts === 1 ? "PT" : "PTS"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    TOTAL
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white leading-none tabular-nums">
                    {myScore}
                  </div>
                </div>
              </div>
              {myClaims.length === 0 ? (
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider py-2 text-center">
                  No words claimed
                </div>
              ) : (
                <div className="space-y-1.5">
                  {myClaims.map((c, idx) => (
                    <div
                      key={`${c.word}-${idx}`}
                      className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-sm font-black"
                    >
                      <span className="uppercase">{c.word}</span>
                      <span className="font-mono text-xs tabular-nums">
                        +{c.points}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* OPPONENT */}
            <div className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-slate-900/70 p-4 space-y-3">
              <div className="flex items-end justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-red-600 dark:text-red-400 truncate max-w-[140px]">
                    {oppName}
                  </div>
                  <div className="text-xl font-black text-red-600 dark:text-red-400 tabular-nums">
                    +{oppRoundPts} {oppRoundPts === 1 ? "PT" : "PTS"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    TOTAL
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white leading-none tabular-nums">
                    {oppScore}
                  </div>
                </div>
              </div>
              {oppClaims.length === 0 ? (
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider py-2 text-center">
                  No words claimed
                </div>
              ) : (
                <div className="space-y-1.5">
                  {oppClaims.map((c, idx) => (
                    <div
                      key={`${c.word}-${idx}`}
                      className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-200 text-sm font-black"
                    >
                      <span className="uppercase">{c.word}</span>
                      <span className="font-mono text-xs tabular-nums">
                        +{c.points}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 w-full max-w-md mx-auto space-y-2">
            <div className="flex justify-between items-end px-1">
              <div className="text-slate-400 text-xs font-bold uppercase tracking-[0.2em]">
                Next Round
              </div>
              <div className="text-emerald-600 dark:text-emerald-400 font-mono font-black text-xl tabular-nums">
                {secondsLeft}s
              </div>
            </div>
            <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-300 dark:border-slate-700">
              <div
                className="h-full bg-emerald-500 transition-all duration-100 ease-linear"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- 1V1 LOGIC ---
  if (state.mode === "1v1") {
    const result = state.roundResult;
    if (!result) return null;
    const winner = result.winnerRole;
    const isMe = winner === state.myRole;
    const noPoint = !winner;

    // Light Mode: Pastels (Emerald-100 / Red-100)
    // Dark Mode: Deep (Emerald-950 / Red-950)
    let bgClass = "bg-slate-100 dark:bg-slate-900";
    let textClass = "text-slate-400 dark:text-slate-500";

    if (!noPoint) {
      if (isMe) {
        bgClass = "bg-emerald-100 dark:bg-emerald-950";
        textClass = "text-emerald-600 dark:text-emerald-400";
      } else {
        bgClass = "bg-red-100 dark:bg-red-950";
        textClass = "text-red-600 dark:text-red-400";
      }
    }

    return (
      <div
        className={`fixed inset-0 z-[100] flex flex-col items-center justify-center ${bgClass} transition-colors duration-500`}
      >
        <div className="text-center space-y-6 animate-in zoom-in-90 duration-300 px-4">
          <div className="text-xs font-black tracking-[0.5em] uppercase text-slate-500/50 dark:text-white/50">
            {noPoint ? "TIME UP" : isMe ? "POINT SCORED" : "OPPONENT SCORED"}
          </div>
          {noPoint ? (
            <div className="text-4xl md:text-6xl font-black text-slate-400 dark:text-slate-600">
              NO WINNER
            </div>
          ) : (
            <div className="bg-white/40 dark:bg-black/30 px-8 py-6 rounded-3xl border border-slate-900/5 dark:border-white/10 backdrop-blur-sm shadow-xl space-y-3">
              <div
                className={`text-5xl md:text-8xl font-black ${textClass} tracking-wider break-all`}
              >
                {result.word?.toUpperCase()}
              </div>
              {typeof result.points === "number" && result.points > 0 && (
                <div className="flex items-center justify-center gap-2">
                  <span
                    className={`text-lg md:text-2xl font-black uppercase tracking-wider px-4 py-1 rounded-full bg-white/60 dark:bg-black/30 ${textClass} tabular-nums`}
                  >
                    +{result.points} {result.points === 1 ? "PT" : "PTS"}
                  </span>
                  {result.word && (
                    <span className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      {result.word.length} letters
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- ROYALE LOGIC ---
  const sortedPlayers = [...state.royalePlayers].sort(
    (a, b) => b.score - a.score
  );

  // FIX: Handle undefined roundPoints with '|| 0'
  const maxPoints = Math.max(
    ...state.royalePlayers.map((p) => p.roundPoints || 0)
  );

  const roundWinnerId =
    maxPoints > 0
      ? state.royalePlayers.find((p) => p.roundPoints === maxPoints)?.id
      : null;

  // Countdown Logic
  const timeLeft = state.resultEndsAt
    ? Math.max(0, state.resultEndsAt - now)
    : 0;
  const roundResultMs = state.matchSettings?.roundResultMs;
  const progressPercent = roundResultMs
    ? Math.min(100, (timeLeft / roundResultMs) * 100)
    : 0;
  const secondsLeft = Math.ceil(timeLeft / 1000);
  const pointsTable = state.matchSettings?.pointsTable;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 transition-colors">
      <div className="w-full max-w-2xl flex flex-col max-h-[90vh]">
        <div className="shrink-0 text-center mb-6 space-y-2">
          <div className="text-emerald-600 dark:text-emerald-400 font-black tracking-widest uppercase text-sm">
            ROUND {state.currentRound} COMPLETE
          </div>
          <h2 className="text-5xl text-slate-900 dark:text-white font-black italic tracking-tighter">
            LEADERBOARD
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto bg-white/50 dark:bg-slate-900/50 rounded-3xl border border-slate-200 dark:border-slate-800 p-2 space-y-2 custom-scrollbar">
          {sortedPlayers.map((p, i) => {
            const isRoundWinner = p.id === roundWinnerId;
            const pts = p.roundPoints || 0;
            const basePts = p.roundBasePoints;
            const lengthBonus = p.roundLengthBonus ?? 0;
            const rankPts = typeof basePts === "number" ? basePts : pts;

            let ptsColor = "text-emerald-600 dark:text-emerald-400";
            if (pointsTable && rankPts === pointsTable[0])
              ptsColor = "text-amber-500 dark:text-yellow-400";
            else if (pointsTable && rankPts === pointsTable[1])
              ptsColor = "text-slate-400 dark:text-slate-300";
            else if (pointsTable && rankPts === pointsTable[2])
              ptsColor = "text-amber-700 dark:text-amber-600";

            return (
              <div
                key={p.id}
                className={`
                   flex items-center justify-between p-4 rounded-2xl border transition-all
                   ${
                     isRoundWinner
                       ? "bg-amber-50 dark:bg-yellow-500/10 border-amber-200 dark:border-yellow-500/50"
                       : "bg-white dark:bg-slate-800/40 border-slate-100 dark:border-slate-700/50"
                   }
                   ${pts > 0 ? "opacity-100" : "opacity-60"}
                 `}
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`font-mono font-black text-xl w-8 ${i < 3 ? "text-slate-900 dark:text-white" : "text-slate-400 dark:text-slate-600"}`}
                  >
                    #{i + 1}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <div
                        className={`font-bold text-lg ${isRoundWinner ? "text-amber-900 dark:text-yellow-100" : "text-slate-700 dark:text-slate-200"}`}
                      >
                        {p.name}
                      </div>
                      {p.roundWord && (
                        <span className="text-[10px] font-mono font-black uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {p.roundWord}
                        </span>
                      )}
                    </div>
                    {pts > 0 ? (
                      <div
                        className={`text-xs font-black uppercase tracking-wider tabular-nums ${ptsColor}`}
                      >
                        +{pts} PTS
                        {typeof basePts === "number" && (
                          <span className="ml-1.5 font-bold text-slate-400 dark:text-slate-500 normal-case">
                            ({basePts} finish
                            {lengthBonus > 0 ? ` + ${lengthBonus} length` : ""})
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-[10px] font-bold text-red-400/50 uppercase tracking-widest">
                        NO WORD
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">
                    TOTAL
                  </div>
                  <div className="text-3xl font-black text-slate-900 dark:text-white leading-none">
                    {p.score}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* --- COUNTDOWN FOOTER --- */}
        <div className="shrink-0 mt-6 w-full max-w-md mx-auto space-y-3">
          <div className="flex justify-between items-end px-1">
            <div className="text-slate-400 text-xs font-bold uppercase tracking-[0.2em]">
              Next Round
            </div>
            <div className="text-emerald-600 dark:text-emerald-400 font-mono font-black text-xl">
              {secondsLeft}s
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-300 dark:border-slate-700 relative shadow-inner">
            <div
              className="h-full bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.5)] transition-all duration-100 ease-linear"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
