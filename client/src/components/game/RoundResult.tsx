import { useEffect, useState } from "react";
import { getDuelPerspective, isDuelMode } from "../../types";
import type { ClaimedWord, GameState } from "../../types";
import { isSelfPlayer } from "../../state/roomClient";
import { Owlet } from "../ui/Owlet";
import { OWLET_LINES } from "../../utils/owletPose";
import {
  FuseTimer,
  PaperCard,
  Ransom,
  Tape,
  TornBubble,
} from "../ui/CollagePrimitives";

interface BlitzSummaryColumn {
  key: string;
  label: string;
  roundPts: number;
  totalScore: number;
  claims: ClaimedWord[];
  cardBg: string;
  chipClass: string;
  tilt: number;
  truncateLabel?: boolean;
}

export function RoundResult({ state }: { state: GameState }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(i);
  }, []);

  // --- DUEL BLITZ ROUND RESULT ---
  if (state.mode === "DUEL_BLITZ") {
    const claimed = state.roundResult?.claimedWords ?? state.claimedWords;
    const { myScore, oppScore, oppName } = getDuelPerspective(state);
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

    const owletPose =
      myRoundPts > oppRoundPts
        ? "cheer"
        : myRoundPts < oppRoundPts
          ? "sulk"
          : "smug";

    const columns: BlitzSummaryColumn[] = [
      {
        key: "me",
        label: "YOU",
        roundPts: myRoundPts,
        totalScore: myScore,
        claims: myClaims,
        cardBg: "bg-[#FFFDF7]",
        chipClass: "bg-[#FFE066] text-neutral-900",
        tilt: -1,
      },
      {
        key: "opp",
        label: oppName,
        roundPts: oppRoundPts,
        totalScore: oppScore,
        claims: oppClaims,
        cardBg: "bg-[#F7B2BD]/85",
        chipClass: "bg-[#FFFDF7] text-[#7a1030]",
        tilt: 1,
        truncateLabel: true,
      },
    ];

    const timeLeft = state.resultEndsAt
      ? Math.max(0, state.resultEndsAt - now)
      : 0;
    const roundResultMs = state.matchSettings?.roundResultMs;
    const ratio = roundResultMs ? Math.min(1, timeLeft / roundResultMs) : 0;
    const secondsLeft = Math.ceil(timeLeft / 1000);

    return (
      <div className="fixed inset-0 z-[100] kraft-board flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-2xl flex flex-col max-h-[90vh] space-y-5">
          <div className="shrink-0 text-center space-y-2">
            <div className="inline-block rotate-[-1deg] bg-[#111] text-[#FFE066] px-3 py-0.5 font-black tracking-widest uppercase text-xs font-typewriter">
              ROUND {roundNum} COMPLETE
            </div>
            <div>
              <Ransom
                text="ROUND SUMMARY"
                size="text-2xl sm:text-3xl"
                pad="px-1.5 py-1"
              />
            </div>
            <div className="flex items-center justify-center pt-1">
              <Owlet pose={owletPose} size={76} />
              <div className="-ml-2 -mt-3">
                <TornBubble
                  tail="left"
                  text={OWLET_LINES[owletPose]}
                  tilt={2}
                />
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 px-1 py-1 custom-scrollbar">
            {columns.map((col) => (
              <div
                key={col.key}
                className={`border-2 border-neutral-900 shadow-[4px_5px_0_rgba(0,0,0,.22)] p-4 space-y-3 ${col.cardBg}`}
                style={{ transform: `rotate(${col.tilt}deg)` }}
              >
                <div className="flex items-end justify-between border-b-2 border-dashed border-neutral-900/20 pb-2">
                  <div>
                    <div
                      className={`text-[10px] font-black uppercase tracking-widest text-neutral-600 font-typewriter${col.truncateLabel ? " truncate max-w-[140px]" : ""}`}
                    >
                      {col.label}
                    </div>
                    <div className="text-xl font-black text-neutral-900 tabular-nums font-typewriter">
                      +{col.roundPts} {col.roundPts === 1 ? "PT" : "PTS"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                      TOTAL
                    </div>
                    <div className="text-3xl font-abril text-neutral-900 leading-none tabular-nums">
                      {col.totalScore}
                    </div>
                  </div>
                </div>
                {col.claims.length === 0 ? (
                  <div className="text-xs font-bold text-neutral-500 uppercase tracking-wider py-2 text-center font-typewriter">
                    No words claimed
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {col.claims.map((c, idx) => (
                      <div
                        key={`${c.word}-${idx}`}
                        className={`flex items-center justify-between px-3 py-1.5 shadow-[2px_2px_0_rgba(0,0,0,.15)] text-sm font-black font-typewriter ${col.chipClass}`}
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
            ))}
          </div>

          <div className="shrink-0 w-full max-w-md mx-auto space-y-2">
            <div className="flex justify-between items-end px-1">
              <div className="text-neutral-700 text-xs font-black uppercase tracking-[0.2em] font-typewriter">
                Next Round
              </div>
              <div className="text-neutral-900 font-mono font-black text-xl tabular-nums">
                {secondsLeft}s
              </div>
            </div>
            <FuseTimer ratio={ratio} urgent={secondsLeft <= 2} />
          </div>
        </div>
      </div>
    );
  }

  // --- DUEL SPRINT LOGIC ---
  if (isDuelMode(state.mode)) {
    const result = state.roundResult;
    if (!result) return null;
    const winner = result.winnerRole;
    const isMe = winner === state.myRole;
    const noPoint = !winner;

    const owletPose = noPoint ? "laugh" : isMe ? "cheer" : "sulk";
    const owletText = noPoint ? "Nobody?! Seriously?!" : OWLET_LINES[owletPose];

    return (
      <div className="fixed inset-0 z-[100] kraft-board flex flex-col items-center justify-center p-4">
        <PaperCard
          tilt={isMe ? -1.5 : 1.5}
          className="w-full max-w-lg border-neutral-900 px-6 py-8 text-center space-y-6"
        >
          <Tape className="-top-3 left-8 rotate-[-15deg]" />
          <Tape className="-top-3 right-8 rotate-[15deg]" />

          <div
            className={`inline-block px-3 py-1 text-xs font-black tracking-[0.25em] uppercase font-typewriter ${
              noPoint
                ? "bg-neutral-900 text-[#FFE066]"
                : isMe
                  ? "bg-[#70C1B3] text-neutral-900"
                  : "bg-[#F7B2BD] text-[#7a1030]"
            }`}
          >
            {noPoint ? "TIME UP" : isMe ? "POINT SCORED" : "OPPONENT SCORED"}
          </div>

          <div className="flex items-center justify-center">
            <Owlet pose={owletPose} size={110} />
            <div className="-ml-2 -mt-4 max-w-[170px]">
              <TornBubble tail="left" text={owletText} tilt={isMe ? -2 : 2} />
            </div>
          </div>

          {noPoint ? (
            <div>
              <Ransom text="NO WINNER" size="text-3xl sm:text-4xl" />
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <div>
                <Ransom
                  text={(result.word || "").toUpperCase()}
                  size="text-3xl sm:text-5xl"
                  pad="px-2 py-1.5"
                />
              </div>
              {typeof result.points === "number" && result.points > 0 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <span className="text-lg font-black uppercase tracking-wider px-3.5 py-1 bg-[#FFE066] text-neutral-900 border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.2)] font-rubik-mono tabular-nums">
                    +{result.points} {result.points === 1 ? "PT" : "PTS"}
                  </span>
                  {result.word && (
                    <span className="text-xs font-bold uppercase tracking-widest text-neutral-600 font-typewriter">
                      {result.word.length} letters
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </PaperCard>
      </div>
    );
  }

  // --- ROYALE LOGIC ---
  const sortedPlayers = [...state.roomPlayers].sort(
    (a, b) => b.score - a.score
  );
  const maxPoints = Math.max(
    0,
    ...state.roomPlayers.map((p) => p.roundPoints || 0)
  );
  const roundWinnerId =
    maxPoints > 0
      ? state.roomPlayers.find((p) => p.roundPoints === maxPoints)?.id
      : null;

  const me = state.roomPlayers.find((p) => isSelfPlayer(state, p));
  const owletPose = (me?.roundPoints ?? 0) > 0 ? "cheer" : "sulk";

  const timeLeft = state.resultEndsAt
    ? Math.max(0, state.resultEndsAt - now)
    : 0;
  const roundResultMs = state.matchSettings?.roundResultMs;
  const ratio = roundResultMs ? Math.min(1, timeLeft / roundResultMs) : 0;
  const secondsLeft = Math.ceil(timeLeft / 1000);

  return (
    <div className="fixed inset-0 z-[100] kraft-board flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-2xl flex flex-col max-h-[90vh]">
        <div className="shrink-0 text-center mb-4 space-y-2">
          <div className="inline-block rotate-[-1deg] bg-[#111] text-[#FFE066] px-3 py-0.5 font-black tracking-widest uppercase text-xs font-typewriter">
            ROUND {state.currentRound} COMPLETE
          </div>
          <div>
            <Ransom
              text="LEADERBOARD"
              size="text-3xl sm:text-4xl"
              pad="px-1.5 py-1"
            />
          </div>
          <div className="flex items-center justify-center pt-1">
            <Owlet pose={owletPose} size={74} />
            <div className="-ml-2 -mt-3">
              <TornBubble tail="left" text={OWLET_LINES[owletPose]} tilt={2} />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 px-1 py-1 custom-scrollbar">
          {sortedPlayers.map((p, i) => {
            const isRoundWinner = p.id === roundWinnerId;
            const pts = p.roundPoints || 0;
            const basePts = p.roundBasePoints;
            const lengthBonus = p.roundLengthBonus ?? 0;

            return (
              <div
                key={p.id || p.key || p.name}
                className={`flex items-center justify-between px-4 py-3 border-2 border-neutral-900 shadow-[3px_4px_0_rgba(0,0,0,.2)] ${
                  isRoundWinner
                    ? "bg-[#FFE066]"
                    : pts > 0
                      ? "bg-[#FFFDF7]"
                      : "bg-[#FFFDF7]/70 opacity-75"
                }`}
                style={{
                  transform: `rotate(${i % 2 === 0 ? -0.5 : 0.5}deg)`,
                }}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="font-abril text-2xl w-8 text-neutral-900 shrink-0">
                    #{i + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="font-black text-base text-neutral-900 truncate font-typewriter">
                        {p.name}
                      </div>
                      {p.roundWord && (
                        <span className="text-[10px] font-mono font-black uppercase tracking-wider px-2 py-0.5 bg-[#111] text-[#FFE066]">
                          {p.roundWord}
                        </span>
                      )}
                    </div>
                    {pts > 0 ? (
                      <div className="text-xs font-black uppercase tracking-wider tabular-nums text-[#247BA0]">
                        +{pts} PTS
                        {typeof basePts === "number" && (
                          <span className="ml-1.5 font-bold text-neutral-600 normal-case">
                            ({basePts} finish
                            {lengthBonus > 0 ? ` + ${lengthBonus} length` : ""})
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-[10px] font-bold text-[#7a1030]/70 uppercase tracking-widest font-typewriter">
                        NO WORD
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest">
                    TOTAL
                  </div>
                  <div className="text-3xl font-abril text-neutral-900 leading-none tabular-nums">
                    {p.score}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Countdown footer */}
        <div className="shrink-0 mt-5 w-full max-w-md mx-auto space-y-2">
          <div className="flex justify-between items-end px-1">
            <div className="text-neutral-700 text-xs font-black uppercase tracking-[0.2em] font-typewriter">
              Next Round
            </div>
            <div className="text-neutral-900 font-mono font-black text-xl tabular-nums">
              {secondsLeft}s
            </div>
          </div>
          <FuseTimer ratio={ratio} urgent={secondsLeft <= 2} />
        </div>
      </div>
    </div>
  );
}
