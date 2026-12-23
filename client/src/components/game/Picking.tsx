import { useEffect, useState } from "react";
import type { GameState } from "../../types";
import { Owlet } from "../ui/Owlet";
import {
  Cutout,
  FuseTimer,
  PaperCard,
  Ransom,
  Tape,
  TornBubble,
} from "../ui/CollagePrimitives";

export function Picking({ state }: { state: GameState }) {
  const [now, setNow] = useState(() => Date.now());
  const target = state.phase === "PRE" ? state.preEndsAt : state.pickEndsAt;
  const duration =
    state.phase === "PRE"
      ? state.matchSettings?.countdownMs
      : state.matchSettings?.pickMs;

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(i);
  }, []);

  const remaining = state.matchPaused
    ? (state.pausedRemainingMs ?? 0)
    : target
      ? target - now
      : 0;
  const ratio = duration ? Math.max(0, Math.min(1, remaining / duration)) : 0;

  const isBlitz = state.mode === "DUEL_BLITZ";
  const maxRounds = state.matchSettings?.rounds ?? state.totalRounds;

  const owletPose =
    state.phase === "PRE"
      ? "smug"
      : state.lockedLetter
        ? "cheer"
        : state.impossiblePair
          ? "laugh"
          : remaining > 0 && remaining < 3000
            ? "panic"
            : "idle";

  const owletText =
    state.phase === "PRE"
      ? "Fingers on the keys!"
      : state.lockedLetter
        ? `Locked "${state.lockedLetter}". Let's go!`
        : state.impossiblePair
          ? `No word fits ${state.impossiblePair.join(" + ")}. Pick again!`
          : "Pick a sneaky letter.";

  return (
    <div className="w-full h-full flex flex-col items-center pt-6 md:pt-10 px-4">
      <PaperCard
        tilt={-0.8}
        className="w-full max-w-md border-neutral-900 px-6 py-7 space-y-6 text-center"
      >
        <Tape className="-top-3 left-8 rotate-[-14deg]" />
        <Tape className="-top-3 right-8 rotate-[12deg]" />

        <div className="space-y-3">
          {isBlitz && state.phase === "PICKING" && maxRounds > 0 && (
            <div className="inline-block px-3 py-1 bg-[#111] text-[#FFE066] text-xs font-extrabold tracking-wider uppercase font-sans tabular-nums whitespace-nowrap">
              Round {Math.max(1, state.currentRound)} / {maxRounds}
            </div>
          )}

          <div>
            <Ransom
              text={state.phase === "PRE" ? "GET READY" : "PICK A LETTER"}
              singleLine
              maxSize="1.875rem"
            />
          </div>

          <FuseTimer ratio={ratio} urgent={remaining > 0 && remaining < 3000} />
        </div>

        <div className="flex items-center justify-center">
          <Owlet pose={owletPose} size={96} />
          <div className="-ml-2 -mt-4 max-w-[165px]">
            <TornBubble tail="left" text={owletText} tilt={2} />
          </div>
        </div>

        {state.phase === "PICKING" && (
          <div className="flex items-center justify-center py-2">
            {!state.lockedLetter ? (
              <div className="w-28 h-28 md:w-32 md:h-32 bg-[#D8C3A0]/40 border-4 border-dashed border-neutral-900/40 flex items-center justify-center">
                <div className="w-1.5 h-12 bg-neutral-900 animate-pulse" />
              </div>
            ) : (
              <div className="relative">
                <Cutout
                  ch={state.lockedLetter}
                  index={2}
                  size="text-7xl md:text-8xl"
                  pad="px-6 py-4"
                />
                <Tape className="-left-4 -top-3 rotate-[-28deg]" />
              </div>
            )}
          </div>
        )}

        {state.phase === "PRE" && (
          <div className="text-3xl font-black text-neutral-900 font-bungee tracking-wider animate-pulse">
            STARTING...
          </div>
        )}

        <div className="text-neutral-700 text-sm font-bold font-sans">
          {state.phase === "PRE"
            ? "Prepare yourself."
            : state.lockedLetter
              ? "Locked. Waiting for opponent..."
              : "Type any letter [A-Z] on your keyboard."}
        </div>
      </PaperCard>
    </div>
  );
}
