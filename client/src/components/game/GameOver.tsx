import { getDuelPerspective } from "../../types";
import {
  canRequestRematch,
  canReturnToLobby,
  getMatchResult,
  getRoyaleStandings,
  isOpponentConnected,
  isSelfPlayer,
} from "../../state/roomClient";
import type { GameState } from "../../types";
import { Crown, Medal, Scale } from "lucide-react";
import { Owlet } from "../ui/Owlet";
import { OWLET_LINES } from "../../utils/owletPose";
import { PaperCard, Ransom, Tape, TornBubble } from "../ui/CollagePrimitives";

const RESULT_POSE = { win: "gloat", lose: "sulk", draw: "smug" } as const;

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
  const result = getMatchResult(state);
  const owletPose = RESULT_POSE[result];

  // --- ROYALE MATCH OVER ---
  if (state.mode === "ROYALE") {
    const { sorted, topScore, winners, isDraw } = getRoyaleStandings(state);
    const winnerNames = winners.map((w) => w.name).join(" & ");
    // The others may still be playing, so a player who left sees no winner yet.
    const iLeft = state.selfForfeited;

    return (
      <div className="min-h-full flex flex-col items-center pt-6 px-4 pb-16">
        <div className="w-full max-w-xl text-center space-y-3 mb-7">
          <div className="flex items-center justify-center">
            <Owlet pose={owletPose} size={112} />
            <div className="-ml-2 -mt-5 max-w-[170px]">
              <TornBubble tail="left" text={OWLET_LINES[owletPose]} tilt={-2} />
            </div>
          </div>

          <div className="space-y-1.5">
            <div>
              <Ransom
                text={iLeft ? "YOU LEFT" : isDraw ? "DRAW" : "WINNER"}
                singleLine
                maxSize="3rem"
              />
            </div>
            <div className="text-2xl md:text-3xl text-neutral-900 font-abril tracking-wide pt-1">
              {iLeft ? "Standings when you left" : winnerNames}
            </div>
            {isDraw && !iLeft && (
              <div className="text-xs font-black uppercase tracking-[0.25em] text-neutral-700 font-sans tabular-nums">
                Tied at {topScore} {topScore === 1 ? "pt" : "pts"}
              </div>
            )}
          </div>
        </div>

        {/* Leaderboard list */}
        <div className="w-full max-w-xl space-y-3">
          {sorted.map((p, idx) => {
            const isMe = isSelfPlayer(state, p);

            let bgColor = "bg-[#FFFDF7]";
            let icon = null;

            if (p.rank === 1) {
              bgColor = "bg-[#FFE066]";
              if (!iLeft) {
                icon = <Crown size={18} className="text-neutral-900" />;
              }
            } else if (p.rank === 2) {
              bgColor = "bg-[#FFFDF7]";
              icon = <Medal size={18} className="text-neutral-600" />;
            } else if (p.rank === 3) {
              bgColor = "bg-[#F7B2BD]/75";
              icon = <Medal size={18} className="text-[#7a1030]" />;
            }

            if (isMe && p.rank > 1) {
              bgColor = "bg-[#70C1B3]";
            }

            return (
              <div
                key={p.id || `${p.name}-${idx}`}
                className={`relative flex items-center justify-between px-4 py-3.5 border-2 border-neutral-900 shadow-[3px_4px_0_rgba(0,0,0,.22)] ${bgColor}`}
                style={{
                  transform: `rotate(${idx % 2 === 0 ? -0.6 : 0.6}deg)`,
                }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="font-abril text-2xl w-8 text-center text-neutral-900 shrink-0">
                    #{p.rank}
                  </div>
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="font-black text-lg text-neutral-900 truncate font-typewriter">
                      {p.name}
                    </span>
                    {icon}
                    {isMe && (
                      <span className="text-[10px] font-black bg-[#111] text-[#FFE066] px-2 py-0.5 uppercase tracking-wider">
                        YOU
                      </span>
                    )}
                    {p.forfeited && (
                      <span className="text-[10px] font-black border border-neutral-900 text-neutral-700 px-2 py-0.5 uppercase tracking-wider">
                        Forfeit
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-abril text-3xl text-neutral-900 tabular-nums shrink-0">
                  {p.score}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-8 w-full max-w-sm space-y-3">
          {canReturnToLobby(state) && (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="relative w-full py-4 rotate-[-1deg] bg-[#F25F5C] text-white border-2 border-neutral-900 font-black text-xl shadow-[4px_5px_0_rgba(0,0,0,.3)] active:translate-y-0.5 font-bungee cursor-pointer"
            >
              <Tape className="-left-3 -top-2 rotate-[-18deg]" />
              Return to Lobby
            </button>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-full py-3 rotate-[0.8deg] bg-[#FFFDF7] text-neutral-900 border-2 border-neutral-900 font-black text-sm uppercase tracking-wider shadow-[3px_4px_0_rgba(0,0,0,.2)] active:translate-y-0.5 font-typewriter cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  // --- DUEL (SPRINT & BLITZ) MATCH OVER ---
  const { isP1, myScore, oppScore, oppName } = getDuelPerspective(state);
  const oppConnected = isOpponentConnected(state);
  const meReady = isP1 ? state.rematchStatus?.p1 : state.rematchStatus?.p2;
  const oppReady = isP1 ? state.rematchStatus?.p2 : state.rematchStatus?.p1;
  const rematchAllowed = canRequestRematch(state, Boolean(meReady));
  const isDraw = result === "draw";
  // An opponent's name can be long, so it goes under the heading (as in Royale)
  // rather than in it: the heading always fits on one line.
  const oppWon = !isDraw && Boolean(state.matchWinnerRole) && result !== "win";
  const heading = isDraw
    ? "DRAW"
    : oppWon
      ? "WINNER"
      : state.matchWinnerRole
        ? "YOU WIN"
        : null;

  return (
    <div className="py-6 mx-auto max-w-md px-4 pb-16">
      <PaperCard
        tilt={-0.6}
        className="border-neutral-900 px-6 py-8 text-center space-y-6"
      >
        <Tape className="-top-3 left-8 rotate-[-14deg]" />
        <Tape className="-top-3 right-8 rotate-[15deg]" />

        <div className="flex items-center justify-center">
          <Owlet pose={owletPose} size={114} />
          <div className="-ml-2 -mt-5 max-w-[170px]">
            <TornBubble tail="left" text={OWLET_LINES[owletPose]} tilt={2} />
          </div>
        </div>

        {heading && (
          <div className="space-y-2">
            {isDraw && <Scale size={40} className="mx-auto text-neutral-800" />}
            <div>
              <Ransom text={heading} singleLine maxSize="2.25rem" />
            </div>
            {oppWon && (
              <div className="text-2xl md:text-3xl text-neutral-900 font-abril tracking-wide break-words">
                {oppName}
              </div>
            )}
            {isDraw && (
              <div className="text-xs font-black tracking-[0.25em] uppercase text-neutral-600 font-sans tabular-nums">
                Tied at {myScore} {myScore === 1 ? "pt" : "pts"}
              </div>
            )}
            {state.matchForfeit && (
              <div className="inline-block bg-[#111] text-[#FFE066] px-2.5 py-0.5 text-xs font-black tracking-[0.25em] uppercase font-sans">
                BY FORFEIT
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="text-[10px] font-black tracking-[0.4em] uppercase text-neutral-500 font-sans">
            FINAL SCORE
          </div>
          <div className="flex justify-center items-center gap-4">
            <span className="rotate-[-4deg] bg-[#70C1B3] border-2 border-neutral-900 px-5 py-2 text-5xl md:text-6xl font-abril text-neutral-900 shadow-[3px_4px_0_rgba(0,0,0,.22)] tabular-nums">
              {myScore}
            </span>
            <span className="text-neutral-600 text-3xl font-black">—</span>
            <span className="rotate-[4deg] bg-[#F7B2BD] border-2 border-neutral-900 px-5 py-2 text-5xl md:text-6xl font-abril text-[#7a1030] shadow-[3px_4px_0_rgba(0,0,0,.22)] tabular-nums">
              {oppScore}
            </span>
          </div>
        </div>

        {state.matchWord && (
          <div className="bg-[#D8C3A0]/45 border-2 border-dashed border-neutral-900/35 p-5 space-y-3">
            <div className="text-[10px] font-black tracking-[0.35em] uppercase text-neutral-600 font-sans">
              WINNING WORD
            </div>
            <div>
              <Ransom
                text={state.matchWord.toUpperCase()}
                singleLine={state.matchWord.length <= 16}
                maxSize="1.875rem"
                minSize="0.85rem"
                size="text-xl sm:text-2xl"
              />
            </div>
            {typeof state.matchPoints === "number" && state.matchPoints > 0 && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <span className="text-xs font-black uppercase tracking-wider px-3 py-1 bg-[#FFE066] text-neutral-900 border border-neutral-900 font-rubik-mono tabular-nums">
                  +{state.matchPoints} {state.matchPoints === 1 ? "PT" : "PTS"}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-neutral-600 font-sans">
                  {state.matchWord.length} letters
                </span>
              </div>
            )}
          </div>
        )}

        <div className="space-y-3 pt-2">
          {!state.isQuickMatch
            ? canReturnToLobby(state) && (
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="relative w-full py-4 rotate-[0.8deg] bg-[#F25F5C] text-white border-2 border-neutral-900 font-black text-xl shadow-[4px_5px_0_rgba(0,0,0,.28)] active:translate-y-0.5 font-bungee cursor-pointer"
                >
                  <Tape className="-left-3 -top-2 rotate-[-18deg]" />
                  Return to Lobby
                </button>
              )
            : !state.matchForfeit && (
                <>
                  <button
                    type="button"
                    onClick={onRematch}
                    disabled={!rematchAllowed}
                    className={`w-full py-4 border-2 border-neutral-900 font-black text-xl shadow-[4px_5px_0_rgba(0,0,0,.28)] font-bungee ${
                      !rematchAllowed
                        ? "bg-neutral-200 text-neutral-500 cursor-default shadow-none"
                        : "bg-[#247BA0] text-white active:translate-y-0.5 cursor-pointer"
                    }`}
                  >
                    {!oppConnected
                      ? "OPPONENT LEFT"
                      : meReady
                        ? "REMATCH REQUESTED"
                        : "REMATCH"}
                  </button>

                  <div className="h-6 text-sm font-bold tracking-wide font-sans">
                    {oppConnected && meReady && !oppReady && (
                      <span className="text-neutral-600 animate-pulse">
                        Waiting for opponent...
                      </span>
                    )}
                    {oppConnected && !meReady && oppReady && (
                      <span className="text-[#247BA0] font-black">
                        {oppName} wants a rematch!
                      </span>
                    )}
                  </div>
                </>
              )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-full py-3 bg-[#FFFDF7] text-neutral-900 border-2 border-neutral-900 font-black text-sm uppercase tracking-wider shadow-[3px_4px_0_rgba(0,0,0,.2)] active:translate-y-0.5 font-typewriter cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </PaperCard>
    </div>
  );
}
